/**
 * Draws a chart of `chartView()` as an SVG for the exact size it gets, instead of stretching one drawing, so the labels
 * stay readable on a phone. No BookMD imports (see data.ts). The colours are the `--chart-*` variables of chart.css.
 */
import { format, formatDate, formatNumber, time, years, type Cell, type ChartView } from './data';

export type ChartOptions = {
  locale: string;
  /** The texts a chart may need: the slice of the small rest of a pie, and a chart without numbers. */
  texts?: { other: string; empty: string };
  /** The size of the labels in px. */
  font?: number;
  family?: string;
};
type Style = Required<ChartOptions>;
type Out = string[];
type Anchor = 'start' | 'middle' | 'end';

let context: CanvasRenderingContext2D | null | undefined;
let family = 'system-ui, sans-serif';
/** The width of a text; an estimate where there is no canvas. */
function widthOf(text: string, font: number): number {
  if (context === undefined) context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) return text.length * font * 0.55;
  context.font = `500 ${font}px ${family}`;
  return context.measureText(text).width;
}
const safe = (text: string) => text.replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`);
const n = (value: number) => Math.round(value * 10) / 10;
const largest = (list: number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const smallest = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
function cut(text: string, width: number, font: number): string {
  if (widthOf(text, font) <= width) return text;
  let end = text.length;
  while (end > 1 && widthOf(`${text.slice(0, end)}…`, font) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}
const words = (x: number, y: number, text: string, { anchor = 'start', kind = '', font }: { anchor?: Anchor; kind?: string; font: number }) =>
  `<text class="${kind}" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${n(font)}" dominant-baseline="central">${safe(text)}</text>`;

/** Round steps covering low..high. */
function ticks(low: number, high: number, count: number) {
  const raw = (high - low || Math.abs(high) || 1) / Math.max(1, count), power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(one => one * power >= raw * 0.999)! * power;
  const from = Math.floor(low / step + 1e-9), to = Math.max(from + 1, Math.ceil(high / step - 1e-9));
  return { step, list: Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12))) };
}

/** Millions and billions get a short form on the axis. */
function axisText(value: number, step: number, locale: string): string {
  if (Math.abs(value) >= 1e6 || step >= 1e5) return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(value);
  // As many decimals as the step itself has.
  const decimals = Number(step.toPrecision(3)).toString().match(/\.(\d+)$/)?.[1].length ?? (step < 1e-6 ? 10 : 0);
  return formatNumber(value, locale, Math.min(decimals, 10));
}

/** Dates are written as short as their range allows. */
function dateText(points: string[], locale: string) {
  const places = points.map(time), days = (largest(places) - smallest(places)) / 864e5;
  const options: Intl.DateTimeFormatOptions = days > 900 ? { year: 'numeric' }
    : days > 100 ? { year: 'numeric', month: 'short' }
    : days > 2 || points[0].length <= 10 ? { month: 'short', ...(points[0].length > 7 ? { day: 'numeric' } : {}) }
    : { hour: '2-digit', minute: '2-digit' };
  return (text: string) => formatDate(text, locale, options);
}

/** A bar from the baseline with rounded far corners. */
function bar(x: number, y: number, w: number, h: number, side: 'up' | 'down' | 'left' | 'right'): string {
  const r = Math.min(4, w / 2, h / 2), [l, t, e, b] = [x, y, x + w, y + h];
  if (side === 'right') return `M${n(l)} ${n(t)}H${n(e - r)}Q${n(e)} ${n(t)} ${n(e)} ${n(t + r)}V${n(b - r)}Q${n(e)} ${n(b)} ${n(e - r)} ${n(b)}H${n(l)}Z`;
  if (side === 'left') return `M${n(e)} ${n(t)}H${n(l + r)}Q${n(l)} ${n(t)} ${n(l)} ${n(t + r)}V${n(b - r)}Q${n(l)} ${n(b)} ${n(l + r)} ${n(b)}H${n(e)}Z`;
  if (side === 'down') return `M${n(l)} ${n(t)}V${n(b - r)}Q${n(l)} ${n(b)} ${n(l + r)} ${n(b)}H${n(e - r)}Q${n(e)} ${n(b)} ${n(e)} ${n(b - r)}V${n(t)}Z`;
  return `M${n(l)} ${n(b)}V${n(t + r)}Q${n(l)} ${n(t)} ${n(l + r)} ${n(t)}H${n(e - r)}Q${n(e)} ${n(t)} ${n(e)} ${n(t + r)}V${n(b)}Z`;
}

