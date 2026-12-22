<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { base } from '$app/paths';
  import { Icon } from '@atom-forge/ui';
  import { BookOpen, FileText, Search, X } from 'lucide-svelte';
  import { usePageHref } from './page-href';
  import { highlight, searchCourses, searchWords } from './DocumentPage/course-filter';
  import type { Course } from '../../core/content';

  // The search of the open book (`book`), or else of the whole collection: there it lists the books found by their title,
  // by their author and by their tags (`courses`), then the pages. The pages come from the Pagefind index the build writes (`pagefind/` in the output). The
  // development server and the local preview have no index: there it says so.
  type Result = { url: string; title: string; book: string; excerpt: string };
  type Pagefind = {
    options(o: Record<string, unknown>): Promise<void>;
    debouncedSearch(q: string, o?: unknown, ms?: number): Promise<{ results: { data(): Promise<{ url: string; excerpt: string; meta: Record<string, string> }> }[] } | null>;
  };

  let { book = null, courses = [] }: { book?: { slug: string; name: string } | null; courses?: Course[] } = $props();
  const slug = $derived(book?.slug);
  const label = $derived(book ? `Search in ${book.name}` : 'Search the books');
  let dialog: HTMLDialogElement;
  let list = $state<HTMLDivElement>();
  const href = usePageHref();
  let input = $state<HTMLInputElement>();
  let query = $state('');
  let results = $state<Result[]>([]);
  let status = $state<'idle' | 'searching' | 'done' | 'unavailable'>('idle');
  let pagefind: Pagefind | null = null;
  const words = $derived(searchWords(query));
  const found = $derived(searchCourses(courses, words));
  const books = $derived([
    { title: 'In the title', items: found.title }, { title: 'By the author', items: found.author }, { title: 'In the tags', items: found.tags }
  ].filter(section => section.items.length));

  async function load(): Promise<Pagefind | null> {
    if (pagefind) return pagefind;
    try {
      const url = `${base}/pagefind/pagefind.js`;
      pagefind = (await import(/* @vite-ignore */ url)) as Pagefind;
      await pagefind.options({ baseUrl: `${base}/` });
      return pagefind;
    } catch {
      return null;
    }
  }

  export async function open() {
    dialog.showModal();
    await tick();
    input?.select();
    if (!(await load())) status = 'unavailable';
  }
  function close() { dialog.close(); }
  // The arrows walk the field and the results; Enter in the field opens the first result.
  function walk(event: KeyboardEvent) {
    if (event.isComposing) return;
    // a search field keeps the first Escape to clear itself; here it closes the search
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    const links = [...(list?.querySelectorAll('a') ?? [])];
    if (event.key === 'Enter' && event.target === input && (status === 'done' || books.length)) { event.preventDefault(); links[0]?.click(); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = links.indexOf(document.activeElement as HTMLAnchorElement) + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) input?.focus();
    else links[Math.min(next, links.length - 1)]?.focus();
  }

  $effect(() => {
    const q = query.trim();
    const filters = slug ? { filters: { book: slug } } : {};
    // only the query starts a search; the status it sets does not
    if (untrack(() => status) === 'unavailable') return;
    if (!q) { results = []; status = 'idle'; return; }
    let stale = false;
    status = 'searching';
    (async () => {
      const pf = await load();
      if (!pf) { status = 'unavailable'; return; }
      const found = await pf.debouncedSearch(q, filters, 200);
      if (stale || !found) return;
      const data = await Promise.all(found.results.slice(0, 12).map(r => r.data()));
      if (stale) return;
      results = data.map(d => ({ url: d.url, title: d.meta.title ?? d.url, book: d.meta.book ?? '', excerpt: d.excerpt }));
      status = 'done';
    })();
    return () => { stale = true; };
  });

  // `/` or Ctrl/Cmd+K opens the search anywhere but in a field.
  function keydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    const typing = target.closest('input, textarea, [contenteditable="true"]');
    if ((event.key === '/' && !typing) || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))) {
      event.preventDefault();
      if (!dialog.open) void open();
    }
  }
