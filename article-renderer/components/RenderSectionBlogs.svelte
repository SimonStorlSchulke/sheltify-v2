<svelte:options
  customElement={{
    tag: "section-blogs",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SqlNullTime } from 'sheltify-lib/cms-types';
  import Image from './shared/Image.svelte';
  import { onMount } from 'svelte';
  import type { SectionBlogs } from "sheltify-lib/article-types";
  import { blogPathFromTitle as pathFromTitle } from "sheltify-lib/url-slug";

  let {section}: { section: SectionBlogs } = $props();

  const allCategories = !section.Content.Categories || section.Content.Categories.length == 0;

  let showCategorySelection = $derived(section.Content.ShowCategorySelection ?? true);

  let selectedCategory = $state('');

  let entriesForCategory = $derived.by(() => {
    const blogs = section.TempBlogs ?? [];
    let categories: string[] = [];
    if (!showCategorySelection) {
      categories = section.Content.Categories ?? [];
    } else if (selectedCategory) {
      categories = [selectedCategory];
    }
    const entries = categories.length > 0 ? blogs.filter(blog => categories.includes(blog.Category)) : blogs;
    return section.Content.MaxEntries ? entries.slice(0, section.Content.MaxEntries) : entries;
  });

  let pageIndex = $state(1);

  let entryPagesForCategory = $derived.by(() => {
    return entriesForCategory.slice((pageIndex - 1) * section.Content.PageSize, pageIndex * section.Content.PageSize);
  });

  let pageAmount = $derived(Math.ceil(entriesForCategory.length / section.Content.PageSize));

  onMount(() => {
    const urlParams = new URLSearchParams(window?.location.search);
    const preselectedCategory = urlParams.get('category');
    if (preselectedCategory) {
      selectedCategory = preselectedCategory;
    }
  });

  function setCategory(category: string) {
    selectedCategory = category;
    pageIndex = 1;
    const url = new URL(window.location.href);
    url.search = category ? `?category=${encodeURIComponent(category)}` : '';
    history.pushState({}, '', url);
  }

  const dateFormat = new Intl.DateTimeFormat('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin'});

  function formatDate(date: SqlNullTime | undefined): string {
    return date?.Valid ? dateFormat.format(new Date(date.Time!)) : '';
  }
</script>

<div class="sui flex-y gap-3">
  {#if showCategorySelection || pageAmount > 1}
    <div class="sui flex-x wrap gap-2">
      {#if showCategorySelection}
        {#if section.Content.ShowAllCategoriesButton}
          <button class={selectedCategory === '' ? 'primary' : 'secondary'} onclick={() => setCategory('')}>Alle Artikel</button>
        {/if}

        <div class="button-group">
          {#if !allCategories}
            {#each section.Content.Categories as category}
              <button class:active={selectedCategory === category} onclick={() => setCategory(category)}>{category}</button>
            {/each}
          {/if}
        </div>
      {/if}
      <div class="sui grow-1"></div>
      <div class="button-group">
        {#if pageAmount > 1}
          {#each {length: pageAmount} as _, i}
            <button class:active={pageIndex === i+1} onclick={() => pageIndex = i+1}>&nbsp;{i + 1}&nbsp;</button>
          {/each}
        {/if}
      </div>
    </div>
  {/if}


  <div class="blog-list sui flex-y gap-4">
    {#each entryPagesForCategory as entry}
      <a class="blogtile" href={pathFromTitle(entry.Title)}>
        <div class="blogtile-image">
          <Image img={entry.Thumbnail} size={"medium"}/>
        </div>
        <div class="tile-content sui flex-y pb-2 pt-3 pl-3 pr-3">
          <p class="sui pb-2">{formatDate(entry.PublishedAt)}</p>
          <h2 class="blog-title">{entry.Title}</h2>
          <span>{entry.Description}</span>
          <div class="sui grow-1"></div>
          <div class="sui pt-2 flex-x space-between end-items w-100">
            <button class="secondary">Mehr erfahren</button>
          </div>
          <span class="date"></span>
        </div>
      </a>
    {/each}
  </div>
</div>