/** Coloured names above the plot; returns the height used. */
function legend(out: Out, names: string[], w: number, font: number): number {
  let x = 0, y = font * 0.7;
  names.forEach((name, i) => {
    const text = cut(name, w - font * 1.2, font), width = widthOf(text, font) + font * 1.1;
    if (x > 0 && x + width > w) { x = 0; y += font * 1.5; }
    out.push(`<circle cx="${n(x + font * 0.35)}" cy="${n(y)}" r="${n(font * 0.35)}" fill="var(--chart-${i + 1})"/>`, words(x + font * 0.95, y, text, { font }));
    x += width + font * 1.2;
  });
  return y + font * 1.4;
}
/** The names of the series: a legend, or for a single one just its name. */
function heading(out: Out, { series }: ChartView, w: number, font: number): number {
  if (series.length > 1) return legend(out, series.map(one => one.name), w, font);
  out.push(words(0, font * 0.6, cut(series[0].name, w, font), { font, kind: 'muted' }));
  return font * 1.9;
}
const colorOf = (model: ChartView, k: number) => model.series.length > 1 ? `var(--chart-${k + 1})` : 'var(--chart-only)';

function pie(out: Out, model: ChartView, w: number, h: number, { font, locale, texts }: Style) {
  const plain = model.x.type === 'number' && years(model.points);
  let slices = model.points.map((point, i) => ({ name: format(point, model.x, locale, plain), value: model.series[0].values[i] ?? 0 })).filter(one => one.value > 0);
  if (slices.length > 6) {
    slices.sort((a, b) => b.value - a.value);
    slices = [...slices.slice(0, 5), { name: texts.other, value: slices.slice(5).reduce((sum, one) => sum + one.value, 0) }];
  }
  const total = slices.reduce((sum, one) => sum + one.value, 0);
  if (!total) { out.push(words(w / 2, h / 2, texts.empty, { font, anchor: 'middle', kind: 'muted' })); return; }
  // Whole percents, unless they would not add up to 100.
  const digits = slices.reduce((sum, one) => sum + Math.round(one.value / total * 100), 0) === 100 ? 0 : 1;
  const percent = (value: number) => new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value / total);
  const share = largest(slices.map(one => widthOf(percent(one.value), font))) * 1.12, line = font * 1.7;
  const longest = largest(slices.map(one => widthOf(one.name, font))) + share + font * 2;
  const beside = w - longest >= h * 0.7 || w > h * 1.2;
  const size = beside ? Math.min(h, w * 0.6, Math.max(w - longest - font, w * 0.35)) : Math.min(w, h - line * slices.length - font);
  // The circle and its names stand together in the middle.
  const width = beside ? Math.min(w, size + font * 1.5 + longest) : w, from = (w - width) / 2;
  const r = Math.max(10, size / 2 - 2), cx = beside ? from + r + 2 : w / 2, cy = beside ? h / 2 : r + 2;
  let angle = -Math.PI / 2;
  slices.forEach((one, i) => {
    const next = angle + one.value / total * Math.PI * 2, at = (a: number, radius: number) => `${n(cx + Math.cos(a) * radius)} ${n(cy + Math.sin(a) * radius)}`;
    const inner = r * 0.55, large = next - angle > Math.PI ? 1 : 0, end = slices.length === 1 ? next - 0.001 : next;
    out.push(`<path class="slice" d="M${at(angle, r)}A${n(r)} ${n(r)} 0 ${large} 1 ${at(end, r)}L${at(end, inner)}A${n(inner)} ${n(inner)} 0 ${large} 0 ${at(angle, inner)}Z" fill="var(--chart-${i + 1})" data-tip="${safe(`${one.name}: ${formatNumber(one.value, locale)} (${percent(one.value)})`)}"/>`);
    angle = next;
  });
  const left = beside ? from + r * 2 + font * 1.5 : Math.max(0, (w - longest) / 2), top = beside ? h / 2 - line * (slices.length - 1) / 2 : r * 2 + font * 1.5;
  slices.forEach((one, i) => {
    const y = top + i * line;
    out.push(`<circle cx="${n(left + font * 0.35)}" cy="${n(y)}" r="${n(font * 0.35)}" fill="var(--chart-${i + 1})"/>`, words(left + font, y, percent(one.value), { font, kind: 'strong' }), words(left + font * 1.4 + share, y, cut(one.name, w - left - font * 1.4 - share, font), { font }));
  });
}

