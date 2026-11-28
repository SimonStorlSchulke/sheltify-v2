<svelte:options
  customElement={{
    tag: "section-home-found",
    shadow: "none",
  }}
/>

<script lang="ts">
  import Image from './shared/Image.svelte';
  import LightBox from './shared/LightBox.svelte';
  import type { SectionHomeFound } from "sheltify-lib/article-types";
  import type { CmsImage } from "sheltify-lib/cms-types";
  let { section }: { section: SectionHomeFound } = $props();

  /** Most recently adopted first. */
  const animals = $derived(
    [...(section.TempData ?? [])].sort((a, b) =>
      new Date(b.HomeFoundAt?.Time ?? 0).getTime() - new Date(a.HomeFoundAt?.Time ?? 0).getTime())
  );

  const portraits = $derived(animals.map(animal => animal.Portrait).filter((portrait): portrait is CmsImage => !!portrait));

  let lightBox: LightBox;

  function openPortrait(portrait: CmsImage) {
    lightBox.open(portraits.indexOf(portrait));
  }
</script>

<div class="home-found-grid">
  {#each animals as animal (animal.ID)}
    <div class="home-found-card">
      {#if animal.Portrait}
        <button class="home-found-image" onclick={() => openPortrait(animal.Portrait!)} aria-label={`Bild von ${animal.Name} vergrößern`}>
          <Image img={animal.Portrait} size="small"/>
        </button>
      {:else}
        <div class="home-found-image"></div>
      {/if}
      <p class="home-found-text">{animal.HomeFoundText || animal.Name}</p>
    </div>
  {/each}
</div>

<LightBox images={portraits} previewSize="small" bind:this={lightBox}/>
