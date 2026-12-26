import { test, expect } from 'bun:test';
import { mkdtemp, mkdir, writeFile, rm, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify } from 'yaml';
import { buildGraph, processContent, youtubeId, interactiveEmbed } from './content';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { courseMenu } from '../src/lib/course-menu';
import { breadcrumbPath } from '../src/lib/breadcrumb';
import { readingOrder } from '../src/lib/reading-order';

async function fixture(files: Record<string, string>, run: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'bookmd-'));
  try {
    for (const [path, body] of Object.entries(files)) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), body);
    }
    await run(root);
  } finally { await rm(root, { recursive: true, force: true }); }
}
const md = (metadata: object, body: string) => `---\n${stringify(metadata)}---\n${body}`;
const build = async (root: string) => {
  const graph = await buildGraph(root, 'courses.md', '', join(root, 'assets'));
  const virtual = await processContent({
    async resolve(path) { await readFile(join(root, path)); return path; },
    async readText(path) { return readFile(join(root, path), 'utf8'); },
    async list(path) {
      try { return (await readdir(join(root, path), { withFileTypes: true })).filter(entry => !entry.isDirectory()).map(entry => entry.name); } catch { return []; }
    },
    async assetUrl(path, base) {
      return `${base}/content-assets/${createHash('sha256').update(path.slice(1)).digest('hex').slice(0, 16)}${extname(path)}`;
    }
  }, 'courses.md');
  expect(virtual).toEqual(graph);
  return graph;
};
const catalog = md({ courses: ['[[web/course.md]]'] }, '# Courses\nCatalog introduction');
test('numbers explicit types by children order through unnumbered wrappers', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', chapter: 'Ignored', children: ['[[wrapper.md]]', '[[second.md]]'] }, '# Web'),
    'web/wrapper.md': md({ type: 'resource', children: ['[[first.md]]'] }, '# Wrapper'),
    'web/first.md': md({ type: 'chapter', children: ['[[help.md]]', '[[lesson.md]]', '[[nested.md]]'] }, '# First'),
    'web/help.md': '# Help',
    'web/lesson.md': md({ type: 'content', chapter: '99.99' }, '# Lesson'),
    'web/nested.md': md({ type: 'chapter', children: ['[[nested-lesson.md]]'] }, '# Nested'),
    'web/nested-lesson.md': md({ type: 'content' }, '# Nested lesson'),
    'web/second.md': md({ type: 'chapter', children: ['[[second-lesson.md]]'] }, '# Second'),
    'web/second-lesson.md': md({ type: 'content' }, '# Second lesson')
  }, async root => {
    const graph = await build(root);
    const page = (slug: string) => graph.pages.find(page => page.slug === `web/${slug}`)!;
    expect(page('first').chapter).toBe('1');
    expect(page('lesson').chapter).toBe('1.1');
    expect(page('nested').chapter).toBe('1.2');
    expect(page('nested-lesson').chapter).toBe('1.2.1');
    expect(page('second').chapter).toBe('2');
    expect(page('second-lesson').chapter).toBe('2.1');
    expect(page('help')).not.toHaveProperty('chapter');
    expect(page('wrapper')).not.toHaveProperty('chapter');
    expect(graph.pages.find(page => page.slug === 'web')).not.toHaveProperty('chapter');
    expect(graph.exportManifest?.map(item => item.filename)).toEqual(['01-01-lesson.md', '01-02-01-nested-lesson.md', '02-01-second-lesson.md']);
    const menu = courseMenu(graph.navigation, 'web')!;
    expect(menu.children[0].children[0].chapter).toBe('1');
    expect(breadcrumbPath(graph.navigation, 'web/nested-lesson').map(item => item.chapter)).toEqual([undefined, undefined, undefined, '1', '1.2', '1.2.1']);
  });
});

test('renders math, highlighted code, Mermaid and YouTube without raw HTML', async () => {
  await fixture({ 'courses.md': '# Render\n\n$x^2$\n\n```js\nconst n = 1;\n```\n\n```mermaid\ngraph TD; A-->B\n```\n\n[[https://youtu.be/dQw4w9WgXcQ]]\n\n<script>alert(1)</script>' }, async root => {
    const html = (await build(root)).pages[0].html;
    expect(html).toContain('katex'); expect(html).toContain('hljs-keyword');
    expect(html).toContain('mermaid-source'); expect(html).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(html).not.toContain('<script>');
  });
  expect(youtubeId('https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ')).toBeNull();
});

