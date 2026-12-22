<script lang="ts">
  import { useLabels } from './labels';
  import { onMount, tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { Icon, Switch, getThemeManager } from '@atom-forge/ui';
  import { Menu, Moon, Search, Sun } from 'lucide-svelte';
  import logoLight from '$lib/logo/bookmd-lightbg.svg';
  import logoDark from '$lib/logo/bookmd-darkbg.svg';
  import { usePageHref } from './page-href';
  import type { BoxMorph } from './box-morph.svelte';
  import type { PortalPageData } from '$lib/portal-page';

  // The bar of every page, floating over it: the collection (logo and its name), the open book, search, theme; on a
  // narrow screen the button of the book's contents. `attached`: it is the top of the box right below it;
  // `morph` is the shape between the two.
  let { branding = '', logo = null, course = null, attached = false, morph, onmenu, onsearch }: {
    branding?: string; logo?: string | null; course?: PortalPageData['course']; attached?: boolean; morph?: BoxMorph; onmenu?: () => void; onsearch: () => void;
  } = $props();
  const labels = useLabels();
  const theme = getThemeManager();
  let ready = $state(false);
  onMount(async () => { await tick(); ready = true; });
  const href = usePageHref();
</script>

<header class="pointer-events-none sticky top-0 z-30 px-3 pt-3 sm:px-6">
  <!-- as wide as the page's content (90rem with its 1.5rem margins), not the whole window -->
  <div class="pointer-events-auto relative mx-auto flex max-w-[87rem] h-16 items-center gap-2 border border-transparent sm:gap-3">
    <!-- the shape of the bar, apart from what is on it, so it can stretch -->
    {#if morph?.moving}
      <div class="border-frame absolute -z-10 border shadow-lg shadow-black/5 backdrop-blur {attached ? 'bg-canvas' : 'bg-canvas/85'}" style:inset="-1px {-1 - morph.bulge}px {-1 - morph.tail}px" style:border-radius="{morph.radius}px" aria-hidden="true"></div>
    {:else}
      <div class="border-frame absolute -inset-px -z-10 border {attached ? 'bg-canvas rounded-t-3xl border-b-0' : 'bg-canvas/85 rounded-full shadow-lg shadow-black/5 backdrop-blur'}" aria-hidden="true"></div>
    {/if}
    {#if course && onmenu}
      <button type="button" class="hover:bg-canvas-contrast/6 ml-2.5 grid size-11 shrink-0 place-items-center rounded-full lg:hidden" aria-label={labels.t.contents} onclick={onmenu}><Icon icon={Menu} size="5"/></button>
    {/if}
    <a class="flex min-w-0 shrink-0 flex-col justify-center hover:opacity-90 {course && onmenu ? 'ml-1 lg:ml-6' : 'ml-6'}" href={href('')} title={labels.t.allBooks}>
      {#if logo}
        <img src={logo} alt={branding || 'Logo'} class="h-8 max-w-44 w-auto self-start object-contain"/>
      {:else}
        <img src={logoLight} alt="BookMD" class="h-6 w-auto self-start dark:hidden"/>
        <img src={logoDark} alt="BookMD" class="hidden h-6 w-auto self-start dark:block"/>
      {/if}
    </a>
    <!-- the collection's name (without its own logo) sits above the open book's title; the BookMD logo stands alone -->
    {#if course}
      <span class="bg-frame mx-2 hidden h-7 w-px shrink-0 sm:block" aria-hidden="true"></span>
      <a class="hidden min-w-0 flex-col justify-center sm:flex" href={href(course.slug)} title={course.name}>
        {#if branding && !logo}<span class="text-muted-contrast truncate text-[10px] leading-tight tracking-wide uppercase">{branding}</span>{/if}
        <span class="flex min-w-0 items-baseline gap-2">
          <span class="ink truncate font-semibold">{course.name}</span>
          {#if course.subtitle}<span class="text-muted-contrast hidden truncate text-sm md:inline">{course.subtitle}</span>{/if}
        </span>
      </a>
    {:else if branding && !logo && !attached}
      <!-- not on top of the front page's box, where the title says it -->
      <span in:fade={{ duration: 150 }} class="bg-frame mx-2 hidden h-7 w-px shrink-0 sm:block" aria-hidden="true"></span>
      <a in:fade={{ duration: 150 }} class="text-muted-contrast hidden min-w-0 truncate text-xs tracking-wide uppercase sm:block" href={href('')}>{branding}</a>
    {/if}
    <div class="mr-2.5 ml-auto flex shrink-0 items-center gap-1">
      <button type="button" class="border-frame text-muted-contrast hover:text-canvas-contrast hover:border-canvas-contrast/30 flex h-10 items-center gap-2 rounded-full border sm:w-56 sm:px-3.5 max-sm:w-10 max-sm:justify-center" onclick={onsearch} aria-label={course ? labels.t.searchBook : labels.t.search}>
        <Icon icon={Search} size="4"/>
        <span class="hidden text-sm whitespace-nowrap sm:inline">{course ? labels.t.searchBook : labels.t.search}</span>
        <kbd class="border-frame ml-auto hidden rounded border px-1.5 font-sans text-[11px] sm:inline">/</kbd>
      </button>
      <!-- drawn when the saved theme is known, so it never shows the wrong side; its label is only for screen readers;
           its thumb is white in both themes, so the icon's colour is fixed -->
      <span class="mx-2 flex h-10 w-11 items-center">
        {#if ready}<Switch bind:value={theme.dark} label={labels.t.darkTheme} icons={{ on: Moon, off: Sun }} class="h-10 [&>span]:sr-only [&_svg]:size-3.5 [&_svg]:text-stone-600"/>{/if}
      </span>
    </div>
  </div>
</header>
