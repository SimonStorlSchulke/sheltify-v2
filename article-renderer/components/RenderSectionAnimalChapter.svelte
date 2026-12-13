<svelte:options
  customElement={{
    tag: "section-animal-chapter",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionAnimalChapter } from "sheltify-lib/article-types";
  import { animalChapterAnchor } from "sheltify-lib/animal-util";
  let { section }: { section: SectionAnimalChapter } = $props();
  const name = $derived(section.TempAnimalName);
  const anchor = $derived(name ? animalChapterAnchor(name) : '');
</script>

{#if name}
  <h3 id={anchor} class="title">
    {name}
  </h3>
{/if}
