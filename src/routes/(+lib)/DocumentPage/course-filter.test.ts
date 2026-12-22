import { expect, test } from 'bun:test';
import type { Course } from '../../../core/content';
import { filterCourses, highlight, languages, languagesFromQuery, languagesToQuery, searchCourses, searchWords } from './course-filter';

const base: Course = { slug: '', name: '', subtitle: '', authors: [], released: null, copyright: '', license: '', language: 'hu', tags: [], contentTags: [], intro: '', image: null };
const a: Course = { ...base, slug: 'a', language: 'hu', authors: ['Éva'], tags: ['web', 'Kezdő'], contentTags: ['HTML'] };
const b: Course = { ...base, slug: 'b', language: 'en', authors: ['Eva', 'John'], tags: ['web'], contentTags: ['CSS', 'HTML'] };
const c: Course = { ...base, slug: 'c', language: 'en', authors: ['John'], tags: ['kezdo'], contentTags: [] };
const courses = [a, b, c];
const slugs = (list: Course[]) => list.map(course => course.slug);

test('no choice shows every book, the chosen languages are alternatives', () => {
  expect(filterCourses(courses, [])).toBe(courses);
  expect(slugs(filterCourses(courses, ['en']))).toEqual(['b', 'c']);
  expect(slugs(filterCourses(courses, ['en', 'hu']))).toEqual(['a', 'b', 'c']);
});

test('the languages carry the number of their books', () => {
  expect(languages(courses, ['en'])).toEqual([{ key: 'en', label: 'en', count: 2, selected: true }, { key: 'hu', label: 'hu', count: 1, selected: false }]);
});

test('the search finds by title first, then by author, then by tags', () => {
  const css = { ...base, slug: 'css', name: 'Modern CSS', tags: ['css'] };
  const eva = { ...base, slug: 'eva', name: 'Éva könyve' };
  const find = (text: string) => {
    const found = searchCourses([b, css, eva, c], searchWords(text));
    return { title: found.title.map(hit => hit.course.slug), author: found.author.map(hit => [hit.course.slug, ...hit.authors]), tags: found.tags.map(hit => [hit.course.slug, ...hit.authors, ...hit.tags]) };
  };
  expect(find('css')).toEqual({ title: ['css'], author: [], tags: [['b', 'CSS']] });
  expect(find('EVA')).toEqual({ title: ['eva'], author: [['b', 'Eva']], tags: [] });
  expect(find('KEZDŐ')).toEqual({ title: [], author: [], tags: [['c', 'kezdo']] });
  expect(find('john  web')).toEqual({ title: [], author: [], tags: [['b', 'John', 'web']] });
  expect(find('css nope')).toEqual({ title: [], author: [], tags: [] });
  expect(find(' ')).toEqual({ title: [], author: [], tags: [] });
});

test('the found words are marked in the original text', () => {
  expect(highlight('Kezdő könyv', ['kezdo'])).toEqual([{ text: 'Kezdő', hit: true }, { text: ' könyv', hit: false }]);
  expect(highlight('TypeScript', ['script', 'type'])).toEqual([{ text: 'TypeScript', hit: true }]);
  expect(highlight('UI', [])).toEqual([{ text: 'UI', hit: false }]);
});

test('the languages survive a round trip through the query string, unknown ones are dropped', () => {
  const query = languagesToQuery(['en', 'hu'], new URLSearchParams('keep=1'));
  expect(query.get('keep')).toBe('1');
  expect(languagesFromQuery(query, courses)).toEqual(['en', 'hu']);
  expect(languagesFromQuery(new URLSearchParams('lang=nope&lang=en&lang=en'), courses)).toEqual(['en']);
});

test('a language only the front page\'s text has can be chosen, and hides no book', () => {
  expect(languages(courses, ['de'], ['en', 'de']).map(({ key, count, selected }) => [key, count, selected])).toEqual([['de', 0, true], ['en', 2, false], ['hu', 1, false]]);
  expect(languages(courses, [], ['de']).map(language => language.key)).toEqual(['en', 'hu']);
  expect(filterCourses(courses, ['de'])).toBe(courses);
  expect(languagesFromQuery(new URLSearchParams('lang=de'), courses, ['en', 'de'])).toEqual(['de']);
});
