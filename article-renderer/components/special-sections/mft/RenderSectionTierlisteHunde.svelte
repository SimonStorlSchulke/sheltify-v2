<svelte:options
  customElement={{
    tag: "section-special-mft-tierliste-hunde",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSpecial } from 'sheltify-lib/article-types';
  import AnimalKindList from './AnimalKindList.svelte';

  let { section }: { section: SectionSpecial } = $props();

  const labels = { plural: 'Hunde', female: 'Hündinnen', male: 'Rüden', young: 'Welpen' };
</script>

<AnimalKindList {section} animalKind="Hund" {labels}/>
