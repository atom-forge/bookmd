import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ContentGraph } from '../src/core/content';

/**
 * Writes every book's help entries (`<!-- help: key -->` after a heading) to `<book>/help.json` in the built site, so
 * an application can show a section of its own BookMD book as in-app help: `entries[key]` is the section's title,
 * its HTML (links and images as absolute paths of the site) and the address of the heading on the site. Returns how
 * many books have one.
 */
export async function writeHelp(graph: ContentGraph, site: string, base: string): Promise<number> {
  let written = 0;
  for (const course of graph.courses) {
    const entries: Record<string, { title: string; html: string; page: string; url: string }> = {};
    for (const page of graph.pages) {
      if (page.course !== course.slug) continue;
      for (const h of page.help ?? []) entries[h.key] ??= { title: h.title, html: h.html, page: page.title, url: `${base}/${page.slug}/#${h.id}` };
    }
    if (!Object.keys(entries).length) continue;
    await mkdir(resolve(site, course.slug), { recursive: true });
    await writeFile(resolve(site, course.slug, 'help.json'), JSON.stringify({ book: course.name, language: course.language, url: `${base}/${course.slug}/`, entries }));
    written++;
  }
  return written;
}
