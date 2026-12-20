import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import type { ContentGraph, Course } from '../src/core/content';

// The share images (Open Graph, 1200×630) of a collection and its books, drawn at build time: the collection's front
// page gets `og/index.png`, every book `og/<book slug>.png`, and the pages of a book use the image of their book.

export const ogWidth = 1200;
export const ogHeight = 630;
/** The address of the share image of a page, below the site's base path. */
export const ogPath = (courseSlug: string | null) => `/og/${courseSlug || 'index'}.png`;

type Node = { type: string; props: { style?: Record<string, unknown>; children?: unknown; src?: string; [key: string]: unknown } };
const h = (type: string, style: Record<string, unknown>, ...children: unknown[]): Node =>
  ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

const ink = '#1b2350';
/** What every image of a collection shares: its name, its accent colour, and whether it shows BookMD. */
type Frame = { branding: string; accent: string; bookmd: boolean };
const rgba = (hex: string, alpha: number) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${alpha})`;

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 800 | 900; style: 'normal' }[]> | null = null;
function loadFonts() {
  if (fonts) return fonts;
  const require = createRequire(import.meta.url);
  const directory = resolve(dirname(require.resolve('@fontsource/archivo/package.json')), 'files');
  // the Latin and the Latin Extended (Hungarian ő, ű) parts of each weight
  fonts = Promise.all(([400, 600, 800, 900] as const).flatMap(weight => ['latin', 'latin-ext'].map(async subset =>
    ({ name: subset === 'latin' ? 'Archivo' : 'Archivo Ext', data: await readFile(resolve(directory, `archivo-${subset}-${weight}-normal.woff`)), weight, style: 'normal' as const }))));
  return fonts;
}

/** The same hue for the same title, as on the site. */
function coverColor(course: Pick<Course, 'name' | 'color'>): string {
  const hue = [...course.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17);
  return course.color ?? `hsl(${hue}, 55%, 38%)`;
}

/** A book's image as a data URL when the renderer can draw it (PNG or JPEG), else null. */
async function coverImage(course: Course, staticDir: string, base: string): Promise<string | null> {
  if (!course.image || !course.image.startsWith(`${base}/`)) return null;
  const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }[extname(course.image).toLowerCase()];
  if (!type) return null;
  try {
    const data = await readFile(resolve(staticDir, decodeURIComponent(course.image.slice(base.length + 1))));
    return `data:${type};base64,${data.toString('base64')}`;
  } catch { return null; }
}

function cover(course: Course, image: string | null, width: number): Node {
  const height = Math.round(width * 4 / 3);
  const frame = { display: 'flex', position: 'relative', width, height, borderRadius: '4px 18px 18px 4px', overflow: 'hidden', boxShadow: '0 24px 60px rgba(0,0,0,0.45)' };
  const spine = h('div', { position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.round(width * 0.05), backgroundImage: 'linear-gradient(to right, rgba(0,0,0,0.35), rgba(255,255,255,0.12) 60%, rgba(0,0,0,0.2))' });
  if (image) return h('div', frame, { type: 'img', props: { src: image, width, height, style: { width, height, objectFit: 'cover' } } }, spine);
  const base = coverColor(course);
  const size = Math.round(width * 0.105);
  return h('div', { ...frame, flexDirection: 'column', justifyContent: 'space-between', padding: `${Math.round(width * 0.09)}px ${Math.round(width * 0.09)}px ${Math.round(width * 0.09)}px ${Math.round(width * 0.13)}px`, backgroundColor: base, backgroundImage: 'linear-gradient(160deg, rgba(255,255,255,0.18), rgba(0,0,0,0.45))' },
    spine,
    h('div', { width: 40, height: 2, backgroundColor: 'rgba(255,255,255,0.5)' }),
    h('div', { display: 'flex', flexDirection: 'column' },
      h('div', { fontSize: size, fontWeight: 800, lineHeight: 1.1, color: 'white', wordBreak: 'break-word' }, clamp(course.name, 60)),
      course.authors.length ? h('div', { marginTop: 10, fontSize: Math.round(size * 0.55), color: 'rgba(255,255,255,0.8)' }, course.authors.join(', ')) : ''),
    h('div', { fontSize: Math.round(size * 0.4), letterSpacing: 3, color: 'rgba(255,255,255,0.6)' }, 'BOOKMD'));
}

const clamp = (text: string, length: number) => text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** The frame of every image: the navy panel with the accent glow, and BookMD with the collection's name at the bottom. */
function panel({ branding, accent, bookmd }: Frame, ...content: Node[]): Node {
  return h('div', { display: 'flex', flexDirection: 'column', width: ogWidth, height: ogHeight, fontFamily: 'Archivo, Archivo Ext', color: 'white', backgroundColor: ink, backgroundImage: `radial-gradient(circle at 100% 0%, ${rgba(accent, 0.45)}, rgba(27,35,80,0) 55%)`, padding: '40px 72px 0' },
    h('div', { display: 'flex', height: ogHeight - 150, alignItems: 'center' }, ...content),
    h('div', { display: 'flex', position: 'absolute', left: 72, bottom: 40, alignItems: 'center', fontSize: 22, color: 'rgba(255,255,255,0.65)' },
      bookmd ? h('div', { display: 'flex', fontWeight: 900, fontSize: 30, color: 'white', letterSpacing: -0.5 }, 'b', h('span', { color: accent }, '••'), 'kmd') : '',
      branding ? h('div', bookmd ? { marginLeft: 18, paddingLeft: 18, borderLeft: '2px solid rgba(255,255,255,0.25)' } : { fontSize: 26, fontWeight: 600, color: 'white' }, clamp(branding, 70)) : ''));
}

function bookCard(course: Course, image: string | null, frame: Frame): Node {
  return panel(frame,
    cover(course, image, 270),
    h('div', { display: 'flex', flexDirection: 'column', width: ogWidth - 144 - 270 - 64, marginLeft: 64 },
      course.subtitle ? h('div', { fontSize: 26, fontWeight: 600, color: rgba(frame.accent, 1), marginBottom: 14 }, clamp(course.subtitle, 70)) : '',
      h('div', { fontSize: course.name.length > 40 ? 52 : 64, fontWeight: 900, lineHeight: 1.05, letterSpacing: -1 }, clamp(course.name, 90)),
      course.authors.length ? h('div', { marginTop: 22, fontSize: 28, color: 'rgba(255,255,255,0.8)' }, clamp(course.authors.join(', '), 80)) : '',
      course.intro ? h('div', { marginTop: 22, fontSize: 22, lineHeight: 1.45, color: 'rgba(255,255,255,0.6)' }, clamp(course.intro, 150)) : ''));
}

function collectionCard(title: string, intro: string, books: { course: Course; image: string | null }[], frame: Frame): Node {
  return panel(frame,
    h('div', { display: 'flex', flexDirection: 'column', width: books.length ? ogWidth - 144 - 460 : ogWidth - 144, marginRight: books.length ? 40 : 0 },
      h('div', { fontSize: title.length > 24 ? 64 : 84, fontWeight: 900, lineHeight: 1, textTransform: 'uppercase', letterSpacing: -1 }, clamp(title, 60)),
      intro ? h('div', { marginTop: 28, fontSize: 26, lineHeight: 1.45, color: 'rgba(255,255,255,0.7)' }, clamp(intro, 170)) : ''),
    ...(books.length ? [h('div', { display: 'flex', alignItems: 'flex-end', justifyContent: 'center', width: 420, flexShrink: 0 }, ...books.map(({ course, image }, i) =>
      h('div', { display: 'flex', marginLeft: i ? -90 : 0, transform: `rotate(${(i - (books.length - 1) / 2) * 6}deg)` }, cover(course, image, 180))))] : []));
}

async function png(node: Node): Promise<Buffer> {
  const svg = await satori(node as never, { width: ogWidth, height: ogHeight, fonts: await loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: ogWidth } }).render().asPng();
}

/** Draws the share images into `output/og/`; `staticDir` holds the content assets (the books' images). */
export async function writeOgImages(graph: ContentGraph, output: string, staticDir: string, base: string): Promise<number> {
  const frame: Frame = { branding: graph.branding ?? '', accent: graph.theme?.accent ?? '#ea580c', bookmd: graph.theme?.footer.bookmd ?? true };
  const images = new Map(await Promise.all(graph.courses.map(async course => [course.slug, await coverImage(course, staticDir, base)] as const)));
  const front = graph.pages.find(page => page.slug === '');
  const jobs: [string, Node][] = graph.courses.map(course => [ogPath(course.slug), bookCard(course, images.get(course.slug) ?? null, frame)]);
  if (front) {
    const intro = front.text.startsWith(front.title) ? front.text.slice(front.title.length) : front.text;
    jobs.push([ogPath(null), collectionCard(front.title, intro.trim(), graph.courses.slice(0, 3).map(course => ({ course, image: images.get(course.slug) ?? null })), frame)]);
  }
  for (const [path, node] of jobs) {
    const file = resolve(output, path.slice(1));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, await png(node));
  }
  return jobs.length;
}
