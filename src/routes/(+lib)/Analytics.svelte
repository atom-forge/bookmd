<script lang="ts">
  import { tick } from 'svelte';
  import type { Analytics } from '../../core/analytics';
  import { answer, consent, follow, measure } from './measure.svelte';
  import { useLabels } from './labels';

  // Counts the page for the collection's owner, and asks first where that needs the reader's consent. Refusing is as
  // easy as accepting, and the foot of every page brings the question back.
  let { analytics, slug }: { analytics: Analytics; slug: string } = $props();
  const labels = useLabels();
  let box = $state<HTMLElement>();
  $effect(() => {
    void slug;
    // the title of the new page is in place by then
    void tick().then(() => measure(analytics));
  });
  // the two answers look the same: neither is the easier one
  const button = 'border-canvas-contrast/40 hover:bg-canvas-contrast/6 shrink-0 cursor-pointer rounded-full border px-4 py-1.5 font-medium max-sm:grow';
  export async function ask() {
    consent.asking = true;
    await tick();
    box?.focus();
  }
</script>

<svelte:window onstorage={event => follow(analytics, event)}/>

{#if consent.asking && analytics.provider === 'google'}
  <!-- room under the footer, so that the question does not cover it at the end of the page -->
  <div class="h-40 shrink-0 sm:h-24"></div>
  <section bind:this={box} tabindex="-1" aria-label={labels.t.statistics} class="border-frame bg-surface fixed inset-x-3 bottom-3 z-40 mx-auto flex w-fit max-w-4xl flex-col rounded-3xl border text-sm shadow-xl shadow-black/20 outline-none sm:bottom-6 sm:flex-row sm:items-center">
    <p class="text-muted-contrast mx-5 mt-3 sm:mr-0 sm:mb-3">
      {labels.t.statisticsText}
      <a class="text-canvas-contrast underline! underline-offset-2" href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">{labels.t.statisticsMore}</a>
    </p>
    <div class="mx-3 my-3 flex shrink-0 gap-2 sm:ml-4">
      <button type="button" class={button} onclick={() => answer(analytics, false)}>{labels.t.refuse}</button>
      <button type="button" class={button} onclick={() => answer(analytics, true)}>{labels.t.accept}</button>
    </div>
  </section>
{/if}
