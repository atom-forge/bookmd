<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { base } from '$app/paths';
  import { Icon } from '@atom-forge/ui';
  import { FileText, Search, X } from 'lucide-svelte';

  // Full-text search of the collection, from the Pagefind index the build writes (`pagefind/` in the output). The
  // development server and the local preview have no index: there it says so.
  type Result = { url: string; title: string; book: string; excerpt: string };
  type Pagefind = {
    options(o: Record<string, unknown>): Promise<void>;
    debouncedSearch(q: string, o?: unknown, ms?: number): Promise<{ results: { data(): Promise<{ url: string; excerpt: string; meta: Record<string, string> }> }[] } | null>;
  };

  let dialog: HTMLDialogElement;
  let input = $state<HTMLInputElement>();
  let query = $state('');
  let results = $state<Result[]>([]);
  let status = $state<'idle' | 'searching' | 'done' | 'unavailable'>('idle');
  let pagefind: Pagefind | null = null;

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

  $effect(() => {
    const q = query.trim();
    // only the query starts a search; the status it sets does not
    if (untrack(() => status) === 'unavailable') return;
    if (!q) { results = []; status = 'idle'; return; }
    let stale = false;
    status = 'searching';
    (async () => {
      const pf = await load();
      if (!pf) { status = 'unavailable'; return; }
      const found = await pf.debouncedSearch(q, {}, 200);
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

<svelte:window onkeydown={keydown}/>

<dialog bind:this={dialog} aria-label="Search" class="bg-transparent backdrop:bg-black/50 backdrop:backdrop-blur-sm m-0 h-dvh max-h-none w-full max-w-none border-0 p-0" onclick={(e) => { if (e.target === dialog) close(); }}>
  <div class="border-frame bg-canvas text-canvas-contrast mx-auto mt-[10vh] flex max-h-[75vh] w-[min(42rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border shadow-2xl">
    <div class="border-frame flex items-center gap-3 border-b">
      <span class="text-muted-contrast ml-5 shrink-0"><Icon icon={Search} size="5"/></span>
      <input bind:this={input} bind:value={query} type="search" placeholder="Search the books" aria-label="Search the books" class="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none [&::-webkit-search-cancel-button]:hidden"/>
      <button type="button" class="hover:bg-canvas-contrast/6 mr-3 grid size-10 shrink-0 place-items-center rounded-full" aria-label="Close" onclick={close}><Icon icon={X} size="5"/></button>
    </div>
    <div class="min-h-0 overflow-y-auto" aria-live="polite">
      {#if status === 'unavailable'}
        <p class="text-muted-contrast mx-6 my-8 text-center text-sm">Search works on the published site: the index is made when the site is built.</p>
      {:else if status === 'done' && !results.length}
        <p class="text-muted-contrast mx-6 my-8 text-center text-sm">Nothing found for “{query.trim()}”.</p>
      {:else if results.length}
        <ul class="my-2">
          {#each results as result (result.url)}
            <li>
              <a href={result.url} onclick={close} class="hover:bg-canvas-contrast/5 focus-visible:bg-canvas-contrast/5 mx-2 flex gap-3 rounded-2xl px-4 py-3 outline-none">
                <span class="text-accent mt-1 shrink-0"><Icon icon={FileText} size="4"/></span>
                <span class="min-w-0 space-y-1">
                  <span class="block font-semibold">{result.title}</span>
                  {#if result.book}<span class="text-muted-contrast block text-xs">{result.book}</span>{/if}
                  <span class="text-muted-contrast line-clamp-2 block text-sm [&_mark]:bg-accent/20 [&_mark]:text-canvas-contrast [&_mark]:rounded-sm">{@html result.excerpt}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-muted-contrast mx-6 my-8 text-center text-sm">Type to search every page of every book.</p>
      {/if}
    </div>
  </div>
</dialog>
