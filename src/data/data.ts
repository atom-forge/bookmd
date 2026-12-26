/**
 * Data behind tables and charts: reads CSV and JSON, then filters, groups and sorts it. No DOM, and no BookMD imports:
 * it is meant to become a package of its own, shared with a presenter.
 *
 * Everything that depends on a language takes a `locale`, and dates are shown as they are written, without a time zone,
 * so the same data gives the same text wherever it is read.
 */

export type Cell = string | number | null;
export type ColumnType = 'number' | 'date' | 'text';
/** `rounded`: the numbers were calculated (an average), so they are shown rounded; others keep their digits. */
export type Column = { name: string; type: ColumnType; rounded?: boolean };
/** An empty cell is null. */
export type Table = {
  columns: Column[];
  rows: Cell[][];
  /** The sources it was joined from, and where their columns are in it. */
  sources?: { name: string; columns: Place[] }[];
};
type Place = { name: string; at: number };
export type TableView = Table & {
  /** The number of rows left out because the view did not say how many it wants. */
  hidden: number;
};
export type ChartType = 'line' | 'bar' | 'pie' | 'scatter';
export type ChartView = {
  type: ChartType;
  x: { name: string; type: ColumnType };
  points: Cell[];
  series: { name: string; values: (number | null)[] }[];
};
/** The `key: value` lines of a chart or table block. */
export type ViewSpec = { where: string[] } & Partial<Record<'data' | 'on' | 'x' | 'y' | 'columns' | 'rows' | 'sort' | 'top' | 'color' | 'type', string>>;

type Term = { fn: string; name: string; text: string; label: string };
type Resolved = Term & { at: number; type: ColumnType; rounded: boolean };

const NUMBER = /^[-+]?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i, CODE = /^[-+]?0\d/; // 007 is a code, not a number
const DATE = /^\d{4}-\d{2}(-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?)?$/;

const numbers = (list: Cell[]) => list as number[];
const FUNCTIONS: Record<string, (list: Cell[]) => Cell> = {
  sum: list => list.length ? numbers(list).reduce((a, b) => a + b, 0) : null,
  avg: list => list.length ? numbers(list).reduce((a, b) => a + b, 0) / list.length : null,
  median: list => {
    const sorted = [...numbers(list)].sort((a, b) => a - b), middle = sorted.length >> 1;
    return !sorted.length ? null : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  },
  // The most frequent value; the earlier one of a tie, and none when nothing repeats.
  mode: list => {
    const counts = new Map<Cell, number>();
    for (const one of list) counts.set(one, (counts.get(one) ?? 0) + 1);
    let most = 0;
    for (const count of counts.values()) most = Math.max(most, count);
    return most > 1 || list.length === 1 ? [...counts].find(([, count]) => count === most)![0] : null;
  },
  min: list => list.length ? list.reduce((a, b) => b! < a! ? b : a) : null,
  max: list => list.length ? list.reduce((a, b) => b! > a! ? b : a) : null,
  first: list => list[0] ?? null,
  last: list => list.at(-1) ?? null,
  count: list => list.length
};

// ---------- Reading ----------

/** Gives every column a type and its cells the matching value. */
function typed(names: string[], rows: unknown[][], comma = false): Table {
  const keep = names.map((_, i) => i).filter(i => names[i] !== '' || rows.some(row => (row[i] ?? '') !== ''));
  const cells: Cell[][] = rows
    .map(row => keep.map(i => { const cell = row[i]; return cell === null || cell === undefined || String(cell).trim() === '' ? null : String(cell).trim(); }))
    .filter(row => row.some(cell => cell !== null));
  const columns = keep.map((i, at): Column => {
    const filled = cells.map(row => row[at]).filter(cell => cell !== null) as string[];
    const all = (test: (cell: string) => boolean) => filled.length > 0 && filled.every(test);
    const plain = (cell: string) => cell.replace(/[\s\u00a0\u202f]/g, '');
    let read: ((cell: string) => number) | null = null;
    if (all(cell => NUMBER.test(plain(cell)) && !CODE.test(plain(cell)))) read = cell => Number(plain(cell));
    else if (all(cell => /^[-+]?\d[\d\s\u00a0\u202f]*(,\d+)?$/.test(cell) && !CODE.test(cell))) {
      // 1,234 in a comma separated file is a thousand; 12,5 is a decimal.
      const thousands = !comma && filled.every(cell => !cell.includes(',') || /,\d{3}$/.test(cell));
      read = cell => Number(plain(cell).replace(',', thousands ? '' : '.'));
    }
    const type = read ? 'number' : all(cell => DATE.test(cell)) ? 'date' : 'text';
    if (read) for (const row of cells) if (row[at] !== null) row[at] = read(row[at] as string);
    return { name: String(names[i]).trim() || `column ${i + 1}`, type };
  });
  return { columns, rows: cells };
}

