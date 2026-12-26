import type { Labels } from '../../labels';

/** Puts a copy button on every code block; returns the cleanup. */
export function addCopyButtons(container: HTMLElement, t: Labels): () => void {
  let cancelled = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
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
  return () => { cancelled = true; for (const timer of timers) clearTimeout(timer); };
}
