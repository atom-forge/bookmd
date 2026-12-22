<script lang="ts">
  import { useLabels } from '../labels';
  import { onMount, tick } from 'svelte';
  import { ProseMarkdown } from '@atom-forge/ui';
  import { mountDiagram, type MountedDiagram } from '$lib/diagrams/index.js';
  import '$lib/diagrams/style.css';
  // `hideTitle`: the page shows the title itself (a book's start page), so the document's own first heading is left out.
  let { html, dark = false, hideTitle = false }: { html: string; dark?: boolean; hideTitle?: boolean } = $props();
  const labels = useLabels();
  let container: HTMLDivElement;
  let mounted = $state(false);
  onMount(() => { mounted = true; });
  $effect(() => {
    const current = html;
    const theme = dark;
    const t = labels.t;
    if (!mounted) return;
    let cancelled = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const diagramsDrawn: MountedDiagram[] = [];
    async function diagrams() {
      await tick();
      if (cancelled || !container) return;
      // Restore the source before rendering again after a theme or route change.
      container.innerHTML = current;
      if (hideTitle && container.firstElementChild?.tagName === 'H1') container.firstElementChild.remove();
      for (const code of container.querySelectorAll<HTMLElement>('pre > code')) {
        const pre = code.parentElement!;
        const wrapper = document.createElement('div');
        wrapper.className = 'not-prose group relative my-6 min-w-0';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = t.copy;
        button.setAttribute('aria-label', t.copyCode);
        button.setAttribute('aria-live', 'polite');
        button.className = 'absolute right-2 top-2 z-10 opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto cursor-pointer rounded border border-frame bg-canvas px-2.5 py-1 text-xs text-canvas-contrast hover:bg-frame focus-visible:outline-2 focus-visible:outline-accent';
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            await navigator.clipboard.writeText(code.textContent || '');
            if (cancelled) return;
            button.textContent = t.copied;
          } catch {
            if (cancelled) return;
            button.textContent = t.copyFailed;
          }
          const timer = setTimeout(() => {
            timers.delete(timer);
            if (cancelled) return;
            button.textContent = t.copy;
            button.disabled = false;
          }, 2000);
          timers.add(timer);
        });
        pre.before(wrapper);
        wrapper.append(pre, button);
        pre.classList.add('!my-0');
        // Highlight.js paints the code element, leaving the pre padding transparent.
        pre.style.backgroundColor = getComputedStyle(code).backgroundColor;
      }
      // A table sits in a scrollable card, so a wide table scrolls inside the card, not the page.
      for (const table of container.querySelectorAll('table')) {
        const card = document.createElement('div');
        card.className = 'table-card';
        table.before(card);
        card.append(table);
      }
      const nodes = [...container.querySelectorAll<HTMLElement>('.mermaid-source')];
      if (!nodes.length) return;
      const { default: mermaid } = await import('mermaid');
      if (cancelled) return;
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true });
      // BookMD's own drawings (flowcharts that wrap to the column, sequence diagrams, pies, timelines), Mermaid's for the rest.
      for (const node of nodes) {
        const source = node.textContent || '';
        node.classList.remove('mermaid-source');
        try {
          const diagram = await mountDiagram(node, source, { mermaid, theme: theme ? 'dark' : 'light' });
          if (cancelled) { diagram.destroy(); return; }
          diagramsDrawn.push(diagram);
        } catch {
          if (cancelled) return;
          node.textContent = source;
          node.classList.add('diagram-error');
          node.setAttribute('title', 'Invalid Mermaid diagram');
        }
      }
    }
    void diagrams();
    return () => {
      cancelled = true;
      for (const timer of timers) clearTimeout(timer);
      for (const diagram of diagramsDrawn) diagram.destroy();
    };
  });
