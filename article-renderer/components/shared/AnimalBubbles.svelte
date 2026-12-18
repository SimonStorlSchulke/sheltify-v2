<script lang="ts">
  import type { AnimalBubble } from "sheltify-lib/animal-util";

  let { bubbles }: { bubbles: AnimalBubble[] } = $props();
</script>

{#if bubbles.length}
  <div class="bubbles">
    {#each bubbles as bubble}
      <span data-status={bubble.status}>{bubble.text}</span>
    {/each}
  </div>
{/if}
