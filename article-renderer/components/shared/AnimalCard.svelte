<script lang="ts">
  import Image from "./Image.svelte";
  import type { CmsAnimal } from "sheltify-lib/cms-types";
  import { animalBubbles } from "sheltify-lib/animal-util";
  import AnimalBubbles from "./AnimalBubbles.svelte";

  let { animal, bubbleStati }: { animal: CmsAnimal, bubbleStati?: string[] } = $props();

  const bubbles = $derived(animalBubbles(animal, bubbleStati));
</script>

<div class="themable animal-card sui fade-in" class:has-subtitle={!!animal.SubTitle} id={"animal-card-" + animal.ID}>
  <div class="portrait-frame">
    <Image cssClass="portrait" img={animal.Portrait} size={"medium"} />
  </div>

  <div class="sui flex-x center ai-center name-row">
    <span class="sui text-center p-1 px-2">{animal.Name}</span>
    {#if animal.Gender}
      <span class="gender-icon">{animal.Gender === "male" ? "♂" : "♀"}</span>
    {/if}
  </div>
  {#if animal.SubTitle}
    <div class="subtitle">{animal.SubTitle}</div>
  {/if}

  <AnimalBubbles bubbles={bubbles}/>
</div>
