import { expect, test } from 'bun:test';
import { chartView, read, spec } from './data';
import { drawChart } from './chart';

const sales = read('month,shop,income\n2026-01,A <b>,120\n2026-02,A <b>,140\n2026-01,B,95\n2026-02,B,');
const draw = (text: string, table = sales) => drawChart(chartView(table, spec(text)), 600, 320, { locale: 'en' });

test('every chart type is drawn, with one mark for every value', () => {
  const marks = (svg: string) => svg.match(/data-tip=/g)?.length ?? 0;
  expect(marks(draw('x: month\ny: income\ncolor: shop'))).toBe(3);
  expect(marks(draw('x: shop\ny: sum(income)'))).toBe(2);
  expect(marks(draw('x: shop\ny: sum(income)\ntype: pie'))).toBe(2);
  expect(marks(draw('x: month\ny: income\ncolor: shop\ntype: scatter'))).toBe(3);
  for (const type of ['line', 'bar', 'pie']) expect(draw(`x: month\ny: sum(income)\ntype: ${type}`)).not.toMatch(/NaN|Infinity|undefined/);
});
test('texts of the data cannot become markup', () => {
  const svg = draw('x: shop\ny: sum(income)');
  expect(svg).not.toContain('<b>');
  expect(svg).toContain('A &#60;b&#62;');
});
test('data without numbers says so', () => {
  expect(draw('x: shop\ny: income\nwhere: shop = C')).toContain('No data to show');
  expect(draw('x: shop\ny: income\ntype: pie', read('shop,income\nA,0'))).toContain('No data to show');
});
test('a single point, a negative and an equal series are drawn', () => {
  for (const data of ['x,y\n1,5', 'x,y\n1,-5\n2,-3', 'x,y\n1,0\n2,0', 'x,y\n1,0.0001\n2,0.0002']) for (const type of ['line', 'bar', 'scatter']) expect(draw(`x: x\ny: y\ntype: ${type}`, read(data))).not.toMatch(/NaN|Infinity/);
});
