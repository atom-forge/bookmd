// @ts-nocheck
// From the bookmd-mermaid prototype (../bookmd-mermaid).
// Sequence diagrams, drawn by BookMD from the data Mermaid's parser produced.

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = t => String(t ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim();

// Mermaid's LINETYPE numbers.
const T = {
  SOLID: 0, DOTTED: 1, NOTE: 2, SOLID_CROSS: 3, DOTTED_CROSS: 4, SOLID_OPEN: 5, DOTTED_OPEN: 6,
  LOOP_START: 10, LOOP_END: 11, ALT_START: 12, ALT_ELSE: 13, ALT_END: 14, OPT_START: 15, OPT_END: 16,
  ACTIVE_START: 17, ACTIVE_END: 18, PAR_START: 19, PAR_AND: 20, PAR_END: 21, RECT_START: 22, RECT_END: 23,
  SOLID_POINT: 24, DOTTED_POINT: 25, AUTONUMBER: 26, CRITICAL_START: 27, CRITICAL_OPTION: 28, CRITICAL_END: 29,
  BREAK_START: 30, BREAK_END: 31, PAR_OVER_START: 32, BIDIRECTIONAL_SOLID: 33, BIDIRECTIONAL_DOTTED: 34,
};
const START = { [T.LOOP_START]: 'loop', [T.ALT_START]: 'alt', [T.OPT_START]: 'opt', [T.PAR_START]: 'par', [T.PAR_OVER_START]: 'par', [T.RECT_START]: 'rect', [T.CRITICAL_START]: 'critical', [T.BREAK_START]: 'break' };
const MID = new Set([T.ALT_ELSE, T.PAR_AND, T.CRITICAL_OPTION]);
const END = new Set([T.LOOP_END, T.ALT_END, T.OPT_END, T.PAR_END, T.RECT_END, T.CRITICAL_END, T.BREAK_END]);
const SIGNALS = new Set([T.SOLID, T.DOTTED, T.SOLID_CROSS, T.DOTTED_CROSS, T.SOLID_OPEN, T.DOTTED_OPEN, T.SOLID_POINT, T.DOTTED_POINT, T.BIDIRECTIONAL_SOLID, T.BIDIRECTIONAL_DOTTED]);

export function sequenceFromDb(db) {
  const actors = db.getActorKeys().map(id => { const a = db.getActor(id); return { id, label: clean(a.description || a.name || id), type: a.type || 'participant' }; });
  const boxes = (db.getBoxes?.() || []).map(b => ({ name: clean(b.name || ''), fill: b.fill, actors: [...(b.actorKeys || [])] }));
  const messages = db.getMessages().map(m => ({
    type: m.type, from: m.from, to: m.to, placement: m.placement, activate: m.activate,
    text: typeof m.message === 'object' && m.message ? '' : clean(m.message || ''),
    auto: typeof m.message === 'object' && m.message ? m.message : null,
  }));
  return { actors, boxes, messages, numbers: !!db.showSequenceNumbers?.() };
}

let ctx;
const measure = font => s => { ctx ||= document.createElement('canvas').getContext('2d'); ctx.font = font; return ctx.measureText(s).width; };
function wrap(text, max, m) {
  const out = [], over = []; // over: frame labels, drawn above lifelines and activations
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) { const t = line ? line + ' ' + w : w; if (line && m(t) > max) { out.push(line); line = w; } else line = t; }
    out.push(line);
  }
  return { lines: out, w: Math.max(0, ...out.map(m)) };
}

