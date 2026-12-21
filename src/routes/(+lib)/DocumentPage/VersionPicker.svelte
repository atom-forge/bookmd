<script lang="ts">
  import { History } from 'lucide-svelte';
  import { Icon } from '@atom-forge/ui';
  import { usePageHref } from '../page-href';
  import type { PortalPageData } from '$lib/portal-page';

  // The versions of a book kept by the collection (the version archive): a picker, and on an older version a note
  // that leads to the version the collection shows.
  let { course, select = true }: { course: NonNullable<PortalPageData['course']>; select?: boolean } = $props();
  const href = usePageHref();
  const versions = $derived(course.versions ?? []);
  const shown = $derived(versions.find(v => v.current));
  const name = (v: { label: string; version: string | null; current: boolean }) => `${v.version ?? v.label}${v.current ? ' (current)' : ''}`;
</script>

{#if course.archiveOf && shown}
  <p class="border-accent/30 bg-accent/8 mb-6 flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-3 text-sm">
    <Icon icon={History} size="4"/>
    <span>You are reading an older version of this book ({course.version}).</span>
    <a class="text-accent font-semibold hover:underline" href={href(shown.slug)}>Go to the current version</a>
  </p>
{/if}
{#if select && versions.length > 1}
  <label class="text-muted-contrast mb-6 flex items-center justify-end gap-2 text-sm">
    Version
    <select
      class="border-frame bg-canvas text-canvas-contrast rounded-full border px-3 py-1 text-sm font-medium"
      value={course.slug}
      onchange={event => { location.href = href((event.currentTarget as HTMLSelectElement).value); }}
    >
      {#each versions as v (v.slug)}<option value={v.slug}>{name(v)}</option>{/each}
    </select>
  </label>
{/if}