for (const prefix of ['---\n---\n', '---\n\n---\n', '---\n \t\n\t \n---\n', '\uFEFF---\r\n \t\r\n---\r\n', '---\n---']) {
  test(`consumes empty initial frontmatter ${JSON.stringify(prefix)}`, async () => {
    const body = prefix.endsWith('\n') ? '# Body\n\nVisible text\n\n## Details' : '';
    await fixture({ 'courses.md': prefix + body }, async root => {
      const page = (await build(root)).pages[0];
      expect(page.html).toBe(body ? '<h1 id="body">Body</h1>\n<p>Visible text</p>\n<h2 id="details">Details</h2>\n' : '\n');
      expect(page.text).toBe(body ? 'BodyVisible textDetails' : '');
      expect(page.headings).toEqual(body ? [{ id: 'body', title: 'Body', depth: 1 }, { id: 'details', title: 'Details', depth: 2 }] : []);
      expect(page.authors).toEqual([]);
      expect(page.tags).toEqual([]);
    });
  });
}

test('preserves nonempty frontmatter with BOM and CRLF', async () => {
  await fixture({ 'courses.md': '\uFEFF' + md({ author: 'Writer', tags: ['tag'] }, '# Body\n\nText').replace(/\n/g, '\r\n') }, async root => {
    const page = (await build(root)).pages[0];
    expect(page.authors).toEqual(['Writer']);
    expect(page.tags).toEqual(['tag']);
    expect(page.html).toBe('<h1 id="body">Body</h1>\n<p>Text</p>\n');
    expect(page.text).toBe('BodyText');
    expect(page.headings).toEqual([{ id: 'body', title: 'Body', depth: 1 }]);
  });
});

for (const prefix of ['', '---\n---\n', md({ author: 'Writer' }, '')]) {
  test(`retains body thematic breaks after ${JSON.stringify(prefix)}`, async () => {
    await fixture({ 'courses.md': prefix + '# Body\n\n---\n\nText\n\n***\n\nMore\n\n___' }, async root => {
      const page = (await build(root)).pages[0];
      expect(page.html.match(/<hr>/g)).toHaveLength(3);
      expect(page.text).toBe('BodyTextMore');
      expect(page.headings).toEqual([{ id: 'body', title: 'Body', depth: 1 }]);
    });
  });
}

test('retains a lone initial thematic break without closing frontmatter', async () => {
  await fixture({ 'courses.md': '---\n\n# Body\n\nText' }, async root => {
    const page = (await build(root)).pages[0];
    expect(page.html).toBe('<hr>\n<h1 id="body">Body</h1>\n<p>Text</p>\n');
    expect(page.text).toBe('BodyText');
    expect(page.headings).toEqual([{ id: 'body', title: 'Body', depth: 1 }]);
  });
});

test('rejects missing files and escaping content paths', async () => {
  await fixture({ 'courses.md': '[Missing](missing.md)' }, async root => {
    await expect(build(root)).rejects.toThrow();
    await writeFile(join(root, 'courses.md'), '[Escape](../)');
    await expect(build(root)).rejects.toThrow('escapes root');
    await writeFile(join(root, 'courses.md'), md({ courses: ['[[../course.md]]'] }, '# Courses'));
    await expect(build(root)).rejects.toThrow();
  });
});

test('Obsidian callouts preserve Markdown, nested blocks, aliases and fold states', async () => {
  await fixture({
    'courses.md': '# Callouts\n\n> [!TIP] **Custom** title\n> Body with [a link](note.md), $x^2$.\n>\n> - List item\n>\n> > [!warning]- Hidden\n> > Nested body\n\n> [!success]+ Open\n> Visible body\n\n> [!faq]\n\n> [!custom-type] Unknown\n\n> Ordinary quote\n\n```md\n> [!danger] Literal code\n```',
    'note.md': '# Note'
  }, async root => {
    const page = (await build(root)).pages[0];
    expect(page.html).toContain('data-callout="tip"');
    expect(page.html).toContain('<strong>Custom</strong> title');
    expect(page.html).toContain('href="/note/"');
    expect(page.html).toContain('katex');
    expect(page.html).toMatch(/<li>\s*(?:<p>)?List item(?:<\/p>)?\s*<\/li>/);
    expect(page.html).toContain('<details class="callout" data-callout="warning" data-callout-type="warning">');
    expect(page.html).toContain('data-callout-type="success" open');
    expect(page.html).toContain('data-callout="question"');
    expect(page.html).toContain('Faq');
    expect(page.html).toContain('data-callout="note" data-callout-type="custom-type"');
    expect(page.html).toContain('<blockquote>\n<p>Ordinary quote</p>\n</blockquote>');
    expect(page.html).not.toContain('data-callout="danger"');
    expect(page.html).toContain('callout-icon lucide');
    expect(page.html).not.toContain('[!TIP]');
  });
});

