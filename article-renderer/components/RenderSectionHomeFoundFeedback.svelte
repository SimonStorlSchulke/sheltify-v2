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
  import type { CmsAnimal, CmsHomeFoundEntry } from "sheltify-lib/cms-types";
  import { resolveAnimalLinks } from "../util";

  let { section, allAnimalsByArticle }: {
    section: SectionHomeFoundFeedback,
    allAnimalsByArticle?: Record<string, CmsAnimal[]>,
  } = $props();

  /** Keep in sync with the collapsed max-height in RenderSectionHomeFoundFeedback.scss. */
  const collapsedHeight = 300;

  /** Newest first, limited to the entries received between From and To (if set). */
  const entries = $derived.by(() => {
    const from = section.Content.From ? new Date(section.Content.From) : null;
    const to = section.Content.To ? new Date(section.Content.To) : null;
    return (section.TempData ?? [])
      .filter(entry => {
        if (!entry.CreatedAt) return true;
        const createdAt = new Date(entry.CreatedAt);
        return (!from || createdAt >= from) && (!to || createdAt <= to);
      })
      .sort((a, b) => new Date(b.CreatedAt ?? 0).getTime() - new Date(a.CreatedAt ?? 0).getTime());
  });

  let expandedIds: Record<string, boolean> = $state({});
  let overflowingIds: Record<string, boolean> = $state({});
  let lightBoxes: Record<string, LightBox> = {};

  /** Marks the card as overflowing when its text is longer than the collapsed card. */
  function measureOverflow(node: HTMLElement, id: string) {
    const update = () => overflowingIds[id] = node.scrollHeight > collapsedHeight + 1;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    update();
    return { destroy: () => observer.disconnect() };
  }

  function toggle(entry: CmsHomeFoundEntry) {
    if (!overflowingIds[entry.ID]) return;
    expandedIds[entry.ID] = !expandedIds[entry.ID];
  }

  function openImages(entry: CmsHomeFoundEntry, e: Event) {
    e.stopPropagation();
    lightBoxes[entry.ID]?.open(0);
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
        <button class="feedback-image" onclick={(e) => openImages(entry, e)} aria-label={`Bilder von ${entry.AnimalName} ansehen`}>
          <Image img={images[0]} size="medium"/>
          {#if images.length > 1}
            <span class="image-count">+{images.length - 1}</span>
          {/if}
        </button>
        <LightBox images={images} previewSize="medium" bind:this={lightBoxes[entry.ID]}/>
      {/if}

      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="feedback-text" use:measureOverflow={entry.ID} onclick={() => toggle(entry)}>
        <h3>{entry.AnimalName}</h3>
        {@html resolveAnimalLinks(entry.Content.Html, allAnimalsByArticle)}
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