</script>

{#snippet marked(value: string)}{#each highlight(value, words) as part}{#if part.hit}<mark class="bg-accent/20 rounded-sm text-inherit">{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}

<svelte:window onkeydown={keydown}/>

<dialog bind:this={dialog} aria-label="Search" class="bg-transparent backdrop:bg-black/50 backdrop:backdrop-blur-sm m-0 h-dvh max-h-none w-full max-w-none border-0 p-0" onkeydown={walk} onclick={(e) => { if (e.target === dialog) close(); }}>
  <div class="border-frame bg-canvas text-canvas-contrast mx-auto mt-[10vh] flex max-h-[75vh] w-[min(42rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border shadow-2xl">
    <div class="border-frame flex items-center gap-3 border-b">
      <span class="text-muted-contrast ml-5 shrink-0"><Icon icon={Search} size="5"/></span>
      <input bind:this={input} bind:value={query} type="search" placeholder={label} aria-label={label} class="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none [&::-webkit-search-cancel-button]:hidden"/>
      <button type="button" class="hover:bg-canvas-contrast/6 mr-3 grid size-10 shrink-0 place-items-center rounded-full" aria-label="Close" onclick={close}><Icon icon={X} size="5"/></button>
    </div>
    <div bind:this={list} class="min-h-0 overflow-y-auto" aria-live="polite">
      {#each books as section (section.title)}
        <h2 class="text-muted-contrast mx-6 mt-4 text-xs font-semibold">{section.title}</h2>
        <ul class="mt-1 last:mb-2">
          {#each section.items as { course, authors, tags } (course.slug)}
            <li>
              <a href={href(course.slug)} onclick={close} class="hover:bg-canvas-contrast/5 focus-visible:bg-canvas-contrast/5 mx-2 flex gap-3 rounded-2xl px-4 py-2.5 !outline-none">
                <span class="text-accent mt-1 shrink-0"><Icon icon={BookOpen} size="4"/></span>
                <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="font-semibold">{@render marked(course.name)}</span>
                  {#if course.subtitle}<span class="text-muted-contrast truncate text-sm">{course.subtitle}</span>{/if}
                  {#each authors as author (author)}<span class="text-sm">{@render marked(author)}</span>{/each}
                  {#each tags as tag (tag)}<span class="border-frame rounded-full border px-2 text-xs leading-5">{@render marked(tag)}</span>{/each}
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {/each}
      {#if status === 'unavailable'}
        <p class="text-muted-contrast mx-6 my-8 text-center text-sm">The pages can be searched on the published site: the index is made when the site is built.</p>
      {:else if status === 'done' && !results.length}
        {#if !books.length}<p class="text-muted-contrast mx-6 my-8 text-center text-sm">Nothing found for “{query.trim()}”{book ? ` in ${book.name}` : ''}.</p>{/if}
      {:else if results.length}
        {#if !book}<h2 class="text-muted-contrast mx-6 mt-4 text-xs font-semibold">In the pages</h2>{/if}
        <ul class="mt-1 mb-2">
          {#each results as result (result.url)}
            <li>
              <a href={result.url} onclick={close} class="hover:bg-canvas-contrast/5 focus-visible:bg-canvas-contrast/5 mx-2 flex gap-3 rounded-2xl px-4 py-3 outline-none">
                <span class="text-accent mt-1 shrink-0"><Icon icon={FileText} size="4"/></span>
                <span class="min-w-0 space-y-1">
                  <span class="block font-semibold">{result.title}</span>
                  {#if result.book && !book}<span class="text-muted-contrast block text-xs">{result.book}</span>{/if}
                  <span class="text-muted-contrast line-clamp-2 block text-sm [&_mark]:bg-accent/20 [&_mark]:text-canvas-contrast [&_mark]:rounded-sm">{@html result.excerpt}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-muted-contrast mx-6 my-8 text-center text-sm">{book ? `Type to search the pages of ${book.name}.` : 'Type to search the titles, the authors, the tags and every page of the books.'}</p>
      {/if}
    </div>
  </div>
</dialog>
