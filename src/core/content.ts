import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
// Registers \ce{...} and \pu{...} (chemical formulas and units) in KaTeX.
import 'katex/contrib/mhchem';
import rehypeHighlight from 'rehype-highlight';
import { common } from 'lowlight';
import { svelte } from './svelte-language';
import rehypeSlug from 'rehype-slug';
import { slug as headingSlug } from 'github-slugger';
import rehypeStringify from 'rehype-stringify';
import { toHtml } from 'hast-util-to-html';
import { visit } from 'unist-util-visit';
import { toString } from 'mdast-util-to-string';
import type { Root as MarkdownRoot, Link, Image, Heading, Paragraph, Parent, Code } from 'mdast';
import type { Root as HtmlRoot, Element } from 'hast';

import { parse as parseYaml } from 'yaml';
import { bookListKey } from './book-list';
import { languagePattern, translationFiles, type Translation } from './translations';
import { remarkCallouts, rehypeCalloutIcons } from './callouts';
import { rehypeFileTree } from './file-tree';
import { applyPageData } from './page-data';

import { resolve, relative, dirname, extname, basename, sep } from './paths';

/** Paths are absolute, slash-separated identifiers within a virtual content root. */
export interface ContentSource {
  resolve(path: string): Promise<string>;
  readText(path: string): Promise<string>;
  /** File names directly inside a directory; empty when it does not exist. Without it, folders never supply children. */
  list?(directory: string): Promise<string[]>;
  /** `embed` assets are used by images; `link` assets are opened as documents by the reader; `attachment` files are downloaded as they are. */
  assetUrl(path: string, base: string, usage?: 'embed' | 'link' | 'attachment'): Promise<string>;
}

export type ContentDiagnostic = { file: string; target: string; message: string };

export type NavItem = { slug: string; title: string; parent: string | null; chapter?: string | number };
/**
 * A help entry: a heading followed by `<!-- help: key -->`, and its section. On a page whose title has a key, its
 * sections' keys are `<title key>-<section key>`; the title's own entry is the text up to the first heading.
 */
export type HelpSection = { key: string; id: string; title: string; depth: number; html: string; body?: HtmlRoot['children'] };
export type ContentPage = NavItem & {
  type?: string; course: string | null; html: string; text: string; inTree: boolean;
  previous: string | null; next: string | null;
  authors: string[]; tags: string[];
  requires: string[]; teaches: string[];
  headings: { id: string; title: string; depth: number }[];
  /** The page's help entries (`<!-- help: key -->` after a heading), with their final keys. */
  help?: { key: string; id: string; title: string; html: string }[];
  /** The front page only: its title and text in the collection's other languages. */
  translations?: Translation[];
};
export type Course = {
  slug: string; name: string; subtitle: string; authors: string[]; released: string | null; copyright: string; license: string;
  language: string; tags: string[]; contentTags: string[]; intro: string; image: string | null;
  /** The cover's colour (`color`, a hex colour), shown when there is no image; null: one drawn from the title. */
  color: string | null;
  /** The version the collection shows (from the BookMD registry), e.g. `2.5`. */
  version?: string | null;
  /** An older version kept in the collection's version archive: the slug of the book it belongs to. */
  archiveOf?: string | null;
  /** Every version of the book in the site, the shown one first (set on the book and on its archived versions). */
  versions?: CourseVersion[];
};
export type CourseVersion = { slug: string; label: string; version: string | null; current: boolean };
/** `author` is one name or a list of names. */
export function authorList(value: unknown, file: string): string[] {
  if (value === undefined || value === null || value === '') return [];
  const names = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(names) || names.some(name => typeof name !== 'string')) throw new Error(`Invalid author in ${file}`);
  return [...new Set((names as string[]).map(name => name.trim()).filter(Boolean))];
}
/** The release date as written: a year, a month or a day. */
export function releaseDate(value: unknown, file: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const text = typeof value === 'number' ? String(value) : value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === 'string' ? value.trim() : '';
  const match = text.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  const valid = match && (!match[2] || (+match[2] >= 1 && +match[2] <= 12)) && (!match[3] || (+match[3] >= 1 && +match[3] <= new Date(Date.UTC(+match[1], +match[2], 0)).getUTCDate()));
  if (!valid) throw new Error(`Invalid released in ${file}: use a year, a month or a day (2026, 2026-10, 2026-10-15)`);
  return text;
}
export function normalizeTag(tag: string): string {
  return tag.trim().toLocaleLowerCase('hu').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ');
}

import { analyticsOf, type Analytics } from './analytics';
import { defaultTheme, type Theme } from './theme';
export { defaultTheme, type Theme };

export type ContentGraph = {
  branding?: string; theme?: Theme;
  /** The owner's visitor statistics (`analytics` in the collection's entry file); null: none. */
  analytics?: Analytics | null;
  /** The languages of the front page's text, the collection's own (`language` in its entry file) first; missing when it names none. */
  languages?: string[];
  exportManifest?: { course: string; source: string; number: number[]; filename: string }[]; pages: ContentPage[]; navigation: NavItem[]; courses: Course[];
};
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const safeSchemes = new Set(['http', 'https', 'mailto', 'tel']);
const external = /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i;

/** First heading of the shallowest depth present, so a document starting at H2 still has a title. */
function headingTitle(tree: MarkdownRoot): string {
  let best: { depth: number; text: string } | undefined;
  visit(tree, 'heading', node => { if (!best || node.depth < best.depth) best = { depth: node.depth, text: toString(node) }; });
  return best?.text.trim() ?? '';
}

