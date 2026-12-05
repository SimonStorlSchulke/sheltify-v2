<svelte:options
  customElement={{
    tag: "section-images",
    shadow: "none",
  }}
/>

<script lang="ts">
  import LightBox from './shared/LightBox.svelte';
  import type { SectionImages } from 'sheltify-lib/article-types';
  import type { CmsImagesSize } from 'sheltify-lib/cms-types';
  import { getImageSrc } from '../util';
  import { onMount } from "svelte";

  /** With more images the dots get too long - a counter is shown instead. */
  const maxDots = 12;

  let {section}: { section: SectionImages } = $props();

  let lightBox: LightBox;

  const images = $derived(() => section.Content.MediaFiles);
  const size = $derived(() => section.Content.Size);
  const layout = $derived(() => section.Content.Layout);
  const imageSize = $derived<CmsImagesSize>(size() === 'full' ? 'xlarge' : size());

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


{#if layout() === "gallery"}
  <div class="image-carousel" bind:this={gallery}>
    <div class="viewport">
      <div
        class="track"
        style={`transform: translateX(-${shownId * 100}%);`}
      >
        {#each images() as image, index}
          <img
            role="none"
            alt={image.Description || image.Title}
            loading={galleryLoading(index)}
            src={getImageSrc(image, 'large')} onclick={() => openLightBox(index)}
          />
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
        <img
          role="none"
          onclick={() => openLightBox(index)}
          loading="lazy"
          src={getImageSrc(image, imageSize)}
          alt={image.Description || image.Title}
        />
      {/each}
    </div>
  </div>
{:else if layout() === "horizontal" || layout() === "vertical"}
  <div class={`image-grid count-${images().length} ${layout()} ${size()}`}>
    {#each images() as image, index}
      <img
        role="none"
        onclick={() => openLightBox(index)}
        loading="lazy"
        src={getImageSrc(image, imageSize)}
        alt={image.Description || image.Title}
      />
    {/each}
  </div>
{:else}
  <div class={`image-single count-${images().length} ${layout()} ${size()}`}>
    {#if section.Content.Link}
      <a href={section.Content.Link} rel="noopener noreferrer">
        <img
          loading="lazy"
          src={getImageSrc(images()[0], imageSize)}
          alt={images()[0].Description || images()[0].Title}
        />
      </a>
    {:else}
      <img
        role="none"
        onclick={() => openLightBox(0)}
        loading="lazy"
        src={getImageSrc(images()[0], imageSize)}
        alt={images()[0].Description || images()[0].Title}
      />
    {/if}
  </div>
{/if}

<LightBox images={images()} previewSize={layout() === 'gallery' ? 'large' : imageSize} bind:this={lightBox} />
