<svelte:options
  customElement={{
    tag: "section-hero",
    shadow: "none",
  }}
/>

<script lang="ts">
  import Image from './shared/Image.svelte';
  import type { HeroSlide, SectionHero } from "sheltify-lib/article-types";
  import { linkTargetAttributes } from "sheltify-lib/link-targets";

  /** isTopHero: the hero is the first section of the page */
  let {section, isTopHero = false}: { section: SectionHero, isTopHero?: boolean } = $props();

  const TRANSITION_MS = 1000;

  const imageCount = $derived(section.Content.MediaFiles.length);
  const durationMs = $derived((section.Content.DurationSeconds || 5) * 1000);

  const slides = $derived(
    section.Content.MediaFiles.map((image): HeroSlide | undefined => {
      const slide = section.Content.Slides?.[image.ID];
      const title = slide?.Title ?? section.Content.Text;
      if (!title && !slide?.Subtitle && !slide?.Text && !slide?.CtoText && !slide?.SecondaryCtoText) return undefined;
      return {Subtitle: '', Text: '', CtoText: '', CtoLink: '', ...slide, Title: title};
    }),
  );
  const hasSlides = $derived(slides.some(slide => slide));
  const hasSlideContent = $derived(slides.some(slide => slide && (slide.Title || slide.Subtitle || slide.Text || slide.CtoText || slide.SecondaryCtoText)));

  let currentSlide = $state(0);
  /** Autoplay stops for good after a manual slide change and can be toggled with the pause button. */
  let playing = $state(true);
  let scroller: HTMLDivElement;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  function setPosition(position: number, animate: boolean) {
    scroller.style.transition = animate ? `transform ${TRANSITION_MS}ms ease-in-out` : "none";
    scroller.style.transform = `translateX(${-position * 100}%)`;
  }

  /** Position `imageCount` is the copy of the first image, so the carousel always moves forward. */
  function goTo(position: number, manual = false) {
    if (!scroller) return;
    if (manual) playing = false;
    clearTimeout(nextTimer);
    clearTimeout(resetTimer);
    setPosition(position, true);
    currentSlide = position % imageCount;
    if (position === imageCount) {
      resetTimer = setTimeout(() => scroller && setPosition(0, false), TRANSITION_MS);
    }
    if (playing) {
      nextTimer = setTimeout(() => goTo(currentSlide + 1), durationMs);
    }
  }

  function togglePlaying() {
    clearTimeout(nextTimer);
    playing = !playing;
    if (playing) {
      nextTimer = setTimeout(() => goTo(currentSlide + 1), durationMs);
    }
  }

  $effect(() => {
    if (imageCount < 2) return;
    nextTimer = setTimeout(() => goTo(1), durationMs);
    return () => {
      clearTimeout(nextTimer);
      clearTimeout(resetTimer);
    };
  });
</script>

{#snippet ctoArrow()}
  <svg class="hero-cto-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13M9 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
{/snippet}

{#snippet slideContent(slide: HeroSlide)}
  {#if slide.Title}
    <h1>{slide.Title}</h1>
  {/if}
  {#if slide.Subtitle}
    <h2 class="hero-subtitle">{slide.Subtitle}</h2>
  {/if}
  {#if slide.Text}
    <p class="hero-text">{slide.Text}</p>
  {/if}
  {#if slide.CtoText || slide.SecondaryCtoText}
    <div class="hero-ctos">
      {#if slide.CtoText}
        <a class="article-button primary hero-cto" href={slide.CtoLink || undefined} {...linkTargetAttributes(slide.CtoLink)}>
          {slide.CtoText}{@render ctoArrow()}
        </a>
      {/if}
      {#if slide.SecondaryCtoText}
        <a class="article-button secondary hero-cto" href={slide.SecondaryCtoLink || undefined} {...linkTargetAttributes(slide.SecondaryCtoLink)}>
          {slide.SecondaryCtoText}{@render ctoArrow()}
        </a>
      {/if}
    </div>
  {/if}
{/snippet}

<div class={"hero-container sui grow-1" + (isTopHero ? " top-hero" : "") + (section.Content.ShowFullImage ? " full-image" : "") + (hasSlideContent ? " has-slide-content" : "")}>
  <div class="hero-scroller" bind:this={scroller}>
    {#each section.Content.MediaFiles as image, index}
      <Image
        img={image}
        size="xlarge"
        cssClass="hero-img"
        contain={true}
        loading="eager"
        fetchpriority={index === 0 ? 'high' : undefined}
        cssStyle={`transform: translateX(${index * 100}%)`}
      />
    {/each}

    <Image
      img={section.Content.MediaFiles[0]}
      size="xlarge"
      cssClass="hero-img"
      contain={true}
      loading="eager"
      cssStyle={`transform: translateX(${section.Content.MediaFiles.length * 100}%)`}
    />
  </div>
  {#if hasSlides || imageCount > 1}
    <div class="hero-content">
      <div class="hero-content-inner">
        {#if hasSlides}
          <div class="hero-slides">
            {#each slides as slide, index}
              {#if slide}
                <div class="hero-slide" class:active={index === currentSlide} inert={index !== currentSlide}>
                  {@render slideContent(slide)}
                </div>
              {/if}
            {/each}
          </div>
        {/if}
        {#if imageCount > 1}
          <div class="hero-indicators" class:paused={!playing} style={`--hero-duration: ${durationMs}ms`}>
            {#each section.Content.MediaFiles as image, index}
              <button
                type="button"
                class="hero-indicator"
                class:active={index === currentSlide}
                aria-label={`Bild ${index + 1} anzeigen`}
                aria-current={index === currentSlide}
                onclick={() => goTo(index, true)}
              ><span></span></button>
            {/each}
            <button
              type="button"
              class="hero-play-toggle"
              aria-label={playing ? 'Automatisches Weiterblättern stoppen' : 'Automatisches Weiterblättern starten'}
              onclick={togglePlaying}
            >
              {#if playing}
                <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>
              {:else}
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z"/></svg>
              {/if}
            </button>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>