test('body wikilinks are rendered and crawled with aliases, anchors, sources and cycles', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', children: ['[[overview.md]]'] }, '# Web'),
    'web/overview.md': md({ sources: ['[[parts.md]]'] }, '# Overview\nBefore [[chapter]] and [[chapter.md#details|Custom title]] after.\n\n`[[missing]]`\n\n```md\n[[missing]]\n```'),
    'web/chapter.md': '# Chapter\n## Details\n[[overview.md]]',
    'web/parts.md': '[[note.md|Note alias]]',
    'web/note.md': '# Note'
  }, async root => {
    const graph = await build(root);
    const overview = graph.pages.find(page => page.slug === 'web/overview')!;
    expect(overview.html).toContain('Before <a href="/web/chapter/">Chapter</a> and');
    expect(overview.html).toContain('<a href="/web/chapter/#details">Custom title</a> after.');
    expect(overview.html).toContain('<a href="/web/note/">Note alias</a>');
    expect(overview.html).toContain('<code>[[missing]]</code>');
    expect(graph.pages.filter(page => page.slug === 'web/chapter')).toHaveLength(1);
    expect(graph.pages.find(page => page.slug === 'web/chapter')?.inTree).toBe(false);
    expect(graph.pages.find(page => page.slug === 'web/chapter')?.html).toContain('href="/web/overview/"');
  });
});


test('local children build nested navigation and sibling order with optional titles', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', tags: ['web'], children: ['[[week/overview.md]]', '[Custom syllabus](syllabus.md)'] }, '# Web\nIntroduction\n[Early B](week/b.md)'),
    'web/week/overview.md': md({ children: ['[[a]]', '[Custom B](b.md)'] }, '# Week'),
    'web/week/a.md': md({ children: ['[[exercises/one.md]]', '[[exercises/two.md]]'] }, '# A'),
    'web/week/b.md': '# B\n[[overview]]',
    'web/week/exercises/one.md': '# One', 'web/week/exercises/two.md': '# Two',
    'web/syllabus.md': '# Syllabus'
  }, async root => {
    const graph = await build(root);
    const pages = new Map(graph.pages.map(page => [page.slug, page]));
    expect(graph.navigation.map(page => page.slug)).toEqual(['', 'web', 'web/week/overview', 'web/week/a', 'web/week/exercises/one', 'web/week/exercises/two', 'web/week/b', 'web/syllabus']);
    expect(pages.get('web/week/b')).toMatchObject({ parent: 'web/week/overview', title: 'Custom B', previous: 'web/week/a', next: null, inTree: true });
    expect(pages.get('web/week/a')).toMatchObject({ previous: null, next: 'web/week/b' });
    expect(pages.get('web/week/overview')).toMatchObject({ previous: null, next: 'web/syllabus' });
    expect(pages.get('web/week/exercises/one')).toMatchObject({ parent: 'web/week/a', next: 'web/week/exercises/two' });
    expect(readingOrder(graph.pages, pages.get('web/week/overview')!, graph.navigation)).toMatchObject({
      next: pages.get('web/week/a'), nextToChild: true, nextFromParent: false
    });
    expect(readingOrder(graph.pages, pages.get('web/week/a')!, graph.navigation)).toMatchObject({
      next: pages.get('web/week/exercises/one'), nextToChild: true, nextFromParent: false
    });
    expect(readingOrder(graph.pages, pages.get('web/week/b')!, graph.navigation)).toMatchObject({
      previous: pages.get('web/week/a'), next: pages.get('web/syllabus'), nextToChild: false, nextFromParent: true
    });
    const menu = courseMenu(graph.navigation, 'web');
    expect(menu?.children.map(page => page.title)).toEqual(['Week', 'Custom syllabus']);
    expect(menu?.children[0].children.map(page => page.title)).toEqual(['A', 'Custom B']);
    expect(menu?.children[0].children[0].children.map(page => page.title)).toEqual(['One', 'Two']);
    expect(pages.get('web')?.html).toContain('Introduction');
    expect(pages.get('web')?.html).not.toContain('Custom syllabus');
  });
});