export function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    let id: string | null = null;
    if (parsed.hostname === 'youtu.be') id = parsed.pathname.slice(1);
    if (['youtube.com', 'www.youtube.com', 'www.youtube-nocookie.com'].includes(parsed.hostname)) {
      id = parsed.pathname === '/watch' ? parsed.searchParams.get('v') : parsed.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1] || null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export function interactiveEmbed(url: string): { src: string; title: string; className: string } | null {
  const video = youtubeId(url);
  if (video) return { src: `https://www.youtube-nocookie.com/embed/${video}`, title: 'YouTube video', className: 'youtube' };
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    if (['desmos.com', 'www.desmos.com'].includes(parsed.hostname)) {
      const graph = parsed.pathname.match(/^\/(calculator|3d)\/([a-zA-Z0-9]+)\/?$/);
      if (graph) return { src: `https://www.desmos.com/${graph[1]}/${graph[2]}?embed`, title: graph[1] === '3d' ? 'Desmos 3D graph' : 'Desmos graph', className: 'math-embed' };
    }
    if (['geogebra.org', 'www.geogebra.org'].includes(parsed.hostname)) {
      const material = parsed.pathname.match(/^\/m\/([a-zA-Z0-9]+)\/?$/);
      if (material) return {
        src: `https://www.geogebra.org/material/iframe/id/${material[1]}/width/1000/height/600/border/888888/rc/true/ai/false/sdz/true/smb/false/stb/false/stbh/false/ld/false/sri/true/sfsb/true`,
        title: 'GeoGebra activity', className: 'math-embed'
      };
    }
    // The page of a PhET simulation refuses to be framed, the simulation itself does not. It falls back to English
    // when it has no translation.
    if (parsed.hostname === 'phet.colorado.edu') {
      const simulation = parsed.pathname.match(/^\/([a-z]{2,3}(?:[_-][a-zA-Z]{2,4})?)\/simulations?\/([a-z0-9-]+)(?:\/about)?\/?$/);
      const direct = parsed.pathname.match(/^\/sims\/html\/([a-z0-9-]+)\/latest\/\1_(all|[a-z]{2,3}(?:_[A-Z]{2})?)\.html$/);
      const name = simulation?.[2] ?? direct?.[1];
      const asked = simulation?.[1].replace('-', '_') ?? (direct?.[2] === 'all' ? parsed.searchParams.get('locale') ?? 'en' : direct?.[2] ?? 'en');
      const locale = /^[a-zA-Z_]{2,8}$/.test(asked) ? asked : 'en';
      if (name) return { src: `https://phet.colorado.edu/sims/html/${name}/latest/${name}_all.html?locale=${locale}`, title: 'PhET simulation', className: 'simulation-embed' };
    }
    // Molecules and proteins are shown by the Mol* viewer.
    const viewer = 'https://molstar.org/viewer/?hide-controls=1&';
    if (['rcsb.org', 'www.rcsb.org'].includes(parsed.hostname)) {
      const protein = parsed.pathname.match(/^\/structure\/([0-9][a-zA-Z0-9]{3})\/?$/);
      if (protein) return { src: `${viewer}pdb=${protein[1].toLowerCase()}`, title: `Protein ${protein[1].toUpperCase()}`, className: 'molecule-embed' };
    }
    if (parsed.hostname === 'pubchem.ncbi.nlm.nih.gov') {
      const compound = parsed.pathname.match(/^\/compound\/([^/]+)\/?$/);
      if (compound) {
        const name = decodeURIComponent(compound[1]), by = /^\d+$/.test(name) ? 'cid' : 'name';
        const file = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/${by}/${encodeURIComponent(name)}/SDF?record_type=3d`;
        return { src: `${viewer}structure-url-format=sdf&structure-url=${encodeURIComponent(file)}`, title: by === 'cid' ? `Molecule ${name}` : name, className: 'molecule-embed' };
      }
    }
  } catch { /* Unsupported URLs remain ordinary links. */ }
  return null;
}

/** The help entries of a page with their final keys: under a title with a key, `<title>-<section>`. */
function pageHelp(sections: HelpSection[]): { help?: ContentPage['help'] } {
  if (!sections.length) return {};
  const title = sections.find(section => section.depth === 1)?.key;
  return { help: sections.map(({ key, id, title: text, depth, html }) => ({ key: title && depth > 1 ? `${title}-${key}` : key, id, title: text, html })) };
}

/** `<!-- help: key -->` on its own, right after a heading: the heading's section is a help entry (see `ContentPage.help`). */
const helpMarker = /^<!--\s*help:\s*([a-z0-9][a-z0-9_-]*)\s*-->$/i;

async function renderSource(tree: MarkdownRoot, usedIds: Set<string>) {
  const headings: ContentPage['headings'] = [];
  const help: HelpSection[] = [];
  const remap = new Map<string, string>();
  // help markers: the key goes onto the heading before it (the marker itself is not shown, as no raw HTML is)
  for (let i = 1; i < tree.children.length; i++) {
    const node = tree.children[i], before = tree.children[i - 1];
    const key = node.type === 'html' ? helpMarker.exec(node.value.trim())?.[1] : undefined;
    if (!key || before.type !== 'heading') continue;
    before.data = { ...before.data, hProperties: { ...(before.data as { hProperties?: object } | undefined)?.hProperties, dataHelp: key.toLowerCase() } };
  }
      const processor = unified().use(remarkCallouts).use(remarkRehype).use(rehypeCalloutIcons).use(rehypeFileTree).use(rehypeSlug).use(() => (htmlTree: HtmlRoot) => {
    visit(htmlTree, 'element', node => {
      if (!node.properties.id) return;
      const original = String(node.properties.id);
      let id = original;
      for (let suffix = 1; usedIds.has(id); suffix++) id = `${original}-${suffix}`;
      usedIds.add(id); remap.set(original, id); node.properties.id = id;
    });
    visit(htmlTree, 'element', node => {
      const href = node.properties.href;
      if (typeof href === 'string' && href.startsWith('#')) {
        const id = decodeURIComponent(href.slice(1));
        if (remap.has(id)) node.properties.href = `#${remap.get(id)}`;
      }
      for (const property of ['ariaDescribedBy', 'ariaLabelledBy']) {
        const ids = node.properties[property];
        if (Array.isArray(ids)) node.properties[property] = ids.map(id => remap.get(String(id)) || id);
      }
    });
  }).use(rehypeKatex).use(rehypeHighlight, { detect: false, ignoreMissing: true, languages: { ...common, svelte }, aliases: { svelte: ['sveltehtml'] } }).use(() => (htmlTree: HtmlRoot) => {
        visit(htmlTree, 'element', (node, index, parentNode) => {
          if (/^h[1-6]$/.test(node.tagName)) {
            const content = (element: Element): string => element.children.map(child => child.type === 'text' ? child.value : child.type === 'element' ? content(child) : '').join('');
            headings.push({ id: String(node.properties.id), title: content(node), depth: Number(node.tagName[1]) });
            const key = node.properties.dataHelp;
            if (typeof key === 'string' && parentNode && index !== undefined) {
              delete node.properties.dataHelp;
              // the section: what follows the heading up to the next heading of its level or above (a title: up to any heading)
              const depth = Number(node.tagName[1]), body: HtmlRoot['children'] = [];
              for (const next of parentNode.children.slice(index + 1)) {
                if (next.type === 'element' && /^h[1-6]$/.test(next.tagName) && (depth === 1 || Number(next.tagName[1]) <= depth)) break;
                body.push(next);
              }
              help.push({ key, id: String(node.properties.id), title: content(node), depth, html: '', body });
            }
          }
          if (node.tagName === 'pre') {
            const code = node.children[0];
            if (code?.type === 'element' && (code.properties.className as string[] | undefined)?.includes('language-mermaid')) {
              node.properties = { className: ['mermaid-source', 'not-prose'] };
              node.children = code.children;
            }
          }
          // A 3D model: a link to the file, which the reader's browser turns into a viewer.
          if (node.tagName === 'img' && node.properties['data-model'] && parentNode && index !== undefined) {
            const label = String(node.properties.alt || node.properties['data-model']);
            parentNode.children[index] = {
              type: 'element', tagName: 'span', properties: { className: ['model-3d'], 'data-format': String(node.properties['data-model']).endsWith('.stl') ? 'stl' : 'glb' },
              children: [{ type: 'element', tagName: 'a', properties: { href: node.properties.src }, children: [{ type: 'text', value: label }] }]
            };
            return;
          }
          if (node.tagName === 'p' && node.children.length === 1 && parentNode && index !== undefined) {
            const link = node.children[0];
            if (link.type !== 'element' || link.tagName !== 'a' || link.properties['data-embed'] !== 'true') return;
            const embed = interactiveEmbed(String(link.properties.href));
            if (!embed) return;
            parentNode.children[index] = {
              type: 'element', tagName: 'iframe', properties: {
                src: embed.src, title: embed.title,
                loading: 'lazy', allowFullScreen: true, className: [embed.className],
                referrerPolicy: 'strict-origin-when-cross-origin'
              }, children: []
            };
          }
        });
      }).use(rehypeStringify);
      const html = String(processor.stringify(await processor.run(tree)));
  // the sections' HTML once the whole page is final (an iframe or a diagram is replaced in place above)
  for (const section of help) { section.html = toHtml({ type: 'root', children: section.body! }).trim(); delete section.body; }

  return { html, headings, help };
}

