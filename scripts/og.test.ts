import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ogPath, writeOgImages } from './og';
import type { ContentGraph } from '../src/core/content';

const course = { slug: 'web', name: 'Webprogramozás 1.', subtitle: '', authors: ['Laborci Gergely'], released: null, copyright: '', license: '', language: 'hu', tags: [], contentTags: [], intro: 'Első lépések.', image: null, color: null };
const graph = { branding: 'PTE MIK', courses: [course], navigation: [], pages: [{ slug: '', title: 'Courses', text: 'CoursesAll the books.' }] } as unknown as ContentGraph;

describe('share images', () => {
  test('one for the collection and one for every book, 1200×630 PNG', async () => {
    const output = await mkdtemp(join(tmpdir(), 'bookmd-og-'));
    try {
      expect(await writeOgImages(graph, output, output, '')).toBe(2);
      for (const path of [ogPath(null), ogPath('web')]) {
        const png = await readFile(join(output, path));
        expect(png.subarray(1, 4).toString()).toBe('PNG');
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
      }
    } finally { await rm(output, { recursive: true, force: true }); }
  }, 30000);
});
