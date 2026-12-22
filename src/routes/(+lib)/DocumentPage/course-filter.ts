import { normalizeTag, type Course } from '../../../core/content';

export type Language = { key: string; label: string; count: number; selected: boolean };
const languageOf = (course: Course) => normalizeTag(course.language);

/** The books in one of the chosen languages (normalized keys); no choice shows every book. */
export const filterCourses = (courses: Course[], chosen: string[]): Course[] =>
  chosen.length ? courses.filter(course => chosen.includes(languageOf(course))) : courses;

/** The languages of the books, with the number of books in each. */
export function languages(courses: Course[], chosen: string[]): Language[] {
  const known = new Map<string, string>();
  for (const course of courses) if (course.language && !known.has(languageOf(course))) known.set(languageOf(course), course.language);
  return [...known].map(([key, label]) => ({ key, label, selected: chosen.includes(key), count: filterCourses(courses, [key]).length }))
    .sort((a, b) => a.label.localeCompare(b.label, 'hu'));
}

export function languagesToQuery(chosen: string[], search: URLSearchParams = new URLSearchParams()): URLSearchParams {
  search.delete('lang');
  for (const key of chosen) search.append('lang', key);
  return search;
}
/** The chosen languages of a query string; a language that no book has is dropped. */
export function languagesFromQuery(search: URLSearchParams, courses: Course[]): string[] {
  return [...new Set(search.getAll('lang'))].filter(key => filterCourses(courses, [key]).length);
}

/** A book the search found, with its authors and tags that matched. */
export type Hit = { course: Course; authors: string[]; tags: string[] };
export type Found = { title: Hit[]; author: Hit[]; tags: Hit[] };

export const searchWords = (text: string) => normalizeTag(text).split(' ').filter(Boolean);

/** By title first, then by author, then by tags. Every word must match; the last field that was needed decides the group. */
export function searchCourses(courses: Course[], words: string[]): Found {
  const found: Found = { title: [], author: [], tags: [] };
  if (!words.length) return found;
  const hits = (labels: string[]) => labels.filter(label => words.some(word => normalizeTag(label).includes(word)));
  for (const course of courses) {
    const authors = hits(course.authors), tags = hits([...course.tags, ...course.contentTags]);
    const has = (labels: string[]) => words.every(word => labels.some(label => normalizeTag(label).includes(word)));
    if (has([course.name])) found.title.push({ course, authors: [], tags: [] });
    else if (has([course.name, ...authors])) found.author.push({ course, authors, tags: [] });
    else if (has([course.name, ...authors, ...tags])) found.tags.push({ course, authors, tags });
  }
  return found;
}

/** The text cut at the found words, so that they can be marked; case and accents do not count. */
export function highlight(text: string, words: string[]): { text: string; hit: boolean }[] {
  const letters = [...text];
  let plain = '';
  const origin: number[] = [];
  letters.forEach((letter, index) => { for (const unit of letter.toLocaleLowerCase('hu').normalize('NFD').replace(/\p{M}/gu, '').split('')) { plain += unit; origin.push(index); } });
  const hits = new Set<number>();
  for (const word of words.filter(Boolean)) for (let at = plain.indexOf(word); at >= 0; at = plain.indexOf(word, at + 1)) for (let i = at; i < at + word.length; i++) hits.add(origin[i]);
  const parts: { text: string; hit: boolean }[] = [];
  letters.forEach((letter, index) => {
    const hit = hits.has(index), last = parts.at(-1);
    if (last && last.hit === hit) last.text += letter; else parts.push({ text: letter, hit });
  });
  return parts;
}
