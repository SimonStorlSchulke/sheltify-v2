<svelte:options
  customElement={{
    tag: "section-images",
    shadow: "none",
  }}
/>

<script lang="ts">
  import LightBox from './shared/LightBox.svelte';
  import type { SectionImages } from 'sheltify-lib/article-types';
  import type { CmsImage, CmsImagesSize } from 'sheltify-lib/cms-types';
  import { linkTargetAttributes } from 'sheltify-lib/link-targets';
  import { getImageDimensions } from 'sheltify-lib/image-utils';
  import { getImageSrc } from '../util';
  import { onMount } from "svelte";

  /** With more images the dots get too long - a counter is shown instead. */
  const maxDots = 12;

  let {section}: { section: SectionImages } = $props();

  let lightBox: LightBox;

  const images = $derived(() => section.Content.MediaFiles ?? []);
  const size = $derived(() => section.Content.Size);
  const layout = $derived(() => section.Content.Layout);
  const showCaptions = $derived(!!section.Content.ShowCaptions);
  const imageSize = $derived<CmsImagesSize>(size() === 'full' ? 'xlarge' : size());

  /**
   * Aspect ratios (width / height) by image ID of images without a stored size (e.g. older copies
   * saved in the article). They are read from the loaded images; until then fallbackRatio is assumed.
   */
  let ratios: Record<string, number> = $state({});
  const fallbackRatio = 4 / 3;

  function imageRatio(image: CmsImage): number {
    return image.Width && image.Height ? image.Width / image.Height : ratios[image.ID] ?? fallbackRatio;
  }

  /** width and height attributes, so browsers reserve the space of the images before they are loaded */
  function dimensions(image: CmsImage, size: CmsImagesSize) {
    return getImageDimensions(image, size) ?? {};
  }

  /**
   * The "single" layout shows the image at its own size, at most as large as the square box of its size.
   * With a known size, that width is set before the image is loaded.
   */
  function singleImageStyle(image: CmsImage): string | undefined {
    const size = getImageDimensions(image, imageSize);
    if (!size || section.Content.Size === 'full') return undefined;
    return `width: min(100%, ${size.width}px, calc(var(--image-single-size) * ${size.width / size.height}));`;
  }

  type FlowItem = { image: CmsImage, index: number, ratio: number };

  const flowItems = $derived(images().map((image, index): FlowItem => (
    { image, index, ratio: imageRatio(image) }
  )));

  function measureRatio(node: HTMLImageElement, id: string) {
    const update = () => {
      if (node.naturalWidth && node.naturalHeight) {
        ratios[id] = node.naturalWidth / node.naturalHeight;
      }
    };
    if (node.complete) update();
    node.addEventListener('load', update);
    return { destroy: () => node.removeEventListener('load', update) };
  }

  const flowGap = 8;
  /** Width of the "horizontal" and "vertical" layouts. Until it is measured (e.g. server side) they fall back to plain css. */
  let flowWidth = $state(0);

  /** Target row height per size for the "horizontal" layout, in px. */
  const rowTargetHeight = { small: 150, medium: 300, large: 400, full: 600 };

  /**
   * Rows of the "horizontal" layout: the images keep their aspect ratio and each row is
   * scaled to fill the full width, at the height closest to the target height. The last row
   * keeps the target height instead of being stretched.
   */
  const justifiedRows = $derived.by(() => {
    if (!flowWidth || layout() !== 'horizontal') return null;
    const target = rowTargetHeight[size()] ?? rowTargetHeight.medium;
    const rowHeight = (items: FlowItem[]) =>
      (flowWidth - (items.length - 1) * flowGap) / items.reduce((sum, item) => sum + item.ratio, 0);

    const rows: { items: FlowItem[], maxWidth?: number }[] = [];
    let row: FlowItem[] = [];
    for (const item of flowItems) {
      row.push(item);
      if (rowHeight(row) > target) continue;
      // the row is full - the last image may fit better into the next row
      const withoutLast = row.slice(0, -1);
      if (withoutLast.length && rowHeight(withoutLast) / target < target / rowHeight(row)) {
        rows.push({ items: withoutLast });
        row = [item];
        if (rowHeight(row) > target) continue;
      }
      rows.push({ items: row });
      row = [];
    }
    if (row.length) {
      const ratioSum = row.reduce((sum, item) => sum + item.ratio, 0);
      rows.push({ items: row, maxWidth: ratioSum * target + (row.length - 1) * flowGap });
    }
    return rows;
  });

  /** Column count per size for the "vertical" layout, reduced for few images and narrow widths. */
  const masonryColumnCount = { small: 4, medium: 3, large: 2, full: 2 };

  /** Columns of the "vertical" layout: each image is added to the currently shortest column. */
  const masonryColumns = $derived.by(() => {
    if (!flowWidth || layout() !== 'vertical') return null;
    let count = Math.min(masonryColumnCount[size()] ?? masonryColumnCount.medium, flowItems.length);
    if (flowWidth < 480) count = 1;
    else if (flowWidth < 760) count = Math.min(count, 2);
    count = Math.max(1, count);

    const columnWidth = (flowWidth - (count - 1) * flowGap) / count;
    const columns = Array.from({ length: count }, () => ({ items: [] as FlowItem[], height: 0 }));
    for (const item of flowItems) {
      const shortest = columns.reduce((a, b) => (b.height < a.height - 0.5 ? b : a));
      shortest.items.push(item);
      shortest.height += columnWidth / item.ratio + flowGap;
    }
    return columns;
  });

  /** Minimum tile width per size for the "grid" layout, in px. */
  const gridTileMinWidth = { small: 200, medium: 260, large: 320, full: 480 };
  const gridGap = 8;
  let gridWidth = $state(0);

  /**
   * Layout of the "grid" layout: the tile width is chosen so that as many tiles as
   * fit fill the full width. The images are then spread over the rows as evenly as
   * possible (e.g. 12 images with room for 7: 2x6 instead of 7+5) and the rows are
   * centered, so few images do not get stretched to huge tiles.
   */
  const gridLayout = $derived.by(() => {
    const count = images().length;
    if (!gridWidth || !count) return null;
    const minWidth = gridTileMinWidth[size()] ?? gridTileMinWidth.medium;
    const maxColumns = Math.max(1, Math.floor((gridWidth + gridGap) / (minWidth + gridGap)));
    const tileWidth = Math.min(gridWidth, (gridWidth - (maxColumns - 1) * gridGap) / maxColumns);
    const rows = Math.ceil(count / maxColumns);
    const columns = Math.ceil(count / rows);
    // +1px so rounding never pushes the last tile of a row into the next one
    const rowWidth = columns * tileWidth + (columns - 1) * gridGap + 1;
    return { tileWidth, rowWidth };
  });

  let intervalId: number;

  onMount(() => {
    if (layout() !== "gallery") return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        galleryNearViewport = true;
        observer.disconnect();
      }
    }, {rootMargin: '500px'});
    if (gallery) observer.observe(gallery);

    intervalId = setInterval(() => {
      showSlide(shownId + 1, false);
    }, 5000);

    return () => {
      clearInterval(intervalId);
      observer.disconnect();
    };
  });

  let shownId: number = $state(0);

  /**
   * Gallery slides outside the viewport are lazy loaded. Lazy images clipped by the track
   * only load when they slide in, so once the gallery is near the viewport the
   * neighbors of the shown slide are loaded eagerly.
   */
  let galleryNearViewport = $state(false);
  let gallery: HTMLDivElement | undefined = $state();
  function galleryLoading(index: number): 'lazy' | 'eager' {
    const count = images().length;
    const distance = Math.abs(index - shownId);
    return galleryNearViewport && Math.min(distance, count - distance) <= 1 ? 'eager' : 'lazy';
  }

  /** Shows slide `index` (wraps around). Manual navigation stops the autoplay. */
  function showSlide(index: number, cancelInterval = true, e?: Event) {
    e?.stopPropagation();
    if (cancelInterval) {
      clearInterval(intervalId);
    }
    const count = images().length;
    shownId = (index + count) % count;
  }

  function openLightBox(id: number) {
    if(layout() == "single" && section.Content.Link) {
      return;
    }
    lightBox.open(id);
  }
