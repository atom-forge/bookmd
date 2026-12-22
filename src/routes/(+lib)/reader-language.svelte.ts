import { base } from '$app/paths';

/** The language the reader sees the site in; null until the browser is asked (never set while prerendering). */
export const reader = $state<{ language: string | null }>({ language: null });

export const languageKey = `portal:language:${base}`;
export function savedLanguage(): string | null {
  try { return localStorage.getItem(languageKey); } catch { return null; }
}
export function saveLanguage(language: string) {
  reader.language = language;
  try { localStorage.setItem(languageKey, language); } catch { /* it still holds until the page is left */ }
}
