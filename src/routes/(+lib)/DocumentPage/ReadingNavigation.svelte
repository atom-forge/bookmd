<script lang="ts">
  import { useLabels } from '../labels';
  import { usePageHref } from '../page-href';
  import { Icon } from '@atom-forge/ui';
  import { ArrowLeft, ArrowRight } from 'lucide-svelte';
  import type { PortalPageData } from '$lib/portal-page';
  // The previous and the next page in reading order, as two cards at the end of the page.
  let { previous, next }: Pick<PortalPageData, 'previous' | 'next'> = $props();
  const labels = useLabels();
  const href = usePageHref();
</script>

{#if previous || next}
  <nav class="mt-14 grid gap-3 sm:grid-cols-2" aria-label={labels.t.readingOrder}>
    {#if previous}
      <a class="border-frame bg-canvas hover:border-accent/50 group flex min-w-0 flex-col gap-1 rounded-2xl border px-5 py-4 transition-colors" href={href(previous.slug)}>
        <span class="text-muted-contrast flex items-center gap-1.5 text-xs"><Icon icon={ArrowLeft} size="3.5"/>{labels.t.previous}</span>
        <span class="group-hover:text-accent truncate font-semibold">{previous.title}</span>
      </a>
    {:else}<div class="max-sm:hidden"></div>{/if}
    {#if next}
      <a class="border-frame bg-canvas hover:border-accent/50 group flex min-w-0 flex-col items-end gap-1 rounded-2xl border px-5 py-4 text-right transition-colors" href={href(next.slug)}>
        <span class="text-muted-contrast flex items-center gap-1.5 text-xs">{labels.t.next}<Icon icon={ArrowRight} size="3.5"/></span>
        <span class="group-hover:text-accent max-w-full truncate font-semibold">{next.title}</span>
      </a>
    {/if}
  </nav>
{/if}
