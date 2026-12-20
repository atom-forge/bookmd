<script lang="ts">
  import { onMount } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { usePageHref } from '../page-href';
  import { Icon } from '@atom-forge/ui';
  import { SlidersHorizontal } from 'lucide-svelte';
  import { emptySelection, filterCourses, isEmpty, options, selectionFromQuery, selectionSize, selectionToQuery, toggle, type Group, type Selection } from './course-filter';
  import CourseFilters from './CourseFilters.svelte';
  import BookCover from '../BookCover.svelte';
  import Article from './Article.svelte';
  import type { Course } from '../../../core/content';

  // The front page of the collection: its title and introduction on a panel, then the books as covers, with filters.
  let { title, html, dark, courses }: { title: string; html: string; dark: boolean; courses: Course[] } = $props();
  const href = usePageHref();
  const panelId = $props.id();
  let selection = $state<Selection>(emptySelection());
  let ready = $state(false);
  let open = $state(false);
  const results = $derived(filterCourses(courses, selection));
  const available = $derived(options(courses, selection));
  const size = $derived(selectionSize(selection));

  // The selection lives in the address (?lang=hu&tag=web), so a filtered list can be shared.
  onMount(() => {
    selection = selectionFromQuery(new URLSearchParams(location.search), courses);
    open = !isEmpty(selection);
    ready = true;
  });
  $effect(() => {
    const query = selectionToQuery(selection, new URLSearchParams(ready ? location.search : '')).toString();
    if (!ready || query === location.search.slice(1)) return;
    try { replaceState(`${location.pathname}${query ? `?${query}` : ''}${location.hash}`, {}); } catch { /* the filter still works without the address */ }
  });
  const change = (group: Group, key: string) => { selection = toggle(selection, group, key); };
  const clear = () => { selection = emptySelection(); };
</script>

<section class="panel relative mx-3 mt-6 overflow-hidden rounded-[2rem] sm:mx-6">
  <div class="mx-6 my-12 max-w-3xl sm:mx-12 sm:my-16">
    <h1 class="display text-4xl leading-[1.02] text-balance sm:text-6xl">{title}</h1>
    <div class="mt-5 [&_:is(p,li)]:!text-white/80 [&_a]:!text-white [&_strong]:!text-white">
      <Article {html} {dark} hideTitle/>
    </div>
  </div>
</section>

<section class="mx-3 mt-10 sm:mx-6" aria-label="Books">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p role="status" aria-atomic="true" class="text-muted-contrast text-sm">
      {results.length} of {courses.length} books
      {#if courses.length && !results.length} — No book matches these filters. <button type="button" class="text-accent hover:underline" onclick={clear}>Clear the filters</button>{/if}
      {#if !courses.length} — No books available yet.{/if}
    </p>
    {#if courses.length}
      <button type="button" class="border-frame hover:border-canvas-contrast/30 flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium {open ? 'bg-canvas-contrast/5' : ''}" aria-expanded={open} aria-controls={panelId} onclick={() => (open = !open)}>
        <Icon icon={SlidersHorizontal} size="4"/>{size ? `Filters (${size})` : 'Filters'}
      </button>
    {/if}
  </div>
  {#if courses.length}
    <div id={panelId} class="border-frame bg-surface mt-4 rounded-3xl border {open ? 'block' : 'hidden'}">
      <div class="mx-6 my-6"><CourseFilters {available} {size} ontoggle={change} onclear={clear}/></div>
    </div>
  {/if}
  <div class="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
    {#each results as course (course.slug)}
      <a class="group flex flex-col" href={href(course.slug)}>
        <div class="transition-transform duration-200 group-hover:-translate-y-1"><BookCover title={course.name} authors={course.authors} image={course.image} color={course.color} language={course.language}/></div>
        <div class="mt-4 space-y-1.5">
          <div class="flex items-start gap-2">
            <h2 class="ink group-hover:text-accent min-w-0 flex-1 leading-snug font-semibold">{course.name}</h2>
            {#if course.language}<span class="border-frame text-muted-contrast mt-0.5 shrink-0 rounded-md border px-1.5 text-[10px] leading-5 font-semibold uppercase">{course.language}</span>{/if}
          </div>
          {#if course.subtitle}<p class="text-muted-contrast text-sm leading-snug">{course.subtitle}</p>{:else if course.authors.length}<p class="text-muted-contrast text-sm">{course.authors.join(', ')}</p>{/if}
          {#if course.intro}<p class="text-muted-contrast line-clamp-3 text-sm leading-relaxed">{course.intro}</p>{/if}
        </div>
      </a>
    {/each}
  </div>
</section>
