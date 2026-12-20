<script lang="ts">
  // A book shown as a book: a cover with a spine on the left. The cover is the book's image (`image`), else its colour
  // (`color`), else a colour drawn from the title; without an image the title and the authors are printed on it.
  let { title, authors = [], image = null, color = null, language = '', size = 'md' }: {
    title: string; authors?: string[]; image?: string | null; color?: string | null; language?: string; size?: 'md' | 'lg';
  } = $props();
  // the same title always gets the same hue
  const hue = $derived([...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17));
  const base = $derived(color ?? `hsl(${hue} 55% 38%)`);
  let broken = $state(false);
</script>

<div class="cover relative overflow-hidden shadow-lg shadow-black/25 [container-type:inline-size]" style="--base: {base}" lang={language || undefined}>
  {#if image && !broken}
    <img src={image} alt="" loading="lazy" class="absolute inset-0 size-full object-cover" onerror={() => (broken = true)}/>
    <span class="spine absolute inset-y-0 left-0 w-3"></span>
  {:else}
    <span class="spine absolute inset-y-0 left-0 w-3"></span>
    <div class="relative flex h-full flex-col justify-between p-[9cqw] pl-[13cqw]">
      <span class="h-px w-10 bg-white/50"></span>
      <div class="space-y-2">
        <p class="title headline line-clamp-5 leading-[1.1] text-white {size === 'lg' ? 'text-[11cqw]' : 'text-[9.5cqw]'}">{title}</p>
        {#if authors.length}<p class="text-[6cqw] text-white/80">{authors.join(', ')}</p>{/if}
      </div>
      <span class="font-mono text-[4.5cqw] tracking-[0.2em] text-white/60 uppercase">BookMD</span>
    </div>
  {/if}
</div>

<style>
  .cover {
    aspect-ratio: 3 / 4;
    border-radius: 2px 12px 12px 2px;
    clip-path: inset(0 round 2px 12px 12px 2px);
    background:
      radial-gradient(120% 80% at 100% 0%, color-mix(in oklab, var(--base), white 35%), transparent 60%),
      linear-gradient(160deg, var(--base), color-mix(in oklab, var(--base), black 45%));
  }
  .title {
    hyphens: auto;
    overflow-wrap: break-word;
  }
  .spine {
    background: linear-gradient(to right, rgb(0 0 0 / 0.35), rgb(255 255 255 / 0.12) 60%, rgb(0 0 0 / 0.2));
  }
</style>
