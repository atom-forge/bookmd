import { describe, expect, test } from 'bun:test';
import { VALUE, chartView, format, formatDate, join, read, single, spec, tableView, time, type Table } from './data';

const rows = (text: string, path = '') => read(text, path).rows;
const types = (text: string) => read(text).columns.map(one => one.type);
const sales = read('month,shop,income\n2026-02,Pécs,140\n2026-01,Pécs,120\n2026-01,Győr,95\n2026-02,Győr,');
const chart = (text: string, table = sales) => chartView(table, spec(text));
const list = (text: string, table = sales) => tableView(table, spec(text));
const long = read(`a\n${Array.from({ length: 30 }, (_, i) => i).join('\n')}`);

describe('reading', () => {
  test('csv: quotes, separators, decimal commas, empty cells', () => {
    expect(rows('a,b\n"x, ""y""\nz",1\n,2')).toEqual([['x, "y"\nz', 1], [null, 2]]);
    expect(rows('a;b\n1,5;x\n2;y')).toEqual([[1.5, 'x'], [2, 'y']]);
    expect(rows('a,b\n"1,234",x\n"12,000",y')).toEqual([[1234, 'x'], [12000, 'y']]);
    expect(rows('a,b\n"12,5",x\n"3",y')).toEqual([[12.5, 'x'], [3, 'y']]);
    expect(rows('a;b\n1 234,5;x')).toEqual([[1234.5, 'x']]);
  });
  test('csv: types, and columns that are empty altogether', () => {
    expect(types('n,code,d,t\n1,007,2026-01-02,x\n-2.5e3,012,2026-01,3')).toEqual(['number', 'text', 'date', 'text']);
    expect(read('"a","",""\n"1","",""').columns).toHaveLength(1);
  });
  test('json shapes', () => {
    expect(rows('[{"a":1,"p":{"m":2}},{"a":3}]')).toEqual([[1, 2], [3, null]]);
    expect(rows('{"units":{"t":"C","u":"x"},"daily":{"t":[1,2],"u":["a","b"]}}')).toEqual([[1, 'a'], [2, 'b']]);
    expect(rows('{"base":"EUR","rates":{"2026-01-01":{"HUF":1},"2026-01-02":{"HUF":2}}}')).toEqual([['2026-01-01', 1], ['2026-01-02', 2]]);
    expect(rows('[{"page":1},[{"date":"2025","v":1},{"date":"2024","v":2}]]', '1')).toEqual([[2025, 1], [2024, 2]]);
    expect(rows('{"a":{"b":{"x":1,"y":2}}}', 'a.b')).toEqual([['x', 1], ['y', 2]]);
    expect(rows('{"rates":{"2026-01-01":{"HUF":1}}}', 'rates')).toEqual([['2026-01-01', 1]]);
    expect(() => rows('{"a":1}', 'b')).toThrow('No "b"');
    expect(() => rows('{"a":1}', 'constructor')).toThrow('No "constructor"');
    expect(() => rows('{"a":')).toThrow('not valid JSON');
  });
  test('a range cuts a table out of a sheet', () => {
    const sheet = '\nReport,,,\n,,,\nx,shop,income,\nx,Pécs,1,\nx,Győr,2,\n,total,3,';
    expect(read(sheet, 'range=B4:C6')).toEqual({ columns: [{ name: 'shop', type: 'text' }, { name: 'income', type: 'number' }], rows: [['Pécs', 1], ['Győr', 2]] });
    expect(read(sheet, 'range=C4:C').rows).toEqual([[1], [2], [3]]);
    for (const wrong of ['range=C6:B4', 'range=4-10', 'range=B0:C4']) expect(() => read(sheet, wrong)).toThrow('B4:E10');
    expect(() => read(sheet, 'range=A40:B50')).toThrow('empty');
    expect(() => read(sheet, 'daily')).toThrow('range=');
  });
  test('a file in another encoding is named as such', () => {
    expect(() => read(new TextDecoder().decode(new Uint8Array([97, 10, 0xf5])))).toThrow('UTF-8');
  });
});

