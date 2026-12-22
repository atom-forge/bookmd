<script lang="ts">
  import { useLabels } from '../labels';
  import type { PortalPageData } from '$lib/portal-page';
  import PageConcepts from './PageConcepts.svelte';
  // On this page: the sections of the page (and what it requires and teaches), beside it on a wide screen.
  let { headings, requires, teaches }: { headings: PortalPageData['page']['headings']; requires: string[]; teaches: string[] } = $props();
  const labels = useLabels();
  const sections = $derived(headings.filter(heading => heading.depth >= 2 && heading.depth <= 3));
</script>

{#if sections.length || requires.length || teaches.length}
  <aside class="sticky top-24 hidden max-h-[calc(100dvh-7rem)] min-w-0 self-start overflow-y-auto overscroll-contain xl:block">
    {#if sections.length}
      <p class="text-muted-contrast mt-2 text-[11px] font-semibold tracking-[0.15em] uppercase">{labels.t.onThisPage}</p>
      <nav class="border-frame mt-3 border-l" aria-label={labels.t.tableOfContents}>
        {#each sections as section (section.id)}
          <a class="text-muted-contrast hover:text-accent hover:border-accent -ml-px block border-l border-transparent py-1.5 text-[13px] leading-snug [overflow-wrap:anywhere] {section.depth === 3 ? 'pl-6' : 'pl-3.5'}" href={`#${section.id}`}>{section.title}</a>
        {/each}
      </nav>
    {/if}
    <PageConcepts {requires} {teaches} class="mt-8"/>
  </aside>
{/if}
