import { visit, SKIP } from 'unist-util-visit';
import type { Root, RootContent, Code, Paragraph, Text } from 'mdast';
import type { Element, ElementContent } from 'hast';
import { VALUE, chartView, format, formatNumber, join, read, single, spec, tableView, years, type Cell, type ChartView, type Column, type Table, type ViewSpec } from '../data/data';

/**
 * The data of a page: named `csv` and `json` blocks and `![data:name](file)` are sources and show nothing, `table` and
 * `chart` blocks and `{{name: sum(column)}}` show them. Names belong to the file that has them. The build works out the
 * tables, the values and the numbers of the charts, so a page needs no script to show them.
 */
export type PageDataOptions = {
  locale: string;
  /** The text of a data file; `url` is the address in the page, without its fragment. */
  readFile(url: string): Promise<string>;
  /** Reports a mistake: throws in a build, remembers it in the preview. */
  fail(target: string, error: unknown): void;
};

const sourceBlock = /^[\p{L}\p{N}_-]+$/u;
const sourceImage = /^data:([^:]*)(:.*)?$/;
/** The most rows a chart's own table has; the chart shows all of them. */
const CHART_ROWS = 100;
const isHungarian = (locale: string) => /^hu\b/i.test(locale);

const element = (tagName: string, properties: Element['properties'], ...children: ElementContent[]): Element => ({ type: 'element', tagName, properties, children });
const text = (value: string): ElementContent => ({ type: 'text', value });

function tableElement(columns: Column[], rows: Cell[][], hidden: number, locale: string): Element {
  const plain = columns.map((column, i) => column.type === 'number' && years(rows.map(row => row[i])));
  const side = (column: Column) => column.type === 'number' ? { align: 'right' } : {};
  const more = `+ ${formatNumber(hidden, locale)} ${isHungarian(locale) ? 'sor' : hidden === 1 ? 'more row' : 'more rows'}`;
  return element('table', {},
    element('thead', {}, element('tr', {}, ...columns.map(column => element('th', side(column), text(column.name))))),
    element('tbody', {}, ...rows.map(row => element('tr', {}, ...row.map((cell, i) => element('td', columns[i].type === 'date' ? { className: ['whitespace-nowrap'] } : side(columns[i]), text(format(cell, columns[i], locale, plain[i]))))))),
    ...(hidden ? [element('tfoot', {}, element('tr', {}, element('td', { colSpan: columns.length }, text(more))))] : []));
}
function chartElement(view: ChartView, locale: string): Element {
  const columns: Column[] = [{ ...view.x }, ...view.series.map((one): Column => ({ name: one.name, type: 'number', rounded: true }))];
  const rows = view.points.slice(0, CHART_ROWS).map((point, i) => [point, ...view.series.map(one => one.values[i])]);
  return element('figure', { className: ['data-chart'], 'data-chart': JSON.stringify(view), 'data-locale': locale }, tableElement(columns, rows, view.points.length - rows.length, locale));
}
/** A block for the page with ready HTML; `value` is its text for the page's plain text. */
function shown(html: Element): RootContent {
  const words = (node: ElementContent): string => node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(words).join(' ') : '';
  return { type: 'pageData', value: words(html), data: { hName: html.tagName, hProperties: html.properties, hChildren: html.children } } as unknown as RootContent;
}