const valuesOf = (model: ChartView) => model.series.flatMap(one => one.values).filter(value => value !== null);

function bars(out: Out, model: ChartView, w: number, h: number, { font, locale }: Style) {
  const { points, series, x } = model, count = points.length, top = heading(out, model, w, font), values = valuesOf(model);
  const plain = x.type === 'number' && years(points), dated = x.type === 'date' ? dateText(points as string[], locale) : null;
  const names = points.map(point => dated ? dated(point as string) : format(point, x, locale, plain));
  const text = (value: number) => formatNumber(value, locale);
  const longest = largest(names.map(name => widthOf(name, font)));
  // Names that do not fit under the bars are written in front of lying ones.
  const lying = x.type === 'text' && longest > w / count * 0.92;
  const direct = series.length === 1 && (lying ? (h - top) / count >= font * 0.9 : largest(values.map(value => widthOf(text(value), font))) < w / count * 0.98);
  const low = Math.min(0, smallest(values)), high = Math.max(0, largest(values));
  const { list, step } = ticks(low, high, direct ? 20 : Math.max(2, Math.min(6, (lying ? w / 5 : h) / (font * 2.6))));
  const start = direct ? low : list[0], end = direct ? high || (low ? 0 : 1) : list.at(-1)!, span = end - start || 1;
  const thick = (band: number) => Math.max(1, Math.min((band * 0.76 - 2 * (series.length - 1)) / series.length, font * 2.6));
  const mark = (path: string, k: number, i: number) => `<path d="${path}" fill="${colorOf(model, k)}" data-tip="${safe(`${names[i]}${series.length > 1 ? `, ${series[k].name}` : ''}: ${text(series[k].values[i]!)}`)}"/>`;

  if (lying) {
    const small = Math.min(font, Math.max(font * 0.75, (h - top) / count * 0.82)), left = Math.min(longest * small / font, w * 0.42) + small * 0.7;
    const valueRoom = direct ? largest(values.map(value => widthOf(text(value), small))) + small * 0.8 : small;
    const bottom = direct ? h : h - font * 1.5, negative = direct && low < 0 ? valueRoom : 0;
    const at = (value: number) => left + negative + (value - start) / span * (w - left - valueRoom - negative), band = (bottom - top) / count, size = thick(band), every = Math.ceil(small * 0.95 / band);
    if (!direct) for (const tick of list) out.push(`<path class="grid" d="M${n(at(tick))} ${n(top)}V${n(bottom)}"/>`, words(at(tick), h - font * 0.6, axisText(tick, step, locale), { font: font * 0.9, anchor: 'middle', kind: 'muted' }));
    points.forEach((_, i) => {
      const middle = top + band * (i + 0.5);
      if (i % every === 0) out.push(words(left - small * 0.7, middle, cut(names[i], left - small * 0.7, small), { font: small, anchor: 'end' }));
      series.forEach((one, k) => {
        const value = one.values[i];
        if (value === null) return;
        const y = middle + (k - series.length / 2) * (size + 2) + 1, from = Math.min(at(0), at(value)), length = Math.abs(at(value) - at(0));
        out.push(mark(bar(from, y, length, size, value < 0 ? 'left' : 'right'), k, i));
        if (direct && i % every === 0) out.push(words(value < 0 ? from - small * 0.4 : from + length + small * 0.4, middle, text(value), { font: small, kind: 'strong', anchor: value < 0 ? 'end' : 'start' }));
      });
    });
    return;
  }

  const left = direct ? 0 : largest(list.map(tick => widthOf(axisText(tick, step, locale), font * 0.9))) + font * 0.7;
  const bottom = h - font * 1.7, above = top + (direct ? font * 1.1 : font * 0.5), below = direct && low < 0 ? bottom - font * 1.1 : bottom;
  const at = (value: number) => below - (value - start) / span * (below - above), band = (w - left) / count, size = thick(band), every = Math.ceil((longest + font * 0.6) / band);
  if (!direct) for (const tick of list) out.push(`<path class="grid" d="M${n(left)} ${n(at(tick))}H${n(w)}"/>`, words(left - font * 0.6, at(tick), axisText(tick, step, locale), { font: font * 0.9, anchor: 'end', kind: 'muted' }));
  points.forEach((_, i) => {
    const middle = left + band * (i + 0.5);
    if (i % every === 0) out.push(words(middle, h - font * 0.6, names[i], { font, anchor: 'middle' }));
    series.forEach((one, k) => {
      const value = one.values[i];
      if (value === null) return;
      const from = Math.min(at(0), at(value)), length = Math.abs(at(value) - at(0));
      out.push(mark(bar(middle + (k - series.length / 2) * (size + 2) + 1, from, size, length, value < 0 ? 'down' : 'up'), k, i));
      if (direct) out.push(words(middle, value < 0 ? from + length + font * 0.7 : from - font * 0.7, text(value), { font, anchor: 'middle', kind: 'strong' }));
    });
  });
  out.push(`<path class="axis" d="M${n(left)} ${n(at(0))}H${n(w)}"/>`);
}

