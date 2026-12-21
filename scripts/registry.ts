import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { bookListKey } from '../src/core/book-list';
import { isSourceRef, parseSourceRef } from '../src/core/source-ref';

/** An older version of a Git book that the collection keeps (the version archive): its label, version and source. */
export type ArchivedVersion = { label: string; version: string; value: string };

/**
 * One item of the `books` (or older `courses`) list: the text as written, and for a Git book the slug, the version it
 * shows and the older versions the collection keeps.
 */
export type RegistryEntry = { value: string; slug?: string; version?: string; archive?: ArchivedVersion[] };

const itemKeys = new Set(['source', 'slug', 'version', 'archive']);
/** An archive label: `v2` or `v2.5`; it is also the version's address under the book. */
export const archiveLabelPattern = /^v\d{1,6}(?:\.\d{1,6})?$/;

/**
 * The list of books in the collection's entry file. An item is a string (a local reference or a Git source) or,
 * for a Git book, an object `{ source, slug?, version?, archive? }`: the address of the book in the collection, the
 * version it shows (e.g. `2.5`), and the older versions kept besides it (`[{ label: v1, version: '1.68', source }]`),
 * built under `/<book>/<label>/`. The BookMD registry writes these.
 */
export async function registryEntries(contentRoot: string, entrypoint: string): Promise<RegistryEntry[]> {
  const text = await readFile(resolve(contentRoot, entrypoint), 'utf8');
  const match = text.match(/^\uFEFF?---\r?\n((?:[^\n]*\n)*?)---(?:\r?\n|$)/);
  const metadata = match ? parseYaml(match[1]) : null;
  const key = bookListKey(metadata, entrypoint);
  const list = metadata?.[key];
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new Error(`Invalid ${key} in ${entrypoint}`);
  const invalid = (why: string) => new Error(`Invalid ${key} in ${entrypoint}: ${why}`);
  return list.map((item): RegistryEntry => {
    if (typeof item === 'string') return { value: item };
    const object = item !== null && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : null;
    if (!object || typeof object.source !== 'string' || Object.keys(object).some(name => !itemKeys.has(name)) || (object.slug !== undefined && typeof object.slug !== 'string') || (object.version !== undefined && typeof object.version !== 'string')) {
      throw invalid('an item is a quoted string, or an object with "source" and optionally "slug", "version" and "archive"');
    }
    if (!isSourceRef(object.source)) throw invalid(`"slug", "version" and "archive" can only be given to a book from Git (${object.source})`);
    const entry: RegistryEntry = { value: object.source };
    const slug = typeof object.slug === 'string' ? object.slug.trim() : '';
    if (slug) entry.slug = slug;
    const version = typeof object.version === 'string' ? object.version.trim() : '';
    if (version) entry.version = version;
    if (object.archive !== undefined) {
      if (!Array.isArray(object.archive)) throw invalid(`"archive" is a list (${object.source})`);
      entry.archive = object.archive.map(kept => {
        const k = kept !== null && typeof kept === 'object' && !Array.isArray(kept) ? kept as Record<string, unknown> : null;
        if (!k || typeof k.label !== 'string' || !archiveLabelPattern.test(k.label) || typeof k.version !== 'string' || typeof k.source !== 'string' || !isSourceRef(k.source) || Object.keys(k).some(name => !['label', 'version', 'source'].includes(name))) {
          throw invalid(`an archived version is { label: v2 or v2.5, version, source } (${object.source})`);
        }
        return { label: k.label, version: k.version.trim(), value: k.source };
      });
      if (new Set(entry.archive.map(k => k.label)).size !== entry.archive.length) throw invalid(`an archive label is repeated (${object.source})`);
    }
    return entry;
  });
}

/** Git source entries of the registry, each book followed by its archived versions; local references are left to the content pipeline. */
export async function gitEntries(contentRoot: string, entrypoint: string): Promise<string[]> {
  return (await registryEntries(contentRoot, entrypoint)).filter(entry => isSourceRef(entry.value)).flatMap(entry => [entry.value, ...(entry.archive ?? []).map(kept => kept.value)]);
}

/** Slugs given in the registry, by lower-cased normalized source. */
export async function gitSlugs(contentRoot: string, entrypoint: string): Promise<Map<string, string>> {
  const slugs = new Map<string, string>();
  for (const entry of await registryEntries(contentRoot, entrypoint)) if (entry.slug) slugs.set(parseSourceRef(entry.value).normalized.toLowerCase(), entry.slug);
  return slugs;
}

/** The versions of the Git books: what each shows, and the archived versions, by lower-cased normalized source. */
export type GitVersions = { shown: Map<string, string>; archived: Map<string, { parent: string; label: string; version: string }> };
export async function gitVersions(contentRoot: string, entrypoint: string): Promise<GitVersions> {
  const versions: GitVersions = { shown: new Map(), archived: new Map() };
  for (const entry of await registryEntries(contentRoot, entrypoint)) {
    if (!isSourceRef(entry.value)) continue;
    const parent = parseSourceRef(entry.value).normalized.toLowerCase();
    if (entry.version) versions.shown.set(parent, entry.version);
    for (const kept of entry.archive ?? []) versions.archived.set(parseSourceRef(kept.value).normalized.toLowerCase(), { parent, label: kept.label, version: kept.version });
  }
  return versions;
}
