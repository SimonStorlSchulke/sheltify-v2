<svelte:options
  customElement={{
    tag: "section-special-mft-tierliste-katzen",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSpecial } from 'sheltify-lib/article-types';
  import AnimalKindList from './AnimalKindList.svelte';

  let { section }: { section: SectionSpecial } = $props();

  const labels = { plural: 'Katzen', female: 'Kätzinnen', male: 'Kater', young: 'Kitten' };
</script>

<AnimalKindList {section} animalKind="Katze" {labels}/>
