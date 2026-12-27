<script lang="ts">
  import LightBox from 'article-renderer/components/shared/LightBox.svelte';
  import SvgIcon from 'article-renderer/components/shared/SvgIcon.svelte';
  import { getImageSrc } from '@shared/cms/cms-image.ts';
  import type { CmsAnimal } from 'sheltify-lib/cms-types.ts';
  import { getImageDimensions } from 'sheltify-lib/image-utils.ts';
  import { animalBirthdayText, animalChapterAnchor, hasStatus, isLookingForPatrons } from 'sheltify-lib/animal-util.ts';

  let {animal, compact = false}: { animal: CmsAnimal, compact?: boolean } = $props();

  let lightBox: LightBox;

  const genderLabels: Record<string, string> = {male: 'männlich', female: 'weiblich'};

  let chips = $derived([
    animalBirthdayText(animal),
    animal.Race,
    animal.ShoulderHeightCm ? `ca. ${animal.ShoulderHeightCm} cm` : '',
    animal.WeightKg ? `ca. ${animal.WeightKg} kg` : '',
    animal.Castrated?.Valid ? (animal.Castrated.Bool ? 'kastriert' : 'nicht kastriert') : '',
  ].filter(Boolean));

  let urgent = $derived(hasStatus(animal, 'Dringend'));
  let emergency = $derived(hasStatus(animal, 'Notfall'));
  let forExperienced = $derived(hasStatus(animal, 'Für erfahrene Hände'));
  let requested = $derived(animal.HomeFoundStatus === 'requested');

  let details = $derived([
    {label: 'Gesundheit', value: animal.Health},
    {label: 'Verträglichkeit', value: animal.Compatibility},
    {label: 'Geeignet für', value: animal.SuitableFor},
  ].filter(d => d.value));
</script>

<article class="themable cv" class:compact id="tier-{animal.ID}">
  {#if animal.Portrait}
    <img onclick={() =>  lightBox.open(0)} class="cv-img" loading="lazy" alt={animal.Name} src={getImageSrc(animal.Portrait, 'large')} {...getImageDimensions(animal.Portrait, 'large') ?? {}}>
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
      {#if animal.Where}
        <h2 class="cv-where">Auf Pflegestelle in {animal.Where}</h2>
      {/if}
      {#if animal.SubTitle}
        <p class="cv-subtitle">{animal.SubTitle}</p>
      {/if}

      {#if chips.length || urgent || requested}
        <ul class="cv-chips">
          {#if animal.HomeFoundStatus == 'requested'}
            <li class="cv-requested">Angefragt</li>
          {/if}
          {#if animal.NoAdoption}
            <li class="cv-no-adoption">Nur Paten</li>
          {/if}
          {#if forExperienced}
            <li class="cv-experienced">Für erfahrene Hände</li>
          {/if}
          {#if urgent}
            <li class="cv-urgent">Dringend</li>
          {/if}
          {#if emergency}
            <li class="cv-emergency">Notfall</li>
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
        {#if compact}
          <a href="#{animalChapterAnchor(animal.Name)}"><button class="secondary">Mehr über {animal.Name}</button></a>
        {/if}
        {#if isLookingForPatrons(animal)}
          <a href="/Helfen%20&%20Spenden/Patenschaftsantrag/"><button class="primary">Pate werden</button></a>
        {/if}
        {#if !animal.NoAdoption && !requested}
          <a href="/Vermittlung/Bewerbung"><button class="primary">Jetzt bewerben</button></a>
        {/if}
      </div>
    </div>
  </div>
</article>

{#if animal.Portrait}
  <LightBox images={[animal.Portrait]} previewSize={'large'} bind:this={lightBox} />
{/if}


<style>
  .cv {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    scroll-margin-top: 120px;
  }

  .cv-body {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .compact {
    height: 100%;
  }

  .cv-content {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1.5rem;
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

  .cv-where {
    margin: -1.25rem 0 0;
  }

  .cv-where + .cv-subtitle {
    margin-top: -1.2rem;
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

  .cv-chips .cv-urgent {
    background: #d7262f;
    color: #fff;
  }

  .cv-chips .cv-emergency {
    background: #d7262f;
    color: #fff;
  }

  .cv-chips .cv-experienced {
    background: #f2d69b;
  }

  .cv-chips .cv-requested {
    background: #cccccc;
  }

  .cv-chips .cv-no-adoption {
    background: #cccccc;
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

  @media (min-width: 601px) {
    .compact .cv-actions button {
      padding-inline: 14px;
    }
  }

  .cv-img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
  }

  .compact .cv-img {
    aspect-ratio: 4 / 3;
  }

  @media (min-width: 901px) {
    .cv:not(.compact):has(.cv-img) {
      display: grid;
      grid-template-columns: minmax(260px, 420px) 1fr;
      gap: 2rem;
    }

    .cv:not(.compact) .cv-img {
      height: 100%;
    }
  }
</style>
