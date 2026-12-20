<script lang="ts">
  import type { Theme } from '../../core/theme';
  import { googleFontCss } from './theme-font-url';

  // The collection's own look on every page: its font (copied into the site by the build; straight from Google Fonts in
  // the local preview) and its accent colour, as overrides of the theme's variables.
  let { theme }: { theme: Theme } = $props();

  // white or near-black text on the accent, whichever reads better
  function contrast(hex: string) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff';
  }
  const css = $derived([
    theme.accent ? `:root, .dark { --color-accent: ${theme.accent}; --color-accent-contrast: ${contrast(theme.accent)}; } .bmd-diagram, .dark .bmd-diagram { --bmd-accent: ${theme.accent}; }` : '',
    theme.font ? `:root { --font-heading: "${theme.font}"; } html, body { font-family: "${theme.font}", ui-sans-serif, system-ui, sans-serif; }` : ''
  ].filter(Boolean).join('\n'));
</script>

<svelte:head>
  {#if theme.font}<link rel="stylesheet" href={theme.fontCss || googleFontCss(theme.font)} />{/if}
  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
  {#if css}{@html `<style>${css}</style>`}{/if}
</svelte:head>
