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
  // the languages stand on their own when there is a choice; the panel keeps the other groups
  const languages = $derived(available.language);
  const rest = $derived(languages.length > 1 ? { ...available, language: [] } : available);
  const others = $derived(languages.length > 1 ? size - selection.language.length : size);
  const more = $derived(courses.length > 0 && Object.values(rest).some((list) => list.length > 0));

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
  // the colour of a book's back: its own colour, else the one its cover draws from the title (as BookCover does)
  const baseOf = (course: Course) => course.color ?? `hsl(${[...course.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17)} 55% 38%)`;
  const change = (group: Group, key: string) => { selection = toggle(selection, group, key); };
  const clear = () => { selection = emptySelection(); };
</script>

<!-- the backdrop of the BookMD site: a fine dot grid under an accent glow, fading out downwards -->
<div class="backdrop pointer-events-none absolute inset-x-0 top-0 -z-10 h-[56rem]" aria-hidden="true"></div>

<section class="mx-3 mt-10 sm:mx-6">
  <div class="max-w-3xl">
    <h1 class="headline ink text-3xl leading-[1.1] text-balance sm:text-4xl">{title}</h1>
    <div class="mt-4">
      <Article {html} {dark} hideTitle/>
    </div>
  </div>
</section>

<section class="mx-3 mt-10 sm:mx-6" aria-label="Books">
  <div class="flex flex-wrap items-center gap-3">
    <!-- the languages right away, when there is more than one; the other filters behind the button -->
    {#if languages.length > 1}
      <div class="flex flex-wrap gap-1" role="group" aria-label="Language">
        {#each languages as option (option.key)}
          <button type="button" class="h-9 rounded-full border px-3.5 text-xs font-semibold tracking-wide uppercase {option.selected ? 'border-accent bg-accent text-white' : 'border-frame hover:border-canvas-contrast/30 bg-canvas/60'}" aria-pressed={option.selected} disabled={!option.selected && option.count === 0} onclick={() => change('language', option.key)}>
            {option.label}<span class="ml-1.5 opacity-60">{option.count}</span>
          </button>
        {/each}
      </div>
    {/if}
    <p role="status" aria-atomic="true" class="text-muted-contrast mr-auto text-sm">
      {results.length} of {courses.length} books
      {#if courses.length && !results.length} — No book matches these filters. <button type="button" class="text-accent hover:underline" onclick={clear}>Clear the filters</button>{/if}
      {#if !courses.length} — No books available yet.{/if}
    </p>
    {#if more}
      <button type="button" class="border-frame hover:border-canvas-contrast/30 bg-canvas/60 flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium {open ? 'bg-canvas-contrast/5' : ''}" aria-expanded={open} aria-controls={panelId} onclick={() => (open = !open)}>
        <Icon icon={SlidersHorizontal} size="4"/>{others ? `Filters (${others})` : 'Filters'}
      </button>
    {/if}
  </div>
  {#if more}
    <div id={panelId} class="border-frame bg-surface mt-4 rounded-3xl border {open ? 'block' : 'hidden'}">
      <div class="mx-6 my-6"><CourseFilters available={rest} size={others} ontoggle={change} onclear={clear}/></div>
    </div>
  {/if}
  <!-- only the covers; the language in a corner, the rest of what a book is about when hovered or focused -->
  <div class="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
    {#each results as course (course.slug)}
      <a class="flip group relative block outline-none" href={href(course.slug)} aria-label={course.name}>
        <!-- a book that turns over: the cover in front, what it is about on its back -->
        <div class="book">
          <div class="face">
            <BookCover title={course.name} authors={course.authors} image={course.image} color={course.color} language={course.language}/>
            {#if course.language}<span class="absolute top-2.5 right-2.5 rounded-md bg-black/45 px-1.5 text-[10px] leading-5 font-semibold text-white uppercase backdrop-blur">{course.language}</span>{/if}
          </div>
          <div class="face back flex flex-col gap-1.5 p-[9%] pr-[12%] text-white" style="--base: {baseOf(course)}">
            <p class="leading-snug font-semibold">{course.name}</p>
            {#if course.subtitle}<p class="text-sm leading-snug text-white/85">{course.subtitle}</p>{/if}
            {#if course.authors.length}<p class="text-xs text-white/75">{course.authors.join(', ')}</p>{/if}
            {#if course.intro}<p class="mt-1 line-clamp-6 text-xs leading-relaxed text-white/80">{course.intro}</p>{/if}
            <div class="mt-auto flex flex-wrap gap-1 pt-1">
              {#if course.language}<span class="rounded-full bg-white/25 px-2 text-[10px] leading-5 font-semibold uppercase">{course.language}</span>{/if}
              {#each course.tags.slice(0, 4) as tag (tag)}<span class="rounded-full bg-white/12 px-2 text-[10px] leading-5 uppercase">{tag}</span>{/each}
            </div>
          </div>
        </div>
      </a>
    {/each}
  </div>
</section>

<style>
  .backdrop {
    background:
      linear-gradient(to bottom, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 22rem),
      radial-gradient(color-mix(in srgb, var(--color-canvas-contrast) 14%, transparent) 1px, transparent 1.2px) 0 0 / 18px 18px;
    mask-image: linear-gradient(to bottom, black 55%, transparent);
  }
  .flip {
    perspective: 1400px;
  }
  .book {
    position: relative;
    transform-style: preserve-3d;
    transition: transform 650ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .flip:is(:hover, :focus-visible) .book {
    transform: rotateY(180deg);
  }
  .face {
    position: relative;
    backface-visibility: hidden;
  }
  .back {
    position: absolute;
    inset: 0;
    transform: rotateY(180deg);
    overflow: hidden;
    border-radius: 12px 2px 2px 12px;
    box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.25);
    /* the back cover: the cover's colour, darker, with the spine now on the right */
    background:
      linear-gradient(to left, rgb(0 0 0 / 0.35), rgb(255 255 255 / 0.12) 0.5rem, rgb(0 0 0 / 0.2) 0.75rem, transparent 0.75rem),
      linear-gradient(160deg, color-mix(in oklab, var(--base), black 35%), color-mix(in oklab, var(--base), black 65%));
  }
  @media (prefers-reduced-motion: reduce) {
    .book {
      transition: none;
    }
  }
</style>
