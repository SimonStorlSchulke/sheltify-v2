<svelte:options
  customElement={{
    tag: "section-special-snhg-kastrationen",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSpecial } from "sheltify-lib/article-types";
  import { onMount } from 'svelte';
  import backgroundImageImport from './kastrationen-background.webp';

  let { section }: { section: SectionSpecial } = $props();

  const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  const format = (value: number) => value.toLocaleString('de-DE');

  // Astro imports images as metadata objects, the esbuild bundle of the admin as data URLs.
  const backgroundImage = typeof backgroundImageImport === 'string' ? backgroundImageImport : backgroundImageImport.src;

  // Property names are compared trimmed, the definitions may contain trailing spaces.
  function numberValue(propName: string): number {
    const index = section.Content.Properties.findIndex(prop => prop[0]?.trim() === propName);
    return Number(section.Content.PropertyValues[index]) || 0;
  }

  const year = $derived(numberValue('Aktuelles Jahr'));
  const lastYear = $derived(numberValue('Letztes Jahr'));
  const lastYearTotal = $derived(numberValue('Kastrationen letztes Jahr'));

  const months = $derived(monthNames.map(name => {
    const dogs = numberValue(`${name} Hunde`);
    const cats = numberValue(`${name} Katzen`);
    return { name, dogs, cats, count: dogs + cats };
  }));
  const total = $derived(months.reduce((sum, month) => sum + month.count, 0));
  const filledMonths = $derived(months.filter(month => month.count > 0));

  const countUpDuration = 2000;
  let totalElement: HTMLElement;
  let countedValue = $state<number | null>(null);
  const shownTotal = $derived(countedValue ?? total);

  onMount(() => {
    countedValue = 0;
    let frame = 0;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();

      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min((now - start) / countUpDuration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        countedValue = progress < 1 ? Math.round(total * eased) : null;
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, { threshold: 0.5 });
    observer.observe(totalElement);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="kastrationen-container">
  <div class="kastrationen">
    <div class="kastrationen-summary" style:--kastrationen-background="url({backgroundImage})">
      <h3 class="kastrationen-title">Kastrationen {year || ''}</h3>
      <div class="kastrationen-total" bind:this={totalElement}>{format(shownTotal)}</div>
      {#if lastYear && lastYearTotal}
        <div class="kastrationen-last-year">
          <span>{lastYear}</span>
          <b>{format(lastYearTotal)}</b>
        </div>
      {/if}
    </div>

    <ul class="kastrationen-months">
      {#each filledMonths as month}
        <li>
          <span class="month-name">{month.name}</span>
          <b class="month-count">{format(month.dogs)}</b>
          <span>{month.dogs === 1 ? 'Hund' : 'Hunde'}</span>
          <b class="month-count">{format(month.cats)}</b>
          <span>{month.cats === 1 ? 'Katze' : 'Katzen'}</span>
        </li>
      {/each}
    </ul>
  </div>
</div>
