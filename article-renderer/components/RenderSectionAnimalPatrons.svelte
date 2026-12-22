<svelte:options
  customElement={{
    tag: 'section-animal-patrons',
    shadow: 'none',
  }}
/>

<script lang="ts">
  import type { CmsAnimal } from 'sheltify-lib/cms-types';
  import type { SectionAnimalPatrons } from 'sheltify-lib/article-types';
  import { getAnimalLink } from '../util';
  import Image from './shared/Image.svelte';

  let { section, allAnimalsByArticle }: { section: SectionAnimalPatrons, allAnimalsByArticle?: Record<string, CmsAnimal[]> } = $props();
</script>

<div class="patrons-grid">
  {#each section.TempAnimals ?? [] as animal (animal.ID)}
    <a class="patron-card" href={getAnimalLink(animal, allAnimalsByArticle)}>
      <div class="patron-portrait">
        {#if animal.Portrait}
          <Image img={animal.Portrait} size="medium"/>
        {/if}
      </div>
      <div class="patron-text">
        <b class="patron-animal">{animal.Name}</b>
        <span class="patron-thanks">Danke an <b class="patron-name">{animal.Patrons}</b></span>
      </div>
    </a>
  {/each}
</div>
