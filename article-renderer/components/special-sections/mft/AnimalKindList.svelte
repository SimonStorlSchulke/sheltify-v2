<script lang="ts">
  import { getPropValue, searchAnimal, sortAnimalsByStatus } from '../special-section-utils';
  import AnimalCard from '../../shared/AnimalCard.svelte';
  import type { SectionSpecial } from 'sheltify-lib/article-types';
  import type { CmsAnimal } from 'sheltify-lib/cms-types';
  import { getAnimalLink, yearsOld } from '../../../util';

  type KindLabels = { plural: string, female: string, male: string, young: string };

  /** The list of the dogs or cats, shared by their special sections. */
  let { section, animalKind, labels }: { section: SectionSpecial, animalKind: string, labels: KindLabels } = $props();

  const {allAnimals, allAnimalsByArticle} = section.TempData as { allAnimals: CmsAnimal[], allAnimalsByArticle: Record<string, CmsAnimal[]> };

  const sortStati = ['In Spaichingen', 'Vermittlungshilfe', 'In Rumänien'];

  type FilterKey = 'size' | 'gender' | 'age';

  let search = $state('');

  let filters = $state<Record<FilterKey, string>>({
    size: '',
    gender: '',
    age: '',
  });

  function toggleFilter(key: FilterKey, value: string) {
    filters[key] = filters[key] === value ? '' : value;
  }

  function resetFilters() {
    filters = { size: '', gender: '', age: '' };
  }

  const sizeTexts: Record<string, string> = {
    klein: 'mit bis zu 40 cm Schulterhöhe',
    mittel: 'mit 41 - 55 cm Schulterhöhe',
    groß: 'mit über 55 cm Schulterhöhe',
  };

  const ageTexts: Record<string, string> = {
    Jungtiere: 'im Alter unter 1 Jahr',
    Erwachsen: 'im Alter von 1 - 6 Jahren',
    Senioren: 'ab 7 Jahren',
  };

  const anyFilterActive = $derived(Object.values(filters).some(v => !!v));

  const explainer = $derived.by(() => {
    if (!anyFilterActive) return '';

    const genderText = filters.gender === 'male' ? labels.male : filters.gender === 'female' ? labels.female : labels.plural;
    return [genderText, sizeTexts[filters.size], ageTexts[filters.age]].filter(Boolean).join(' ');
  });

  const filteredAnimals = $derived.by(() => {
    const bySearch = searchAnimal(search, animalKind, allAnimals);
    if (!anyFilterActive) {
      return bySearch;
    }

    return bySearch.filter(animal => {
      let matchesSize = !filters.size;
      let matchesGender = !filters.gender;
      let matchesAge = !filters.age;

      if (filters.size && animal.ShoulderHeightCm) {
        if (filters.size === 'klein' && animal.ShoulderHeightCm <= 40) matchesSize = true;
        else if (filters.size === 'mittel' && animal.ShoulderHeightCm > 40 && animal.ShoulderHeightCm <= 55) matchesSize = true;
        else if (filters.size === 'groß' && animal.ShoulderHeightCm > 55) matchesSize = true;
      }

      if (filters.gender && animal.Gender) {
        if (filters.gender === animal.Gender) matchesGender = true;
      }

      if (filters.age && animal.Birthday.Valid) {
        let ageInYears = yearsOld(animal)!;
        if (filters.age === 'Jungtiere' && ageInYears < 1) matchesAge = true;
        else if (filters.age === 'Erwachsen' && ageInYears >= 1 && ageInYears < 7) matchesAge = true;
        else if (filters.age === 'Senioren' && ageInYears >= 7) matchesAge = true;
      }

      return matchesSize && matchesGender && matchesAge;
    });
  });

  const sortedAnimals = $derived(sortAnimalsByStatus(filteredAnimals, sortStati));

</script>

<div class="sui flex-y gap-3">

  <div class="sui flex-x wrap gap-4">
    <input
      type="text"
      placeholder="Name suchen..."
      oninput={() => resetFilters()}
      bind:value={search}
    />

    <div class="button-group">
      <button class:active={filters.size === 'klein'} onclick={() => toggleFilter('size', 'klein') }>klein</button>
      <button class:active={filters.size === 'mittel'} onclick={() => toggleFilter('size', 'mittel')}>mittel</button>
      <button class:active={filters.size === 'groß'} onclick={() => toggleFilter('size', 'groß')}>groß</button>
    </div>

    <div class="button-group">
      <button class:active={filters.gender === 'female'} onclick={() => toggleFilter('gender', 'female')}>{labels.female}</button>
      <button class:active={filters.gender === 'male'} onclick={() => toggleFilter('gender', 'male')}>{labels.male}</button>
    </div>

    <div class="button-group">
      <button class:active={filters.age === 'Jungtiere'} onclick={() => toggleFilter('age', 'Jungtiere')}>{labels.young}</button>
      <button class:active={filters.age === 'Erwachsen'} onclick={() => toggleFilter('age', 'Erwachsen')}>Erwachsen</button>
      <button class:active={filters.age === 'Senioren'} onclick={() => toggleFilter('age', 'Senioren')}>Senioren</button>
    </div>
  </div>

  <p class="sui text-center"><b>{explainer}</b></p>

  <div class="sui flex-y gap-4 wrap">

    {#each sortStati as status}
      <div class="animal-list-section">
        <div class="section-explainer">
          <h3>{status}</h3>
          <p>{getPropValue<string>(section, `Beschreibung '${status}'`)}</p>
        </div>

        <div class="sui flex-x jc-center gap-4 wrap">
        {#each sortedAnimals.get(status) as animal}
          <a class="animal-link" href={getAnimalLink(animal, allAnimalsByArticle)}>
            <AnimalCard animal={animal}/>
          </a>
        {/each}
        </div>
      </div>
    {/each}
  </div>
</div>

<style>
    .section-explainer {
        display: none;
        font-size: 1rem;
        margin-top: 24px;
        margin-bottom: 32px;
    }

    .animal-list-section:has(.animal-link) .section-explainer {
        display: block;
    }
</style>