/** Lines and scatters. */
function lines(out: Out, model: ChartView, w: number, h: number, { font, locale }: Style) {
  const { points, series, type, x } = model, scatter = type === 'scatter';
  const values = valuesOf(model), low = smallest(values), high = largest(values);
  // The axis starts at zero only when that does not flatten the line.
  const zero = low >= 0 && high - low > high * 0.5;
  const place = x.type === 'number' ? points as number[] : x.type === 'date' ? (points as string[]).map(time) : points.map((_, i) => i);
  const first = smallest(place), last = largest(place);
  const right = font * 0.6, bottom = h - font * 1.8;
  const lastOf = (values: Cell[]) => values.findLastIndex(value => value !== null);

  // Up to four lines whose ends are well apart are named there; otherwise a legend tells them apart.
  let names: number | null = null, top = 0;
  const scale = (top: number) => {
    const axis = ticks(zero ? 0 : low, high, Math.max(2, Math.min(6, (bottom - top) / (font * 2.4))));
    const from = axis.list[0], span = axis.list.at(-1)! - from;
    return { ...axis, at: (value: number) => bottom - (value - from) / span * (bottom - top - font * 0.5) };
  };
  if (!scatter && series.length > 1 && series.length <= 4 && series.every(one => lastOf(one.values) >= 0 && place[lastOf(one.values)] === last)) {
    const { at } = scale(0), ends = series.map(one => at(one.values[lastOf(one.values)]!)).sort((a, b) => a - b);
    const room = largest(series.map(one => widthOf(one.name, font))) + font * 1.9;
    if (ends.every((y, i) => !i || y - ends[i - 1] >= font * 1.3) && room < w * 0.28) names = room;
  }
  if (names === null) top = heading(out, model, w, font);
  const { list, step, at } = scale(top);
  const left = largest(list.map(tick => widthOf(axisText(tick, step, locale), font * 0.9))) + font * 0.7, end = w - (names ?? right);
  const across = (value: number) => last === first ? (left + end) / 2 : left + font * 0.4 + (value - first) / (last - first) * (end - left - font * 0.4);
  for (const tick of list) out.push(`<path class="grid" d="M${n(left)} ${n(at(tick))}H${n(end)}"/>`, words(left - font * 0.6, at(tick), axisText(tick, step, locale), { font: font * 0.9, anchor: 'end', kind: 'muted' }));

  // Labels of the x axis: round numbers, or evenly chosen ones of the real dates.
  const plain = x.type === 'number' && years(points);
  let marks: [number, string][];
  if (x.type === 'number') {
    const axis = ticks(first, last, Math.max(2, Math.min(8, (end - left) / (font * 4.5))));
    marks = axis.list.filter(tick => tick >= first && tick <= last && (!plain || Number.isInteger(tick))).map(tick => [tick, plain ? String(tick) : axisText(tick, axis.step, locale)]);
  }
  else {
    const text = x.type === 'date' ? dateText(points as string[], locale) : String;
    const all = points.map((point, i): [number, string] => [place[i], text(point as string)]);
    const fit = Math.max(1, Math.floor((end - left) / (largest(all.map(([, one]) => widthOf(one, font))) + font * 1.2)));
    const unique = all.filter(([, one], i) => !i || one !== all[i - 1][1]), every = Math.ceil(unique.length / fit);
    marks = unique.filter((_, i) => i % every === 0);
  }
  for (const [value, text] of marks) {
    const half = widthOf(text, font) / 2;
    out.push(words(Math.max(half, Math.min(w - half, across(value))), h - font * 0.6, text, { font, anchor: 'middle', kind: 'muted' }));
  }

  series.forEach((one, k) => {
    const color = colorOf(model, k);
    if (!scatter) {
      let path = '', drawing = false;
      one.values.forEach((value, i) => {
        if (value === null) { if (series.length === 1) drawing = false; return; }
        path += `${drawing ? 'L' : 'M'}${n(across(place[i]))} ${n(at(value))}`;
        drawing = true;
      });
      out.push(`<path class="line" d="${path}" stroke="${color}"/>`);
    }
    // A long line shows a point only under the pointer.
    const dots = scatter || points.length <= 24;
    one.values.forEach((value, i) => {
      if (value === null) return;
      out.push(`<circle class="${dots ? 'dot' : 'hit'}" cx="${n(across(place[i]))}" cy="${n(at(value))}" r="4" fill="${color}" data-tip="${safe(`${format(points[i], x, locale, plain)}${series.length > 1 ? `, ${one.name}` : ''}: ${formatNumber(value, locale)}`)}"/>`);
    });
    if (names !== null) {
      const y = at(one.values[lastOf(one.values)]!);
      out.push(`<circle cx="${n(end + font * 0.95)}" cy="${n(y)}" r="${n(font * 0.35)}" fill="${color}"/>`, words(end + font * 1.6, y, one.name, { font }));
    }
  });
}