describe('views', () => {
  test('a chart picks its type and groups', () => {
    const one = chart('x: month\ny: sum(income)');
    expect(one.type).toBe('line');
    expect(one.points).toEqual(['2026-01', '2026-02']);
    expect(one.series).toEqual([{ name: 'income', values: [215, 140] }]);
    expect(chart('x: shop\ny: avg(income) as Average')).toMatchObject({ type: 'bar', points: ['Pécs', 'Győr'], series: [{ name: 'Average', values: [130, 95] }] });
  });
  test('color splits into series', () => {
    expect(chart('x: month\ny: income\ncolor: shop').series).toEqual([{ name: 'Pécs', values: [120, 140] }, { name: 'Győr', values: [95, null] }]);
  });
  test('where, sort and top', () => {
    expect(list('columns: shop, income\nwhere: income > 100 and shop = pécs\nsort: -income\ntop: 1').rows).toEqual([['Pécs', 140]]);
    expect(list('columns: shop\nsort: -income').rows.map(row => row[0])).toEqual(['Pécs', 'Pécs', 'Győr', 'Győr']);
    expect(list('x: shop\ny: count() as Number, sum(income)\nsort: sum(income)').rows).toEqual([['Győr', 2, 95], ['Pécs', 2, 260]]);
    expect(list('columns: shop\nwhere: income =').rows).toEqual([['Győr']]);
    expect(list('columns: income\nwhere: income !=').rows).toHaveLength(3);
  });
  test('an empty number is not a zero', () => {
    const costs = read('shop,cost\nPécs,\nGyőr,0\nSzeged,5');
    expect(list('columns: shop\nwhere: cost =', costs).rows).toEqual([['Pécs']]);
    expect(list('columns: shop\nwhere: cost = 0', costs).rows).toEqual([['Győr']]);
    expect(list('columns: shop\nwhere: cost !=', costs).rows).toEqual([['Győr'], ['Szeged']]);
    expect(list('columns: shop\nwhere: cost < 5', costs).rows).toEqual([['Győr']]);
  });
  test('a date that does not exist stays as it is in a table, and cannot be drawn', () => {
    const days = read('day,n\n2026-01-01,1\n2026-99-01,2');
    expect(list('', days).rows).toHaveLength(2);
    expect(() => chart('x: day\ny: n', days)).toThrow('"2026-99-01" in "day"');
  });
  test('texts are sorted by the rules of the language', () => {
    const names = read('n\nzab\nőz\nalma');
    expect(tableView(names, spec('sort: n'), 'hu').rows).toEqual([['alma'], ['őz'], ['zab']]);
  });
  test('a long table is cut and says so', () => {
    expect(list('', long)).toMatchObject({ hidden: 18 });
    expect(list('top: 20', long).rows).toHaveLength(20);
  });
  test('rows by number come before filtering', () => {
    const shown = (rows: string) => list(`columns: income\nrows: ${rows}`).rows.map(row => row[0]);
    expect([shown('2-3'), shown('3-'), shown('1'), shown('last 2'), shown('9-12')]).toEqual([[120, 95], [95, null], [140], [95, null], []]);
    expect(list('columns: income\nrows: 1-3\nwhere: shop = Pécs').rows).toHaveLength(2);
    expect(chart('x: shop\ny: sum(income)\nrows: last 3').series[0].values).toEqual([120, 95]);
    expect(list('rows: 1-20', long)).toMatchObject({ hidden: 0 });
    expect(list('rows: 5-', long)).toMatchObject({ hidden: 14 });
    for (const wrong of ['10-4', '0-3', 'B4:E10']) expect(() => shown(wrong)).toThrow('last 5');
  });
  test('mistakes are named', () => {
    expect(() => chart('x: moth\ny: income')).toThrow('No "moth" column. There are: month, shop, income');
    expect(() => chart('x: month\ny: income')).toThrow('sum(income)');
    expect(() => chart('x: month\ny: shop')).toThrow('not a column of numbers');
    expect(() => chart('x: month')).toThrow('x and y');
    expect(() => list('colour: a')).toThrow('Cannot understand');
    expect(() => list('top: all')).toThrow('top');
    expect(() => list('columns: shop\nsort: sum(income)')).toThrow('grouped');
  });
  test('single values', () => {
    expect(single(sales, 'last(shop)')).toBe('Győr');
    expect(single(sales, 'sum(income)')).toBe('355');
    const heights = read('h,size\n175,38\n1700,40\n160,38\n165,40\n170,41');
    expect(['median(h)', 'avg(h)', 'mode(size)', 'mode(h)'].map(call => single(heights, call))).toEqual(['170', '474', '38', '–']);
    expect(() => single(sales, 'median(shop)')).toThrow('not a column of numbers');
    expect([...'{{median(h)}} {{ s: sum(income) }} {{name}}'.matchAll(VALUE)].map(match => [match[1], match[2]])).toEqual([[undefined, 'median(h)'], ['s', 'sum(income)']]);
  });
  test('a series keeps its colour in every chart, whatever the order on x', () => {
    const names = (type: string, x: string) => chart(`type: ${type}\nx: ${x}\ny: income\ncolor: shop`).series.map(one => one.name);
    expect(names('scatter', 'income')).toEqual(['Pécs', 'Győr']);
    expect(names('bar', 'month')).toEqual(['Pécs', 'Győr']);
  });
});

