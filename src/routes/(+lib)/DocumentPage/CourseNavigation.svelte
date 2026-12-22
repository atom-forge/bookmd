<script lang="ts">
  import { useLabels } from '../labels';
  import { onMount, tick, untrack } from 'svelte';
  import { usePageHref } from '../page-href';
  import { Icon } from '@atom-forge/ui';
  import { ArrowLeft, X } from 'lucide-svelte';
  import type { NavItem } from '../../../core/content';
  import { courseMenu, courseOpenPath } from '$lib/course-menu';
  import Tree from './CourseNavigation/Tree.svelte';
  let { items, courseSlug, courseName, activeSlug, contextSlug }: {
    items: NavItem[]; courseSlug: string; courseName: string; activeSlug: string; contextSlug: string;
  } = $props();
  const labels = useLabels();
  const href = usePageHref();
  const root = $derived(courseMenu(items, courseSlug));
  let openPath = $state<string[]>(untrack(() => courseOpenPath(items, contextSlug, courseSlug)));
  let dialog: HTMLDialogElement;
  // The control that opened the panel on a narrow screen gets the focus back when it closes.
  let trigger: HTMLElement | null = null;
  let opened = $state(false);
  const prefix = $props.id();
  $effect(() => { openPath = courseOpenPath(items, contextSlug, courseSlug); });
  $effect(() => { activeSlug; untrack(() => { if (opened) close(); }); });
  function select(slug: string, mobile: boolean) {
    // A repeated click on the active link must also restore its open path.
    openPath = courseOpenPath(items, slug, courseSlug);
    if (mobile) close();
  }
  function close() { dialog?.close(); }
  function closed() { opened = false; if (trigger?.getClientRects().length) trigger.focus(); }
  export async function show() {
    trigger = document.activeElement as HTMLElement | null;
    openPath = courseOpenPath(items, contextSlug, courseSlug);
    opened = true;
    dialog.showModal();
    await tick();
    dialog.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }
  $effect(() => {
    if (!opened) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = previous; };
  });
  onMount(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const resize = () => { if (media.matches) close(); };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  });
</script>

{#snippet navigation(mobile: boolean)}
  <nav class="my-2 min-w-0" aria-label={labels.t.bookContents}>
    <a class="mx-0 mb-3 flex min-w-0 items-center gap-1.5 rounded px-2 py-2 text-xs text-muted-contrast hover:text-canvas-contrast focus-visible:outline-2 focus-visible:outline-accent" href={href('')}><Icon icon={ArrowLeft} size="4"/>{labels.t.allBooks}</a>
    {#if root}
      <a class="mb-3 flex min-w-0 items-baseline gap-1.5 rounded px-2 py-2 text-[13px] leading-relaxed font-semibold text-canvas-contrast [overflow-wrap:anywhere] hover:text-accent focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:bg-accent/10 aria-[current=page]:text-accent" href={href(courseSlug)} aria-current={activeSlug === courseSlug ? 'page' : undefined} onclick={() => select(courseSlug, mobile)}>
        {#if root.chapter !== undefined}
          <span class="shrink-0 whitespace-nowrap text-[10px] font-normal text-muted-contrast">{root.chapter}</span>
        {/if}
        <span class="min-w-0">{root.title}</span>
      </a>
      <Tree nodes={root.children} {openPath} {activeSlug} select={(slug) => select(slug, mobile)} prefix={`${prefix}-${mobile ? 'mobile' : 'desktop'}`}/>
    {/if}
  </nav>
{/snippet}

<aside class="sticky top-24 hidden max-h-[calc(100dvh-7rem)] min-w-0 self-start overflow-y-auto overscroll-contain lg:block">
  {@render navigation(false)}
</aside>
<dialog bind:this={dialog} id={`${prefix}-panel`} aria-label={labels.t.bookContents} class="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent text-canvas-contrast backdrop:bg-black/50" onclose={closed} onclick={(event) => { if (event.target === dialog) close(); }}>
  <div class="m-2 flex h-[calc(100%-1rem)] w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl border border-frame bg-canvas shadow-xl">
    <div class="mx-4 mt-4 mb-2 flex shrink-0 items-start justify-between gap-3">
      <h2 class="min-w-0 text-base font-semibold [overflow-wrap:anywhere]">{courseName}</h2>
      <button class="grid size-10 shrink-0 place-items-center rounded hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent" aria-label={labels.t.closeContents} onclick={close}><X size={24} aria-hidden="true"/></button>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">{@render navigation(true)}</div>
  </div>
</dialog>
