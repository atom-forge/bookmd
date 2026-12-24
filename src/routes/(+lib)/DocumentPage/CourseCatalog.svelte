<script lang="ts">
  import { onMount } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { usePageHref } from '../page-href';
  import { filterCourses, languages, languagesFromQuery, languagesToQuery } from './course-filter';
  import BookCover from '../BookCover.svelte';
  import Article from './Article.svelte';
  import type { BoxMorph } from '../box-morph.svelte';
  import { useLabels } from '../labels';
  import { normalizeTag, type Course } from '../../../core/content';

  // The front page of the collection: its title and introduction in one box with the bar above
  // (`attached` is false once it is behind the bar; while `morph` moves, the bar draws the box and this is only its
  // text); then the books as covers, with a small choice of language. The search is in the bar above.
  // `languages`: those of the title and the introduction, shown here in `language`; with more than one, choosing a
  // language also changes the text (`onlanguage`), so there is one choice at a time.
  let { title, html, dark, courses, languages: texts = [], language = null, onlanguage, scrolled = 0, attached = true, morph, height = $bindable(0) }: {
    title: string; html: string; dark: boolean; courses: Course[]; languages?: string[]; language?: string | null; onlanguage?: (language: string) => void; scrolled?: number; attached?: boolean; morph?: BoxMorph; height?: number;
  } = $props();
  const href = usePageHref();
  const labels = useLabels();
  let chosen = $state<string[]>([]);
  let ready = $state(false);
  const results = $derived(filterCourses(courses, chosen));
  const available = $derived(languages(courses, chosen, texts));

  // The choice lives in the address (?lang=hu), so a filtered list can be shared.
  onMount(() => {
    chosen = languagesFromQuery(new URLSearchParams(location.search), courses, texts);
    if (texts.length > 1) chosen = chosen.slice(-1);
    ready = true;
  });
  $effect(() => {
    const query = languagesToQuery(chosen, new URLSearchParams(ready ? location.search : '')).toString();
    if (!ready || query === new URLSearchParams(location.search).toString()) return;
    try { replaceState(`${location.pathname}${query ? `?${query}` : ''}${location.hash}`, {}); } catch { /* the filter still works without the address */ }
  });
  // the colour of a book's back: its own colour, else the one its cover draws from the title (as BookCover does)
  const baseOf = (course: Course) => course.color ?? `hsl(${[...course.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17)} 55% 38%)`;
  function toggle(key: string) {
    const off = chosen.includes(key);
    if (texts.length < 2) { chosen = off ? chosen.filter(item => item !== key) : [...chosen, key]; return; }
    chosen = off ? [] : [key];
    const text = texts.find(item => normalizeTag(item) === key);
    if (text && !off) onlanguage?.(text);
  }
</script>

<!-- the backdrop of the BookMD site: a fine dot grid under an accent glow, fading out downwards. It stays in place while the
     page scrolls: a fixed layer, as iOS does not draw `background-attachment: fixed` -->
<div class="backdrop pointer-events-none fixed inset-x-0 top-0 -z-10 h-[56rem]" aria-hidden="true"></div>