</script>

{#snippet caption(image: CmsImage)}
  {#if showCaptions && image.Description}
    <figcaption class="image-caption"><span>{image.Description}</span></figcaption>
  {/if}
{/snippet}

{#snippet flowImage(item: FlowItem)}
  <figure class="image-item" style={`--ratio: ${item.ratio};`}>
    <img
      role="none"
      onclick={() => openLightBox(item.index)}
      loading="lazy"
      src={getImageSrc(item.image, imageSize)}
      {...dimensions(item.image, imageSize)}
      alt={item.image.Description || item.image.Title}
      use:measureRatio={item.image.ID}
    />
    {@render caption(item.image)}
  </figure>
{/snippet}


{#if !images().length}
{:else if layout() === "gallery"}
  <div class="image-carousel" bind:this={gallery}>
    <div class="viewport">
      <div
        class="track"
        style={`transform: translateX(-${shownId * 100}%);`}
      >
        {#each images() as image, index}
          <figure class="image-item">
            <img
              role="none"
              alt={image.Description || image.Title}
              loading={galleryLoading(index)}
              src={getImageSrc(image, 'large')} onclick={() => openLightBox(index)}
              {...dimensions(image, 'large')}
            />
            {@render caption(image)}
          </figure>
        {/each}
      </div>
    </div>

    {#if images().length > 1}
      <button class="carousel-button previous" onclick={(e) => showSlide(shownId - 1, true, e)} aria-label="Vorheriges Bild">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
      </button>
      <button class="carousel-button next" onclick={(e) => showSlide(shownId + 1, true, e)} aria-label="Nächstes Bild">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
      </button>

      {#if images().length <= maxDots}
        <div class="carousel-dots">
          {#each images() as image, index}
            <button
              class="carousel-dot"
              class:active={index === shownId}
              onclick={(e) => showSlide(index, true, e)}
              aria-label={`Bild ${index + 1}`}
              aria-current={index === shownId}
            ></button>
          {/each}
        </div>
      {:else}
        <span class="carousel-counter">{shownId + 1} / {images().length}</span>
      {/if}
    {/if}
  </div>
{:else if layout() === "grid"}
  <div class={`image-grid count-${images().length} grid ${size()}`} bind:clientWidth={gridWidth}>
    <div
      class="grid-rows"
      style={gridLayout ? `--grid-tile-width: ${gridLayout.tileWidth}px; max-width: ${gridLayout.rowWidth}px;` : undefined}
    >
      {#each images() as image, index}
        <figure class="image-item">
          <img
            role="none"
            onclick={() => openLightBox(index)}
            loading="lazy"
            src={getImageSrc(image, imageSize)}
            {...dimensions(image, imageSize)}
            alt={image.Description || image.Title}
          />
          {@render caption(image)}
        </figure>
      {/each}
    </div>
  </div>
{:else if layout() === "horizontal" || layout() === "vertical"}
  <div
    class={`image-grid count-${images().length} ${layout()} ${size()}`}
    class:flow={justifiedRows || masonryColumns}
    bind:clientWidth={flowWidth}
  >
    {#if justifiedRows}
      {#each justifiedRows as row}
        <div class="justified-row" style={row.maxWidth ? `max-width: ${row.maxWidth}px;` : undefined}>
          {#each row.items as item (item.image.ID)}
            {@render flowImage(item)}
          {/each}
        </div>
      {/each}
    {:else if masonryColumns}
      {#each masonryColumns as column}
        <div class="masonry-column">
          {#each column.items as item (item.image.ID)}
            {@render flowImage(item)}
          {/each}
        </div>
      {/each}
    {:else}
      {#each images() as image, index}
        <figure class="image-item">
          <img
            role="none"
            onclick={() => openLightBox(index)}
            loading="lazy"
            src={getImageSrc(image, imageSize)}
            {...dimensions(image, imageSize)}
            alt={image.Description || image.Title}
            use:measureRatio={image.ID}
          />
          {@render caption(image)}
        </figure>
      {/each}
    {/if}
  </div>
{:else}
  <div class={`image-single count-${images().length} ${layout()} ${size()}`}>
    <figure class="image-item" class:sized={!!singleImageStyle(images()[0])} style={singleImageStyle(images()[0])}>
      {#if section.Content.Link}
        <a href={section.Content.Link} {...linkTargetAttributes(section.Content.Link)}>
          <img
            loading="lazy"
            src={getImageSrc(images()[0], imageSize)}
            {...dimensions(images()[0], imageSize)}
            alt={images()[0].Description || images()[0].Title}
          />
        </a>
      {:else}
        <img
          role="none"
          onclick={() => openLightBox(0)}
          loading="lazy"
          src={getImageSrc(images()[0], imageSize)}
          {...dimensions(images()[0], imageSize)}
          alt={images()[0].Description || images()[0].Title}
        />
      {/if}
      {@render caption(images()[0])}
    </figure>
  </div>
{/if}

{#if images().length}
  <LightBox images={images()} previewSize={layout() === 'gallery' ? 'large' : imageSize} bind:this={lightBox} />
{/if}