test('sources compose content without adding hierarchy and resolve local child paths', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'hu', children: ['[[main.md]]'] }, '# Course'),
    'web/main.md': md({ sources: ['[[parts/first]]', '[[parts/second.md]]'] }, '# Main\nOwn body'),
    'web/parts/first.md': md({ sources: ['[[nested.md]]'] }, '# Shared\n[[../note.md]]'),
    'web/parts/second.md': '# Shared\n[Local](#shared)',
    'web/parts/nested.md': 'Nested body', 'web/note.md': '# Note'
  }, async root => {
    const graph = await build(root);
    const page = graph.pages.find(page => page.slug === 'web/main')!;
    expect(page.html.indexOf('Own body')).toBeLessThan(page.html.indexOf('Nested body'));
    expect(page.html).toContain('id="shared-1"');
    expect(page.html).toContain('href="#shared-1"');
    expect(graph.navigation.map(page => page.slug)).toEqual(['', 'web', 'web/main']);
    expect(graph.pages.find(page => page.slug === 'web/note')?.inTree).toBe(false);
    await writeFile(join(root, 'web/parts/nested.md'), md({ sources: ['[[../main.md]]'] }, 'Cycle'));
    await expect(build(root)).rejects.toThrow('Circular sources');
  });
});

test('rejects invalid children, duplicate parents, self references, and hierarchy cycles', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', children: ['[[a.md]]', '[[b.md]]'] }, '# Web'),
    'web/a.md': '# A', 'web/b.md': '# B'
  }, async root => {
    for (const value of ['a.md', '[[]]', '[[a.md|Title]]', 42, ['a.md']]) {
      await writeFile(join(root, 'web/a.md'), md({ children: [value] }, '# A'));
      await expect(build(root)).rejects.toThrow('Invalid children');
    }
    await writeFile(join(root, 'web/a.md'), md({ children: ['[[a.md]]'] }, '# A'));
    await expect(build(root)).rejects.toThrow('cannot contain their parent');
    await writeFile(join(root, 'web/a.md'), md({ children: ['[[b.md]]'] }, '# A'));
    await expect(build(root)).rejects.toThrow('Repeated child');
    await writeFile(join(root, 'web/course.md'), md({ language: 'en', children: ['[[a.md]]'] }, '# Web'));
    await writeFile(join(root, 'web/a.md'), md({ children: ['[[b.md]]'] }, '# A'));
    await writeFile(join(root, 'web/b.md'), md({ children: ['[[course.md]]'] }, '# B'));
    await expect(build(root)).rejects.toThrow('Circular children');
    await writeFile(join(root, 'web/a.md'), md({ series: ['[[b.md]]'] }, '# A'));
    await expect(build(root)).rejects.toThrow('Use children');
  });
});

test('course catalog metadata stays independent and ordinary dividers are rendered', async () => {
  await fixture({
    'courses.md': md({ courses: ['[[hu/course.md]]', '[[en/course.md]]'] }, '# Courses'),
    'hu/course.md': md({ language: 'hu' }, '# Hungarian\n\n***\n\n[[../en/course.md]]'),
    'en/course.md': md({ language: 'en' }, '# English')
  }, async root => {
    const graph = await build(root);
    expect(graph.courses.map(course => course.name)).toEqual(['Hungarian', 'English']);
    expect(graph.courses.map(course => course.language)).toEqual(['hu', 'en']);
    expect(graph.pages.find(page => page.slug === 'hu')?.html).toContain('<hr>');
    expect(graph.pages.find(page => page.slug === 'hu')?.html).toContain('href="/en/"');
  });
});

test('page author and free-form tags belong to the document without inheritance', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', author: 'Course author', tags: ['course'], children: ['[[chapter.md]]', '[[plain.md]]'] }, '# Web'),
    'web/chapter.md': md({ author: '  Chapter author  ', tags: ['custom label', ' saját címke ', 'custom label'], sources: ['[[source.md]]'] }, '# Chapter'),
    'web/source.md': md({ author: 'Source author', tags: ['source'] }, 'Source text'),
    'web/plain.md': '# Plain'
  }, async root => {
    const graph = await build(root);
    const chapter = graph.pages.find(page => page.slug === 'web/chapter')!;
    expect(chapter.authors).toEqual(['Chapter author']);
    expect(chapter.tags).toEqual(['custom label', 'saját címke']);
    const plain = graph.pages.find(page => page.slug === 'web/plain')!;
    expect(plain.authors).toEqual([]);
    expect(plain.tags).toEqual([]);
    for (const metadata of [{ author: 123 }, { tags: 'tag' }, { tags: [''] }]) {
      await writeFile(join(root, 'web/plain.md'), md(metadata, '# Plain'));
      await expect(build(root)).rejects.toThrow('Invalid');
    }
  });
});

test('a course entry named book.md is served at its folder URL', async () => {
  await fixture({
    'courses.md': md({ courses: ['[[web/book.md]]'] }, '# Courses'),
    'web/book.md': md({ language: 'en', children: ['[[lesson.md]]'] }, '# Web'),
    'web/lesson.md': '# Lesson'
  }, async root => {
    const graph = await build(root);
    expect(graph.pages.map(page => page.slug)).toContain('web');
    expect(graph.pages.map(page => page.slug)).toContain('web/lesson');
  });
});

