<svelte:options
  customElement={{
    tag: "section-special-snhg-kastrationen",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSpecial } from "sheltify-lib/article-types";
  import { onMount } from 'svelte';
  import { getPropValue } from '../special-section-utils';

  let { section }: { section: SectionSpecial } = $props();

  const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  const toNumber = (value: unknown) => Number(value) || 0;
  const format = (value: number) => value.toLocaleString('de-DE');

  const year = $derived(toNumber(getPropValue<number>(section, 'Aktuelles Jahr')));
  const lastYear = $derived(toNumber(getPropValue<number>(section, 'Letztes Jahr')));
  const lastYearTotal = $derived(toNumber(getPropValue<number>(section, 'Kastrationen letztes Jahr')));

  const months = $derived(monthNames.map(name => ({ name, count: toNumber(getPropValue<number>(section, name)) })));
  const total = $derived(months.reduce((sum, month) => sum + month.count, 0));
  // Months after the last one with data have not happened yet and are shown as pending.
  const lastFilledIndex = $derived(months.findLastIndex(month => month.count > 0));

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

<div class="kastrationen">
  <div class="kastrationen-summary">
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
    {#each months as month, i}
      <li class:pending={i > lastFilledIndex}>
        <span class="month-name">{month.name}</span>
        <span class="month-count">{i > lastFilledIndex ? '–' : format(month.count)}</span>
      </li>
    {/each}
  </ul>
</div>