describe('where', () => {
  const life = read('Entity,Code,Year,Life (years)\nHungary,HUN,1970,69\nHungary,HUN,1990,69.4\nAustria,AUT,1990,75.6\nJapan,JPN,1990,79\nTrinidad and Tobago,TTO,1990,68\nThis or that,X,1990,1');
  const codes = (where: string) => list(`columns: Code, Year\n${where.split('\n').map(line => `where: ${line}`).join('\n')}`, life).rows.map(row => row.join(' '));
  const both = ['HUN 1990', 'AUT 1990'];
  test('or and brackets', () => {
    expect(codes('Year >= 1980 and ( Code="hun" or Code="aut" )')).toEqual(both);
    expect(codes('(Code=hun or Code=aut)and(Year>=1980)')).toEqual(both);
    expect(codes('Year >= 1980 AND ((Code = hun) OR (Code = aut AND Year < 2000))')).toEqual(both);
  });
  test('and binds tighter, lines are joined by and', () => {
    expect(codes('Code = jpn or Code = hun and Year < 1980')).toEqual(['HUN 1970', 'JPN 1990']);
    expect(codes('Code = hun or Code = aut\nYear >= 1980')).toEqual(both);
  });
  test('names and values may hold brackets and the joining words', () => {
    expect(codes('Life (years) > 75 and Year = 1990')).toEqual(['AUT 1990', 'JPN 1990']);
    expect(codes('(Life (years) > 78 or Entity = "Trinidad and Tobago")')).toEqual(['JPN 1990', 'TTO 1990']);
  });
  test('mistakes are told', () => {
    for (const wrong of ['(Code = hun', 'Code = hun)', '(Code = hun))', 'Code = hun or aut', 'Code = hun and', '()', 'Code = hun or (', '(Code = hun) Year = 1990']) expect(() => codes(wrong)).toThrow('where');
  });
});

