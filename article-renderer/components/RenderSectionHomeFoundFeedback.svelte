<svelte:options
  customElement={{
    tag: "section-home-found-feedback",
    shadow: "none",
  }}
/>

<script lang="ts">
  import Image from './shared/Image.svelte';
  import LightBox from './shared/LightBox.svelte';
  import type { SectionHomeFoundFeedback } from "sheltify-lib/article-types";
  import type { CmsAnimal, CmsHomeFoundEntry, CmsImage } from "sheltify-lib/cms-types";
  import { isDateBetween } from "sheltify-lib/animal-util";
  import { resolveLinkTargets } from "sheltify-lib/link-targets";
  import { resolveAnimalLinks } from "../util";

  let { section, allAnimalsByArticle }: {
    section: SectionHomeFoundFeedback,
    allAnimalsByArticle?: Record<string, CmsAnimal[]>,
  } = $props();

  /** Newest first, limited to the entries received between From and To (if set). */
  const entries = $derived(
    (section.TempData ?? [])
      .filter(entry => !entry.CreatedAt || isDateBetween(entry.CreatedAt, section.Content.From, section.Content.To))
      .sort((a, b) => new Date(b.CreatedAt ?? 0).getTime() - new Date(a.CreatedAt ?? 0).getTime())
  );

  let expandedIds: Record<string, boolean> = $state({});
  let overflowingIds: Record<string, boolean> = $state({});
  let lightBoxes: Record<string, LightBox> = {};

  /**
   * Marks the card as overflowing when its text is longer than the collapsed card
   * (--feedback-collapsed-height, which the site themes may override in px).
   */
  function measureOverflow(node: HTMLElement, id: string) {
    const update = () => {
      const collapsedHeight = parseFloat(getComputedStyle(node).getPropertyValue('--feedback-collapsed-height')) || 300;
      overflowingIds[id] = node.scrollHeight > collapsedHeight + 1;
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    update();
    return { destroy: () => observer.disconnect() };
  }

  function toggle(entry: CmsHomeFoundEntry) {
    if (!overflowingIds[entry.ID]) return;
    expandedIds[entry.ID] = !expandedIds[entry.ID];
  }

  function openImage(entry: CmsHomeFoundEntry, index: number) {
    lightBoxes[entry.ID]?.open(index);
  }

  /** Width / height, undefined if the size of the image is unknown. */
  function aspectRatio(image: CmsImage): number | undefined {
    return image.Width && image.Height ? image.Width / image.Height : undefined;
  }
</script>

<div class="feedback-list">
  {#each entries as entry (entry.ID)}
    {@const images = entry.Content.MediaFiles ?? []}
    {@const expanded = !!expandedIds[entry.ID]}
    {@const overflowing = !!overflowingIds[entry.ID]}
    <article
      class="feedback-card"
      class:has-image={images.length > 0}
      class:expanded
      class:overflowing
    >
      {#if images.length > 0}
        <button
          class="feedback-image"
          style:--image-ratio={aspectRatio(images[0])}
          onclick={() => openImage(entry, 0)}
          aria-label={`Bilder von ${entry.AnimalName} ansehen`}
        >
          <Image img={images[0]} size="medium"/>
          {#if images.length > 1}
            <span class="image-count">+{images.length - 1}</span>
          {/if}
        </button>
        {#if images.length > 1}
          <div class="feedback-more-images">
            {#each images.slice(1) as image, i (image.ID)}
              <button onclick={() => openImage(entry, i + 1)} aria-label={`Bild ${i + 2} von ${entry.AnimalName} ansehen`}>
                <Image img={image} size={images.length === 2 ? 'medium' : 'small'}/>
              </button>
            {/each}
          </div>
        {/if}
        <LightBox images={images} previewSize="medium" bind:this={lightBoxes[entry.ID]}/>
      {/if}

      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="feedback-text" use:measureOverflow={entry.ID} onclick={() => toggle(entry)}>
        <h2>{entry.AnimalName}</h2>
        {@html resolveLinkTargets(resolveAnimalLinks(entry.Content.Html, allAnimalsByArticle))}
      </div>

      {#if overflowing}
        <button class="feedback-toggle" onclick={() => toggle(entry)} aria-expanded={expanded}>
          <span>{expanded ? 'Weniger anzeigen' : 'Weiterlesen'}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>
        </button>
      {/if}
    </article>
  {/each}
</div>
