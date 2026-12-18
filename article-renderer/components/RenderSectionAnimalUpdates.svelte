<svelte:options
  customElement={{
    tag: 'section-animal-updates',
    shadow: 'none',
  }}
/>

<script lang="ts">
  import type { CmsAnimal } from 'sheltify-lib/cms-types';
  import type { SectionAnimalUpdates } from 'sheltify-lib/article-types';
  import { getMultiAnimalTitle, multiAnimalBubbles } from 'sheltify-lib/animal-util';
  import AnimalBubbles from './shared/AnimalBubbles.svelte';
  import Image from './shared/Image.svelte';
  import { getAnimalLink } from '../util';
  let { section, allAnimalsByArticle }: { section: SectionAnimalUpdates; allAnimalsByArticle?: Record<string, CmsAnimal[]> } = $props();

  /** Cards with more images span several grid columns, so every image stays recognizable. */
  const IMAGES_PER_COLUMN = 2;
  /** Wider cards take the full row, the grid always has at least this many columns on desktop. */
  const MAX_SPAN = 3;

  function updatedAt(animals: CmsAnimal[]): number {
    const time = animals[0].Article?.ContentUpdateAt;
    return time?.Valid && time.Time ? new Date(time.Time).getTime() : 0;
  }

  /** Most recently updated first. */
  const entries = $derived(
    Object.values(section.TempAnimalsByArticle ?? {})
      .filter(animals => animals.length > 0)
      .sort((a, b) => updatedAt(b) - updatedAt(a))
  );
</script>

<div class="animal-updates-grid" class:large={section.Content?.layout === 'large'}>
  {#each entries as animals (animals[0].ArticleID ?? animals[0].ID)}
    {@const images = animals.map(animal => animal.UpdateImage ?? animal.Portrait).filter(image => !!image)}
    {@const span = Math.max(1, Math.ceil(images.length / IMAGES_PER_COLUMN))}
    <a
      href={getAnimalLink(animals[0], allAnimalsByArticle)}
      class="update-entry"
      class:wide={span > 1}
      class:full-row={span > MAX_SPAN}
      style={`--span: ${span}`}
    >
      <div class="update-portraits">
        {#each images as image, i (i)}
          <div class="update-portrait">
            <Image img={image} size={images.length > 1 ? 'small' : 'medium'}/>
          </div>
        {:else}
          <div class="update-portrait"></div>
        {/each}
        <AnimalBubbles bubbles={multiAnimalBubbles(animals, section.Content?.BubbleStati ?? [])}/>
      </div>
      <div class="update-text">
        <b class="update-title">{getMultiAnimalTitle(animals)}</b>
        {#if animals[0].Article?.ContentUpdateNote}
          <span class="update-note">{animals[0].Article.ContentUpdateNote}</span>
        {/if}
      </div>
    </a>
  {:else}
    <p class="update-empty">Keine aktuellen Updates.</p>
  {/each}
</div>
