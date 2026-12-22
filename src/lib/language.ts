const primary = (language: string) => language.toLowerCase().split('-')[0];

/**
 * The first wanted language the collection has a text in, else its own (the first one). `hu-HU` finds `hu` too, but an
 * exact match goes first. `wanted` is in order of preference; empty items are skipped.
 */
export function chooseLanguage(languages: string[], wanted: (string | null | undefined)[]): string | null {
  for (const want of wanted) {
    if (!want) continue;
    const found = languages.find(language => language.toLowerCase() === want.toLowerCase())
      ?? languages.find(language => primary(language) === primary(want));
    if (found) return found;
  }
  return languages[0] ?? null;
}