test('page requires and teaches are trimmed, deduplicated and validated', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', children: ['[[chapter.md]]', '[[plain.md]]'] }, '# Web'),
    'web/chapter.md': md({ requires: [' kliens–szerver modell ', 'kliens–szerver modell'], teaches: ['HTTP', 'HTTP-metódus'] }, '# Chapter'),
    'web/plain.md': '# Plain'
  }, async root => {
    const graph = await build(root);
    const chapter = graph.pages.find(page => page.slug === 'web/chapter')!;
    expect(chapter.requires).toEqual(['kliens–szerver modell']);
    expect(chapter.teaches).toEqual(['HTTP', 'HTTP-metódus']);
    const plain = graph.pages.find(page => page.slug === 'web/plain')!;
    expect(plain.requires).toEqual([]);
    expect(plain.teaches).toEqual([]);
    for (const metadata of [{ requires: 'HTTP' }, { teaches: [''] }, { teaches: [1] }]) {
      await writeFile(join(root, 'web/plain.md'), md(metadata, '# Plain'));
      await expect(build(root)).rejects.toThrow('Invalid');
    }
  });
});

test('aggregates all owned pages, including non-tree links, with normalized deduplication', async () => {
  await fixture({
    'courses.md': md({ courses: ['[[web/course.md]]', '[[other/course.md]]'] }, '# Courses'),
    'web/course.md': md({ language: 'hu', author: ' Author ', tags: ['Saját címke'], children: ['[[chapter.md]]'] }, '# Web\n[Loose](loose.md)'),
    'web/chapter.md': md({ tags: ['SAJAT CIMKE', 'Árvíz', 'Two   words'] }, '# Chapter'),
    'web/loose.md': md({ tags: ['arviz', 'two words', 'Only loose'] }, '# Loose'),
    'other/course.md': md({ language: 'en', children: ['[[page.md]]'] }, '# Other'),
    'other/page.md': md({ tags: ['Other only'] }, '# Page')
  }, async root => {
    const graph = await build(root);
    const course = graph.courses[0];
    expect(course.authors).toEqual(['Author']);
    expect(course.tags).toEqual(['Saját címke']);
    expect(course.contentTags.map(tag => tag.toLowerCase())).toContain('only loose');
    expect(course.contentTags).toHaveLength(3);
    expect(course.contentTags).not.toContain('Other only');
    expect(graph.courses[1].contentTags).toEqual(['Other only']);
    expect(graph.pages.find(page => page.slug === 'web/loose')!.inTree).toBe(false);
    expect(course).not.toHaveProperty('year');
    expect(course).not.toHaveProperty('instructor');
  });
});

test('course metadata rejects obsolete fields and invalid author, omits missing author', async () => {
  await fixture({ 'courses.md': catalog, 'web/course.md': md({ language: 'en' }, '# Web') }, async root => {
    expect((await build(root)).courses[0].authors).toEqual([]);
    expect((await build(root)).courses[0].contentTags).toEqual([]);
    for (const metadata of [{ instructor: 'Old' }, { year: 2026 }, { year: null }, { author: 123 }]) {
      await writeFile(join(root, 'web/course.md'), md({ language: 'en', ...metadata }, '# Web'));
      await expect(build(root)).rejects.toThrow();
    }
  });
});


test('embeds standalone Desmos and GeoGebra links and preserves inline or unsupported links', async () => {
  await fixture({ 'courses.md': '# Tools\n\n[[https://www.desmos.com/calculator/abcdefghij]]\n\n[[https://www.geogebra.org/m/RHYH3UQ8]]\n\nInline [graph](https://www.desmos.com/calculator/abcdefghij).\n\nhttps://www.desmos.com/calculator/abcdefghij\n\n[Video](https://youtu.be/dQw4w9WgXcQ)\n\nhttps://www.geogebra.org/m/abc/extra\n\nhttps://desmos.com.evil.test/calculator/abc' }, async root => {
    const html = (await build(root)).pages[0].html;
    expect(html.match(/<iframe/g)).toHaveLength(2);
    expect(html).toContain('https://www.desmos.com/calculator/abcdefghij?embed');
    expect(html).toContain('https://www.geogebra.org/material/iframe/id/RHYH3UQ8/');
    expect(html).toContain('title="GeoGebra activity"');
    expect(html).toContain('class="math-embed"');
    expect(html).toContain('Inline <a href="https://www.desmos.com/calculator/abcdefghij">graph</a>.');
  });
  for (const url of ['javascript:alert(1)', 'https://desmos.com.evil.test/calculator/abc', 'https://www.geogebra.org.evil.test/m/abc', 'https://www.geogebra.org/m/abc/extra', 'https://www.desmos.com/calculator', 'https://user:pass@www.desmos.com/calculator/abc']) {
    expect(interactiveEmbed(url)).toBeNull();
  }
  expect(interactiveEmbed('http://desmos.com/calculator/abc123/?foo=bar')?.src).toBe('https://www.desmos.com/calculator/abc123?embed');
});