type Range = { left: number; top: number; right: number; bottom: number };
/** `range=B4:E10` as zero-based edges, or null when there is none. */
function rangeOf(text: string): Range | null {
  const given = text.match(/(?:^|[?#&])range=([^&]*)/i)?.[1];
  if (given === undefined) return null;
  const match = given.match(/^([a-z]{1,3})([1-9]\d*)?(?::|%3a)([a-z]{1,3})([1-9]\d*)?$/i);
  const column = (letters: string) => [...letters.toUpperCase()].reduce((sum, one) => sum * 26 + one.charCodeAt(0) - 64, 0) - 1;
  const range = match && { left: column(match[1]), top: match[2] ? Number(match[2]) - 1 : 0, right: column(match[3]), bottom: match[4] ? Number(match[4]) - 1 : Infinity };
  if (!range || range.right < range.left || range.bottom < range.top) throw new Error(`Invalid range "${given}": write it as B4:E10, or as B4:E to the last row`);
  return range;
}

/** `range` cuts a table out of a sheet; its first row has the names. */
function csv(text: string, range: Range | null): Table {
  const whole = text.replace(/\r\n?/g, '\n'), source = range ? whole.trimEnd() : whole.trim();
  const head = (source.split('\n')[range?.top ?? 0] ?? '').replace(/"[^"]*"/g, '');
  const separator = [',', ';', '\t'].map(mark => [mark, head.split(mark).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i <= source.length; i++) {
    const char: string | undefined = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"' || char === undefined) quoted = false;
      else cell += char;
      if (char !== undefined) continue;
    }
    if (char === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (char === separator || char === '\n' || char === undefined) {
      rows.at(-1)!.push(cell);
      cell = '';
      if (char === '\n') rows.push([]);
    }
    else cell += char;
  }
  const [names, ...body] = range ? rows.slice(range.top, range.bottom + 1).map(row => row.slice(range.left, range.right + 1)) : rows;
  if (!names?.some(name => name.trim())) throw new Error(range ? 'The range is empty' : 'The data has no column names');
  return typed(names.map(name => name.trim()), body, separator === ';');
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === 'object' && !Array.isArray(value);
const isSimple = (value: unknown) => value === null || typeof value !== 'object';
/** Nested values become columns such as `properties.mag`. */
function flat(object: JsonObject, prefix = '', result = new Map<string, unknown>()) {
  for (const [key, value] of Object.entries(object)) {
    if (isObject(value)) flat(value, `${prefix}${key}.`, result);
    else if (!Array.isArray(value)) result.set(prefix + key, value);
    else if (value.every(isSimple)) result.set(prefix + key, value.join(', '));
  }
  return result;
}
function records(list: JsonObject[]): Table {
  const flattened = list.map(one => flat(one)), names = [...new Set(flattened.flatMap(one => [...one.keys()]))];
  return typed(names, flattened.map(one => names.map(name => one.get(name))));
}

/** A JSON value as a table, or null. `sure`: the author pointed at it, so any shape goes. */
function shaped(value: unknown, sure: boolean): Table | null {
  if (Array.isArray(value)) {
    if (!value.length) return sure ? { columns: [], rows: [] } : null;
    if (value.every(isObject)) return records(value);
    if (value.every(Array.isArray) && value[0].every((cell: unknown) => typeof cell === 'string') && (sure || value.length > 1)) return typed(value[0], value.slice(1));
    return sure && value.every(isSimple) ? typed(['value'], value.map(one => [one])) : null;
  }
  if (!isObject(value)) return null;
  const entries = Object.entries(value);
  const lists = entries.filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]) && entry[1].length > 0 && entry[1].every(isSimple));
  if (lists.length > 1 && lists.every(([, list]) => list.length === lists[0][1].length)) return typed(lists.map(([name]) => name), lists[0][1].map((_, i) => lists.map(([, list]) => list[i])));
  const objects = entries.filter((entry): entry is [string, JsonObject] => isObject(entry[1]) && !Object.values(entry[1]).some(Array.isArray));
  if (entries.length > (sure ? 0 : 1) && objects.length === entries.length && (sure || objects.every(([, one]) => Object.keys(one).join() === Object.keys(objects[0][1]).join()))) return records(objects.map(([key, one]) => ({ key, ...one })));
  return sure && entries.length && entries.every(([, one]) => isSimple(one)) ? typed(['key', 'value'], entries) : null;
}

/** `path`, such as `daily` or `data/items`, says where the table is; without it the first one found is used. */
function json(text: string, path: string): Table {
  let value: unknown;
  try { value = JSON.parse(text); }
  catch (error) { throw new Error(`The data is not valid JSON (${error instanceof Error ? error.message : error})`); }
  if (path) {
    for (const part of path.split(/[/.]/).filter(Boolean)) {
      if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) throw new Error(`No "${path}" in the JSON`);
      value = (value as JsonObject)[part];
    }
    const table = shaped(value, true);
    if (!table) throw new Error(`"${path}" in the JSON is not a table`);
    return table;
  }
  for (let level: unknown[] = [value]; level.length; level = level.flatMap(one => one !== null && typeof one === 'object' ? Object.values(one) : [])) {
    for (const one of level) { const table = shaped(one, false); if (table) return table; }
  }
  const table = shaped(value, true);
  if (!table) throw new Error('No table found in the JSON');
  return table;
}

/** Reads CSV or JSON, whichever the text is. `path` is the place of the table: `range=B4:E10` in a CSV, a key in a JSON. */
export function read(text: string, path = ''): Table {
  const source = text.replace(/^\uFEFF/, '');
  // What a file saved in another encoding leaves behind; its accented letters are lost.
  if (source.includes('\uFFFD')) throw new Error('The data is not UTF-8 text: save it again as "CSV UTF-8"');
  const start = source.trimStart()[0];
  if (!start) throw new Error('The data is empty');
  if (start === '{' || start === '[') return json(source, path);
  if (path && !/(?:^|[?#&])range=/i.test(path)) throw new Error(`Nothing to look up by "${path}" in a CSV: use range=B4:E10`);
  return csv(source, rangeOf(path));
}

// ---------- Views ----------

const KEYS = ['data', 'on', 'x', 'y', 'columns', 'where', 'rows', 'sort', 'top', 'color', 'type'];
const unquote = (text: string) => text.trim().replace(/^(["'])(.*)\1$/, '$2');
/** Splits at commas outside brackets and quotes. */
const pieces = (text: string) => (text.match(/(?:"[^"]*"|\([^)]*\)|[^,"(]|["(])+/g) ?? []).map(one => one.trim()).filter(Boolean);

/** Reads the `key: value` lines of a chart or table block. */
export function spec(text: string): ViewSpec {
  const result: ViewSpec = { where: [] };
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const [, name, value] = line.match(/^\s*([a-z]+)\s*:\s*(.*?)\s*$/i) ?? [];
    const key = name?.toLowerCase();
    if (!key || !KEYS.includes(key)) throw new Error(`Cannot understand "${line.trim()}": a line is one of ${KEYS.join(', ')}, a colon and a value`);
    if (key === 'where') result.where.push(value);
    else result[key as Exclude<keyof ViewSpec, 'where'>] = value;
  }
  return result;
}

/** `sum(income) as Income` in its parts. */
function term(text: string): Term {
  const [, body, alias] = text.match(/^(.*?)(?:\s+as\s+(.+))?$/i)!;
  const call = body.trim().match(/^(sum|avg|median|mode|min|max|first|last|count)\((.*)\)$/i);
  return { fn: call ? call[1].toLowerCase() : '', name: unquote(call ? call[2] : body), text: body.trim(), label: alias ? unquote(alias) : '' };
}

/** The columns `name` may mean: one, none, or more when joined sources use the same name. */
function placesOf(table: Table, name: string): number[] {
  const among = (columns: Place[], name: string) => {
    const low = name.toLowerCase();
    for (const test of [(one: string) => one === name, (one: string) => one.toLowerCase() === low, (one: string) => one.toLowerCase().endsWith(`.${low}`)]) {
      const hits = [...new Set(columns.filter(one => test(one.name)).map(one => one.at))];
      if (hits.length) return hits;
    }
    return [];
  };
  const plain = among(table.columns.map((one, at) => ({ name: one.name, at })), name);
  if (plain.length) return plain;
  // `costs.month`: the column of that source.
  const source = table.sources?.find(one => name.toLowerCase().startsWith(`${one.name.toLowerCase()}.`));
  return source ? among(source.columns, name.slice(source.name.length + 1)) : [];
}
/** The name that tells a column apart from the same one of another source. */
function fullName(table: Table, at: number): string {
  const { name } = table.columns[at];
  const source = table.columns.filter(one => one.name === name).length > 1 && table.sources?.find(one => one.columns.some(column => column.at === at));
  return source ? `${source.name}.${name}` : name;
}
function columnOf(table: Table, name: string): number {
  const places = placesOf(table, name);
  if (places.length === 1) return places[0];
  if (places.length) throw new Error(`"${name}" may be several columns: ${places.map(at => fullName(table, at)).join(', ')}`);
  throw new Error(`No "${name}" column. There are: ${table.columns.slice(0, 12).map((_, at) => fullName(table, at)).join(', ')}${table.columns.length > 12 ? '…' : ''}`);
}

/**
 * Joins sources from left to right; only rows with a pair in every one of them stay. They are matched by the columns
 * of the same name, or by those in `on`: `code, year`, or `code = iso, year` when the names differ. A single source
 * only learns its name, so its columns can be written as `source.column` too.
 */
export function join(list: { name: string; table: Table }[], on = ''): Table {
  const pairs = pieces(on).map(text => ({ text, names: text.split('=').map(unquote), used: false }));
  const [first, ...others] = list.map(({ name, table }) => ({ ...table, sources: [{ name, columns: table.columns.map((column, at) => ({ name: column.name, at })) }] }));
  const joined = others.reduce((left, right) => {
    const { name } = right.sources[0], keys: [left: number, right: number][] = [];
    const add = (a: string, b: string) => {
      const l = placesOf(left, a), r = placesOf(right, b);
      if (l.length !== 1 || r.length !== 1) return false;
      if (!keys.some(key => key[0] === l[0] || key[1] === r[0])) keys.push([l[0], r[0]]);
      return true;
    };
    if (!on) for (const column of right.columns) if (left.columns.some(one => one.name.toLowerCase() === column.name.toLowerCase())) add(column.name, column.name);
    // A source without one of the columns is matched by the rest.
    for (const pair of pairs) {
      const [a, b = a] = pair.names;
      if (add(a, b) || add(b, a) || add(a, a) || add(b, b)) pair.used = true;
    }
    if (!keys.length) throw new Error(`"${name}" cannot be joined: there is no shared column. Name the matching ones, such as on: this = that`);

    const keyOf = (row: Cell[], side: 0 | 1) => {
      const cells = keys.map(key => row[key[side]]);
      return cells.includes(null) ? null : JSON.stringify(cells.map(cell => String(cell).toLowerCase()));
    };
    const byKey = new Map<string, Cell[][]>();
    for (const row of right.rows) {
      const key = keyOf(row, 1), same = key !== null && byKey.get(key);
      if (same) same.push(row);
      else if (key !== null) byKey.set(key, [row]);
    }
    const kept = right.columns.map((_, at) => at).filter(at => !keys.some(key => key[1] === at));
    const rows = left.rows.flatMap(row => {
      const key = keyOf(row, 0), found = key === null ? [] : byKey.get(key) ?? [];
      if (found.length > 1) throw new Error(`"${name}" has more than one row for ${keys.map(one => row[one[0]]).join(', ')}. Join by one more column, or put "${name}" first`);
      return found.map(other => [...row, ...kept.map(at => other[at])]);
    });
    if (!rows.length && left.rows.length && right.rows.length) throw new Error(`No row of "${name}" matches the others (${keys.map(key => left.columns[key[0]].name).join(', ')})`);
    const place = (at: number) => keys.find(key => key[1] === at)?.[0] ?? left.columns.length + kept.indexOf(at);
    return { columns: [...left.columns, ...kept.map(at => right.columns[at])], rows, sources: [...left.sources, { name, columns: right.columns.map((column, at) => ({ name: column.name, at: place(at) })) }] };
  }, first);
  const unknown = others.length ? pairs.find(pair => !pair.used) : undefined;
  if (unknown) throw new Error(`"${unknown.text}" in "on: ${on}" joins nothing`);
  return joined;
}

const comparer = (locale: string) => {
  const collator = new Intl.Collator(locale);
  return (a: Cell, b: Cell) => {
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    return typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
  };
};
type Compare = ReturnType<typeof comparer>;

type Test = (row: Cell[]) => boolean;

/** One comparison, such as `year >= 1980`. */
function comparison(table: Table, text: string, compare: Compare): Test {
  const [, left, sign, right] = text.match(/^(.+?)\s*(!=|>=|<=|=|>|<)\s*(.*)$/) ?? [];
  if (!left) throw new Error(`Cannot understand "${text}" in "where": write it as shop = Pécs or income > 100`);
  const at = columnOf(table, unquote(left)), value = unquote(right), empty = value === '';
  const wanted: Cell = empty ? null : table.columns[at].type === 'number' ? Number(value.replace(',', '.')) : value.toLowerCase();
  if (Number.isNaN(wanted)) throw new Error(`"${value}" in "where: ${text}" is not a number`);
  return row => {
    const cell = typeof row[at] === 'string' ? row[at].toLowerCase() : row[at];
    if (sign === '=' || sign === '!=') return (cell === wanted) === (sign === '=');
    if (cell === null || wanted === null) return false;
    const order = compare(cell, wanted);
    return sign === '>' ? order > 0 : sign === '<' ? order < 0 : sign === '>=' ? order >= 0 : order <= 0;
  };
}

/** Comparisons joined by `and`, `or` and brackets; `and` binds tighter. Quotes keep these words in a name or a value. */
function condition(table: Table, text: string, compare: Compare): Test {
  let at = 0;
  const next = (pattern: RegExp) => { const match = text.slice(at).match(pattern); if (match) at += match[0].length; return !!match; };
  const wrong = () => new Error(`The brackets do not match in "where: ${text}"`);

  function any(): Test {
    const tests = [all()];
    while (next(/^\s*or(?=[\s(]|$)/i)) tests.push(all());
    return row => tests.some(test => test(row));
  }
  function all(): Test {
    const tests = [one()];
    while (next(/^\s*and(?=[\s(]|$)/i)) tests.push(one());
    return row => tests.every(test => test(row));
  }
  function one(): Test {
    if (next(/^\s*\(/)) {
      const test = any();
      if (!next(/^\s*\)/)) throw wrong();
      return test;
    }
    const start = at;
    // Brackets inside a name or a value, as in `Income (USD) > 5`, belong to it.
    for (let depth = 0; at < text.length; at++) {
      const rest = text.slice(at), quoted = /(^|[=<>])\s*$/.test(text.slice(start, at)) && rest.match(/^"[^"]*"|^'[^']*'/);
      if (quoted) at += quoted[0].length - 1;
      else if (rest[0] === '(') depth++;
      else if (rest[0] === ')' && depth) depth--;
      else if (rest[0] === ')') break;
      else if (!depth && /^\s+(and|or)([\s(]|$)/i.test(rest)) break;
    }
    return comparison(table, text.slice(start, at).trim(), compare);
  }

  const test = any();
  if (text.slice(at).trim()) throw wrong();
  return test;
}

/** The rows that meet every `where` line. */
function filter(table: Table, lines: string[], compare: Compare): Cell[][] {
  const tests = lines.filter(line => line.trim()).map(line => condition(table, line, compare));
  return tests.length ? table.rows.filter(row => tests.every(test => test(row))) : table.rows;
}

function resolve(table: Table, text: string): Resolved {
  const one = term(text);
  const at = one.fn === 'count' && !one.name ? -1 : columnOf(table, one.name);
  const source = at < 0 ? null : table.columns[at];
  if (['sum', 'avg', 'median'].includes(one.fn) && source!.type !== 'number') throw new Error(`"${source!.name}" is not a column of numbers, so ${one.fn}() cannot be used on it`);
  return { ...one, at, type: one.fn === 'count' ? 'number' : source!.type, rounded: ['avg', 'median'].includes(one.fn), label: one.label || (one.fn === 'count' ? one.name || 'count' : fullName(table, at) !== source!.name ? fullName(table, at) : source!.name.split('.').at(-1)!) };
}
const aggregate = (one: Resolved, rows: Cell[][]): Cell => one.at < 0 ? rows.length : FUNCTIONS[one.fn](rows.map(row => row[one.at]).filter(cell => cell !== null));

/** `4-10`, `4-`, `4` or `last 5`: rows of the source by number, the first one under the names being 1. */
function segment(table: Table, text: string | undefined): Table {
  if (text === undefined) return table;
  const last = text.match(/^last\s+([1-9]\d*)$/i), part = text.match(/^([1-9]\d*)(?:\s*(-)\s*([1-9]\d*)?)?$/);
  if (last) return { ...table, rows: table.rows.slice(-Number(last[1])) };
  if (!part || Number(part[3]) < Number(part[1])) throw new Error(`Cannot understand "rows: ${text}": write it as 4-10 or last 5`);
  return { ...table, rows: table.rows.slice(Number(part[1]) - 1, part[3] ? Number(part[3]) : part[2] ? undefined : Number(part[1])) };
}

function limitOf(top: string | undefined): number {
  if (top === undefined) return Infinity;
  if (!/^[1-9]\d*$/.test(top)) throw new Error(`"top: ${top}" needs a whole number, such as top: 5`);
  return Number(top);
}

/** Rows of the wanted terms: grouped by the plain ones as soon as one of them is a function. */
function select(table: Table, terms: Resolved[], view: ViewSpec, top: string | undefined, compare: Compare) {
  const rows = filter(table, view.where, compare);
  const all = [...terms];
  const order = (view.sort ? pieces(view.sort) : []).map(given => {
    const down = given.startsWith('-'), text = given.replace(/^-\s*/, '');
    // Sorting may use something that is not shown.
    let at = all.findIndex(one => one.text.toLowerCase() === text.toLowerCase() || one.label === unquote(text));
    if (at < 0) { at = all.length; all.push(resolve(table, text)); }
    return { down, at };
  });
  let result: Cell[][];
  if (terms.some(one => one.fn)) {
    if (all.slice(terms.length).some(one => !one.fn)) throw new Error(`"sort: ${view.sort}" cannot be used on grouped rows: sort by a column that is shown, or by a function such as sum(…)`);
    const plain = terms.filter(one => !one.fn), groups = new Map<string, Cell[][]>();
    for (const row of rows) {
      const key = JSON.stringify(plain.map(one => row[one.at]));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }
    if (!groups.size && !plain.length) groups.set('', []);
    result = [...groups.values()].map(group => all.map(one => one.fn ? aggregate(one, group) : group[0][one.at]));
  }
  else {
    if (all.some(one => one.fn)) throw new Error(`"sort: ${view.sort}" needs grouped rows: show a function such as sum(…) too`);
    result = rows.map(row => all.map(one => row[one.at]));
  }
  if (order.length) result.sort((a, b) => {
    for (const { at, down } of order) {
      // Empty cells stay at the end either way.
      const difference = compare(a[at], b[at]) * (down && a[at] !== null && b[at] !== null ? -1 : 1);
      if (difference) return difference;
    }
    return 0;
  });
  return {
    columns: terms.map(({ label, type, rounded }): Column => ({ name: label, type, ...(rounded ? { rounded } : {}) })),
    rows: result.slice(0, limitOf(top)).map(row => row.slice(0, terms.length)), total: result.length
  };
}

/** A table without `top` or an end in `rows` stops here. */
export const MAX_ROWS = 12;
/** What a table block shows. */
export function tableView(source: Table, view: ViewSpec, locale = 'en'): TableView {
  if (view.type !== undefined) throw new Error('"type" belongs to a chart, not to a table');
  const table = segment(source, view.rows), cut = view.top === undefined && !/\d$/.test(view.rows ?? '');
  const names = view.columns ? pieces(view.columns) : [view.x, view.color, ...pieces(view.y ?? '')].filter((one): one is string => !!one);
  const terms = (names.length ? names : table.columns.map((_, at) => `"${fullName(table, at)}"`)).map(name => resolve(table, name));
  const { columns, rows, total } = select(table, terms, view, view.top, comparer(locale));
  const shown = cut ? rows.slice(0, MAX_ROWS) : rows;
  return { columns, rows: shown, hidden: cut ? total - shown.length : 0 };
}

const TYPES: ChartType[] = ['line', 'bar', 'pie', 'scatter'];
const MAX_SERIES = 8;
/** What a chart block shows. */
export function chartView(source: Table, view: ViewSpec, locale = 'en'): ChartView {
  const compare = comparer(locale), table = segment(source, view.rows);
  if (view.columns !== undefined) throw new Error('"columns" belongs to a table: a chart has x and y');
  if (!view.x || !view.y) throw new Error('A chart needs x and y');
  if (view.type && !TYPES.includes(view.type as ChartType)) throw new Error(`Unknown "type: ${view.type}". There are: ${TYPES.join(', ')}`);
  const x = resolve(table, view.x), ys = pieces(view.y).map(name => resolve(table, name));
  if (x.fn) throw new Error(`"x: ${view.x}" must be a column, not a function`);
  for (const y of ys) if (y.type !== 'number') throw new Error(`"${y.label}" is not a column of numbers, so it cannot be drawn`);
  if (view.color && ys.length > 1) throw new Error('With "color" there can be only one y');
  const split = view.color ? [resolve(table, view.color)] : [];
  let { rows } = select(table, [x, ...split, ...ys], view, view.color ? undefined : view.top, compare);
  rows = rows.filter(row => row[0] !== null);
  const wrong = x.type === 'date' ? rows.find(row => Number.isNaN(time(row[0] as string))) : undefined;
  if (wrong) throw new Error(`"${wrong[0]}" in "${x.label}" is not a date that exists`);
  const type = (view.type as ChartType | undefined) ?? (x.type === 'text' || new Set(rows.map(row => row[0])).size < 2 ? 'bar' : 'line');
  if (type === 'scatter' && x.type === 'text') throw new Error('A scatter chart needs numbers or dates on x');
  // Read before the rows go in the order of x, so that a series has the same colour in every chart of the data.
  const names = split.length ? [...new Set(rows.map(row => row[1]))] : [];
  if (!view.sort && x.type !== 'text') rows = [...rows].sort((a, b) => compare(a[0], b[0]));
  const hint = `Use a function, such as sum(${ys[0].name})`;
  let points: Cell[], series: ChartView['series'];
  if (split.length) {
    if (names.length > MAX_SERIES) throw tooMany(names.length);
    let values: Cell[][];
    if (type === 'scatter') {
      points = rows.map(row => row[0]);
      values = names.map(name => rows.map(row => row[1] === name ? row[2] : null));
    }
    else {
      points = [...new Set(rows.map(row => row[0]))].slice(0, limitOf(view.top));
      const cells = new Map<string, Cell>();
      for (const row of rows) {
        const key = JSON.stringify(row.slice(0, 2));
        if (cells.has(key)) throw new Error(`More than one value for ${row[0]}, ${row[1]}. ${hint}`);
        cells.set(key, row[2]);
      }
      values = names.map(name => points.map(point => cells.get(JSON.stringify([point, name])) ?? null));
    }
    series = names.map((name, i) => ({ name: name === null ? '–' : String(name), values: values[i] as (number | null)[] }));
  }
  else {
    points = rows.map(row => row[0]);
    if (type === 'line' && new Set(points).size < points.length) throw new Error(`More than one value for the same x. ${hint}, or a color`);
    series = ys.map((y, i) => ({ name: y.label, values: rows.map(row => row[1 + i]) as (number | null)[] }));
  }
  if (series.length > MAX_SERIES) throw tooMany(series.length);
  if (type === 'pie' && series.length > 1) throw new Error('A pie chart shows a single y');
  if (type === 'pie' && series[0]?.values.some(value => value !== null && value < 0)) throw new Error('A pie chart cannot show negative numbers');
  return { type, x: { name: x.label, type: x.type }, points, series };
}
const tooMany = (count: number) => new Error(`${count} series are too many to tell apart, at most ${MAX_SERIES} fit in a chart. Choose some of them with "where"`);

/** `{{sales: sum(income)}}` in a text: the name of the source (may be missing) and the function. */
export const VALUE = /\{\{\s*(?:([\p{L}\p{N}_-]+)\s*:\s*)?((?:sum|avg|median|mode|min|max|first|last|count)\([^)}]*\))\s*\}\}/giu;
/** One value of a table, such as `last(HUF)`, as text. */
export function single(table: Table, text: string, locale = 'en'): string {
  const one = resolve(table, text), value = aggregate(one, table.rows);
  const plain = one.type === 'number' && !['sum', 'avg', 'median', 'count'].includes(one.fn) && years(table.rows.map(row => row[one.at]));
  return format(value, { type: one.type, rounded: one.rounded }, locale, plain);
}

// ---------- Text ----------

/** Whether the numbers are years, which are written without a thousands separator. */
export const years = (values: Cell[]) => values.every(value => value === null || (Number.isInteger(value) && (value as number) >= 1000 && (value as number) < 3000));

/** A number for reading: rounded by its size, or with `digits` decimals at most. */
export function formatNumber(value: number, locale: string, digits?: number): string {
  const size = Math.abs(value);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits ?? (size >= 1000 ? 0 : size >= 10 ? 1 : 2) }).format(value);
}
const wall = (text: string) => text.replace(' ', 'T').replace(/(T.*?)(?:Z|[+-]\d{2}:?\d{2})$/, '$1');
/** A date as a number. The time zone it may name is left out: a date is shown as it is written. */
export const time = (text: string) => Date.parse(text.length > 10 ? `${wall(text)}Z` : text);
export function formatDate(text: string, locale: string, options?: Intl.DateTimeFormatOptions): string {
  const written: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', ...(text.length > 7 ? { day: 'numeric' } : {}), ...(text.length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}) };
  const at = time(text);
  return Number.isNaN(at) ? text : new Intl.DateTimeFormat(locale, { ...(options ?? written), timeZone: 'UTC' }).format(at);
}
/** A cell as text. `plain`: a number without a thousands separator (see `years`). */
export function format(value: Cell, column: Pick<Column, 'type' | 'rounded'>, locale: string, plain = false): string {
  if (value === null) return '–';
  if (typeof value === 'number') return plain ? String(value) : formatNumber(value, locale, column.rounded ? undefined : 10);
  return column.type === 'date' ? formatDate(value, locale) : value;
}
