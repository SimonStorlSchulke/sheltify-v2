<svelte:options
  customElement={{
    tag: "section-special-mft-tierliste-hunde",
    shadow: "none",
  }}
/>

<script lang="ts">
  import { hasStatus } from 'sheltify-lib/dist/animal-util';
  import { getPropValue, searchAnimal, sortAnimalsByStatus } from '../special-section-utils';
  import AnimalCard from '../../shared/AnimalCard.svelte';
  import type { SectionSpecial } from 'sheltify-lib/article-types';
  import type { CmsAnimal } from 'sheltify-lib/cms-types';
  import { getAnimalLink, yearsOld } from '../../../util';

  let {section}: { section: SectionSpecial } = $props();

  const {allAnimals, allAnimalsByArticle} = section.TempData as { allAnimals: CmsAnimal[], allAnimalsByArticle: Record<string, CmsAnimal[]> };

  const sortStati = ['In Spaichingen', 'Vermittlungshilfe', 'In Rumänien'];

  type FilterKey = 'size' | 'gender' | 'age';

  let search = $state('');

  let filters = $state<Record<FilterKey, string>>({
    size: '',
    gender: '',
    age: '',
  })

  function toggleFilter(key: FilterKey, value: string) {
    filters[key] = filters[key] === value ? '' : value;
  }

  function resetFilters() {
    filters = { size: '', gender: '', age: '' };
  }

  let explainer = $derived.by(() => {
    const sizeTexts = new Map<string, string>([
      ["klein", "mit bis zu 30cm Schulterhöhe"],
      ["mittel", "mit 30 - 55cm Schulterhöhe"],
      ["groß", "ab 55cm Schulterhöhe"],
    ]);

    const ageTexts = new Map<string, string>([
      ["Welpen", "im Alter bis zu 12 Monaten"],
      ["Erwachsen", "im Alter von 1 - 6 Jahren"],
      ["Senioren", "ab 7 Jahren"],
    ]);

    const genderText = filters.gender ? (filters.gender === "male" ? "Rüden" : "Hündinnen") : "Hunde";
    const sizeText = sizeTexts.get(filters.size) ?? "";
    const ageText = ageTexts.get(filters.age) ?? "";

    const text = [genderText, sizeText, ageText].join(" ");
    if (text.trim() === "Hunde") return "";
    return text;
  });

  let anyFilterActive = $derived(Object.values(filters).some(v => !!v));

  const filteredAnimals = $derived.by(() => {
    const bySearch = searchAnimal(search, 'Hund', allAnimals);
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
        if (filters.age === 'Welpen' && ageInYears < 1) matchesAge = true;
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
      placeholder="Search animals..."
      oninput={() => resetFilters()}
      bind:value={search}
    />

    <div class="button-group">
      <button class:active={filters.size === 'klein'} onclick={() => toggleFilter('size', 'klein') }>klein</button>
      <button class:active={filters.size === 'mittel'} onclick={() => toggleFilter('size', 'mittel')}>mittel</button>
      <button class:active={filters.size === 'groß'} onclick={() => toggleFilter('size', 'groß')}>groß</button>
    </div>

    <div class="button-group">
      <button class:active={filters.gender === 'female'} onclick={() => toggleFilter('gender', 'female')}>Hündinnen</button>
      <button class:active={filters.gender === 'male'} onclick={() => toggleFilter('gender', 'male')}>Rüden</button>
    </div>

    <div class="button-group">
      <button class:active={filters.age === 'Welpen'} onclick={() => toggleFilter('age', 'Welpen')}>Welpen</button>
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