</script>
<ProseMarkdown>
  <div class="w-full min-w-0 text-[16px] leading-[1.8] min-[761px]:text-[16.5px] [&_:is(h1,h2,h3)]:page-heading [&_a]:font-normal [&_:is(h1,h2,h3,h4)]:ink [&_h1]:text-[30px] [&_h1]:leading-[1.1] min-[761px]:[&_h1]:text-[40px] [&_h2]:mt-12 [&_h2]:text-[24px] min-[761px]:[&_h2]:text-[27px] [&_h3]:text-[19px] [&_:is(h2,h3,h4)]:scroll-mt-28 [&_a]:text-accent [&_a]:underline [&_a]:decoration-accent/30 [&_a]:underline-offset-[3px] [&_a:hover]:decoration-accent [&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:bg-canvas-contrast/6 [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-[0.88em] [&_:not(pre)>code]:font-medium [&_:not(pre)>code]:before:content-none [&_:not(pre)>code]:after:content-none [&_img]:rounded-2xl [&_blockquote]:border-l-accent/50 [&_pre]:overflow-x-auto [&_pre]:rounded-2xl [&_pre]:border [&_pre]:border-frame [&_pre_code]:text-[13px] [&_pre_code]:leading-relaxed [&_img]:max-w-full [&_.table-card]:my-6 [&_.table-card]:overflow-x-auto [&_.table-card]:rounded-2xl [&_.table-card]:border [&_.table-card]:border-frame [&_.table-card]:bg-surface [&_.table-card]:shadow-sm [&_table]:m-0 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border-b [&_th]:border-frame [&_th]:bg-muted/40 [&_th]:px-4 [&_th]:py-2.5 [&_th]:font-semibold [&_td]:border-t [&_td]:border-frame [&_td]:px-4 [&_td]:py-2.5 [&_tbody>tr:first-child>td]:border-t-0 [&_:is(th,td)+:is(th,td)]:border-l [&_:is(th,td)+:is(th,td)]:border-frame [&_tbody>tr:hover]:bg-accent/5 [&_:is(th,td)[align=left]]:text-left [&_:is(th,td)[align=center]]:text-center [&_:is(th,td)[align=right]]:text-right [&_.filetree]:my-6 [&_.filetree]:overflow-x-auto [&_.filetree]:rounded-[9px] [&_.filetree]:border [&_.filetree]:border-frame [&_.filetree_ul]:m-0 [&_.filetree_ul]:list-none [&_.filetree_ul]:p-0 [&_.filetree>ul]:m-4 [&_.filetree_ul_ul]:ml-2 [&_.filetree_ul_ul]:border-l [&_.filetree_ul_ul]:border-frame [&_.filetree_ul_ul]:pl-4 [&_.filetree_li]:m-0 [&_.filetree_li]:p-0 [&_.filetree_li]:text-[13px] [&_.filetree_li]:leading-7 [&_.filetree-item]:inline-flex [&_.filetree-item]:items-center [&_.filetree-item]:gap-2 [&_.filetree-icon]:size-4 [&_.filetree-icon]:shrink-0 [&_.filetree-icon]:text-muted-contrast [&_.filetree-folder>.filetree-item>.filetree-icon]:text-accent [&_.filetree-name]:font-mono [&_.filetree-comment]:text-xs [&_.filetree-comment]:text-muted-contrast/60 [&_.filetree-comment]:before:content-['#_'] [&_.filetree-highlight]:rounded [&_.filetree-highlight]:bg-accent/10 [&_.filetree-highlight]:px-1.5 [&_.filetree-more]:text-muted-contrast [&_iframe.math-embed]:my-7 [&_iframe.math-embed]:h-[600px] [&_iframe.math-embed]:w-full [&_iframe.math-embed]:rounded-[10px] [&_iframe.math-embed]:border-0 [&_iframe.youtube]:my-7 [&_iframe.youtube]:aspect-video [&_iframe.youtube]:w-full [&_iframe.youtube]:rounded-[10px] [&_iframe.youtube]:border-0 [&_.mermaid-source]:whitespace-pre-wrap [&_.diagram]:w-full [&_.diagram]:max-w-full [&_.diagram]:overflow-x-auto [&_.diagram]:bg-transparent [&_.diagram_svg]:mx-auto [&_.diagram_svg]:block [&_.diagram_svg]:h-auto [&_.diagram_svg]:max-w-full [&_.diagram-error]:border [&_.diagram-error]:border-error [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:p-2 [&_.callout]:flow-root [&_.callout]:my-6 [&_.callout]:rounded-2xl [&_.callout]:border [&_.callout]:border-frame [&_.callout]:border-l-[3px] [&_.callout]:border-l-blue-500/60 [&_.callout]:bg-blue-500/10 dark:[&_.callout]:bg-blue-400/10
      [&_.callout:is([data-callout=abstract])]:border-l-cyan-500/60 [&_.callout:is([data-callout=abstract])]:bg-cyan-500/10 dark:[&_.callout:is([data-callout=abstract])]:bg-cyan-400/10
      [&_.callout:is([data-callout=question],[data-callout=example])]:border-l-violet-500/60 [&_.callout:is([data-callout=question],[data-callout=example])]:bg-violet-500/10 dark:[&_.callout:is([data-callout=question],[data-callout=example])]:bg-violet-400/10
      [&_.callout:is([data-callout=success],[data-callout=tip])]:border-l-emerald-500/60 [&_.callout:is([data-callout=success],[data-callout=tip])]:bg-emerald-500/10 dark:[&_.callout:is([data-callout=success],[data-callout=tip])]:bg-emerald-400/10
      [&_.callout:is([data-callout=warning])]:border-l-amber-500/60 [&_.callout:is([data-callout=warning])]:bg-amber-500/10 dark:[&_.callout:is([data-callout=warning])]:bg-amber-400/10
      [&_.callout:is([data-callout=danger],[data-callout=failure],[data-callout=bug])]:border-l-rose-500/60 [&_.callout:is([data-callout=danger],[data-callout=failure],[data-callout=bug])]:bg-rose-500/10 dark:[&_.callout:is([data-callout=danger],[data-callout=failure],[data-callout=bug])]:bg-rose-400/10
      [&_.callout:is([data-callout=quote])]:border-l-slate-500/60 [&_.callout:is([data-callout=quote])]:bg-slate-500/10 dark:[&_.callout:is([data-callout=quote])]:bg-slate-400/10
      [&_.callout-title]:text-blue-700 dark:[&_.callout-title]:text-blue-300
      [&_.callout:is([data-callout=abstract])>.callout-title]:text-cyan-700 dark:[&_.callout:is([data-callout=abstract])>.callout-title]:text-cyan-300
      [&_.callout:is([data-callout=question],[data-callout=example])>.callout-title]:text-violet-700 dark:[&_.callout:is([data-callout=question],[data-callout=example])>.callout-title]:text-violet-300
      [&_.callout:is([data-callout=success],[data-callout=tip])>.callout-title]:text-emerald-700 dark:[&_.callout:is([data-callout=success],[data-callout=tip])>.callout-title]:text-emerald-300
      [&_.callout:is([data-callout=warning])>.callout-title]:text-amber-700 dark:[&_.callout:is([data-callout=warning])>.callout-title]:text-amber-300
      [&_.callout:is([data-callout=danger],[data-callout=failure],[data-callout=bug])>.callout-title]:text-rose-700 dark:[&_.callout:is([data-callout=danger],[data-callout=failure],[data-callout=bug])>.callout-title]:text-rose-300
      [&_.callout:is([data-callout=quote])>.callout-title]:text-slate-700 dark:[&_.callout:is([data-callout=quote])>.callout-title]:text-slate-300 [&_.callout]:text-canvas-contrast [&_.callout]:not-italic [&_.callout-title]:flex [&_.callout-title]:items-center [&_.callout-title]:gap-2.5 [&_.callout>div.callout-title]:mx-4 [&_.callout>div.callout-title]:my-3 [&_details.callout>summary]:px-4 [&_details.callout>summary]:py-3 [&_.callout-title]:text-sm [&_.callout-title]:leading-normal [&_.callout-title]:font-semibold [&_.callout-icon]:m-0 [&_.callout-icon]:shrink-0 [&_.callout-icon]:text-inherit [&_.callout-body]:flow-root [&_.callout-body>*]:mx-4 [&_.callout-body>:first-child]:mt-0 [&_.callout-body>:last-child]:mb-3.5 [&_.callout-body:empty]:min-h-3.5 [&_details.callout>summary]:cursor-pointer [&_details.callout>summary]:list-none [&_details.callout>summary::-webkit-details-marker]:hidden [&_details.callout>summary]:after:ml-auto [&_details.callout>summary]:after:size-[7px] [&_details.callout>summary]:after:shrink-0 [&_details.callout>summary]:after:rotate-[-45deg] [&_details.callout>summary]:after:border-r-2 [&_details.callout>summary]:after:border-b-2 [&_details.callout>summary]:after:content-[''] [&_details.callout[open]>summary]:after:rotate-45 [&_.callout-title]:before:[quotes:none] [&_.callout-title]:after:[quotes:none] [&_.callout-body_p]:before:[quotes:none] [&_.callout-body_p]:after:[quotes:none]" bind:this={container}>{@html html}</div>
</ProseMarkdown>
