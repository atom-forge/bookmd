import { basename } from './paths';

/** A language as the front page's text versions name it: `hu`, or with a region `pt-BR`. */
export const languagePattern = /^[a-z]{2}(?:-[a-z]{2})?$/i;

/** The front page's text in another language than the collection's own. */
export type Translation = { language: string; title: string; html: string; text: string };

/** The files next to the collection's entry file with its text in other languages: `books.hu.md` belongs to `books.md`. */
export function translationFiles(entry: string, names: string[]): { language: string; name: string }[] {
  const stem = basename(entry).replace(/\.md$/i, '');
  return names.flatMap(name => {
    const language = name.startsWith(`${stem}.`) && /\.md$/i.test(name) ? name.slice(stem.length + 1, -3) : '';
    return languagePattern.test(language) ? [{ language, name }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