test('embeds a Desmos 3D graph using explicit wiki syntax', async () => {
  await fixture({ 'courses.md': '# 3D\n\n[[https://www.desmos.com/3d/8bc9821344]]\n\nhttps://www.desmos.com/3d/8bc9821344' }, async root => {
    const html = (await build(root)).pages[0].html;
    expect(html.match(/<iframe/g)).toHaveLength(1);
    expect(html).toContain('src="https://www.desmos.com/3d/8bc9821344?embed"');
    expect(html).toContain('title="Desmos 3D graph"');
    expect(html).toContain('<a href="https://www.desmos.com/3d/8bc9821344">');
  });
});


test('reads optional catalog branding as trimmed text', async () => {
  await fixture({ 'courses.md': md({ branding: '  University of Pécs FEIT  ' }, '# Courses') }, async root => {
    expect((await build(root)).branding).toBe('University of Pécs FEIT');
  });
  await fixture({ 'courses.md': '# Courses' }, async root => {
    expect((await build(root)).branding).toBe('');
  });
});

test('a folder named like a document supplies its children unless children is declared', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', children: ['[[part.md]]', '[[manual.md]]'] }, '# Web'),
    'web/part.md': md({ type: 'chapter' }, '# Part'),
    'web/part/10-last.md': md({ type: 'content' }, '# Last'),
    'web/part/2-first.md': md({ type: 'content', children: [] }, '# First'),
    'web/part/2-first/ignored.md': '# Ignored',
    'web/part/image.png': 'x',
    'web/part/resources/skipped.md': '# Skipped',
    'web/manual.md': md({ children: ['[[only.md]]'] }, '# Manual'),
    'web/manual/other.md': '# Other',
    'web/only.md': md({ title: 'Only one' }, '## Section')
  }, async root => {
    const graph = await build(root);
    const slug = (name: string) => graph.pages.find(page => page.slug === name)!;
    expect(graph.navigation.filter(item => item.parent === 'web/part').map(item => item.slug)).toEqual(['web/part/2-first', 'web/part/10-last']);
    expect(slug('web/part/2-first').chapter).toBe('1.1');
    expect(slug('web/part/10-last').chapter).toBe('1.2');
    expect(graph.pages.some(page => page.slug === 'web/part/2-first/ignored')).toBe(false);
    expect(graph.pages.some(page => page.slug === 'web/part/resources/skipped')).toBe(false);
    expect(graph.pages.some(page => page.slug === 'web/manual/other')).toBe(false);
    expect(slug('web/only').title).toBe('Only one');
  });
});

test('titles fall back from frontmatter to the shallowest heading', async () => {
  await fixture({
    'courses.md': catalog,
    'web/course.md': md({ language: 'en', children: ['[[a.md]]', '[[b.md]]', '[[c.md]]'] }, '# Web'),
    'web/a.md': '### Deep\n\n## Shallow\n\n## Later',
    'web/b.md': md({ title: 'From frontmatter' }, '# Heading'),
    'web/c.md': 'No headings'
  }, async root => {
    const graph = await build(root);
    expect(['a', 'b', 'c'].map(name => graph.pages.find(page => page.slug === `web/${name}`)!.title)).toEqual(['Shallow', 'From frontmatter', 'c']);
  });
});