/** The chart as an SVG of exactly `w` × `h` px. */
export function drawChart(model: ChartView, w: number, h: number, options: ChartOptions): string {
  const style: Style = { font: 13, family: 'system-ui, sans-serif', texts: { other: 'Other', empty: 'No data to show' }, ...options };
  family = style.family;
  const out: Out = [];
  if (!valuesOf(model).length) out.push(words(w / 2, h / 2, style.texts.empty, { font: style.font, anchor: 'middle', kind: 'muted' }));
  else if (model.type === 'pie') pie(out, model, w, h, style);
  else (model.type === 'bar' ? bars : lines)(out, model, w, h, style);
  return `<svg viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}" role="img" aria-label="${safe(`${model.series.map(one => one.name).join(', ')} / ${model.x.name}`)}">${out.join('')}</svg>`;
}

export type MountedChart = { destroy(): void };
/** Draws the chart into `el`, again whenever its size changes, and names the mark under the pointer. */
export function mountChart(el: HTMLElement, model: ChartView, options: ChartOptions): MountedChart {
  const canvas = document.createElement('div'), tip = document.createElement('div');
  canvas.className = 'chart-canvas';
  tip.className = 'chart-tip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  el.append(canvas, tip);
  let size = '', lit: Element | null = null;
  const light = (mark: Element | null) => {
    if (mark === lit) return;
    lit?.classList.remove('is-on');
    mark?.classList.add('is-on');
    lit = mark;
    tip.hidden = !mark;
    if (mark) tip.textContent = mark.getAttribute('data-tip');
  };
  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    light(null);
    canvas.innerHTML = drawChart(model, w, h, { family: getComputedStyle(canvas).fontFamily, ...options });
  };
  const move = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    let mark = event.target instanceof Element && event.target.hasAttribute('data-tip') ? event.target : null;
    if (!mark) {
      // Points are small, so the nearest one counts.
      let nearest = 32;
      for (const circle of canvas.querySelectorAll('circle[data-tip]')) {
        const distance = Math.hypot(Number(circle.getAttribute('cx')) - x, Number(circle.getAttribute('cy')) - y);
        if (distance < nearest) { nearest = distance; mark = circle; }
      }
    }
    light(mark);
    if (!mark) return;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, x - tip.offsetWidth / 2))}px`;
    tip.style.top = `${y - tip.offsetHeight - 14 < 0 ? y + 20 : y - tip.offsetHeight - 14}px`;
  };
  const leave = () => light(null);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', move);
  canvas.addEventListener('pointerleave', leave);
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  draw();
  // The labels are measured, so they are placed again once the site's own font is there.
  let gone = false;
  void document.fonts?.ready.then(() => { if (!gone) { size = ''; draw(); } });
  return { destroy() { gone = true; observer.disconnect(); canvas.remove(); tip.remove(); } };
}