export async function applyPageData(tree: Root, { locale, readFile, fail }: PageDataOptions): Promise<void> {
  const sources = new Map<string, { table?: Table; error?: unknown; load: () => Promise<Table>; block?: Code; used: boolean }>();
  const views: Code[] = [], files: { name: string; url: string }[] = [];
  const add = (name: string, load: () => Promise<Table>, block?: Code) => {
    if (sources.has(name)) fail(name, new Error(`Two sources of data are named "${name}"`));
    else sources.set(name, { load, block, used: false });
  };
  visit(tree, 'code', node => {
    if (/^(?:csv|json)$/i.test(node.lang ?? '') && sourceBlock.test(node.meta?.trim() ?? '')) add(node.meta!.trim(), async () => read(node.value), node);
    else if (/^(?:chart|table)$/.test(node.lang ?? '') && !node.meta) views.push(node);
  });
  visit(tree, 'paragraph', (node, index, parent) => {
    const kept = node.children.filter(child => {
      const given = child.type === 'image' ? child.alt?.match(sourceImage) : null;
      if (!given || child.type !== 'image') return true;
      files.push({ name: child.alt!.slice(5), url: child.url });
      return false;
    });
    if (kept.length === node.children.length || !parent || index === undefined) return;
    if (kept.every(child => child.type === 'break' || (child.type === 'text' && !child.value.trim()))) { parent.children.splice(index, 1); return index; }
    (node as Paragraph).children = kept;
  });
  for (const { name, url } of files) {
    if (!sourceBlock.test(name)) { fail(url, new Error(`Invalid name of data "${name}": use letters, numbers, - and _`)); continue; }
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) { fail(url, new Error(`The data "${name}" must be a file of the book: a book cannot show live data from another address`)); continue; }
    const at = url.indexOf('#');
    add(name, async () => read(await readFile(at < 0 ? url : url.slice(0, at)), at < 0 ? '' : decodeURIComponent(url.slice(at + 1))));
  }

  const failed = new Set<string>();
  /** The table a view asks for; the name may be left out when there is a single source. */
  async function tableOf(name: string | undefined): Promise<Table> {
    const names = [...sources.keys()];
    if (!name && names.length !== 1) throw new Error(names.length ? `Say which data to use: data: ${names.join(' or ')}` : 'There is no data in this file: add a named csv block or a data file');
    const key = name || names[0], source = sources.get(key);
    if (!source) throw new Error(`No data named "${key}" in this file.${names.length ? ` There is: ${names.join(', ')}` : ''}`);
    source.used = true;
    if (source.error) throw source.error;
    try { return source.table ??= await source.load(); }
    catch (error) {
      source.error = new Error(`Data "${key}": ${error instanceof Error ? error.message : error}`);
      throw source.error;
    }
  }
  /** The table of a view; `data: sales + costs` joins the sources. */
  async function viewed({ data, on }: ViewSpec): Promise<Table> {
    const names = data?.includes('+') ? data.split('+').map(name => name.trim()) : [data];
    if (names.length === 1) {
      if (on !== undefined) throw new Error('"on" joins two sources: data: this + that');
      return join([{ name: data ?? [...sources.keys()][0], table: await tableOf(data) }]);
    }
    const list = [];
    for (const name of names) {
      if (!name) throw new Error(`Name a source on both sides of + in "data: ${data}"`);
      list.push({ name, table: await tableOf(name) });
    }
    return join(list, on);
  }
  /** A mistake of a source is reported once, not by every view of it. */
  function report(target: string, error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (failed.has(message)) return;
    failed.add(message);
    fail(target, error);
  }

  const replaced = new Map<Code, RootContent>();
  for (const block of views) {
    try {
      const view = spec(block.value), table = await viewed(view);
      if (block.lang === 'chart') replaced.set(block, shown(chartElement(chartView(table, view, locale), locale)));
      else {
        const { columns, rows, hidden } = tableView(table, view, locale);
        replaced.set(block, shown(tableElement(columns, rows, hidden, locale)));
      }
    } catch (error) { report(block.lang!, error); }
  }
  const texts: Text[] = [];
  visit(tree, 'text', node => { if (node.value.includes('{{')) texts.push(node); });
  for (const node of texts) {
    for (const [whole, name, call] of node.value.matchAll(VALUE)) {
      // Without any data in the file it is somebody else's template syntax.
      if (!name && !sources.size) continue;
      try { const value = single(await tableOf(name), call, locale); node.value = node.value.replace(whole, () => value); }
      catch (error) { report(whole, error); }
    }
  }
  // A file is a source by its form, so it is read even when nothing shows it: a missing one is a mistake.
  for (const [name, source] of sources) if (!source.block && !source.used) try { await tableOf(name); } catch (error) { report(name, error); }

  visit(tree, 'code', (node, index, parent) => {
    if (!parent || index === undefined) return;
    const view = replaced.get(node);
    if (view) { parent.children[index] = view; return SKIP; }
    // A named block that nothing shows stays the code it was before there were sources.
    if ([...sources.values()].some(source => source.block === node && source.used)) { parent.children.splice(index, 1); return index; }
  });
}