test('the front page has its text in other languages from the files next to the entry file', async () => {
  const book = { 'web/course.md': md({ language: 'en' }, '# Web') };
  const own = md({ language: 'en', courses: ['[[web/course.md]]'] }, '# Courses\nWelcome.');
  await fixture({
    ...book, 'courses.md': own,
    'courses.hu.md': md({ title: 'Kurzusok' }, 'Üdv! [Web](web/course.md), [névjegy](rolunk.md)\n\n## Rólunk\n\nHosszabb szöveg.'),
    'courses.old.md': '# Not a language', 'rolunk.md': '# Rólunk'
  }, async root => {
    const graph = await build(root);
    expect(graph.languages).toEqual(['en', 'hu']);
    const front = graph.pages.find(page => page.slug === '')!;
    expect(front.title).toBe('Courses');
    expect(front.translations).toHaveLength(1);
    expect(front.translations![0]).toMatchObject({ language: 'hu', title: 'Kurzusok' });
    expect(front.translations![0].html).toContain('href="/web/"');
    expect(front.translations![0].html).toContain('<h2 id="rólunk">');
    expect(graph.pages.some(page => page.slug === 'rolunk')).toBe(true);
    expect(graph.pages.some(page => page.slug === 'courses.hu')).toBe(false);
  });
  // without its own language named, the collection is as it was
  await fixture({ ...book, 'courses.md': catalog, 'courses.hu.md': '# Kurzusok' }, async root => {
    const graph = await build(root);
    expect(graph.languages).toBeUndefined();
    expect(graph.pages.find(page => page.slug === '')!.translations).toBeUndefined();
  });
  await fixture({ ...book, 'courses.md': own, 'courses.hu.md': md({ courses: [] }, '# Kurzusok') }, async root => { await expect(build(root)).rejects.toThrow('"courses" belongs in'); });
  await fixture({ ...book, 'courses.md': own, 'courses.en.md': '# Again' }, async root => { await expect(build(root)).rejects.toThrow('Two texts in the language en'); });
});


test('embeds PhET simulations, proteins and molecules by their page address', () => {
  const src = (url: string) => interactiveEmbed(url)?.src;
  expect(src('https://phet.colorado.edu/hu/simulations/ph-scale')).toBe('https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_all.html?locale=hu');
  expect(src('https://phet.colorado.edu/pt_BR/simulations/ph-scale/about')).toEndWith('?locale=pt_BR');
  expect(src('https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_hu.html')).toEndWith('ph-scale_all.html?locale=hu');
  expect(src('https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_all.html?locale=%22%3E')).toEndWith('?locale=en');
  expect(src('https://www.rcsb.org/structure/4HHB')).toBe('https://molstar.org/viewer/?hide-controls=1&pdb=4hhb');
  expect(src('https://pubchem.ncbi.nlm.nih.gov/compound/2519')).toContain(encodeURIComponent('/compound/cid/2519/SDF?record_type=3d'));
  expect(src('https://pubchem.ncbi.nlm.nih.gov/compound/Caffeine#section=Structures')).toContain(encodeURIComponent('/compound/name/Caffeine/SDF'));
  for (const url of ['https://phet.colorado.edu/hu/', 'https://phet.colorado.edu.evil.test/hu/simulations/ph-scale', 'https://www.rcsb.org/structure/4HHB/extra', 'https://www.rcsb.org/search', 'https://pubchem.ncbi.nlm.nih.gov/compound/%', 'https://pubchem.ncbi.nlm.nih.gov/']) expect(interactiveEmbed(url)).toBeNull();
});


const dataBook = (page: string, more: Record<string, string> = {}, language = 'en') => ({
  'courses.md': catalog, 'web/course.md': md({ language, children: ['[[page.md]]'] }, '# Web'), 'web/page.md': page, ...more
});
const pageOf = async (root: string) => (await build(root)).pages.find(page => page.slug === 'web/page')!;
const salesBlock = '```csv sales\nmonth,shop,income\n2026-01,Pécs,1200.5\n2026-01,Győr,95\n2026-02,Pécs,80\n```\n';

test('shows a 3D model as a link that the reader turns into a viewer, and refuses .gltf and .obj', async () => {
  await fixture(dataBook('# P\n\n![Heart](heart.glb)\n\n![[heart.glb]]\n\n![Part](Part.STL)', { 'web/heart.glb': 'x', 'web/Part.STL': 'x' }), async root => {
    const { html } = (await buildGraph(root, 'courses.md', '', join(root, 'assets'))).pages.find(page => page.slug === 'web/page')!;
    expect(html).toMatch(/<span class="model-3d" data-format="glb"><a href="\/content-assets\/[0-9a-f]{16}[^"]*\.glb">Heart<\/a><\/span>/);
    expect(html).toContain('>heart.glb</a></span>');
    expect(html).toMatch(/data-format="stl"><a href="[^"]*Part\.STL">Part<\/a>/);
    expect(html).not.toContain('<img');
  });
  for (const file of ['heart.gltf', 'heart.obj']) await fixture(dataBook(`# P\n\n![Heart](${file})`, { [`web/${file}`]: '{}' }), async root => { await expect(build(root)).rejects.toThrow('.glb or .stl'); });
});