/** A URI part decoded, or as it is when it is not valid encoding (a heading may hold a literal `%`). */
const safeDecode = (text: string) => { try { return decodeURIComponent(text); } catch { return text; } };

export async function processContent(source: ContentSource, entrypoint: string, options: { base?: string; title?: string; rootName?: string; sealed?: string[]; mounts?: { directory: string; route: string }[]; diagnostics?: ContentDiagnostic[]; link?: (slug: string, query: string, fragment: string) => string } = {}): Promise<ContentGraph> {
  const root = '/';
  const base = options.base ?? '';
  const titleFallback = options.title ?? 'BookMD';
  const graph: ContentGraph = { pages: [], navigation: [], courses: [] };
  async function contained(file: string) {
    const target = await source.resolve(file);
    const rel = relative(root, target);
    if (rel.split(sep)[0] === '..' || rel.startsWith(sep)) throw new Error(`Content escapes root: ${file}`);
    return target;
  }
  const wikiLinks = new WeakSet<Link>();
  const embeds = new WeakMap<Paragraph, string>();
  function referencePaths(value: unknown, key: string, file: string): string[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw new Error(`Invalid ${key} in ${file}`);
    return value.map(item => {
      if (typeof item !== 'string' || !item.trim()) throw new Error(`Invalid ${key} in ${file}`);
      const path = item.trim();
      const wiki = path.match(/^\[\[([^\[\]\n|]+)\]\]$/);
      if (wiki && wiki[1].trim()) return wiki[1].trim();
      if (path.includes('[') || path.includes(']')) throw new Error(`Invalid ${key} in ${file}`);
      return path;
    });
  }
  const maxImportedCode = 200_000;
  /**
   * A fenced block shows the text of a source file instead of its own. Three spellings reach the same import:
   * `file=path lines=10-20` (BookMD), and the syntax of the Obsidian plugins "Embed Code File"
   * (an `embed-ts` block with PATH:, LINES: and TITLE: lines) and "Code File Embed" (`codefile path:10-25`).
   */
  async function importCode(tree: MarkdownRoot, file: string) {
    type Import = { block: Code; path: string; lines?: string; lang: string | null; meta: string | null; vault?: boolean };
    const imports: Import[] = [];
    visit(tree, 'code', node => {
      // Without a language, the first word of the info string is the `file=` option itself.
      if (node.lang?.startsWith('file=')) { node.meta = [node.lang, node.meta].filter(Boolean).join(' '); node.lang = null; }
      if (node.meta && /(?:^|\s)file=/.test(node.meta)) {
        const given: Record<string, string> = {};
        const rest = node.meta.replace(/(\w+)=("[^"]*"|\S+)/g, (all, key: string, value: string) => {
          if (key !== 'file' && key !== 'lines') return all;
          given[key] = value.replace(/^"|"$/g, '');
          return '';
        }).trim();
        imports.push({ block: node, path: given.file, lines: given.lines, lang: node.lang ?? null, meta: rest || null });
      } else if (node.lang?.toLowerCase().startsWith('embed-') && node.lang.length > 6) {
        const given: Record<string, string> = {};
        for (const line of node.value.split('\n')) {
          const field = line.match(/^\s*(PATH|LINES|TITLE)\s*:\s*(.*?)\s*$/i);
          if (field) given[field[1].toLowerCase()] = field[2].replace(/^["']|["']$/g, '');
        }
        if (given.path) {
          const vault = /^vault:\/\//i.test(given.path);
          imports.push({ block: node, path: vault ? given.path.slice(8) : given.path, lines: given.lines, lang: node.lang.slice(6), meta: null, vault });
        }
      } else if (node.lang?.toLowerCase() === 'codefile' && node.meta) {
        const spec = node.meta.trim().match(/^(.*?)(?::(\d+(?:-\d*)?))?$/)!;
        imports.push({ block: node, path: spec[1].replace(/^["']|["']$/g, ''), lines: spec[2], lang: null, meta: null });
      }
    });
    for (const { block, path, lines, lang, meta, vault } of imports) {
      try {
        // vault:// paths start at the root of the book (the Obsidian vault) the page belongs to.
        const book = vault ? courseRoots.filter(course => inside(course.directory, file)).sort((x, y) => y.directory.length - x.directory.length)[0] : undefined;
        const found = await target(file, vault ? '/' + relative(root, resolve(book?.directory ?? root, path)).split(sep).join('/') : path);
        let text = (await source.readText(found)).replace(/\r\n?/g, '\n');
        if (text.length > maxImportedCode) throw new Error(`File is too large to show as code (more than ${maxImportedCode / 1000} KB): ${path}`);
        if (lines !== undefined) {
          const range = lines.match(/^(\d+)(?:(-)(\d*))?$/);
          const all = text.replace(/\n$/, '').split('\n');
          const from = range ? Number(range[1]) : 0;
          const to = range ? (range[2] ? (range[3] ? Number(range[3]) : all.length) : from) : 0;
          if (!range || from < 1 || to < from || from > all.length) throw new Error(`Invalid lines="${lines}" for ${path} (${all.length} lines)`);
          text = all.slice(from - 1, to).join('\n');
        }
        block.value = text.replace(/\n$/, '');
        block.lang = lang || extname(found).slice(1).toLowerCase() || null;
        block.meta = meta;
      } catch (error) {
        // Tolerant callers collect broken references; builds keep failing.
        if (!options.diagnostics) throw error;
        options.diagnostics.push({ file, target: path ?? '', message: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  /** The language the numbers and dates of a file's data are written in: its book's, else the collection's. */
  function localeOf(file: string, metadata: Record<string, unknown>): string {
    const book = courseRoots.filter(course => file === course.file || inside(course.directory, file)).sort((a, b) => b.directory.length - a.directory.length)[0];
    const language = (book && bookLanguages.get(book.file)) || textLanguages.get(file) || metadata.language || textLanguages.get(start);
    try { return Intl.getCanonicalLocales(String(language ?? '').trim())[0] ?? 'en'; } catch { return 'en'; }
  }
  async function document(file: string) {
    let body = await source.readText(file);
    let metadata: Record<string, unknown> = {};
    const frontmatter = body.match(/^\uFEFF?---\r?\n((?:[^\n]*\n)*?)---(?:\r?\n|$)/);
    if (frontmatter) {
      const parsed = parseYaml(frontmatter[1]);
      if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error(`Invalid frontmatter in ${file}`);
      metadata = parsed || {};
      body = body.slice(frontmatter[0].length);
    }
    const sources = referencePaths(metadata.sources, 'sources', file);
    if (metadata.series !== undefined || metadata.tree !== undefined) throw new Error(`Use children instead of series or tree in ${file}`);
    const children = metadata.children ?? [];
    if (!Array.isArray(children)) throw new Error(`Invalid children in ${file}`);
    if (metadata.title !== undefined && typeof metadata.title !== 'string') throw new Error(`Invalid title in ${file}`);
    const childLinks = children.map(value => {
      if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid children in ${file}`);
      const wiki = value.trim().match(/^\[\[([^\[\]\n|]+)\]\]$/);
      if (wiki && wiki[1].trim()) return { path: wiki[1].trim(), title: '' };
      const parsed = parser.parse(value.trim()) as MarkdownRoot;
      const paragraph = parsed.children[0];
      if (parsed.children.length !== 1 || paragraph.type !== 'paragraph' || paragraph.children.length !== 1 || paragraph.children[0].type !== 'link') throw new Error(`Invalid children in ${file}: expected a wiki or Markdown link`);
      const link = paragraph.children[0];
      return { path: link.url, title: toString(link).trim() };
    });
    const tree = parser.parse(body) as MarkdownRoot;
    await importCode(tree, file);
    // GFM autolinks split [[https://...]] into text + link + text.
    // Rejoin those nodes before processing regular wiki links.
    visit(tree, 'paragraph', paragraph => {
      for (let i = 1; i < paragraph.children.length - 1; i++) {
        const before = paragraph.children[i - 1];
        const link = paragraph.children[i];
        const after = paragraph.children[i + 1];
        if (before.type !== 'text' || link.type !== 'link' || after.type !== 'text'
          || !before.value.endsWith('[[') || !after.value.startsWith(']]')) continue;
        before.value = before.value.slice(0, -2);
        after.value = after.value.slice(2);
        link.data = { ...link.data, hProperties: { 'data-embed': 'true' } };
        if (!before.value) { paragraph.children.splice(i - 1, 1); i--; }
        if (!after.value) paragraph.children.splice(i + 1, 1);
      }
    });
    // A paragraph made of one ![[note]] or ![[note#Heading]] embeds that document at this place.
    visit(tree, 'paragraph', paragraph => {
      const only = paragraph.children.length === 1 && paragraph.children[0].type === 'text' ? paragraph.children[0].value.trim().match(/^!\[\[([^\[\]\n|]+)\]\]$/) : null;
      const path = only?.[1].trim();
      if (path && !external.test(path) && ['', '.md'].includes(extname(path.split('#')[0]).toLowerCase())) embeds.set(paragraph, path);
    });
    const references = new Map<string, string>();
    visit(tree, 'definition', node => { references.set(node.identifier, node.url); });
    visit(tree, (node, index, parent) => {
      if ((node.type === 'linkReference' || node.type === 'imageReference') && parent && index !== undefined) {
        const url = references.get(node.identifier);
        if (!url) throw new Error(`Missing reference ${node.identifier} in ${file}`);
        parent.children[index] = node.type === 'linkReference' ? { type: 'link', url, children: node.children } : { type: 'image', url, alt: node.alt };
      }
    });
    // ![[picture.png]] and ![[picture.png|alt text]] / ![[picture.png|300]] (width) are images. Documents embed only as a paragraph of their own.
    visit(tree, 'text', (node, index, parent) => {
      if (!parent || index === undefined || parent.type === 'link' || parent.type === 'linkReference') return;
      const parts: (typeof node | Image)[] = [];
      let cursor = 0;
      for (const match of node.value.matchAll(/!\[\[([^\[\]\n|]+)(?:\|([^\[\]\n]+))?\]\]/g)) {
        const url = match[1].trim();
        if (!url || external.test(url) || ['', '.md'].includes(extname(url.split('#')[0]).toLowerCase())) continue;
        if (match.index! > cursor) parts.push({ type: 'text', value: node.value.slice(cursor, match.index) });
        const size = match[2]?.trim().match(/^(\d+)(?:x(\d+))?$/);
        const image: Image = { type: 'image', url, alt: size ? '' : match[2]?.trim() ?? '' };
        if (size) image.data = { hProperties: { width: size[1], ...(size[2] ? { height: size[2] } : {}) } };
        parts.push(image);
        cursor = match.index! + match[0].length;
      }
      if (!cursor) return;
      if (cursor < node.value.length) parts.push({ type: 'text', value: node.value.slice(cursor) });
      parent.children.splice(index, 1, ...parts);
      return index + parts.length;
    });
    visit(tree, 'text', (node, index, parent) => {
      if (!parent || index === undefined || parent.type === 'link' || parent.type === 'linkReference') return;
      const parts: (typeof node | Link)[] = [];
      const pattern = /(?<!!)\[\[([^\[\]\n|]+)(?:\|([^\[\]\n]+))?\]\]/g;
      let cursor = 0;
      for (const match of node.value.matchAll(pattern)) {
        const url = match[1].trim();
        if (!url) continue;
        if (match.index! > cursor) parts.push({ type: 'text', value: node.value.slice(cursor, match.index) });
        const link: Link = { type: 'link', url, children: match[2] ? [{ type: 'text', value: match[2].trim() }] : [] };
        // [[#Heading]] links to a heading of the same page
        if (url.startsWith('#') && url.length > 1) {
          const heading = safeDecode(url.slice(1)).trim();
          link.url = `#${headingSlug(heading)}`;
          if (!link.children.length) link.children = [{ type: 'text', value: heading }];
        }
        else if (external.test(url)) {
          if (!link.children.length) link.children = [{ type: 'text', value: url }];
          link.data = { hProperties: { 'data-embed': 'true' } };
        }
        wikiLinks.add(link);
        parts.push(link);
        cursor = match.index! + match[0].length;
      }
      if (!cursor) return;
      if (cursor < node.value.length) parts.push({ type: 'text', value: node.value.slice(cursor) });
      parent.children.splice(index, 1, ...parts);
      return index + parts.length;
    });
    await applyPageData(tree, {
      locale: localeOf(file, metadata),
      readFile: async url => source.readText(await target(file, url)),
      fail(target, error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!options.diagnostics) throw new Error(`${message} (in ${file})`, { cause: error });
        if (!options.diagnostics.some(one => one.file === file && one.target === target && one.message === message)) options.diagnostics.push({ file, target, message });
      }
    });
    return { tree, sources, children: childLinks, declaredChildren: metadata.children !== undefined, metadata };
  }
  // A sealed directory is one course's own territory: its files may only reference files inside it.
  const sealed = (options.sealed ?? []).map(directory => resolve(root, directory));
  const inside = (directory: string, file: string) => { const rel = relative(directory, file); return rel !== '..' && !rel.startsWith('..' + sep) && !rel.startsWith(sep); };
  async function confined(file: string, found: string) {
    const home = sealed.find(directory => inside(directory, file));
    if (home && !inside(home, found)) throw new Error(`Reference leaves the course root in ${file}: ${found}`);
    return found;
  }
  async function target(file: string, url: string) {
    if (external.test(url) || !url.split(/[?#]/)[0]) throw new Error(`Expected local path in ${file}: ${url}`);
    const path = decodeURIComponent(url.split(/[?#]/)[0]);
    const wanted = path.startsWith('/') ? resolve(root, '.' + path) : resolve(dirname(file), path);
    const home = sealed.find(directory => inside(directory, file));
    // Check the lexical target first so a sealed course never probes files outside itself.
    if (home && !inside(home, wanted)) throw new Error(`Reference leaves the course root in ${file}: ${url}`);
    try {
      return await confined(file, await contained(wanted));
    } catch (error) {
      const marker = `/${options.rootName ?? ""}/`;
      const index = path.indexOf(marker);
      if ((error as { code?: string }).code !== 'ENOENT' || index === -1) throw error;
      // Obsidian may rewrite links as paths from the vault root.
      return confined(file, await contained(resolve(root, path.slice(index + marker.length))));
    }
  }
  /** The intro is plain text, or a single wikilink to a Markdown file whose text (without headings, formatting and frontmatter) is the intro. */
  async function introText(file: string, value: string) {
    const wiki = value.match(/^\[\[([^\[\]\n|]+)\]\]$/);
    if (!wiki) return value;
    const body = (await source.readText(await markdownTarget(file, wiki[1].trim()))).replace(/^\uFEFF?---\r?\n(?:[^\n]*\n)*?---(?:\r?\n|$)/, '');
    const text = (parser.parse(body) as MarkdownRoot).children.filter(node => node.type !== 'heading').map(node => toString(node).replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
    return text.length > 600 ? text.slice(0, 600).replace(/\s+\S*$/, '') + '…' : text;
  }
  async function markdownTarget(file: string, path: string) {
    const pathPart = path.split(/[?#]/)[0];
    const result = await target(file, extname(pathPart) ? path : pathPart + '.md' + path.slice(pathPart.length));
    if (extname(result).toLowerCase() !== '.md') throw new Error(`Expected Markdown file: ${result}`);
    return result;
  }
  const asset = (file: string, usage: 'embed' | 'link' | 'attachment' = 'link') => source.assetUrl(file, base, usage);
  const start = await contained(resolve(root, entrypoint));
  const files = new Map<string, string>([['', start]]);
  const parents = new Map<string, string | null>([['', null]]);
  const titles = new Map<string, string>();
  const aliases = new Map<string, string>([[start, '']]);
  const declaredOwners = new Map<string, string>();
  const courseRoots: { directory: string; slug: string; file: string }[] = [];
  /** The language of each book, by its entry file, and of each text of the front page. */
  const bookLanguages = new Map<string, string>(), textLanguages = new Map<string, string>();
  const siblings = new Map<string, { previous: string | null; next: string | null }>();
  const queue = [''];
  const discovered = new Set(queue);
  // A mount gives the files of a directory another route prefix: a book kept deep in its repository is still served at its id.
  const mounts = (options.mounts ?? []).map(mount => ({ ...mount, directory: mount.directory.replace(/^\/+|\/+$/g, '') }));
  function routeOf(file: string) {
    const rel = relative(root, file).split(sep).join('/');
    const mount = mounts.find(candidate => rel === candidate.directory || rel.startsWith(candidate.directory + '/'));
    return mount ? mount.route + rel.slice(mount.directory.length) : rel;
  }
  function slugFor(file: string) {
    return aliases.get(file) ?? routeOf(file).replace(/\.md$/i, '');
  }
  function register(file: string) {
    const slug = slugFor(file);
    if (files.has(slug) && files.get(slug) !== file) throw new Error(`Duplicate route ${slug}`);
    files.set(slug, file);
    if (!discovered.has(slug)) { discovered.add(slug); queue.push(slug); }
    return slug;
  }
  function owner(file: string) {
    if (file === start) return null;
    if (declaredOwners.has(file)) return declaredOwners.get(file)!;
    return courseRoots.filter(course => file === course.file || (relative(course.directory, file).split(sep)[0] !== '..' && !relative(course.directory, file).startsWith(sep)))
      .sort((a, b) => b.directory.length - a.directory.length)[0]?.slug ?? null;
  }
  const catalog = await document(start);
  if (catalog.metadata.branding !== undefined && typeof catalog.metadata.branding !== 'string') throw new Error(`Invalid branding in ${start}: expected text`);
  graph.branding = typeof catalog.metadata.branding === 'string' ? catalog.metadata.branding.trim() : '';
  graph.theme = await themeOf(catalog.metadata.theme, start, async logo => /^https:\/\//i.test(logo) ? logo : await asset(await target(start, logo), 'embed'));
  graph.analytics = analyticsOf(catalog.metadata.analytics, start);
  // The front page's text in other languages: `books.hu.md` next to `books.md`, read when `books.md` names its own language.
  const ownLanguage = typeof catalog.metadata.language === 'string' ? catalog.metadata.language.trim() : '';
  if (ownLanguage) textLanguages.set(start, ownLanguage);
  const translated = ownLanguage && source.list ? translationFiles(start, await source.list(dirname(start))) : [];
  if (translated.length && !languagePattern.test(ownLanguage)) throw new Error(`Invalid language in ${start}: use a code such as en, hu or pt-BR`);
  for (const [index, { language, name }] of translated.entries()) {
    if ([ownLanguage, ...translated.slice(0, index).map(item => item.language)].some(other => other.toLowerCase() === language.toLowerCase())) throw new Error(`Two texts in the language ${language}: ${name} and ${basename(start)} or another file`);
  }
  if (languagePattern.test(ownLanguage)) graph.languages = [ownLanguage, ...translated.map(item => item.language)];
  const bookKey = bookListKey(catalog.metadata, start);
  const coursePaths = referencePaths(catalog.metadata[bookKey], bookKey, start);
  for (const path of coursePaths) {
    const file = await markdownTarget(start, path);
    if (aliases.has(file)) throw new Error(`Repeated course: ${path}`);
    const route = routeOf(file).replace(/(?:^|\/)(?:course|book)\.md$/i, '').replace(/\.md$/i, '');
    if (!route) throw new Error('Course entry must have its own route');
    aliases.set(file, route);
    const slug = register(file);
    parents.set(slug, '');
    courseRoots.push({ directory: dirname(file), file, slug });
    const { metadata, tree } = await document(file);
    if (typeof metadata.language === 'string') bookLanguages.set(file, metadata.language);
    function text(key: string, required = false) {
      const value = metadata[key];
      if (value === undefined || value === null || value === '') {
        if (required) throw new Error(`Missing ${key} in ${file}`);
        return '';
      }
      if (typeof value !== 'string') throw new Error(`Invalid ${key} in ${file}`);
      const trimmed = value.trim();
      if (required && !trimmed) throw new Error(`Missing ${key} in ${file}`);
      return trimmed;
    }
    // `title` names the book; `name` is the older key and only used when there is no title.
    let name = (typeof metadata.title === 'string' ? metadata.title.trim() : '') || text('name');
    name ||= headingTitle(tree);
    name ||= slug.split('/').at(-1)!;
    const tags = metadata.tags ?? [];
    if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !tag.trim())) throw new Error(`Invalid tags in ${file}`);
    if ('instructor' in metadata || 'year' in metadata) throw new Error(`Obsolete course metadata in ${file}: use author instead of instructor and remove year`);
    const image = text('image');
    const imageUrl = image ? await asset(await target(file, image), 'embed') : null;
    const color = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text('color')) ? text('color') : null;
    graph.courses.push({ slug, name, subtitle: text('subtitle'), authors: authorList(metadata.author, file), released: releaseDate(metadata.released, file), copyright: text('copyright'), license: text('license'), language: text('language', true), tags: [...new Set(tags.map(tag => tag.trim()))], contentTags: [], intro: await introText(file, text('intro')), image: imageUrl, color });
    titles.set(slug, name);
  }
  /** Pages in the folder named like the document (without `.md`) are its children, in natural file-name order. */
  async function folderChildren(file: string) {
    if (!source.list || extname(file).toLowerCase() !== '.md') return [];
    const directory = file.slice(0, -extname(file).length);
    const names = (await source.list(directory)).filter(name => extname(name).toLowerCase() === '.md' && !name.startsWith('.'));
    names.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const prefix = directory.split('/').map(encodeURIComponent).join('/');
    return names.map(name => ({ path: `${prefix}/${encodeURIComponent(name)}`, title: '' }));
  }
  const processedChildren = new Set<string>();
  const membership = new Map<string, string>();
  async function registerChildren(file: string, children: { path: string; title: string }[]) {
    if (processedChildren.has(file)) return;
    processedChildren.add(file);
    if (!children.length) return;
    const rootSlug = register(file);
    const members: string[] = [];
    for (const child of children) {
      const member = register(await markdownTarget(file, child.path));
      if (member === rootSlug) throw new Error(`Children cannot contain their parent: ${file}`);
      if (membership.has(member)) throw new Error(`Repeated child: ${member}`);
      if (child.title) titles.set(member, child.title);
      membership.set(member, rootSlug);
      members.push(member);
    }
    members.forEach((slug, index) => siblings.set(slug, { previous: members[index - 1] ?? null, next: members[index + 1] ?? null }));
  }
  const href = (slug: string, query: string, fragment: string) => options.link
    ? options.link(slug, query, fragment)
    : `${base}/${slug ? slug.split('/').map(encodeURIComponent).join('/') + '/' : ''}${query}${fragment}`;
  // Links and images that already point at their final address (those of an embedded document, written relative to it).
  const rewritten = new WeakSet<object>();
  /** Resolves the links and images of a parsed document, which are written relative to `file`. */
  async function rewriteLinks(tree: MarkdownRoot, file: string) {
    // Content is untrusted: only inert link schemes may reach generated markup.
    visit(tree, 'link', (node, index, parent) => {
      const scheme = node.url.match(/^([a-z][a-z\d+.-]*):/i)?.[1].toLowerCase();
      if (!scheme || safeSchemes.has(scheme) || !parent || index === undefined) return;
      options.diagnostics?.push({ file, target: node.url, message: `Unsupported link scheme "${scheme}:"; rendered as text` });
      parent.children.splice(index, 1, ...node.children);
      return index;
    });
    const links: (Link | Image)[] = [];
    visit(tree, node => { if ((node.type === 'link' || node.type === 'image') && !rewritten.has(node)) links.push(node); });
    for (const node of links) {
      rewritten.add(node);
      // The address changes below (in the preview it even loses its extension), so a 3D model is marked by its own one.
      const model = node.type === 'image' ? node.url.match(/([^/]*)\.(glb|stl|gltf|obj)(?=$|[?#])/i) : null;
      const format = model?.[2].toLowerCase();
      if (model && (format === 'glb' || format === 'stl')) node.data = { ...node.data, hProperties: { ...(node.data as { hProperties?: object } | undefined)?.hProperties, 'data-model': `${safeDecode(model[1])}.${format}` } };
      else if (model && !external.test(node.url)) {
        // These name their colours, textures or shapes in other files, which would not be copied with them.
        const message = `A 3D model must be a .glb or .stl file, not .${format}: ${node.url}`;
        if (!options.diagnostics) throw new Error(`${message} (in ${file})`);
        options.diagnostics.push({ file, target: node.url, message });
        continue;
      }
      if (external.test(node.url)) continue;
      const match = node.url.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/)!;
      // A wikilink names a heading by its text ([[page#Some heading]]); the page's anchors are the slugs rehype-slug makes.
      if (node.type === 'link' && wikiLinks.has(node) && match[3] && !match[3].startsWith('#!')) match[3] = `#${headingSlug(safeDecode(match[3].slice(1)).trim())}`;
      if (!match[1]) continue;
      let fileTarget: string;
      let assetUrl: string | undefined;
      // A link ending in #!download offers the file as it is (even a Markdown file) instead of linking to a page.
      const download = node.type === 'link' && match[3]?.toLowerCase() === '#!download';
      try {
        fileTarget = node.type === 'link' && wikiLinks.has(node)
          ? await markdownTarget(file, node.url) : await target(file, node.url);
        if (download || !(node.type === 'link' && extname(fileTarget).toLowerCase() === '.md')) assetUrl = await asset(fileTarget, download ? 'attachment' : node.type === 'image' ? 'embed' : 'link');
      } catch (error) {
        // Tolerant callers collect broken references; builds keep failing.
        if (!options.diagnostics) throw error;
        options.diagnostics.push({ file, target: node.url, message: error instanceof Error ? error.message : String(error) });
        if (node.type === 'link') node.url = '#';
        continue;
      }
      if (download) {
        const name = basename(fileTarget);
        if (!toString(node).trim()) node.children = [{ type: 'text', value: name }];
        node.data = { ...node.data, hProperties: { ...(node.data as { hProperties?: object } | undefined)?.hProperties, download: name } };
        node.url = `${assetUrl}${match[2] || ''}`;
      }
      else if (node.type === 'link' && extname(fileTarget).toLowerCase() === '.md') {
        const targetSlug = register(fileTarget);
        if (!toString(node).trim()) {
          let label = titles.get(targetSlug) || '';
          async function findTitle(sourceFile: string, seen: Set<string>): Promise<void> {
            if (label || seen.has(sourceFile)) return;
            seen.add(sourceFile);
            const source = await document(sourceFile);
            if (seen.size === 1 && typeof source.metadata.title === 'string') label = source.metadata.title.trim();
            label ||= headingTitle(source.tree);
            for (const path of source.sources) await findTitle(await markdownTarget(sourceFile, path), seen);
          }
          await findTitle(fileTarget, new Set());
          node.children = [{ type: 'text', value: label || targetSlug.split('/').at(-1) || titleFallback }];
        }
        node.url = href(targetSlug, match[2] || '', match[3] || '');
      }
      else {
        node.url = `${assetUrl}${match[2] || ''}${match[3] || ''}`;
      }
    }
  }
  /** The part of a parsed document an embed `![[document#Heading]]` asks for: everything, or one section. */
  function section(tree: MarkdownRoot, heading: string | undefined, from: string): MarkdownRoot['children'] {
    if (!heading) return tree.children;
    if (heading.startsWith('^')) throw new Error(`Block embeds are not supported in ${from}: #${heading}`);
    const wanted = heading.trim().toLowerCase();
    const first = tree.children.findIndex(node => node.type === 'heading' && toString(node).trim().toLowerCase() === wanted);
    if (first === -1) throw new Error(`Missing heading "${heading}" in the embedded document of ${from}`);
    const depth = (tree.children[first] as Heading).depth;
    let last = first + 1;
    while (last < tree.children.length && !(tree.children[last].type === 'heading' && (tree.children[last] as Heading).depth <= depth)) last++;
    return tree.children.slice(first, last);
  }
  /** The content of an embedded document: its body, with its own embeds and sources, links resolved relative to it. */
  async function embeddedContent(file: string, chain: string[], heading?: string): Promise<MarkdownRoot['children']> {
    if (chain.includes(file)) throw new Error(`Circular embed: ${[...chain, file].join(' -> ')}`);
    const { tree, sources } = await document(file);
    const inner = [...chain, file];
    await expandEmbeds(tree, file, inner);
    await rewriteLinks(tree, file);
    const nodes = [...section(tree, heading, file)];
    if (!heading) for (const path of sources) nodes.push(...await embeddedContent(await markdownTarget(file, path), inner));
    return nodes;
  }
  /** Replaces every paragraph made of one `![[document]]` with the embedded document's content. */
  async function expandEmbeds(tree: MarkdownRoot, file: string, chain: string[]) {
    const found: { parent: Parent; index: number; path: string }[] = [];
    visit(tree, 'paragraph', (node, index, parent) => {
      const embed = embeds.get(node);
      if (embed && parent && index !== undefined) found.push({ parent, index, path: embed });
    });
    for (const { parent, index, path } of found.reverse()) {
      const [documentPath, heading] = path.split('#', 2).length === 2 ? [path.slice(0, path.indexOf('#')), path.slice(path.indexOf('#') + 1)] : [path, undefined];
      try {
        parent.children.splice(index, 1, ...await embeddedContent(await markdownTarget(file, documentPath), chain, heading?.trim() || undefined));
      } catch (error) {
        if (!options.diagnostics) throw error;
        options.diagnostics.push({ file, target: path, message: error instanceof Error ? error.message : String(error) });
        parent.children.splice(index, 1, { type: 'paragraph', children: [{ type: 'text', value: `![[${path}]]` }] });
      }
    }
  }
  /** The front page's text in another language: a page body like that of the entry file, whose settings stay in the entry file. */
  async function translation(file: string, language: string): Promise<Translation> {
    textLanguages.set(file, language);
    let title = '', html = '';
    const texts: string[] = [];
    const usedIds = new Set<string>();
    async function append(file: string, ancestors: string[]) {
      if (ancestors.includes(file)) throw new Error(`Circular sources: ${[...ancestors, file].join(' -> ')}`);
      const { tree, sources, metadata } = await document(file);
      if (!ancestors.length) {
        const misplaced = ['books', 'courses', 'children', 'branding', 'theme', 'analytics'].find(key => key in metadata);
        if (misplaced) throw new Error(`"${misplaced}" belongs in ${start}, not in its translation ${file}`);
        if (typeof metadata.title === 'string') title = metadata.title.trim();
      }
      title ||= headingTitle(tree);
      await expandEmbeds(tree, file, [...ancestors, file]);
      texts.push(toString(tree));
      await rewriteLinks(tree, file);
      html += (await renderSource(tree, usedIds)).html + '\n';
      for (const source of sources) await append(await markdownTarget(file, source), [...ancestors, file]);
    }
    await append(file, []);
    return { language, title: title || titleFallback, html, text: texts.join('\n') };
  }
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const slug = queue[cursor];
      let title = titles.get(slug) || '';
      const texts: string[] = [];
      const headings: ContentPage['headings'] = [];
      const helps: HelpSection[] = [];
      const usedIds = new Set<string>();
      let html = '';
      let authors: string[] = [];
      let type: string | undefined;
      let tags: string[] = [];
      let requires: string[] = [];
      let teaches: string[] = [];
      async function append(file: string, ancestors: string[]) {
        if (ancestors.includes(file)) throw new Error(`Circular sources: ${[...ancestors, file].join(' -> ')}`);
        const { tree, sources, children, declaredChildren, metadata } = await document(file);
        if (!ancestors.length) {
          if (!title && typeof metadata.title === 'string') title = metadata.title.trim();
          if (metadata.type !== undefined && typeof metadata.type !== 'string') throw new Error(`Invalid type in ${file}`);
          type = typeof metadata.type === 'string' ? metadata.type : undefined;
          if (relative(root, file).split(sep).includes('resources') && 'tags' in metadata) throw new Error(`Resources cannot have tags: ${file}`);
          authors = authorList(metadata.author, file);
          const pageTags = metadata.tags ?? [];
          if (!Array.isArray(pageTags) || pageTags.some(tag => typeof tag !== 'string' || !tag.trim())) throw new Error(`Invalid tags in ${file}`);
          tags = [...new Set(pageTags.map(tag => tag.trim()))];
          for (const key of ['requires', 'teaches'] as const) {
            if (relative(root, file).split(sep).includes('resources') && key in metadata) throw new Error(`Resources cannot have ${key}: ${file}`);
            const concepts = metadata[key] ?? [];
            if (!Array.isArray(concepts) || concepts.some(concept => typeof concept !== 'string' || !concept.trim())) throw new Error(`Invalid ${key} in ${file}`);
            const unique = [...new Set<string>(concepts.map(concept => concept.trim()))];
            if (key === 'requires') requires = unique; else teaches = unique;
          }
        }
        await registerChildren(file, declaredChildren || file === start ? children : await folderChildren(file));
        title ||= headingTitle(tree);
        await expandEmbeds(tree, file, [...ancestors, file]);
        texts.push(toString(tree));
        await rewriteLinks(tree, file);
        const rendered = await renderSource(tree, usedIds);
        html += rendered.html + '\n'; headings.push(...rendered.headings); helps.push(...rendered.help);
        for (const source of sources) await append(await markdownTarget(file, source), [...ancestors, file]);
      }
      await append(files.get(slug)!, []);
      title ||= slug.split('/').at(-1) || titleFallback;
      const parent = parents.get(slug) ?? null;
      const inTree = parents.has(slug);
      graph.pages.push({ course: owner(files.get(slug)!), slug, title, parent, ...(type !== undefined ? { type } : {}), inTree, authors, tags, requires, teaches, html, text: texts.join('\n'), headings, ...pageHelp(helps), previous: siblings.get(slug)?.previous ?? null, next: siblings.get(slug)?.next ?? null });
      if (inTree) graph.navigation.push({ slug, title, parent });
      if (slug === '' && translated.length) {
        const translations: Translation[] = [];
        for (const { language, name } of translated) translations.push(await translation(await contained(resolve(dirname(start), name)), language));
        graph.pages.at(-1)!.translations = translations;
      }
    }

  // Reject hierarchy cycles even when a branch is reached through an ordinary link.
  for (const member of membership.keys()) {
    const seen = new Set<string>();
    for (let current: string | undefined = member; current !== undefined; current = membership.get(current)) {
      if (seen.has(current)) throw new Error(`Circular children: ${member}`);
      seen.add(current);
    }
  }
  // Attach children after discovery, including children of late-discovered parents.
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const [member, rootSlug] of membership) {
      if (!parents.has(rootSlug)) continue;
      if (parents.has(member)) {
        if (parents.get(member) !== rootSlug) throw new Error(`Conflicting child parent: ${member}`);
        continue;
      }
      for (let ancestor: string | null = rootSlug; ancestor !== null; ancestor = parents.get(ancestor) ?? null) {
        if (ancestor === member) throw new Error(`Circular children: ${member}`);
      }
      parents.set(member, rootSlug);
      const course = owner(files.get(rootSlug)!);
      if (course !== null) declaredOwners.set(files.get(member)!, course);
      expanded = true;
    }
  }
  for (const page of graph.pages) {
    page.title = titles.get(page.slug) || page.title;
    page.previous = siblings.get(page.slug)?.previous ?? null;
    page.next = siblings.get(page.slug)?.next ?? null;
    page.parent = parents.get(page.slug) ?? null;
    page.inTree = parents.has(page.slug);
    page.course = owner(files.get(page.slug)!);
  }
  for (const course of graph.courses) {
    const seen = new Set(course.tags.map(normalizeTag));
    for (const page of graph.pages) {
      if (page.course !== course.slug) continue;
      for (const tag of page.tags) {
        const key = normalizeTag(tag);
        if (seen.has(key)) continue;
        seen.add(key);
        course.contentTags.push(tag);
      }
    }
  }
  // Number only explicit chapter/content pages, in declared children order.
  // Unnumbered wrappers keep the nearest chapter context and consume no number.
  graph.exportManifest = [];
  const pagesBySlug = new Map(graph.pages.map(page => [page.slug, page]));
  for (const course of graph.courses) {
    const counters = new Map<string, number>();
    function numberBranch(slug: string, prefix: number[]) {
      const page = pagesBySlug.get(slug)!;
      let nextPrefix = prefix;
      if (slug !== course.slug && (page.type === 'chapter' || page.type === 'content')) {
        const key = prefix.join('.');
        const index = (counters.get(key) || 0) + 1;
        counters.set(key, index);
        const number = [...prefix, index];
        page.chapter = number.join('.');
        // The pages below a chapter or a content page are numbered below it (1.2, 1.2.1, 1.2.2).
        nextPrefix = number;
        if (page.type === 'content') {
          const source = relative(root, files.get(slug)!).split(sep).join('/');
          const name = basename(source, '.md').replace(/^(?:\d+-)+/, '');
          graph.exportManifest!.push({ course: course.slug, source, number,
            filename: `${number.map(part => String(part).padStart(2, '0')).join('-')}-${name}.md` });
        }
      }
      for (const [child, parent] of membership) if (parent === slug) numberBranch(child, nextPrefix);
    }
    numberBranch(course.slug, []);
  }

  graph.navigation = [];
  function navigationBranch(slug: string) {
    const page = pagesBySlug.get(slug)!;
    graph.navigation.push({ slug, title: page.title, parent: page.parent, ...(page.chapter !== undefined ? { chapter: page.chapter } : {}) });
    const declaredChildren = [...membership].filter(([, rootSlug]) => rootSlug === slug).map(([member]) => member);
    const children = [...parents].filter(([child, parent]) => parent === slug && !declaredChildren.includes(child)).map(([child]) => child);
    for (const child of [...children, ...declaredChildren]) navigationBranch(child);
  }
  navigationBranch('');
  return graph;
}


/**
 * The `theme` of a collection's entry file: `font` (a Google Fonts family), `accent` (`#rrggbb`), `logo` (an https
 * address or a file next to the entry file) and `footer` (`bookmd: false` hides "Built with BookMD"; `text`; `links`, a
 * list of `{ label, url }`). Anything else is a build error, so that a typo does not pass unnoticed.
 */
export async function themeOf(value: unknown, file: string, logoUrl: (logo: string) => Promise<string>): Promise<Theme> {
  const theme = defaultTheme();
  if (value === undefined || value === null) return theme;
  const fail = (what: string): never => { throw new Error(`Invalid theme in ${file}: ${what}`); };
  if (typeof value !== 'object' || Array.isArray(value)) fail('expected an object');
  const data = value as Record<string, unknown>;
  for (const key of Object.keys(data)) if (!['font', 'accent', 'logo', 'footer'].includes(key)) fail(`unknown key ${key}`);
  const text = (v: unknown, what: string, max: number) => {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.trim().length > max) fail(`${what} must be text of at most ${max} characters`);
    return (v as string).trim();
  };
  const font = text(data.font, 'font', 60);
  if (font && !/^[\p{L}\p{N} ]+$/u.test(font)) fail('font must be the name of a Google Fonts family');
  theme.font = font || null;
  const accent = text(data.accent, 'accent', 7);
  if (accent && !/^#[0-9a-f]{6}$/i.test(accent)) fail('accent must be a colour like #1d4ed8');
  theme.accent = accent ? accent.toLowerCase() : null;
  const logo = text(data.logo, 'logo', 500);
  theme.logo = logo ? await logoUrl(logo) : null;
  if (data.footer !== undefined && data.footer !== null) {
    if (typeof data.footer !== 'object' || Array.isArray(data.footer)) fail('footer must be an object');
    const footer = data.footer as Record<string, unknown>;
    for (const key of Object.keys(footer)) if (!['bookmd', 'text', 'links'].includes(key)) fail(`unknown footer key ${key}`);
    if (footer.bookmd !== undefined && typeof footer.bookmd !== 'boolean') fail('footer.bookmd must be true or false');
    theme.footer.bookmd = footer.bookmd !== false;
    theme.footer.text = text(footer.text, 'footer.text', 300);
    const links = footer.links ?? [];
    if (!Array.isArray(links) || links.length > 8) fail('footer.links must be a list of at most 8 links');
    theme.footer.links = (links as unknown[]).map((link, i) => {
      if (!link || typeof link !== 'object') fail(`footer.links[${i}] must be { label, url }`);
      const { label, url } = link as Record<string, unknown>;
      const l = text(label, `footer.links[${i}].label`, 60), u = text(url, `footer.links[${i}].url`, 500);
      if (!l || !/^(https?:\/\/|mailto:)\S+$/i.test(u)) fail(`footer.links[${i}] needs a label and an http(s) or mailto address`);
      return { label: l, url: u };
    });
  }
  return theme;
}
