<svelte:options
  customElement={{
    tag: "section-tile-link",
    shadow: "none",
  }}
/>

<script lang="ts">
  import Image from './shared/Image.svelte';
  import type { SectionTileLink } from "sheltify-lib/article-types";
  let {section}: { section: SectionTileLink } = $props();
</script>

<a class="themable animal-card tile-link sui fade-in" class:large={section.Content.Large} href={section.Content.Link || undefined}>
  <div class="portrait-frame">
    <Image cssClass="portrait" img={section.Content.Image} size={"medium"} />
  </div>

  <div class="sui flex-x center ai-center name-row">
    <span class="sui text-center">{section.Content.Text}</span>
  </div>
</a>
