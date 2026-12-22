<script lang="ts">
  import { useLabels } from './labels';
  import type { Theme } from '../../core/theme';
  // The foot of every page: the collection's own text and links, and (unless the collection hides it) what made the
  // site with a way to support it.
  // `onstatistics`: asks again about the visitor statistics, where they need the reader's consent.
  let { footer, onstatistics }: { footer: Theme['footer']; onstatistics?: () => void } = $props();
  const labels = useLabels();
</script>

{#if footer.text || footer.links.length || onstatistics || footer.bookmd}
  <!-- a card of the same colour, border and width as the bar at the top (SiteHeader) -->
  <footer class="mx-3 mt-16 mb-3 sm:mx-6 sm:mb-6">
    <div class="border-frame bg-canvas/85 text-muted-contrast mx-auto flex max-w-[87rem] flex-col items-center gap-2 rounded-3xl border px-6 py-5 text-xs shadow-lg shadow-black/5 backdrop-blur">
      {#if footer.text || footer.links.length}
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {#if footer.text}<span class="whitespace-pre-line text-center">{footer.text}</span>{/if}
          {#each footer.links as link (link.url)}<a class="hover:text-accent underline-offset-2 hover:underline" href={link.url} rel="noopener">{link.label}</a>{/each}
        </div>
      {/if}
      {#if onstatistics}<button type="button" class="hover:text-accent cursor-pointer underline-offset-2 hover:underline" onclick={onstatistics}>{labels.t.statisticsSettings}</button>{/if}
      {#if footer.bookmd}
        <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <a class="hover:text-accent" href="https://bookmd.atomforge.eu" rel="noopener">{labels.t.builtWith}</a>
          <span aria-hidden="true">·</span>
          <a class="hover:text-accent" href="https://github.com/sponsors/atom-forge" rel="noopener"><span aria-hidden="true">♥</span> {labels.t.support}</a>
        </div>
      {/if}
    </div>
  </footer>
{/if}