describe('joined data', () => {
  const life = { name: 'life', table: read('Entity,Code,Year,Life,value\nHungary,HUN,2019,76,1\nHungary,HUN,2020,75,2\nAustria,AUT,2020,81,3\nJapan,JPN,2020,84,4') };
  const gdp = { name: 'gdp', table: read('code,Year,GDP,value\nHUN,2020,33,10\naut,2020,55,20\nHUN,2019,34,30\nXXX,2020,1,40') };
  const place = { name: 'place', table: read('iso,Continent\nHUN,Europe\nAUT,Europe\nJPN,Asia') };
  const show = (sources: { name: string; table: Table }[], on: string | undefined, text: string) => list(text, join(sources, on)).rows.map(row => row.join(' '));
  test('by the columns of the same name', () => {
    const rest = { name: 'gdp', table: read('code,Year,GDP\nHUN,2020,33\naut,2020,55\nXXX,2020,1') };
    expect(show([life, rest], undefined, 'columns: Entity, Life, GDP')).toEqual(['Hungary 75 33', 'Austria 81 55']);
  });
  test('more than two, one of them without the year', () => {
    expect(show([life, gdp, place], 'Code = iso, Year', 'columns: Entity, Year, GDP, Continent\nsort: Entity, Year')).toEqual(['Austria 2020 55 Europe', 'Hungary 2019 34 Europe', 'Hungary 2020 33 Europe']);
    expect(show([life, gdp, place], 'Code, Year, life.Code = place.iso', 'columns: Continent, count()')).toEqual(['Europe 3']);
  });
  test('source.column tells the same names apart', () => {
    const text = 'columns: Entity, life.value, gdp.value\nwhere: gdp.Year = 2020 and GDP.value > 10', joined = join([life, gdp], 'Code, Year');
    expect(list(text, joined)).toMatchObject({ columns: [{ name: 'Entity' }, { name: 'life.value' }, { name: 'gdp.value' }], rows: [['Austria', 3, 20]] });
    expect(list('', joined).columns.map(one => one.name)).toEqual(['Entity', 'Code', 'Year', 'Life', 'life.value', 'GDP', 'gdp.value']);
    expect(() => list('columns: value', joined)).toThrow('life.value, gdp.value');
    expect(show([life], undefined, 'columns: life.Life\ntop: 1')).toEqual(['76']);
  });
  test('charts and sums take them as well', () => {
    expect(chart('x: gdp.GDP\ny: life.Life\ncolor: Entity\ntype: scatter', join([life, gdp], 'Code, Year')).series.map(one => one.name)).toEqual(['Hungary', 'Austria']);
    expect(show([life, gdp], 'Code, Year', 'columns: Entity, sum(gdp.value)')).toEqual(['Hungary 40', 'Austria 20']);
  });
  test('names with a dot of their own still work', () => {
    const quakes = { name: 'q', table: read('[{"id":1,"p":{"mag":5}}]') };
    for (const name of ['mag', 'p.mag', 'q.mag', 'q.p.mag']) expect(show([quakes], undefined, `columns: ${name}`)).toEqual(['5']);
  });
  test('a wrong join is told instead of drawn', () => {
    expect(() => join([life, place])).toThrow('no shared column');
    expect(() => join([life, gdp], 'Code')).toThrow('more than one row for HUN');
    expect(() => join([life, gdp])).toThrow('No row of "gdp" matches');
    expect(() => join([life, gdp], 'Code, Year, Yaer')).toThrow('Yaer');
  });
});

describe('text', () => {
  test('numbers keep their digits unless they were calculated', () => {
    expect(format(1234.56, { type: 'number' }, 'en')).toBe('1,234.56');
    expect(format(0.1 + 0.2, { type: 'number' }, 'hu')).toBe('0,3');
    expect(format(1234.56, { type: 'number', rounded: true }, 'en')).toBe('1,235');
    expect(single(read('year\n2024\n2026'), 'max(year)')).toBe('2026');
  });
  test('a date is shown as it is written, wherever it is read', () => {
    expect(formatDate('2026-03-01', 'en')).toBe('Mar 1, 2026');
    expect(formatDate('2026-03-01T23:30:00+05:00', 'en-GB')).toMatch(/^1 Mar 2026(,| at) 23:30$/); // the word between them depends on the runtime
    expect(time('2026-03-01T10:00Z')).toBe(time('2026-03-01 10:00'));
    expect(formatDate('2026-99-01', 'en')).toBe('2026-99-01');
  });
});
