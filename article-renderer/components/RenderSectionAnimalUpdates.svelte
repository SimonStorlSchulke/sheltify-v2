<svelte:options
  customElement={{
    tag: 'section-animal-updates',
    shadow: 'none',
  }}
/>

<script lang="ts">
  import type { CmsAnimal } from 'sheltify-lib/cms-types';
  import type { SectionAnimalUpdates } from 'sheltify-lib/article-types';
  import { getMultiAnimalTitle } from 'sheltify-lib/dist/animal-util';
  import Image from './shared/Image.svelte';
  import { getAnimalLink } from '../util';
  let { section, allAnimalsByArticle }: { section: SectionAnimalUpdates; allAnimalsByArticle?: Record<string, CmsAnimal[]> } = $props();

  /** Cards with more portraits span several grid columns, so every portrait stays recognizable. */
  const PORTRAITS_PER_COLUMN = 3;
  /** Wider cards take the full row, the grid always has at least this many columns on desktop. */
  const MAX_SPAN = 2;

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
    {@const portraits = animals.filter(animal => animal.Portrait)}
    {@const span = Math.max(1, Math.ceil(portraits.length / PORTRAITS_PER_COLUMN))}
    <a
      href={getAnimalLink(animals[0], allAnimalsByArticle)}
      class="update-entry"
      class:wide={span > 1}
      class:full-row={span > MAX_SPAN}
      style={`--span: ${span}`}
    >
      <div class="update-portraits">
        {#each portraits as animal (animal.ID)}
          <div class="update-portrait">
            <Image img={animal.Portrait} size={portraits.length > 1 ? 'small' : 'medium'}/>
          </div>
        {:else}
          <div class="update-portrait"></div>
        {/each}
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
