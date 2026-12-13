<script lang="ts">
  import Image from 'article-renderer/components/shared/Image.svelte';
  import LightBox from 'article-renderer/components/shared/LightBox.svelte';
  import SvgIcon from 'article-renderer/components/shared/SvgIcon.svelte';
  import { getImageSrc } from '@shared/cms/cms-image.ts';
  import type { CmsAnimal } from 'sheltify-lib/cms-types.ts';
  import { hasStatus, isLookingForPatrons } from 'sheltify-lib/animal-util.ts';
  import { onMount } from 'svelte';

  let {animal, compact = false}: { animal: CmsAnimal, compact?: boolean } = $props();

  let lightBox: LightBox;
  let cvElement: HTMLElement;
  let nameHeading: HTMLElement | undefined = $state();

  onMount(() => {
    if (compact) {
      nameHeading = findNextHeadingStartingWithName();
    }
  });

  function findNextHeadingStartingWithName(): HTMLElement | undefined {
    const name = animal.Name.trim().toLocaleLowerCase('de');
    if (!name) return undefined;
    const headings = document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6');
    return Array.from(headings).find(heading => {
      if (heading.closest('.cv')) return false;
      if (!(cvElement.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
      const text = (heading.textContent ?? '').trim().toLocaleLowerCase('de');
      return text.startsWith(name) && !/^[\p{L}\p{N}]/u.test(text.slice(name.length));
    });
  }

  function scrollToNameHeading() {
    if (!nameHeading) return;
    const top = nameHeading.getBoundingClientRect().top + window.scrollY - 120;
    window.scrollTo({top, behavior: 'smooth'});
  }

  function getAgeString(animal: CmsAnimal): string {
    if (!animal.Birthday?.Valid) return 'Unbekannt';
    const birthDate = new Date(animal.Birthday.Time!);
    const today = new Date();
    let months: number = monthDiff(birthDate, today);

    if (months < 12) {
      return `ca. ${months} Monate`;
    }

    const yearsRounded = Math.round((months / 12) * 2) / 2;
    const yearsString = yearsRounded.toString().replace('.5', ' ½');
    return yearsString == '1'
      ? `ca. ${yearsString} Jahr`
      : `ca. ${yearsString} Jahre`;
  }

  function monthDiff(d1: Date, d2: Date): number {
    let months;
    months = (d2.getFullYear() - d1.getFullYear()) * 12;
    months -= d1.getMonth();
    months += d2.getMonth();
    return months <= 0 ? 0 : months;
  }

  const genderLabels: Record<string, string> = {male: 'männlich', female: 'weiblich'};

  let chips = $derived([
    animal.Birthday?.Valid ? getAgeString(animal) : '',
    animal.Race,
    animal.ShoulderHeightCm ? `ca. ${animal.ShoulderHeightCm} cm` : '',
    animal.WeightKg ? `ca. ${animal.WeightKg} kg` : '',
    animal.Castrated?.Valid ? (animal.Castrated.Bool ? 'kastriert' : 'nicht kastriert') : '',
  ].filter(Boolean));

  let urgent = $derived(hasStatus(animal, 'Dringend'));

  let details = $derived([
    {label: 'Gesundheit', value: animal.Health},
    {label: 'Verträglichkeit', value: animal.Compatibility},
    {label: 'Geeignet für', value: animal.SuitableFor},
  ].filter(d => d.value));
</script>

<article class="themable cv" class:compact id="tier-{animal.ID}" bind:this={cvElement}>
  {#if animal.Portrait}
    <img onclick={() =>  lightBox.open(0)} class="cv-img" loading="lazy" alt={animal.Name} src={getImageSrc(animal.Portrait, 'medium')}>
  {/if}
  <div class="cv-body">
    <div class="cv-content">
      <svelte:element this={compact ? 'h2' : 'h1'} class="cv-name">
        <span>{animal.Name}</span>
        {#if animal.Gender}
          <span class="cv-gender" role="img" aria-label={genderLabels[animal.Gender]} title={genderLabels[animal.Gender]}>
            <SvgIcon type={animal.Gender} inline={true}/>
          </span>
        {/if}
      </svelte:element>
      {#if animal.SubTitle}
        <p class="cv-subtitle">{animal.SubTitle}</p>
      {/if}

      {#if chips.length || animal.Where || urgent}
        <ul class="cv-chips">
          {#if urgent}
            <li class="cv-urgent">Dringend</li>
          {/if}
          {#if animal.Where}
            <li class="cv-where">{animal.Where}</li>
          {/if}
          {#each chips as chip}
            <li>{chip}</li>
          {/each}
        </ul>
      {/if}

      {#if animal.Patrons}
        <p class="cv-patrons" title="{animal.Name} hat eine Patenschaft gefunden! Dankeschön {animal.Patrons}!">
          <span aria-hidden="true">♥</span> Pate gefunden - Danke {animal.Patrons}!
        </p>
      {/if}

      {#if animal.Description}
        <div class="cv-description">{animal.Description}</div>
      {/if}

      {#if details.length}
        <dl class="cv-details">
          {#each details as detail}
            <div>
              <dt>{detail.label}</dt>
              <dd>{detail.value}</dd>
            </div>
          {/each}
        </dl>
      {/if}

      <div class="cv-actions">
        {#if !animal.NoAdoption}
          <a href="/Vermittlung/Bewerbung"><button class="primary">Jetzt bewerben</button></a>
        {/if}
        {#if nameHeading}
          <button class="secondary" onclick={scrollToNameHeading}>Mehr über {animal.Name}</button>
        {/if}
        {#if isLookingForPatrons(animal)}
          <a href="/Helfen%20und%20Spenden/Patenschaftsantrag"><button class="primary">Pate werden</button></a>
        {/if}
      </div>
    </div>
  </div>
</article>

{#if animal.Portrait}
  <LightBox images={[animal.Portrait]} previewSize={'medium'} bind:this={lightBox} />
{/if}


<style>
  .cv {
    scroll-margin-top: 120px;
  }

  .cv-body {
    display: grid;
    grid-template-columns: minmax(260px, 380px) 1fr;
    gap: 2rem;
    align-items: start;
    height: 100%;
  }

  .cv-body:not(:has(.cv-img)) {
    grid-template-columns: 1fr;
  }

  .compact {
    height: 100%;
  }

  .compact .cv-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
    gap: 1.25rem;
  }

  .cv-content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-self: stretch;
    min-width: 0;
  }

  .cv-name {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
  }

  .cv-subtitle {
    margin: -0.6rem 0 0;
    font-size: 1.15em;
    font-weight: 600;
  }

  .cv-gender {
    display: inline-flex;
  }

  .cv-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .cv-chips li {
    padding: 0.15rem 0.7rem;
    border-radius: 999px;
    background: var(--c-accent, #eee);
    font-size: 0.9em;
  }

  .cv-chips .cv-where {
    background: var(--c-primary, #f90);
    color: #fff;
  }

  .cv-chips .cv-urgent {
    background: #d7262f;
    color: #fff;
  }

  .cv-patrons {
    align-self: flex-start;
    margin: 0;
    padding: 0.3rem 0.8rem;
    border-radius: 999px;
    background: var(--c-primary-h, #fde5c4);
    font-size: 0.9em;
  }

  .cv-description,
  .cv-details {
    line-height: 1.6;
  }

  .cv-description {
    white-space: pre-line;
    max-width: 70ch;
  }

  .cv-details {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0;
  }

  .cv-details dt {
    display: inline;
    font-weight: 700;
  }

  .cv-details dt::after {
    content: ': ';
  }

  .cv-details dd {
    display: inline;
    margin: 0;
  }

  .cv-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: auto;
  }

  .cv-img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
  }

  .compact .cv-img {
    aspect-ratio: 4 / 3;
  }

  @media (max-width: 900px) {
    .cv-body {
      grid-template-columns: 1fr;
    }

    .cv-img {
      max-width: 500px;
    }
  }
</style>
