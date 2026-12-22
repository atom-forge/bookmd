<script lang="ts">
  import { useLabels } from '../labels';
  import { usePageHref } from '../page-href';
  import { Icon } from '@atom-forge/ui';
  import { ChevronRight } from 'lucide-svelte';
  import type { PortalPageData } from '$lib/portal-page';
  // Where the page is in the book: its ancestors, on one line above the page.
  let { page, path }: { page: PortalPageData['page']; path: PortalPageData['breadcrumb'] } = $props();
  const labels = useLabels();
  const parents = $derived(page.inTree ? path.slice(0, -1) : path);
  const href = usePageHref();
</script>

{#if parents.length}
  <nav class="text-muted-contrast mb-6 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px]" aria-label={labels.t.breadcrumb}>
    {#each parents as item, i (item.slug)}
      {#if i}<span aria-hidden="true" class="opacity-50"><Icon icon={ChevronRight} size="3.5"/></span>{/if}
      <a class="hover:text-accent max-w-[40ch] truncate" href={href(item.slug)} title={item.title}>{#if item.chapter !== undefined}<span class="mr-1 font-mono text-[11px] opacity-70">{item.chapter}</span>{/if}{item.title}</a>
    {/each}
  </nav>
{/if}