export function sequenceSVG(sq, { width = 720 } = {}) {
  const mC = measure(`italic 500 12.5px ${FONT}`), mA = measure(`600 14px ${FONT}`), mM = measure(`400 13.5px ${FONT}`), mN = measure(`400 13px ${FONT}`), mL = measure(`600 12px ${FONT}`);
  const LH = 18, maxMsg = Math.max(140, Math.min(260, width * 0.4));
  const idx = new Map(sq.actors.map((a, i) => [a.id, i]));
  const n = sq.actors.length;

  // Actor heads.
  for (const a of sq.actors) {
    a.t = wrap(a.label, 150, mA);
    a.w = Math.max(84, a.t.w + 28);
    a.h = a.type === 'actor' ? 40 + a.t.lines.length * LH : Math.max(42, a.t.lines.length * LH + 18);
  }
  const headH = Math.max(...sq.actors.map(a => a.h));

  // Room between neighbours: their heads, and every label that has to fit between two lifelines.
  const gap = Array(Math.max(0, n - 1)).fill(0).map((_, i) => (sq.actors[i].w + sq.actors[i + 1].w) / 2 + 28);
  const need = []; // [from, to, width]
  for (const m of sq.messages) {
    if (SIGNALS.has(m.type)) {
      m.t = wrap(m.text, maxMsg, mM);
      const a = idx.get(m.from), b = idx.get(m.to);
      if (a === b) need.push([a, Math.min(a + 1, n - 1), m.t.w + 44, a === n - 1]);
      else need.push([Math.min(a, b), Math.max(a, b), m.t.w + 36]);
    } else if (m.type === T.NOTE) {
      m.t = wrap(m.text, 200, mN);
      m.w = m.t.w + 24;
      const a = idx.get(Array.isArray(m.from) ? m.from[0] : m.from), b = idx.get(Array.isArray(m.to) ? m.to : m.to);
      m.a = Math.min(a, b); m.b = Math.max(a, b);
      if (m.placement === 1 && m.a < n - 1) need.push([m.a, m.a + 1, m.w + 24]);
      if (m.placement === 0 && m.a > 0) need.push([m.a - 1, m.a, m.w + 24]);
    } else if (START[m.type] || MID.has(m.type)) {
      m.t = wrap(m.text, 220, mL);
    }
  }
  let edgeRight = 0, edgeLeft = 0; // room past the last / before the first lifeline
  for (const [a, b, w, past] of need) {
    if (past) { edgeRight = Math.max(edgeRight, w); continue; }
    if (a === b) continue;
    const have = gap.slice(a, b).reduce((s, g) => s + g, 0);
    if (have < w) { const add = (w - have) / (b - a); for (let i = a; i < b; i++) gap[i] += add; }
  }
  for (const m of sq.messages) if (m.type === T.NOTE) {
    if (m.placement === 1 && m.a === n - 1) edgeRight = Math.max(edgeRight, m.w + 16);
    if (m.placement === 0 && m.a === 0) edgeLeft = Math.max(edgeLeft, m.w + 16);
  }
  const x = []; let cx = 16 + Math.max(sq.actors[0]?.w / 2 || 0, edgeLeft);
  sq.actors.forEach((a, i) => { x[i] = cx; cx += gap[i] || 0; });
  let W = (x[n - 1] ?? 0) + Math.max(sq.actors[n - 1]?.w / 2 || 0, edgeRight) + 16;

  // Walk the messages.
  const parts = { frames: [], lines: [], notes: [], acts: [], nums: [] };
  const active = sq.actors.map(() => []); // open activation start y's
  const actX = (i, dir) => x[i] + (active[i].length ? dir * (5 + (active[i].length - 1) * 4) : 0);
  const open = [];
  const touch = (x0, x1) => { for (const f of open) { f.x0 = Math.min(f.x0, x0); f.x1 = Math.max(f.x1, x1); } };
  let y = 16 + headH + 22, num = 0, step = 1, numbers = sq.numbers;
  const boxPad = sq.boxes.some(b => b.name) ? 22 : 0;
  y += boxPad;
  for (const m of sq.messages) {
    if (SIGNALS.has(m.type)) {
      const a = idx.get(m.from), b = idx.get(m.to);
      const th = m.t.lines.filter(Boolean).length * LH;
      const n0 = numbers ? (num += step) : 0;
      if (a === b) {
        const x0 = actX(a, 1), top = y + th;
        parts.lines.push({ m, self: true, x0, y: top, th, n: n0 });
        touch(x[a] - 10, x0 + 40 + m.t.w);
        y = top + 34;
      } else {
        const dir = b > a ? 1 : -1;
        const x0 = actX(a, dir), x1 = actX(b, -dir);
        const ly = y + th + 4;
        parts.lines.push({ m, x0, x1, y: ly, th, n: n0 });
        touch(Math.min(x0, x1), Math.max(x0, x1));
        y = ly + 22;
      }
      if (m.activate) { /* Mermaid adds the ACTIVE_START itself */ }
    } else if (m.type === T.NOTE) {
      const h = m.t.lines.length * 17 + 14;
      let x0, w = m.w;
      if (m.placement === 2) { // over
        const l = x[m.a], r = x[m.b];
        w = Math.max(m.w, r - l + 40);
        x0 = (l + r) / 2 - w / 2;
      } else if (m.placement === 1) x0 = x[m.a] + 14;
      else x0 = x[m.a] - 14 - w;
      parts.notes.push({ m, x: x0, y, w, h });
      touch(x0, x0 + w);
      y += h + 14;
    } else if (START[m.type]) {
      const f = { kind: START[m.type], label: m.t, fill: m.type === T.RECT_START ? m.text : '', y0: y, x0: Infinity, x1: -Infinity, depth: open.length, divs: [] };
      open.push(f); parts.frames.push(f);
      y += f.kind === 'rect' ? 12 : 30 + Math.max(0, m.t.lines.length - 1) * 15;
    } else if (MID.has(m.type)) {
      const f = open.at(-1);
      if (f) { f.divs.push({ y: y, label: m.t }); y += 30; }
    } else if (END.has(m.type)) {
      const f = open.pop();
      if (f) { f.y1 = y; y += 14; }
    } else if (m.type === T.AUTONUMBER && m.auto) {
      numbers = m.auto.visible !== false;
      if (Number.isFinite(m.auto.start)) { step = Number.isFinite(m.auto.step) ? m.auto.step : 1; num = m.auto.start - step; }
    } else if (m.type === T.ACTIVE_START) {
      const i = idx.get(m.from); if (i !== undefined) active[i].push(y - 30);
    } else if (m.type === T.ACTIVE_END) {
      const i = idx.get(m.from); if (i !== undefined && active[i].length) { const d = active[i].length - 1; parts.acts.push({ x: x[i] - 5 + d * 4, y0: active[i].pop(), y1: y - 20 }); }
    }
  }
  active.forEach((st, i) => st.forEach((y0, d) => parts.acts.push({ x: x[i] - 5 + d * 4, y0, y1: y })));
  const H = y + 10;

  // Draw.
  const out = [], over = []; // over: frame labels, drawn above lifelines and activations
  const text = (tx, ty, lines, cls, lh = LH, anchor = 'middle') => lines.map((l, i) => `<text class="${cls}${anchor === 'start' ? ' is-start' : ''}" x="${tx.toFixed(1)}" y="${(ty + i * lh).toFixed(1)}">${esc(l)}</text>`).join('');
  // Boxes behind participants.
  for (const b of sq.boxes) {
    const is = b.actors.map(id => idx.get(id)).filter(i => i !== undefined);
    if (!is.length) continue;
    const l = Math.min(...is.map(i => x[i] - sq.actors[i].w / 2)) - 10, r = Math.max(...is.map(i => x[i] + sq.actors[i].w / 2)) + 10;
    const fill = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+)$/i.test(b.fill || '') && b.fill !== 'transparent' ? ` style="fill:${b.fill};fill-opacity:.25"` : '';
    out.push(`<rect class="bmd-sq-box" x="${l}" y="8" width="${r - l}" height="${H - 12}" rx="10"${fill}/>`);
    if (b.name) out.push(text((l + r) / 2, 24, [b.name], 'bmd-sq-boxlabel'));
  }
  // Frames (outer first).
  for (const f of parts.frames) {
    const inset = f.depth * 8;
    if (!isFinite(f.x0)) { f.x0 = x[0]; f.x1 = x[n - 1]; }
    const fx = Math.max(4, f.x0 - 22 + inset), fx1 = Math.min(W - 4, f.x1 + 22 - inset), fy = f.y0 - 4, fh = (f.y1 ?? y) - fy;
    if (f.kind === 'rect') {
      const ok = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(f.fill.trim());
      out.push(`<rect class="bmd-sq-rect" x="${fx}" y="${fy}" width="${fx1 - fx}" height="${fh}" rx="8"${ok ? ` style="fill:${f.fill.trim()}"` : ''}/>`);
      continue;
    }
    const tagW = mL(f.kind) + 16;
    // A condition sits on a small plate, so a lifeline running under it does not cut through the words.
    const cond = (cx0, cy0, lines) => lines.filter(Boolean).map((l, i) => {
      const t = `[${l}]`, w = mC(t) + 8, yy = cy0 + i * 15;
      return `<rect class="bmd-sq-plate" x="${cx0 - 4}" y="${yy - 8}" width="${w}" height="16" rx="3"/>` + text(cx0, yy, [t], 'bmd-sq-cond', 15, 'start');
    }).join('');
    out.push(`<g class="bmd-sq-frame bmd-sq-${f.kind}"><rect class="bmd-sq-framebox" x="${fx}" y="${fy}" width="${fx1 - fx}" height="${fh}" rx="8"/>` +
      f.divs.map(d => `<path class="bmd-sq-div" d="M${fx},${d.y + 2} H${fx1}"/>`).join('') + '</g>');
    over.push(`<g class="bmd-sq-frame"><path class="bmd-sq-tag" d="M${fx + 8},${fy} H${fx + tagW} V${fy + 14} Q${fx + tagW},${fy + 20} ${fx + tagW - 6},${fy + 20} H${fx} V${fy + 8} Q${fx},${fy} ${fx + 8},${fy} Z"/>` +
      `<text class="bmd-sq-tagtext" x="${fx + 8}" y="${fy + 11}">${esc(f.kind)}</text>` + cond(fx + tagW + 8, fy + 11, f.label.lines) +
      f.divs.map(d => cond(fx + 10, d.y + 16, d.label.lines)).join('') + '</g>');
  }
  // Lifelines and heads.
  sq.actors.forEach((a, i) => {
    out.push(`<path class="bmd-sq-life" d="M${x[i]},${16 + boxPad + headH} V${H - 6}"/>`);
    const top = 16 + boxPad + (headH - a.h);
    if (a.type === 'actor') {
      const hx = x[i], hy = top + 9;
      out.push(`<g class="bmd-sq-actor"><circle cx="${hx}" cy="${hy}" r="8"/><path d="M${hx - 13},${hy + 30} Q${hx - 13},${hy + 12} ${hx},${hy + 12} Q${hx + 13},${hy + 12} ${hx + 13},${hy + 30}"/>` +
        text(hx, top + 40 + 12, a.t.lines, 'bmd-sq-head') + '</g>');
    } else {
      const shape = a.type === 'database'
        ? `<path class="bmd-sq-headbox" d="M${x[i] - a.w / 2},${top + 6} A${a.w / 2},6 0 0 1 ${x[i] + a.w / 2},${top + 6} V${top + a.h - 6} A${a.w / 2},6 0 0 1 ${x[i] - a.w / 2},${top + a.h - 6} Z"/>`
        : `<rect class="bmd-sq-headbox${a.type !== 'participant' ? ' bmd-sq-' + esc(a.type) : ''}" x="${x[i] - a.w / 2}" y="${top}" width="${a.w}" height="${a.h}" rx="${a.type === 'boundary' || a.type === 'control' ? a.h / 2 : 8}"/>`;
      out.push(shape + text(x[i], top + a.h / 2 - ((a.t.lines.length - 1) * LH) / 2 + 1, a.t.lines, 'bmd-sq-head'));
    }
  });
  // Activations.
  for (const a of parts.acts) out.push(`<rect class="bmd-sq-act" x="${a.x}" y="${a.y0}" width="10" height="${Math.max(8, a.y1 - a.y0)}" rx="2"/>`);
  out.push(...over);
  // Messages.
  for (const l of parts.lines) {
    const t = l.m.type;
    const dotted = [T.DOTTED, T.DOTTED_CROSS, T.DOTTED_OPEN, T.DOTTED_POINT, T.BIDIRECTIONAL_DOTTED].includes(t);
    const head = [T.SOLID_CROSS, T.DOTTED_CROSS].includes(t) ? 'cross' : [T.SOLID_OPEN, T.DOTTED_OPEN].includes(t) ? '' : [T.SOLID_POINT, T.DOTTED_POINT].includes(t) ? 'open' : 'arrow';
    const both = t === T.BIDIRECTIONAL_SOLID || t === T.BIDIRECTIONAL_DOTTED;
    const mk = (head ? ` marker-end="url(#ID-${head})"` : '') + (both ? ` marker-start="url(#ID-arrow-s)"` : '');
    const lines = l.m.t.lines.filter(Boolean);
    if (l.self) {
      const { x0, y: yy } = l;
      out.push(`<path class="bmd-sq-msg${dotted ? ' is-dotted' : ''}" d="M${x0},${yy} H${x0 + 30} Q${x0 + 36},${yy} ${x0 + 36},${yy + 6} V${yy + 12} Q${x0 + 36},${yy + 18} ${x0 + 30},${yy + 18} H${x0 + 2}"${mk}/>`);
      out.push(text(x0 + 44, yy - l.th + 13, lines, 'bmd-sq-label', LH, 'start'));
    } else {
      out.push(`<path class="bmd-sq-msg${dotted ? ' is-dotted' : ''}" d="M${l.x0},${l.y} H${l.x1 + (l.x1 > l.x0 ? -1 : 1)}"${mk}/>`);
      out.push(text((l.x0 + l.x1) / 2, l.y - l.th + 9, lines, 'bmd-sq-label'));
    }
    if (l.n) out.push(`<circle class="bmd-sq-num" cx="${l.x0}" cy="${l.y}" r="9"/><text class="bmd-sq-numtext" x="${l.x0}" y="${l.y + 0.5}">${l.n}</text>`);
  }
  // Notes.
  for (const nt of parts.notes) out.push(`<rect class="bmd-sq-note" x="${nt.x}" y="${nt.y}" width="${nt.w}" height="${nt.h}" rx="6"/>` + text(nt.x + nt.w / 2, nt.y + 7 + 17 / 2 + 1, nt.m.t.lines, 'bmd-sq-notetext', 17));

  const id = 'sq' + Math.random().toString(36).slice(2, 8);
  const marker = (name, body, start) => `<marker id="${id}-${name}${start ? '-s' : ''}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="${start ? 'auto-start-reverse' : 'auto'}">${body}</marker>`;
  const defs = marker('arrow', '<path class="bmd-arrow" d="M0,1 L9,5 L0,9 Z"/>') + marker('arrow', '<path class="bmd-arrow" d="M0,1 L9,5 L0,9 Z"/>', true) +
    marker('open', '<path class="bmd-arrow-line" d="M1,1 L9,5 L1,9"/>') + marker('cross', '<path class="bmd-arrow-x" d="M2,2 L8,8 M8,2 L2,8"/>');
  W = Math.ceil(W);
  // A little too wide: shrink it to fit rather than scroll. Much too wide: scroll.
  const k = W > width && W < width * 1.3 ? width / W : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="bmd-flow bmd-seq" viewBox="0 0 ${W} ${Math.ceil(H)}" width="${Math.floor(W * k)}" height="${Math.floor(H * k)}" role="img"><defs>${defs}</defs>${out.join('').replace(/url\(#ID-/g, `url(#${id}-`)}</svg>`;
}
