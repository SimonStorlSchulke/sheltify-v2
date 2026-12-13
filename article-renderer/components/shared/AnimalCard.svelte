<script lang="ts">
  import Image from "./Image.svelte";
  import type { CmsAnimal } from "sheltify-lib/cms-types";
  import { hasStatus, isLookingForPatrons } from "sheltify-lib/animal-util";

  let { animal, bubbles = [] }: { animal: CmsAnimal, bubbles?: {text: string, color: string}[] } = $props();

  function getBubbles() {
    const labels: {text: string, color: string}[] = [];

    if(animal.HomeFoundStatus === 'reserved') labels.push({text: 'Reserviert', color: '#6b7280'});
    if(hasStatus(animal, 'Dringend')) labels.push({text: 'Dringend', color: '#d7262f'});
    if(isLookingForPatrons(animal)) labels.push({text: 'Paten gesucht!', color: 'var(--c-cto)'});
    if(animal.Where) labels.push({text: animal.Where, color: 'var(--c-primary)'});
    if(hasStatus(animal, 'Vermittlungshilfe')) labels.push({text: 'Vermittlungshilfe', color: 'var(--c-primary)'});

    return labels;
  }

</script>

<div class="themable animal-card sui fade-in" class:has-subtitle={!!animal.SubTitle} id={"animal-card-" + animal.ID}>
  <div class="portrait-frame">
    <Image cssClass="portrait" img={animal.Portrait} size={"medium"} />
  </div>

  <div class="sui flex-x center ai-center name-row">
    <span class="sui text-center p-1 px-2">{animal.Name}</span>
    <span class="gender-icon">{animal.Gender == "male" ? "♂" : "♀"}</span>
  </div>
  {#if animal.SubTitle}
    <div class="subtitle">{animal.SubTitle}</div>
  {/if}

  <div class="bubbles">
    {#each getBubbles() as bubble}
      <span style:background-color={bubble.color} class="emergency">{bubble.text}</span>
    {/each}

  </div>
</div>