<!-- the introduction slides in behind the bar; over the bar the same backdrop covers it. Only layers, no cutting by
     script: the browser may draw a scroll before `scrolled` follows it, and a cut would then be seen -->
{#if attached}
  <div class="bg-canvas pointer-events-none fixed inset-x-0 top-0 z-20 h-11 overflow-hidden" aria-hidden="true">
    <div class="backdrop absolute inset-x-0 top-0 h-[56rem]"></div>
  </div>
{/if}
<section bind:offsetHeight={height} class="relative mx-3 -mt-px flex flex-col rounded-b-3xl border border-t-0 sm:mx-6 {morph?.moving ? 'z-40 border-transparent' : 'z-10 border-frame bg-canvas shadow-lg shadow-black/5'} {attached ? '' : 'invisible'}" style:clip-path={morph?.moving ? `inset(${Math.max(0, scrolled)}px 0 0)` : undefined} style:opacity={morph?.moving ? morph.text : undefined}>
  <div class="localized mx-6 mt-5 mb-7" lang={language ?? undefined}>
    <h1 class="headline ink text-3xl leading-[1.1] text-balance sm:text-4xl">{title}</h1>
    <!-- the introduction is short text on a card: as wide as the card, and closer together than a page of a book -->
    <div class="mt-3 [&_.prose]:max-w-none [&_hr]:my-5 [&_p]:my-3 [&_.prose>div>:last-child]:mb-0">
      <Article {html} {dark} hideTitle/>
    </div>
  </div>
</section>

<!-- in line with the content of the box above, not with its edge -->
<section class="mx-9 mt-7 sm:mx-12" aria-label={labels.t.books}>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    <p role="status" aria-atomic="true" class="localized text-muted-contrast text-sm">
      {#if !courses.length}
        {labels.t.noBooks}
      {:else}
        {results.length < courses.length ? labels.t.someBooks(results.length, courses.length) : labels.t.bookCount(courses.length)}
      {/if}
    </p>
    {#if available.length > 1}
      <div class="flex flex-wrap gap-1" role="group" aria-label={labels.t.language}>
        {#each available as option (option.key)}
          <button type="button" class="h-5 rounded-full border px-2 text-[10px] font-semibold tracking-wide uppercase {option.selected ? 'border-accent bg-accent text-white' : option.key === normalizeTag(language ?? '') && texts.length > 1 ? 'border-canvas-contrast/40 text-canvas-contrast bg-canvas/60' : 'border-frame text-muted-contrast hover:text-canvas-contrast hover:border-canvas-contrast/30 bg-canvas/60'}" aria-pressed={option.selected} title={labels.t.bookCount(option.count)} onclick={() => toggle(option.key)}>{option.label}</button>
        {/each}
      </div>
    {/if}
  </div>
  <!-- only the covers; the language in a corner, the rest of what a book is about when hovered or focused -->
  <div class="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 sm:gap-y-8 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
    {#each results as course (course.slug)}
      <a class="flip group relative block outline-none" href={href(course.slug)} aria-label={course.name}>
        <!-- a book that turns over: the cover in front, what it is about on its back; between them its spine and, as it
             tilts on the way, the top of its pages -->
        <div class="book" style="--base: {baseOf(course)}">
          <div class="pages" aria-hidden="true"></div>
          <div class="binding" aria-hidden="true"><span>{course.name}</span></div>
          <div class="face front">
            <BookCover title={course.name} authors={course.authors} image={course.image} color={course.color} language={course.language}/>
            {#if course.language}<span class="absolute top-2.5 right-2.5 rounded-md bg-black/45 px-1.5 text-[10px] leading-5 font-semibold text-white uppercase backdrop-blur">{course.language}</span>{/if}
          </div>
          <div class="face back flex flex-col gap-1.5 p-[9%] pr-[12%] text-white">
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
  /* the text waits for the reader's language (see DocumentPage), so the collection's own does not flash first; if the
     page's script does not come, it is shown anyway */
  :global(html.choosing-language) .localized {
    animation: localized 0s 3s backwards;
  }
  @keyframes localized {
    from {
      visibility: hidden;
    }
  }
  .backdrop {
    background:
      linear-gradient(to bottom, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 22rem),
      radial-gradient(color-mix(in srgb, var(--color-canvas-contrast) 14%, transparent) 1px, transparent 1.2px) 0 0 / 18px 18px;
    mask-image: linear-gradient(to bottom, black 55%, transparent);
  }
  /* how far the book has turned: a registered angle, so that the tilt can follow it and is gone at both ends */
  @property --book-turn {
    syntax: '<angle>';
    inherits: false;
    initial-value: 0deg;
  }
  .flip {
    perspective: 1100px;
    container-type: inline-size;
  }
  .book {
    /* the thickness; the book turns around its middle, and the side in front is always in the plane of the page */
    --thick: 13cqi;
    position: relative;
    transform-style: preserve-3d;
    transform: translateZ(calc(var(--thick) / -2)) rotateX(calc(sin(var(--book-turn)) * -14deg)) rotateY(var(--book-turn));
    transition: --book-turn 900ms cubic-bezier(0.45, 0.05, 0.25, 1);
  }
  .flip:is(:hover, :focus-visible) .book {
    --book-turn: 180deg;
  }
  .front {
    transform: translateZ(calc(var(--thick) / 2));
  }
  .binding {
    position: absolute;
    inset: 0 auto 0 calc(var(--thick) / -2);
    width: var(--thick);
    transform: rotateY(-90deg);
    backface-visibility: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    padding-block: 8%;
    overflow: hidden;
    color: rgb(255 255 255 / 0.9);
    font-size: 6cqi;
    font-weight: 600;
    background:
      linear-gradient(to right, rgb(0 0 0 / 0.35), rgb(255 255 255 / 0.14) 35%, rgb(255 255 255 / 0.14) 60%, rgb(0 0 0 / 0.3)),
      color-mix(in oklab, var(--base), black 25%);
  }
  .binding span {
    writing-mode: vertical-rl;
    max-height: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* the top of the pages: level with the covers' top edge (lower, its plane would cut them, and the browser draws the cut
     as a thin line), and ending where their round corner begins */
  .pages {
    position: absolute;
    inset: calc(var(--thick) / -2 + 0.4cqi) 12px auto 0;
    height: calc(var(--thick) - 1cqi);
    transform: rotateX(90deg);
    backface-visibility: hidden;
    background:
      linear-gradient(to right, rgb(0 0 0 / 0.35), transparent 12%),
      repeating-linear-gradient(to bottom, #f6f1e7 0 1px, #d9d1c2 1px 2px);
  }
  .face {
    position: relative;
    backface-visibility: hidden;
  }
  .back {
    position: absolute;
    inset: 0;
    transform: rotateY(180deg) translateZ(calc(var(--thick) / 2));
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