test('draws tables, values and charts from the data of the page', async () => {
  await fixture(dataBook(`# P\n\n${salesBlock}\n\`\`\`table\nx: shop\ny: sum(income) as Income\nsort: -Income\n\`\`\`\n\nTotal: **{{sales: sum(income)}}**, best {{max(income)}}, \`{{sum(income)}}\` and {{ name }}.\n\n\`\`\`chart\nx: shop\ny: sum(income)\n\`\`\``), async root => {
    const { html, text } = await pageOf(root);
    expect(html).toContain('<th>shop</th><th align="right">Income</th>');
    expect(html).toContain('<td>Pécs</td><td align="right">1,280.5</td>');
    expect(html).toContain('<strong>1,375.5</strong>, best 1,200.5, <code>{{sum(income)}}</code> and {{ name }}.');
    expect(html).toContain('<figure class="data-chart" data-chart="');
    expect(html).not.toContain('<pre>');
    expect(text).toContain('Pécs');
  });
});

test('reads the data from files, in the language of the book', async () => {
  await fixture(dataBook('# P\n\n![data:a](data/a.csv#range=B2:C3)\n![data:b](data/b.json#daily)\n\n{{a: sum(n)}} | {{b: max(t)}}', { 'web/data/a.csv': 'title;;\n;name;n\n;x;1234,5\n;y;9', 'web/data/b.json': '{"daily":{"t":[1,2.5],"d":["a","b"]}}' }, 'hu'), async root => {
    const { html } = await pageOf(root);
    expect(html).toContain('<p>1234,5 | 2,5</p>');
    expect(html).not.toContain('<img');
  });
});

test('data belongs to its file, also when the file is embedded', async () => {
  await fixture(dataBook('# P\n\n![[part.md]]', { 'web/part.md': `${salesBlock}\n\`\`\`table\ncolumns: shop\ntop: 1\n\`\`\`\n\n{{count()}} rows` }), async root => {
    const { html } = await pageOf(root);
    expect(html).toContain('<td>Pécs</td>');
    expect(html).toContain('<p>3 rows</p>');
  });
});

test('joins sources of data', async () => {
  const shops = '```csv shops\nname,city\nPécs,Baranya\n```\n', block = (lines: string) => `# P\n\n${salesBlock}\n${shops}\n\`\`\`table\n${lines}\n\`\`\``;
  await fixture(dataBook(block('data: sales + shops\non: shop = name\ncolumns: city, sum(income)')), async root => {
    const { html } = await pageOf(root);
    expect(html).toContain('<td>Baranya</td>');
    expect(html).not.toContain('<pre>');
  });
  for (const [lines, message] of [['data: sales + shops', 'no shared column'], ['data: sales +', 'both sides of +'], ['data: sales\non: shop', '"on" joins two sources'], ['data: sales + shop', 'No data named "shop"']]) await fixture(dataBook(block(lines)), async root => { await expect(build(root)).rejects.toThrow(message); });
});

test('CSV that nothing shows, and template syntax without data, stay as they are', async () => {
  await fixture(dataBook(`# P\n\n${salesBlock}\n\`\`\`csv\na,b\n1,2\n\`\`\``), async root => { expect((await pageOf(root)).html.match(/<pre>/g)).toHaveLength(2); });
  await fixture(dataBook('# P\n\nWrite {{ sum(x) }} in the template.'), async root => { expect((await pageOf(root)).html).toContain('{{ sum(x) }}'); });
});

test('mistakes in the data are build errors that name the page, and diagnostics in the preview', async () => {
  const chart = '```chart\nx: shop\ny: sum(incme)\n```';
  for (const [page, message] of [
    [`${salesBlock}\n${chart}`, 'No "incme" column. There are: month, shop, income (in /web/page.md)'],
    ['![data:x](missing.csv)', 'ENOENT'], ['![data:x](https://example.com/x.csv)', 'live data'], ['![data:x:5min](x.csv)', 'Invalid name'],
    ['```table\ndata: other\n```', 'No data named "other"'], ['```table\n```', 'no data in this file'],
    [`${salesBlock}\n${salesBlock}`, 'Two sources'], ['![data:x](../../courses.md)', 'escapes root']
  ]) await fixture(dataBook(`# P\n\n${page}`), async root => { await expect(build(root)).rejects.toThrow(message); });
  await fixture(dataBook(`# P\n\n${salesBlock}\n${chart}\n\nStill here.`), async root => {
    const diagnostics: { file: string; target: string; message: string }[] = [];
    const graph = await processContent({
      async resolve(path) { await readFile(join(root, path)); return path; },
      async readText(path) { return readFile(join(root, path), 'utf8'); },
      async assetUrl(path) { return path; }
    }, 'courses.md', { diagnostics });
    expect(diagnostics).toEqual([{ file: '/web/page.md', target: 'chart', message: 'No "incme" column. There are: month, shop, income' }]);
    expect(graph.pages.find(page => page.slug === 'web/page')!.html).toContain('Still here.');
  });
});
