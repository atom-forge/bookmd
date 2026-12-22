<script lang="ts">
  import { useLabels } from '../labels';
  import { Icon } from '@atom-forge/ui';
  import { ArrowRight } from 'lucide-svelte';
  import { usePageHref } from '../page-href';
  import BookCover from '../BookCover.svelte';
  import VersionPicker from './VersionPicker.svelte';
  import type { NavItem } from '../../../core/content';
  import type { PortalPageData } from '$lib/portal-page';

  // The start page of a book: its cover, title and details, where to start reading, and its chapters.
  let { course, chapters, first }: { course: NonNullable<PortalPageData['course']>; chapters: NavItem[]; first: PortalPageData['next'] } = $props();
  const labels = useLabels();
  const href = usePageHref();
  const info = $derived([course.released ? labels.t.released(course.released) : '', course.copyright, course.license].filter(Boolean));
</script>

<VersionPicker {course}/>
<section class="grid items-start gap-8 sm:grid-cols-[12rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[14rem_minmax(0,1fr)]">
  <div class="w-40 sm:w-auto"><BookCover title={course.name} authors={course.authors} image={course.image} color={course.color} language={course.language} size="lg"/></div>
  <div class="min-w-0">
    {#if course.subtitle}<p class="text-accent text-sm font-semibold">{course.subtitle}</p>{/if}
    <h1 class="headline ink mt-2 text-4xl leading-[1.05] text-balance sm:text-5xl" lang={course.language}>{course.name}</h1>
    {#if course.authors.length}<p class="text-muted-contrast mt-4 text-lg">{course.authors.join(', ')}</p>{/if}
    <div class="mt-5 flex flex-wrap items-center gap-1.5">
      {#if course.language}<span class="bg-accent/12 text-accent rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase">{course.language}</span>{/if}
      {#each course.tags as tag (tag)}<span class="border-frame text-muted-contrast rounded-full border px-2.5 py-0.5 text-xs">{tag}</span>{/each}
    </div>
    {#if info.length}<p class="text-muted-contrast mt-4 text-xs">{info.join(' · ')}</p>{/if}
    {#if first}
      <a href={href(first.slug)} class="btn-accent mt-7 inline-flex h-12 items-center gap-2 rounded-full px-6 font-semibold transition-transform active:scale-[0.98]">{labels.t.startReading}<Icon icon={ArrowRight} size="4"/></a>
    {/if}
  </div>
</section>

{#if chapters.length}
  <section class="mt-12" aria-labelledby="book-contents">
    <h2 id="book-contents" class="text-muted-contrast text-xs font-semibold tracking-[0.15em] uppercase">{labels.t.contents}</h2>
    <ol class="mt-4 grid gap-2 sm:grid-cols-2">
      {#each chapters as chapter (chapter.slug)}
        <li>
          <a href={href(chapter.slug)} class="border-frame bg-canvas text-canvas-contrast hover:border-accent/50 group flex h-full items-baseline gap-3 rounded-2xl border px-4 py-3.5 transition-colors">
            {#if chapter.chapter !== undefined}<span class="text-accent w-6 shrink-0 font-mono text-sm font-bold">{chapter.chapter}</span>{/if}
            <span class="group-hover:text-accent min-w-0 font-medium leading-snug">{chapter.title}</span>
          </a>
        </li>
      {/each}
    </ol>
  </section>
{/if}
