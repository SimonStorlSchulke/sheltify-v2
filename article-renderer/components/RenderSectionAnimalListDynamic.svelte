<svelte:options
  customElement={{
    tag: "section-animal-list-dynamic",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionAnimalListDynamic } from 'sheltify-lib/article-types';
  import type { CmsAnimal, CmsTenantConfiguration } from 'sheltify-lib/cms-types';
  import { animalStatusGroups, hasStatus, isLookingForPatrons } from 'sheltify-lib/animal-util';
  import AnimalCard from './shared/AnimalCard.svelte';
  import { getAnimalLink, yearsOld } from '../util';

  let { section, tenantConfig, allAnimalsByArticle }: {
    section: SectionAnimalListDynamic,
    tenantConfig?: CmsTenantConfiguration,
    allAnimalsByArticle?: Record<string, CmsAnimal[]>,
  } = $props();

  type Size = 'klein' | 'mittel' | 'groß';
  type Age = 'young' | 'adult' | 'senior';

  const kindLabels: Record<string, { plural: string, female: string, male: string, young: string }> = {
    Hund: { plural: 'Hunde', female: 'Hündinnen', male: 'Rüden', young: 'Welpen' },
    Katze: { plural: 'Katzen', female: 'Katzen', male: 'Kater', young: 'Kitten' },
  };
  const defaultKindLabels = { plural: 'Tiere', female: 'Weibchen', male: 'Männchen', young: 'Jungtiere' };

  let search = $state('');
  let size = $state<Size | ''>('');
  let gender = $state<CmsAnimal['Gender']>('');
  let age = $state<Age | ''>('');
  let patrons = $state(false);
  let noAdoption = $state(false);
  let activeStati = $state<string[]>([]);

  const content = $derived(section.Content);
  const animals = $derived(section.TempAnimals ?? []);

  const labels = $derived.by(() => {
    const kinds = new Set(animals.map(animal => animal.AnimalKind));
    const kind = content.AnimalKind ?? (kinds.size === 1 ? [...kinds][0] : undefined);
    return kindLabels[kind ?? ''] ?? defaultKindLabels;
  });

  /** Single stati are toggle buttons, stati of a group are a button group of which one can be active. */
  const statusGroups = $derived(animalStatusGroups(tenantConfig?.AnimalStati)
    .map(group => group.filter(status => content.FilterStati?.includes(status) && !content.StatusExclude?.includes(status)))
    .filter(group => group.length > 0));

  const showPatronsFilter = $derived(content.ShowPatronsFilter && !!tenantConfig?.AnimalFeaturePatrons);
  const showNoAdoptionFilter = $derived(!!content.ShowNoAdoptionFilter && !!tenantConfig?.AnimalFeatureNoAdoption);

  const sizeTexts = $derived<Record<Size, string>>({
    klein: `mit bis zu ${content.SizeSmallMaxCm} cm Schulterhöhe`,
    mittel: `mit ${content.SizeSmallMaxCm + 1}-${content.SizeMediumMaxCm} cm Schulterhöhe`,
    groß: `mit über ${content.SizeMediumMaxCm} cm Schulterhöhe`,
  });

  /** In the dative, as in "unter 1 Jahr", "ab 6 Monaten", "von 2,5 Jahren" */
  function formatAge(years: number): string {
    if (years < 1) return `${Math.round(years * 12)} Monaten`;
    if (years === 1) return '1 Jahr';
    return `${years.toLocaleString('de-DE')} Jahren`;
  }

  const ageTexts = $derived<Record<Age, string>>({
    young: `im Alter unter ${formatAge(content.AgeAdultFromYears)}`,
    adult: `im Alter von ${formatAge(content.AgeAdultFromYears)} bis unter ${formatAge(content.AgeSeniorFromYears)}`,
    senior: `ab ${formatAge(content.AgeSeniorFromYears)}`,
  });

  function matchesSize(animal: CmsAnimal): boolean {
    const height = animal.ShoulderHeightCm;
    if (!height) return false;
    if (size === 'klein') return height <= content.SizeSmallMaxCm;
    if (size === 'mittel') return height > content.SizeSmallMaxCm && height <= content.SizeMediumMaxCm;
    return height > content.SizeMediumMaxCm;
  }

  function matchesAge(animal: CmsAnimal): boolean {
    const years = yearsOld(animal);
    if (years === null) return false;
    if (age === 'young') return years < content.AgeAdultFromYears;
    if (age === 'adult') return years >= content.AgeAdultFromYears && years < content.AgeSeniorFromYears;
    return years >= content.AgeSeniorFromYears;
  }

  const filteredAnimals = $derived.by(() => {
    const searchTerm = search.trim().toLowerCase();
    return animals.filter(animal =>
      (!searchTerm || animal.Name.toLowerCase().includes(searchTerm))
      && (!size || matchesSize(animal))
      && (!gender || animal.Gender === gender)
      && (!age || matchesAge(animal))
      && (!patrons || isLookingForPatrons(animal))
      && (!noAdoption || animal.NoAdoption)
      && activeStati.every(status => hasStatus(animal, status)));
  });

  const explainer = $derived.by(() => {
    const anyFilterActive = size || gender || age || patrons || noAdoption || activeStati.length > 0;
    if (!anyFilterActive) return '';

    const text = [gender ? labels[gender] : labels.plural, size ? sizeTexts[size] : '', age ? ageTexts[age] : '']
      .filter(part => part)
      .join(' ')
      + (noAdoption ? ', die nur Paten suchen' : patrons ? ', die Paten suchen' : '');
    return activeStati.length > 0 ? `${text} – ${activeStati.join(', ')}` : text;
  });

  function toggleStatus(status: string, group: string[]) {
    const wasActive = activeStati.includes(status);
    activeStati = activeStati.filter(active => !group.includes(active));
    if (!wasActive) activeStati.push(status);
  }

  function resetFilters() {
    size = '';
    gender = '';
    age = '';
    patrons = false;
    noAdoption = false;
    activeStati = [];
  }
</script>

<div class="animal-list-dynamic sui flex-y gap-3">
  <div class="filters sui flex-x wrap gap-2">
    {#if content.ShowSearch}
      <input
        type="text"
        placeholder="Name suchen..."
        oninput={() => resetFilters()}
        bind:value={search}
      />
    {/if}

    {#each statusGroups as group}
      {#if group.length === 1}
        <button class={activeStati.includes(group[0]) ? 'primary' : 'secondary'} onclick={() => toggleStatus(group[0], group)}>{group[0]}</button>
      {:else}
        <div class="button-group">
          {#each group as status}
            <button class:active={activeStati.includes(status)} onclick={() => toggleStatus(status, group)}>{status}</button>
          {/each}
        </div>
      {/if}
    {/each}

    {#if content.ShowSizeFilter}
      <div class="button-group">
        {#each ['klein', 'mittel', 'groß'] as const as option}
          <button class:active={size === option} onclick={() => size = size === option ? '' : option}>{option}</button>
        {/each}
      </div>
    {/if}

    {#if content.ShowGenderFilter}
      <div class="button-group">
        <button class:active={gender === 'female'} onclick={() => gender = gender === 'female' ? '' : 'female'}>{labels.female}</button>
        <button class:active={gender === 'male'} onclick={() => gender = gender === 'male' ? '' : 'male'}>{labels.male}</button>
      </div>
    {/if}

    {#if content.ShowAgeFilter}
      <div class="button-group">
        <button class:active={age === 'young'} onclick={() => age = age === 'young' ? '' : 'young'}>{labels.young}</button>
        <button class:active={age === 'adult'} onclick={() => age = age === 'adult' ? '' : 'adult'}>Erwachsen</button>
        <button class:active={age === 'senior'} onclick={() => age = age === 'senior' ? '' : 'senior'}>Senioren</button>
      </div>
    {/if}

    {#if showPatronsFilter}
      <button class={patrons ? 'primary' : 'secondary'} onclick={() => patrons = !patrons}>Paten gesucht</button>
    {/if}

    {#if showNoAdoptionFilter}
      <button class={noAdoption ? 'primary' : 'secondary'} onclick={() => noAdoption = !noAdoption}>Nur Paten</button>
    {/if}
  </div>

  {#if explainer}
    <p class="sui text-center"><b>{explainer}</b></p>
  {/if}

  <div class="animal-list sui flex-x gap-4 wrap">
    {#each filteredAnimals as animal (animal.ID)}
      <a href={getAnimalLink(animal, allAnimalsByArticle)}>
        <AnimalCard animal={animal} bubbleStati={content.BubbleStati}/>
      </a>
    {:else}
      <p class="sui text-secondary">Keine passenden {labels.plural} gefunden.</p>
    {/each}
  </div>
</div>
