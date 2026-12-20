import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hostFont } from './theme-font';

const fake = (status = 200) => (async (url: string | URL | Request) => {
  const address = String(url);
  if (address.startsWith('https://fonts.googleapis.com/')) return new Response(status === 200 ? '@font-face { src: url(https://fonts.gstatic.com/s/inter/a.woff2) format("woff2"); }' : 'bad', { status });
  return new Response(new Uint8Array([1, 2, 3]));
}) as typeof fetch;

describe('theme font', () => {
  test('copied into the site, with the stylesheet pointing at the copies', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'bookmd-font-'));
    try {
      expect(await hostFont('Inter', dir, '/books', fake())).toBe('/books/theme-fonts/font.css');
      expect(await readFile(join(dir, 'theme-fonts/font.css'), 'utf8')).toContain('url(/books/theme-fonts/0.woff2)');
      expect([...await readFile(join(dir, 'theme-fonts/0.woff2'))]).toEqual([1, 2, 3]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
  test('an unknown family: a warning and the default faces', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'bookmd-font-'));
    try { expect(await hostFont('Nope', dir, '', fake(400))).toBeNull(); }
    finally { await rm(dir, { recursive: true, force: true }); }
  });
});
