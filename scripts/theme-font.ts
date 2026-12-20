import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { googleFontCss } from '../src/routes/(+lib)/theme-font-url';

// The collection's own font (`theme.font`, a Google Fonts family) is copied into the site at build time, so that the
// readers' browsers never ask Google for it: `theme-fonts/font.css` and its woff2 files.

// a current browser's user agent: Google answers it with woff2 files
const agent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/**
 * Copies `family` into `<staticDir>/theme-fonts/` and returns the address of its stylesheet, or null (no font, or it
 * could not be fetched: a warning, and the pages keep the default faces). An unchanged family is not fetched again.
 */
export async function hostFont(family: string | null, staticDir: string, base: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const directory = resolve(staticDir, 'theme-fonts');
  if (!family) { await rm(directory, { recursive: true, force: true }); return null; }
  const address = `${base}/theme-fonts/font.css`;
  if ((await readFile(resolve(directory, 'family.txt'), 'utf8').catch(() => '')) === family) return address;
  try {
    const response = await fetcher(googleFontCss(family), { headers: { 'user-agent': agent } });
    if (!response.ok) throw new Error(response.status === 400 ? 'Google Fonts has no family by this name' : `Google Fonts answered ${response.status}`);
    let css = await response.text();
    const files = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)\s'"]+/g) ?? [])];
    if (!files.length) throw new Error('no font files in the stylesheet');
    await rm(directory, { recursive: true, force: true });
    await mkdir(directory, { recursive: true });
    for (const [i, url] of files.entries()) {
      const file = await fetcher(url);
      if (!file.ok) throw new Error(`a font file answered ${file.status}`);
      const name = `${i}.woff2`;
      await writeFile(resolve(directory, name), Buffer.from(await file.arrayBuffer()));
      css = css.split(url).join(`${base}/theme-fonts/${name}`);
    }
    await writeFile(resolve(directory, 'font.css'), css);
    await writeFile(resolve(directory, 'family.txt'), family);
    return address;
  } catch (error) {
    console.warn(`Warning: the font "${family}" could not be copied into the site (${error instanceof Error ? error.message : error}); the default faces are used.`);
    await rm(directory, { recursive: true, force: true });
    return null;
  }
}
