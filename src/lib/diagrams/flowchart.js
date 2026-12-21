// @ts-nocheck
// From the bookmd-mermaid prototype (../bookmd-mermaid).
// Flowchart layout + SVG for BookMD.
// Takes the graph Mermaid's own parser produced, lays it out left to right,
// and wraps the columns into several rows when the diagram is wider than its box.

const DEF = {
  font: '500 14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  labelFont: '500 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  lineH: 19, labelLineH: 12,
  padX: 16, padY: 10,
  maxLabel: 170, maxEdgeLabel: 130,
  gap: 52, vgap: 22, rowGap: 30, lane: 9,
  margin: 14, radius: 7,
  wrap: true,
};

// ---------- graph from Mermaid's FlowDB ----------

export function graphFromDb(db) {
  const classes = db.getClasses?.() || new Map();
  const classStyles = list => list.flatMap(c => classes.get(c)?.styles || []);
  const subgraphs = (db.getSubGraphs?.() || []).map(sg => ({
    id: sg.id, title: clean(sg.title || ''), members: [...sg.nodes], style: cssOf([...classStyles(['default']), ...classStyles(sg.classes || [])]),
  }));
  const nodes = [...db.getVertices().values()].filter(v => !subgraphs.some(sg => sg.id === v.id)).map(v => ({
    id: v.id, label: clean(v.text ?? v.id), shape: v.type || 'square', classes: v.classes || [],
    style: cssOf([...classStyles(['default']), ...classStyles(v.classes || []), ...(v.styles || [])]),
  }));
  const raw = db.getEdges();
  const edges = raw.map(e => ({
    from: e.start, to: e.end, label: clean(e.text || ''),
    type: e.type || 'arrow_point', stroke: e.stroke || 'normal',
    style: cssOf([...(raw.defaultStyle || []), ...(e.style || [])]),
  }));
  return { dir: db.getDirection?.() || 'TB', nodes, edges, subgraphs };
}

// ---------- graph from Mermaid's StateDB ----------

export function graphFromStateDb(db) {
  const data = db.getData();
  const all = data.nodes.filter(n => n.shape !== 'noteGroup' && n.shape !== 'divider');
  const groups = all.filter(n => n.isGroup);
  const noteParent = new Map(data.nodes.filter(n => n.shape === 'noteGroup').map(n => [n.id, n]));
  const text = n => {
    const d = Array.isArray(n.description) ? n.description.filter(Boolean) : [];
    return clean([n.label, ...d].filter(Boolean).join('\n'));
  };
  const shapeOf = n => ({ stateStart: 'start', stateEnd: 'end', choice: 'choice', fork: 'bar', join: 'bar', note: 'note' }[n.shape] || 'round');
  const parentOf = n => (noteParent.has(n.parentId) ? noteParent.get(n.parentId).parentId : n.parentId);
  const nodes = all.filter(n => !n.isGroup).map(n => {
    const shape = shapeOf(n);
    return {
      id: n.id, shape, classes: [], label: ['start', 'end', 'choice', 'bar'].includes(shape) ? '' : text(n),
      style: shape === 'note' ? null : cssOf([...(n.cssCompiledStyles || []), ...(n.cssStyles || [])]),
    };
  });
  const edges = data.edges.map(e => ({ from: e.start, to: e.end, label: clean(e.label || ''), type: 'arrow_point', stroke: 'normal', style: null }));
  // A note hangs on its state by a dotted line.
  for (const n of all) {
    if (n.shape !== 'note') continue;
    const anchor = noteParent.get(n.parentId)?.id?.split('----')[0];
    if (!anchor) continue;
    const left = /left/.test(n.position || '');
    edges.push({ from: left ? n.id : anchor, to: left ? anchor : n.id, label: '', type: 'arrow_open', stroke: 'dotted', style: null, note: true });
  }
  const subgraphs = groups.map(gr => ({
    id: gr.id, title: clean(gr.label || gr.id), style: cssOf([...(gr.cssCompiledStyles || []), ...(gr.cssStyles || [])]),
    members: all.filter(n => parentOf(n) === gr.id && n.shape !== 'note').map(n => n.id),
  }));
  // Inner groups first, as the flowchart parser lists them.
  const depth = id => { let d = 0; for (let g = groups.find(x => x.id === id); g?.parentId; g = groups.find(x => x.id === g.parentId)) d++; return d; };
  subgraphs.sort((a, b) => depth(b.id) - depth(a.id));
  return { dir: data.direction || 'TB', nodes, edges, subgraphs };
}

// ---------- graph from Mermaid's class diagram DB ----------

const REL = { 0: 'aggr', 1: 'ext', 2: 'comp', 3: 'dep', 4: 'lolli' };
const PARENT = new Set(['aggr', 'ext', 'comp']); // the end that marks the whole / the parent

export function graphFromClassDb(db) {
  const member = m => {
    const d = m?.getDisplayDetails ? m.getDisplayDetails() : { displayText: m?.text ?? String(m ?? '') };
    return { text: decode(d.displayText || ''), css: /^(font-style:italic|text-decoration:underline);?$/.test(d.cssStyle || '') ? d.cssStyle : '' };
  };
  const nodes = [...db.getClasses().values()].map(c => ({
    id: c.id, shape: 'class', label: '', classes: [],
    style: cssOf(c.styles || []),
    cls: {
      name: decode(c.label || c.id) + (c.type ? `<${decode(c.type)}>` : ''),
      ann: (c.annotations || []).map(a => clean(a)).filter(Boolean),
      members: (c.members || []).map(member).filter(m => m.text),
      methods: (c.methods || []).map(member).filter(m => m.text),
    },
  }));
  const card = t => { const v = clean(t || ''); return v && v !== 'none' ? v : ''; };
  const edges = db.getRelations().map(r => {
    let e = {
      from: r.id1, to: r.id2, label: clean(r.title || ''), type: 'class',
      stroke: r.relation?.lineType === 1 ? 'dotted' : 'normal', style: null,
      cls: { start: REL[r.relation?.type1] || '', end: REL[r.relation?.type2] || '' },
      card1: card(r.relationTitle1), card2: card(r.relationTitle2),
    };
    // Put the parent / the whole above: flip an arrow whose triangle or diamond is at its far end.
    if (PARENT.has(e.cls.end) && !PARENT.has(e.cls.start)) {
      e = { ...e, from: e.to, to: e.from, cls: { start: e.cls.end, end: e.cls.start }, card1: e.card2, card2: e.card1 };
    }
    return e;
  });
  const notes = db.getNotes?.();
  for (const n of notes ? [...(notes.values ? notes.values() : notes)] : []) {
    nodes.push({ id: n.id, shape: 'note', label: clean(n.text || ''), classes: [], style: null });
    if (n.class) edges.push({ from: n.class, to: n.id, label: '', type: 'arrow_open', stroke: 'dotted', style: null, note: true });
  }
  const subgraphs = [...(db.getNamespaces?.() || new Map()).values()].map(ns => ({ id: ns.id, title: clean(ns.id), members: [...ns.classes.keys()], style: null }));
  // Room between ranks for the end symbols, the multiplicities and a label between them.
  return { dir: db.getDirection?.() || 'TB', nodes, edges, subgraphs, opts: { gap: 88, vgap: 40 } };
}

// Mermaid style lists ("fill:#f9f", "color:#fff") -> { shape, text, line } SVG style strings.
function cssOf(list) {
  const shape = [], text = [], line = [];
  for (const raw of list) {
    const m = /^\s*([a-z-]+)\s*:\s*(.+?)\s*$/i.exec(raw || '');
    if (!m) continue;
    const [, k, v] = m;
    if (!/^[#\w\s.,%()-]+$/.test(v)) continue; // colours, numbers and lists only
    if (k === 'color') text.push('fill:' + v);
    else if (k === 'font-weight' || k === 'font-style' || k === 'font-size') text.push(k + ':' + v);
    else if (k === 'fill') shape.push('fill:' + v);
    else if (/^stroke(-width|-dasharray|-opacity)?$/.test(k)) { shape.push(k + ':' + v); line.push(k + ':' + v); }
    else if (k === 'opacity') shape.push('opacity:' + v);
  }
  return shape.length || text.length || line.length ? { shape: shape.join(';'), text: text.join(';'), line: line.join(';') } : null;
}

// Entities only: in class diagrams <...> is a generic type, not markup.
const decode = t => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/~([^~]+)~/g, '<$1>').trim();

function clean(t) {
  return String(t)
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&')
    .replace(/^`|`$/g, '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
}

// ---------- text ----------

let ctx;
function measurer(font) {
  ctx ||= document.createElement('canvas').getContext('2d');
  return s => { ctx.font = font; return ctx.measureText(s).width; };
}

function wrapText(text, max, measure) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + w : w;
      if (line && measure(t) > max) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  const width = Math.max(0, ...out.map(measure));
  return { lines: out, width };
}

const CLS = { head: '700 14px ui-sans-serif, system-ui, sans-serif', ann: 'italic 400 12px ui-sans-serif, system-ui, sans-serif', mem: '400 13px ui-sans-serif, system-ui, sans-serif', lh: 19 };
function sizeClass(n) {
  const c = n.cls;
  const w = Math.max(measurer(CLS.head)(c.name), ...c.ann.map(a => measurer(CLS.ann)(`«${a}»`)), ...[...c.members, ...c.methods].map(m => measurer(CLS.mem)(m.text)));
  c.headH = 16 + 20 + c.ann.length * 16 + 4;
  c.memH = c.members.length ? c.members.length * CLS.lh + 14 : 0;
  c.metH = c.methods.length ? c.methods.length * CLS.lh + 14 : 0;
  n.lines = [];
  n.w = Math.max(120, Math.ceil(w) + 32);
  n.h = c.headH + c.memH + c.metH;
}

function sizeNode(n, o, measure) {
  if (n.shape === 'class') return sizeClass(n);
  const fixed = { start: [18, 18], end: [22, 22], choice: [30, 30], bar: o.vertical ? [56, 8] : [8, 56] }[n.shape];
  if (fixed) { n.lines = []; [n.w, n.h] = fixed; return; }
  const t = wrapText(n.label, o.maxLabel, measure);
  n.lines = t.lines;
  const tw = t.width, th = t.lines.length * o.lineH;
  let w = tw + 2 * o.padX, h = th + 2 * o.padY;
  switch (n.shape) {
    case 'diamond': w = tw + th + 40; h = th + tw * 0.28 + 26; break;
    case 'circle': case 'doublecircle': case 'ellipse': w = h = Math.max(tw, th) + 30; break;
    case 'hexagon': w += h * 0.5; break;
    case 'stadium': w += h * 0.4; break;
    case 'lean_right': case 'lean_left': case 'trapezoid': case 'inv_trapezoid': w += h * 0.6; break;
    case 'odd': w += h * 0.4; break;
    case 'cylinder': h += 14; break;
    case 'subroutine': w += 14; break;
  }
  n.w = Math.max(Math.round(w), 56);
  n.h = Math.max(Math.round(h), 40);
}

// ---------- layout ----------

export function layout(g, opt = {}) {
  const dir = (g.dir || 'TB').toUpperCase().replace('TD', 'TB');
  if (dir === 'TB' || dir === 'BT') {
    // Top-down: lay out left to right with every box turned on its side, then turn the result back.
    // Pages scroll vertically, so a tall chart is never wrapped.
    const L = layoutOnce(g, { ...opt, wrap: false, vertical: true });
    transpose(L);
    if (dir === 'BT') mirror(L, 'y');
    return finish(L);
  }
  // Packing guesses the room the lanes need; if a row still overflows, pack again with less room.
  let L = layoutOnce(g, opt);
  for (let i = 0, budget = opt.width; i < 4 && opt.width && opt.wrap !== false && L.width > opt.width; i++) {
    budget -= L.width - opt.width + 2;
    const next = layoutOnce(g, { ...opt, budget });
    if (next.rows === L.rows && next.width >= L.width) break;
    L = next;
  }
  if (dir === 'RL') mirror(L, 'x');
  return finish(L);
}

function transpose(L) {
  const sw = (o, a, b) => { [o[a], o[b]] = [o[b], o[a]]; };
  for (const n of L.nodes) { sw(n, 'x', 'y'); sw(n, 'w', 'h'); sw(n, 'cx', 'cy'); }
  for (const e of L.edges) {
    if (e.pts) e.pts = e.pts.map(([x, y]) => [y, x]);
    if (e.lab) e.lab = [e.lab[1], e.lab[0]];
    if (e.lw) sw(e, 'lw', 'lh');
  }
  sw(L, 'width', 'height');
}

function mirror(L, axis) {
  const W = axis === 'x' ? L.width : L.height, i = axis === 'x' ? 0 : 1;
  for (const n of L.nodes) {
    if (axis === 'x') { n.x = W - n.x - n.w; n.cx = W - n.cx; } else { n.y = W - n.y - n.h; n.cy = W - n.cy; }
  }
  for (const e of L.edges) {
    if (e.pts) e.pts = e.pts.map(p => { const q = [...p]; q[i] = W - q[i]; return q; });
    if (e.lab) { e.lab = [...e.lab]; e.lab[i] = W - e.lab[i]; }
  }
}

// Self loops, subgraph boxes, and a frame around everything.
function finish(L) {
  const { o } = L;
  for (const e of L.edges) if (e.self) { const n = L.nodesById.get(e.from); e.self = { x: n.cx, y: n.y }; }
  L.clusters = clusterBoxes(L);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  for (const n of L.nodes) grow(n.x, n.y, n.x + n.w, n.y + n.h);
  for (const e of L.edges) {
    for (const [x, y] of e.pts || []) grow(x, y, x, y);
    if (e.lw && e.lab) grow(e.lab[0] - e.lw / 2, e.lab[1] - e.lh / 2, e.lab[0] + e.lw / 2, e.lab[1] + e.lh / 2);
    if (e.self) grow(e.self.x - 16, e.self.y - (e.lw ? 40 : 26), e.self.x + 16, e.self.y);
  }
  for (const c of L.clusters) grow(c.x, c.y, c.x + c.w, c.y + c.h);
  const dx = o.margin - x0, dy = o.margin - y0;
  for (const n of L.nodes) { n.x += dx; n.y += dy; n.cx += dx; n.cy += dy; }
  for (const e of L.edges) {
    if (e.pts) e.pts = e.pts.map(([x, y]) => [x + dx, y + dy]);
    if (e.lab) e.lab = [e.lab[0] + dx, e.lab[1] + dy];
    if (e.self) { e.self.x += dx; e.self.y += dy; }
  }
  for (const c of L.clusters) { c.x += dx; c.y += dy; }
  L.width = Math.ceil(x1 - x0 + 2 * o.margin);
  L.height = Math.ceil(y1 - y0 + 2 * o.margin);
  return L;
}

// One box per subgraph and row, around its boxes and its inner subgraphs' boxes.
function clusterBoxes(L) {
  const { o } = L, out = [];
  const pad = 14, title = 22, measureT = measurer('600 12.5px ui-sans-serif, system-ui, sans-serif');
  for (const sg of L.subgraphsInner) {
    const byRow = new Map();
    const add = (row, b) => { const r = byRow.get(row); byRow.set(row, r ? [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])] : b); };
    for (const id of sg.members) {
      const n = L.nodesById.get(id);
      if (n) add(n.row, [n.x, n.y, n.x + n.w, n.y + n.h]);
      for (const c of out) if (c.id === id) add(c.row, [c.x, c.y, c.x + c.w, c.y + c.h]);
    }
    let firstRow = Math.min(...byRow.keys());
    for (const [row, [a, b, c, d]] of byRow) {
      const t = sg.title && row === firstRow ? title : 0;
      // Wide enough that the title stays left of the middle, where arrows usually come in.
      const minW = t ? 2 * (measureT(sg.title) + 12) + 16 : 0;
      const w = Math.max(c - a + 2 * pad, minW), x = (a + c) / 2 - w / 2;
      out.push({ id: sg.id, row, title: row === firstRow ? sg.title : '', style: sg.style, x, y: b - pad - t, w, h: d - b + 2 * pad + t });
    }
  }
  return out;
}

function layoutOnce(g, opt) {
  const o = { ...DEF, ...opt };
  const V = !!o.vertical;
  if (V) o.vgap = 30;
  Object.assign(o, g.opts || {});
  const measure = measurer(o.font), measureL = measurer(o.labelFont);
  const N = new Map();
  const add = id => { if (!N.has(id)) N.set(id, { id, label: id, shape: 'square', classes: [] }); return N.get(id); };
  g.nodes.forEach((n, i) => Object.assign(add(n.id), n, { idx: i }));

  // Subgraphs: Mermaid lists inner ones first, and a node belongs to the first one that lists it.
  const sgs = (g.subgraphs || []).map(sg => ({ ...sg }));
  const sgById = new Map(sgs.map(sg => [sg.id, sg]));
  const parentOf = new Map();
  for (const sg of sgs) for (const m of sg.members) if (!parentOf.has(m)) parentOf.set(m, sg.id);
  const pathOf = id => { const p = []; for (let c = parentOf.get(id); c; c = parentOf.get(c)) p.unshift(c); return p; };
  const leaves = id => (sgById.has(id) ? sgById.get(id).members.flatMap(leaves) : [id]);
  // An arrow to or from a subgraph goes to its first box, or leaves from its last.
  const endpoint = (id, last) => { if (!sgById.has(id)) return id; const l = leaves(id); return l.length ? (last ? l.at(-1) : l[0]) : id; };

  const edges = g.edges.filter(e => e.stroke !== 'invisible').map((e, i) => ({ ...e, from: endpoint(e.from, true), to: endpoint(e.to, false), i }));
  for (const e of edges) { add(e.from); add(e.to); }
  let k = g.nodes.length;
  for (const n of N.values()) {
    n.idx ??= k++; n.outE = []; n.inE = []; sizeNode(n, o, measure);
    n.path = pathOf(n.id);
    if (V) [n.w, n.h] = [n.h, n.w];
  }
  for (const e of edges) { N.get(e.from).outE.push(e); N.get(e.to).inE.push(e); }
  const edgeInset = (n, y) => (V ? capInset(n.shape, Math.abs(y - n.cy) / (n.h / 2), n.w / 2) : sideInset(n.shape, Math.abs(y - n.cy) / (n.h / 2), n.w / 2, n.h));
  const bottomInset = (n, x) => (V ? sideInset(n.shape, Math.abs(x - n.cx) / (n.w / 2), n.h / 2, n.w) : capInset(n.shape, Math.abs(x - n.cx) / (n.w / 2), n.h / 2));

  // 1. Break cycles: DFS from the declaration order, an edge to a node on the stack is a back edge.
  const state = new Map();
  const visit = n => {
    state.set(n, 1);
    for (const e of n.outE) {
      const t = N.get(e.to), s = state.get(t);
      if (e.from === e.to) e.self = true;
      else if (s === 1) e.back = true;
      else if (!s) visit(t);
    }
    state.set(n, 2);
  };
  const all = [...N.values()];
  for (const n of all) if (!n.inE.length) visit(n);
  for (const n of all) if (!state.get(n)) visit(n);
  const fwd = e => !e.back && !e.self;

  // 2. Rank by longest path, then pull sources next to their first successor.
  const indeg = new Map(all.map(n => [n, n.inE.filter(fwd).length]));
  const queue = all.filter(n => !indeg.get(n));
  for (const n of all) n.rank = 0;
  while (queue.length) {
    const n = queue.shift();
    for (const e of n.outE.filter(fwd)) {
      const t = N.get(e.to);
      t.rank = Math.max(t.rank, n.rank + 1);
      indeg.set(t, indeg.get(t) - 1);
      if (!indeg.get(t)) queue.push(t);
    }
  }
  for (const n of all) {
    const outs = n.outE.filter(fwd);
    if (!n.inE.filter(fwd).length && outs.length) n.rank = Math.min(...outs.map(e => N.get(e.to).rank)) - 1;
  }

  // 3. Columns, ordered by barycenter sweeps.
  const R = Math.max(0, ...all.map(n => n.rank)) + 1;
  const cols = Array.from({ length: R }, () => []);
  all.sort((a, b) => a.idx - b.idx).forEach(n => cols[n.rank].push(n));
  const pos = () => cols.forEach(c => c.forEach((n, i) => (n.ord = i)));
  pos();
  for (let s = 0; s < 4; s++) {
    for (let r = 1; r < R; r++) {
      const bc = n => { const p = n.inE.filter(fwd).map(e => N.get(e.from)).filter(m => m.rank < n.rank); return p.length ? p.reduce((a, m) => a + m.ord, 0) / p.length : n.ord; };
      cols[r].sort((a, b) => bc(a) - bc(b)); pos();
    }
    for (let r = R - 2; r >= 0; r--) {
      const bc = n => { const p = n.outE.filter(fwd).map(e => N.get(e.to)).filter(m => m.rank > n.rank); return p.length ? p.reduce((a, m) => a + m.ord, 0) / p.length : n.ord; };
      cols[r].sort((a, b) => bc(a) - bc(b)); pos();
    }
  }
  if (sgs.length) {
    // Keep each subgraph's boxes together in a column, in the order the sweeps found.
    for (const c of cols) {
      const sum = new Map();
      for (const n of c) for (const id of n.path) { const v = sum.get(id) || [0, 0]; sum.set(id, [v[0] + n.ord, v[1] + 1]); }
      const mean = id => sum.get(id)[0] / sum.get(id)[1];
      c.sort((a, b) => {
        for (let l = 0; ; l++) {
          const ga = a.path[l], gb = b.path[l];
          if (ga && ga === gb) continue;
          const va = ga ? mean(ga) : a.ord, vb = gb ? mean(gb) : b.ord;
          return va - vb || a.ord - b.ord;
        }
      });
    }
    pos();
  }

  // Edge labels.
  for (const e of edges) {
    if (e.card1 || e.card2) {
      // A class relation is one chip on the line: "1 | tartalmaz | many", read along the line.
      const mc = measurer('600 9px ui-sans-serif, system-ui, sans-serif'), ml = measurer('500 9px ui-sans-serif, system-ui, sans-serif');
      const parts = [[e.card1, 1], [clean(e.label || '').replace(/\s+/g, ' '), 0], [e.card2, 1]].filter(([t]) => t)
        .map(([t, card]) => ({ t, card, w: (card ? mc : ml)(t) }));
      // On the line only the short form shows ("1 – *"); the whole chip opens on hover.
      const short = c => /^(many|n|\*|0\.\.\*|0\.\.n)$/i.test(c.trim()) ? '*' : c.trim();
      e.short = [e.card1, e.card2].filter(Boolean).map(short).join(' – ') || clean(e.label || '');
      e.rel = parts; e.lines = [e.short];
      e.relW = parts.reduce((a, p) => a + p.w, 0) + 11 * (parts.length - 1) + 12;
      e.lw = measurer('600 9px ui-sans-serif, system-ui, sans-serif')(e.short) + 12; e.lh = 15;
      if (V) [e.lw, e.lh] = [e.lh, e.lw];
      continue;
    }
    if (!e.label) continue;
    const t = wrapText(e.label, o.maxEdgeLabel, measureL);
    e.lines = t.lines; e.lw = t.width + 10; e.lh = t.lines.length * o.labelLineH + 4;
    if (V) [e.lw, e.lh] = [e.lh, e.lw];
  }

  // Room for subgraph frames: padding where a frame starts or ends, plus its title on top.
  const PAD = 14, TITLE = 22;
  const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  const across = (a, b) => { const c = common(a, b); return (a.length - c) + (b.length - c) * (V ? 1 : 1); };
  const titled = (path, from) => (V ? 0 : path.slice(from).filter(id => sgById.get(id)?.title).length * TITLE);
  const spaceAbove = c => c.map((n, i) => (i ? o.vgap + across(c[i - 1].path, n.path) * PAD + titled(n.path, common(c[i - 1].path, n.path)) : n.path.length * PAD + titled(n.path, 0)));

  const colW = cols.map(c => Math.max(0, ...c.map(n => n.w)));
  const above = cols.map(spaceAbove);
  const below = cols.map(c => (c.length ? c.at(-1).path.length * PAD : 0));
  if (V) {
    // Top-down: a subgraph is as wide as its column of boxes. Make room so its title fits
    // left of the middle, where the arrows come in.
    const measureT = measurer('600 12.5px ui-sans-serif, system-ui, sans-serif');
    cols.forEach((c, r) => {
      for (const sg of sgs) {
        if (!sg.title) continue;
        const idx = c.map((n, i) => (n.path.includes(sg.id) ? i : -1)).filter(i => i >= 0);
        if (!idx.length) continue;
        const i0 = idx[0], i1 = idx.at(-1);
        let extent = c[i0].h;
        for (let i = i0 + 1; i <= i1; i++) extent += above[r][i] + c[i].h;
        const deficit = 2 * (measureT(sg.title) + 12) + 16 - (extent + 2 * PAD);
        if (deficit <= 0) continue;
        above[r][i0] += deficit / 2;
        if (i1 + 1 < c.length) above[r][i1 + 1] += deficit / 2; else below[r] += deficit / 2;
      }
    });
  }
  const colH = cols.map((c, r) => c.reduce((a, n, i) => a + n.h + above[r][i], 0) + below[r]);
  const inCol = cols.map(c => new Set(c.flatMap(n => n.path)));
  const baseGap = cols.map((_, r) => {
    let g0 = Math.max(o.gap, ...edges.filter(e => fwd(e) && N.get(e.from).rank === r && N.get(e.to).rank === r + 1 && e.lw).map(e => e.lw + 20));
    if (r + 1 < R) {
      const a = inCol[r], b = inCol[r + 1];
      const ends = [...a].filter(id => !b.has(id)).length, starts = [...b].filter(id => !a.has(id));
      g0 += (ends + starts.length) * PAD + (V ? starts.filter(id => sgById.get(id)?.title).length * TITLE : 0);
    }
    return g0;
  });

  // 4. Pack columns into rows.
  const avail = (o.budget || o.width || Infinity) - 2 * o.margin - 34;
  // Edges crossing the cut in front of column r: a row break there sends them all to the next row.
  const cross = r => edges.filter(e => fwd(e) && N.get(e.from).rank < r && N.get(e.to).rank >= r).length;
  const cost = r => cross(r) + 3 * [...inCol[r - 1]].filter(id => inCol[r].has(id)).length;
  const rows = [];
  for (let r = 0; r < R;) {
    const row = [r];
    let used = colW[r++];
    while (r < R && (!o.wrap || used + baseGap[r - 1] + colW[r] <= avail)) { used += baseGap[r - 1] + colW[r]; row.push(r++); }
    if (r < R && row.length > 2) {
      // Break earlier if fewer arrows cross there, and rather not through a subgraph.
      let best = r, bc = cost(r);
      for (let b = r - 1; b - row[0] >= Math.max(1, Math.ceil(row.length * 0.4)); b--) {
        const c = cost(b) + (r - b) * 0.5; // a shorter row costs a little
        if (c < bc) { best = b; bc = c; }
      }
      while (r > best) { row.pop(); r--; }
    }
    rows.push(row);
  }
  const rowOf = cols.map(() => 0);
  rows.forEach((row, i) => row.forEach(r => (rowOf[r] = i)));
  for (const n of all) n.row = rowOf[n.rank];
  const first = r => rows[rowOf[r]][0] === r, last = r => rows[rowOf[r]].at(-1) === r;

  // 5. Classify edges and register lane usage.
  // Gap keys: 'a'+r = the space right of column r; 'b'+r = the space left of column r when r starts a row.
  const wrapRep = {}, gapUse = {}, chanUse = rows.map(() => []), topUse = [], gutter = [];
  const use = (key, e) => ((gapUse[key] ||= []).push(e));
  const before = r => (first(r) ? 'b' + r : 'a' + (r - 1));
  for (const e of edges) {
    if (e.self) continue;
    const s = N.get(e.from), t = N.get(e.to);
    if (fwd(e) && s.row === t.row && t.rank === s.rank + 1) {
      e.kind = 'adj';
      // Class inheritance: subclasses of one parent share one triangle and one trunk line.
      const rep = e.cls?.start === 'ext' && s.outE.find(x => x !== e && x.kind === 'adj' && x.cls?.start === 'ext' && !x.trunk);
      if (rep) e.trunk = rep; else use('a' + s.rank, e);
      continue;
    }
    if (fwd(e) && s.row === t.row) {
      // Jumping over boxes: leave from the far side and run under the row, like a loop does,
      // so the straight arrows keep the middle of the box.
      const blocked = cols.slice(s.rank + 1, t.rank).some(c => c.length);
      e.kind = blocked ? 'under' : 'straight';
      if (blocked) chanUse[s.row].push(e);
      continue;
    }
    if (fwd(e) && t.row === s.row + 1 && rows[s.row].length === 1 && rows[t.row].length === 1 && cols[s.rank].length === 1 && cols[t.rank].length === 1) {
      e.kind = 'down'; continue; // one node per row: a plain arrow straight down
    }
    if (fwd(e)) { // goes on to a later row: the "carriage return"
      e.kind = 'wrap'; e.ch2 = t.row > s.row + 1;
      // Arrows from one row into the same node share one return line,
      // and leave a column of boxes on one shared vertical line.
      // One box sending arrows to a column of the next row branches off one shared line too.
      const key = s.row + '>' + t.id, key2 = s.id + '>' + t.rank;
      const rep = wrapRep[key] || wrapRep[key2];
      if (rep) {
        e.rep = rep; e.sameTarget = rep.to === e.to;
        if (N.get(rep.from).rank === s.rank) e.shareExit = true; else use('a' + s.rank, e);
        continue;
      }
      use('a' + s.rank, e);
      wrapRep[key] = wrapRep[key2] = e.rep = e;
      chanUse[s.row].push(e);
      if (e.ch2) { gutter.push(e); chanUse[t.row - 1].push(e); }
      use(before(t.rank), e); continue;
    }
    // Back edge: leaves from the bottom, comes into the target from below.
    e.kind = 'back';
    if (s.row !== t.row && rows[s.row].length === 1 && rows[t.row].length === 1) { e.kind = 'side'; gutter.push(e); continue; } // stacked: run up the left side
    if (s.row === t.row) chanUse[s.row].push(e);
    else { chanUse[s.row].push(e); gutter.push(e); chanUse[t.row].push(e); e.ch2 = true; }
  }

  // Lane order in each channel: U-shaped arrows (loops back, skips) nearest the row, shortest first,
  // so they nest; the return lines to the next row run below them. This way nothing crosses.
  for (const list of chanUse) {
    const span = e => Math.abs(N.get(e.from).rank - N.get(e.to).rank);
    list.sort((a, b) => (a.kind === 'wrap') - (b.kind === 'wrap') || (a.kind === 'wrap' ? 0 : span(a) - span(b)));
  }

  // 6. Horizontal geometry.
  const laneW = n => (n ? (n - 1) * o.lane + 20 : 0);
  const gutterPad = Math.max(0, ...gutter.filter(e => e.kind === 'side' && e.lw).map(e => e.lw / 2 - 6));
  const gutterW = gutter.length ? gutterPad + laneW(gutter.length) : 0;
  const colX = [], gapX = {}; // gapX[key] = [start, width]
  let width = 0;
  // Subgraph frames take PAD on each side they start or end; lanes run in what is left, outside the frames.
  const only = (a, b) => [...a].filter(id => !b.has(id)).length * PAD;
  const none = new Set();
  for (const row of rows) {
    let x = o.margin + gutterW;
    const lead = gapUse['b' + row[0]]?.length, leadPad = only(inCol[row[0]], none);
    if (lead) { gapX['b' + row[0]] = [x, laneW(lead) + 8]; x += laneW(lead) + 8; }
    x += leadPad;
    row.forEach((r, j) => {
      colX[r] = x; x += colW[r];
      const n = gapUse['a' + r]?.length || 0;
      const lastInRow = j === row.length - 1;
      const padL = only(inCol[r], lastInRow ? none : inCol[r + 1]), padR = lastInRow ? 0 : only(inCol[r + 1], inCol[r]);
      const gw = !lastInRow ? Math.max(baseGap[r], laneW(n) + 16 + padL + padR) : n ? laneW(n) + 8 + padL : padL;
      gapX['a' + r] = [x + padL, gw - padL - padR]; x += gw;
    });
    width = Math.max(width, x + o.margin);
  }

  // 7. Vertical geometry. Channels sit below each row.
  const rowH = rows.map(row => Math.max(...row.map(r => colH[r])));
  const chan = chanUse.map(list => {
    let y = 12; const lanes = [];
    for (const e of list) { const h = e.lw && !e.labelPlaced ? Math.max(o.lane, e.lh + 6) : o.lane; lanes.push([e, y + (h - o.lane) / 2]); y += h; }
    return { lanes, h: list.length ? y + 12 - o.lane : 0 };
  });
  const rowY = []; let y = o.margin + (edges.some(e => e.self) ? 18 : 0);
  rows.forEach((row, i) => {
    rowY[i] = y;
    y += rowH[i] + (i < rows.length - 1 ? Math.max(o.rowGap, chan[i].h) : chan[i].h);
  });
  const height = y + o.margin;

  for (const [r, c] of cols.entries()) {
    const ri = rowOf[r];
    let yy = rowY[ri] + (rowH[ri] - colH[r]) / 2;
    c.forEach((n, i) => { yy += above[r][i]; n.x = colX[r] + (colW[r] - n.w) / 2; n.y = yy; n.cx = n.x + n.w / 2; n.cy = n.y + n.h / 2; yy += n.h; });
  }

  // 8. Ports: spread several edges on one side of a node.
  const side = (n, list, key) => {
    list.sort((a, b) => a.sortY - b.sortY);
    let span = Math.min(n.h * 0.55, (list.length - 1) * 12);
    // Top-down, the labels of the arrows leaving a box sit side by side under it: spread the exits so the labels
    // do not cover each other (a decision's "yes" and "no" leave from the two lower edges of the diamond).
    if (V && key === 'sy' && list.length > 1 && list.some(e => e.lw && e.kind === 'adj')) {
      const each = list.map(e => (e.lw && e.kind === 'adj' ? e.lh : 0));
      const need = each.reduce((a, b) => a + b, 0) + 18 * (list.length - 1);
      // the outermost exits sit half a label in from where the labels start; a diamond's branches leave well apart
      const diamond = n.shape === 'diamond' || n.shape === 'choice';
      span = Math.max(span, diamond ? n.h * 0.5 : 0, Math.min(n.h * 0.8, need - (each[0] + each.at(-1)) / 2));
    }
    list.forEach((e, i) => (e[key] = n.cy + (list.length > 1 ? -span / 2 + (span * i) / (list.length - 1) : 0)));
  };
  for (const n of all) {
    const outR = n.outE.filter(e => e.kind && !e.note && !e.trunk && !['back', 'under', 'down'].includes(e.kind) && !(e.shareExit && e.rep.from === e.from));
    outR.forEach(e => (e.sortY = e.kind === 'adj' || e.kind === 'straight' ? N.get(e.to).cy : 1e6 + e.i));
    side(n, outR, 'sy');
    const inL = n.inE.filter(e => e.kind && !e.note && !['back', 'under', 'down'].includes(e.kind) && (!e.rep || e.rep === e || !e.sameTarget));
    inL.forEach(e => (e.sortY = e.kind === 'adj' || e.kind === 'straight' ? N.get(e.from).cy : -1e6 + e.i));
    side(n, inL, 'ty');
  }
  for (const e of edges) if (e.rep && e.rep !== e && e.sameTarget) e.ty = e.rep.ty;
  for (const e of edges) if (e.shareExit && e.rep.from === e.from) e.sy = e.rep.sy;
  for (const e of edges) if (e.trunk) e.sy = e.trunk.sy;
  for (const e of edges) if (e.note) { e.sy = N.get(e.from).cy; e.ty = N.get(e.to).cy; } // notes hang from the middle
  const spreadX = (n, list, key) => {
    const span = Math.min(n.w * 0.5, (list.length - 1) * 14);
    list.sort((a, b) => a.i - b.i).forEach((e, i) => (e[key] = n.cx + (list.length > 1 ? -span / 2 + (span * i) / (list.length - 1) : 0)));
  };
  for (const n of all) {
    spreadX(n, n.outE.filter(e => e.kind === 'back' || e.kind === 'under'), 'bx');
    // 'side' edges keep to the vertical centre of the node
    spreadX(n, n.inE.filter(e => e.kind === 'back' || e.kind === 'under'), 'tbx');
  }

  // 9. Routes.
  // In a gap, lines that go down to the channel take the outer lanes, the higher box further out,
  // so a line from above never cuts across one leaving a box below it.
  for (const list of Object.values(gapUse)) {
    const down = e => e.kind === 'wrap' || e.kind === 'skip';
    const stay = list.filter(e => !down(e)), go = list.filter(down);
    go.sort((a, b) => b.sy - a.sy);
    list.splice(0, list.length, ...stay, ...go);
  }
  const laneOf = (key, e) => { const [x0, w] = gapX[key]; const list = gapUse[key]; const n = list.length; const i = list.indexOf(e); return x0 + w / 2 + (i - (n - 1) / 2) * o.lane; };
  const chanY = (row, e) => rowY[row] + rowH[row] + chan[row].lanes.find(l => l[0] === e)[1];
  const gutX = e => o.margin + gutterPad + gutter.indexOf(e) * o.lane + 4;
  for (const e of edges) {
    const s = N.get(e.from), t = N.get(e.to);
    if (e.self) continue;
    if (e.kind === 'adj') {
      const gx = laneOf('a' + s.rank, e.trunk || e);
      e.pts = [[s.x + s.w - edgeInset(s, e.sy), e.sy], [gx, e.sy], [gx, e.ty], [t.x + edgeInset(t, e.ty), e.ty]];
      e.lab = [V && !e.cls ? s.x + s.w + e.lw / 2 + 6 : (s.x + s.w + t.x) / 2, Math.abs(e.sy - e.ty) < 2 || V ? e.sy : (e.sy + e.ty) / 2];
    } else if (e.kind === 'straight') {
      const mx = (s.x + s.w + t.x) / 2;
      e.pts = [[s.x + s.w - edgeInset(s, e.sy), e.sy], [mx, e.sy], [mx, e.ty], [t.x + edgeInset(t, e.ty), e.ty]];
      e.lab = [mx, e.sy];
    } else if (e.kind === 'side') {
      const gx = gutX(e);
      e.pts = [[s.x + edgeInset(s, s.cy), s.cy], [gx, s.cy], [gx, t.cy], [t.x + edgeInset(t, t.cy), t.cy]];
      e.lab = [gx, (s.cy + t.cy) / 2];
    } else if (e.kind === 'down') {
      const x = (Math.max(s.x, t.x) + Math.min(s.x + s.w, t.x + t.w)) / 2;
      e.pts = [[x, s.y + s.h - bottomInset(s, x)], [x, t.y + bottomInset(t, x)]];
      e.lab = [x, (s.y + s.h + t.y) / 2];
    } else if (e.kind === 'skip' || e.kind === 'wrap') {
      const q = e.rep || e;
      const gx = laneOf('a' + s.rank, e.shareExit ? q : e), cy = chanY(s.row, q), bx = laneOf(before(t.rank), q);
      const pts = [[s.x + s.w - edgeInset(s, e.sy), e.sy], [gx, e.sy], [gx, cy]];
      if (e.ch2) { const gxx = gutX(q), cy2 = chanY(t.row - 1, q); pts.push([gxx, cy], [gxx, cy2], [bx, cy2]); e.lab = [(gx + gxx) / 2, cy]; }
      else { pts.push([bx, cy]); e.lab = [(gx + bx) / 2, cy]; }
      pts.push([bx, e.ty], [t.x + edgeInset(t, e.ty), e.ty]);
      e.pts = pts;
    } else if (e.kind === 'back' || e.kind === 'under') {
      const cy = chanY(s.row, e);
      const pts = [[e.bx, s.y + s.h - bottomInset(s, e.bx)], [e.bx, cy]];
      if (e.ch2) { const gxx = gutX(e), cy2 = chanY(t.row, e); pts.push([gxx, cy], [gxx, cy2], [e.tbx, cy2]); e.lab = [(e.bx + gxx) / 2, cy]; }
      else { pts.push([e.tbx, cy]); e.lab = [(e.bx + e.tbx) / 2, cy]; }
      pts.push([e.tbx, t.y + t.h - bottomInset(t, e.tbx)]);
      e.pts = pts;
    }
  }

  // Innermost subgraphs first, so outer frames can wrap the inner ones.
  const depth = id => pathOf(id).length;
  const subgraphsInner = [...sgs].sort((a, b) => depth(b.id) - depth(a.id));
  return { nodes: all, nodesById: N, edges, subgraphsInner, width: Math.ceil(width), height: Math.ceil(height), rows: rows.length, o };
}

// How far inside the bounding box the visible outline is.
// sideInset: on the left or right side, t = distance from the middle (0..1), half = half the width.
function sideInset(shape, t, half, height) {
  const round = 1 - Math.sqrt(Math.max(0, 1 - t * t));
  switch (shape) {
    case 'diamond': case 'choice': return half * t;
    case 'circle': case 'doublecircle': case 'ellipse': case 'start': case 'end': return half * round;
    case 'hexagon': return (height / 4) * t;
    case 'stadium': return (height / 2) * round;
    case 'lean_right': case 'lean_left': case 'trapezoid': case 'inv_trapezoid': return height * 0.15;
    default: return 0;
  }
}
// capInset: on the top or bottom, half = half the height.
function capInset(shape, t, half) {
  switch (shape) {
    case 'diamond': case 'choice': return half * t;
    case 'circle': case 'doublecircle': case 'ellipse': case 'start': case 'end': return half * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
    default: return 0;
  }
}

// ---------- SVG ----------

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function roundPath(pts, r) {
  // Drop repeated points and points on a straight line.
  const p = pts.filter((q, i) => i === 0 || Math.abs(q[0] - pts[i - 1][0]) > 0.5 || Math.abs(q[1] - pts[i - 1][1]) > 0.5);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const p1 = [b[0] + ((a[0] - b[0]) / l1) * rr, b[1] + ((a[1] - b[1]) / l1) * rr];
    const p2 = [b[0] + ((c[0] - b[0]) / l2) * rr, b[1] + ((c[1] - b[1]) / l2) * rr];
    d += ` L${p1[0].toFixed(1)},${p1[1].toFixed(1)} Q${b[0].toFixed(1)},${b[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const z = p.at(-1);
  return d + ` L${z[0].toFixed(1)},${z[1].toFixed(1)}`;
}

function classBox(n) {
  const { x, y, w, h, cls: c } = n, st = n.style?.shape ? ` style="${esc(n.style.shape)}"` : '';
  const r = 8, hb = c.headH;
  let out = `<rect class="bmd-node-shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${st}/>`;
  out += `<path class="bmd-class-head" d="M${x},${y + hb} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + hb} Z"/>`;
  let ty = y + 18;
  for (const a of c.ann) { out += `<text class="bmd-class-ann" x="${n.cx}" y="${ty}">«${esc(a)}»</text>`; ty += 16; }
  out += `<text class="bmd-class-name" x="${n.cx}" y="${ty + 2}">${esc(c.name)}</text>`;
  let yy = y + hb;
  for (const [list, hh] of [[c.members, c.memH], [c.methods, c.metH]]) {
    if (!list.length) continue;
    out += `<path class="bmd-node-inner" d="M${x},${yy} H${x + w}"/>`;
    list.forEach((m, i) => { out += `<text class="bmd-class-mem is-start" x="${x + 14}" y="${yy + 7 + CLS.lh * (i + 0.5)}"${m.css ? ` style="${m.css}"` : ''}>${esc(m.text)}</text>`; });
    yy += hh;
  }
  // The frame goes on top, so the header's fill does not cover its rounded corners.
  return out + `<rect class="bmd-class-outline" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${st}/>`;
}

function shape(n) {
  if (n.shape === 'class') return classBox(n);
  const { x, y, w, h } = n, c = `class="bmd-node-shape"${n.style?.shape ? ` style="${esc(n.style.shape)}"` : ''}`;
  const poly = pts => `<polygon ${c} points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/>`;
  switch (n.shape) {
    case 'round': return `<rect ${c} x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/>`;
    case 'stadium': return `<rect ${c} x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`;
    case 'circle': case 'ellipse': return `<ellipse ${c} cx="${n.cx}" cy="${n.cy}" rx="${w / 2}" ry="${h / 2}"/>`;
    case 'doublecircle': return `<circle ${c} cx="${n.cx}" cy="${n.cy}" r="${w / 2}"/><circle class="bmd-node-inner" cx="${n.cx}" cy="${n.cy}" r="${w / 2 - 4}"/>`;
    case 'diamond': case 'choice': return poly([[n.cx, y], [x + w, n.cy], [n.cx, y + h], [x, n.cy]]);
    case 'start': return `<circle ${c} cx="${n.cx}" cy="${n.cy}" r="${w / 2}"/>`;
    case 'end': return `<circle ${c} cx="${n.cx}" cy="${n.cy}" r="${w / 2}"/><circle class="bmd-node-dot" cx="${n.cx}" cy="${n.cy}" r="${w / 2 - 5}"/>`;
    case 'bar': return `<rect ${c} x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`;
    case 'note': { const f = 10; return `<path ${c} d="M${x},${y} H${x + w - f} L${x + w},${y + f} V${y + h} H${x} Z"/><path class="bmd-node-inner" d="M${x + w - f},${y} V${y + f} H${x + w}"/>`; }
    case 'hexagon': { const k = h / 4; return poly([[x + k, y], [x + w - k, y], [x + w, n.cy], [x + w - k, y + h], [x + k, y + h], [x, n.cy]]); }
    case 'lean_right': { const k = h * 0.3; return poly([[x + k, y], [x + w, y], [x + w - k, y + h], [x, y + h]]); }
    case 'lean_left': { const k = h * 0.3; return poly([[x, y], [x + w - k, y], [x + w, y + h], [x + k, y + h]]); }
    case 'trapezoid': { const k = h * 0.3; return poly([[x + k, y], [x + w - k, y], [x + w, y + h], [x, y + h]]); }
    case 'inv_trapezoid': { const k = h * 0.3; return poly([[x, y], [x + w, y], [x + w - k, y + h], [x + k, y + h]]); }
    case 'odd': { const k = h * 0.35; return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x + k, n.cy]]); }
    case 'subroutine': return `<rect ${c} x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><path class="bmd-node-inner" d="M${x + 7},${y}V${y + h}M${x + w - 7},${y}V${y + h}"/>`;
    case 'cylinder': { const e = 7; return `<path ${c} d="M${x},${y + e} A${w / 2},${e} 0 0 1 ${x + w},${y + e} V${y + h - e} A${w / 2},${e} 0 0 1 ${x},${y + h - e} Z"/><path class="bmd-node-inner" d="M${x},${y + e} A${w / 2},${e} 0 0 0 ${x + w},${y + e}"/>`; }
    default: return `<rect ${c} x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`;
  }
}

function classMarkers(id) {
  const b = {
    ext: '<path class="bmd-m-hollow" d="M1,1 L15,6 L1,11 Z"/>',
    comp: '<path class="bmd-m-solid" d="M1,6 L8,1.5 L15,6 L8,10.5 Z"/>',
    aggr: '<path class="bmd-m-hollow" d="M1,6 L8,1.5 L15,6 L8,10.5 Z"/>',
    dep: '<path class="bmd-m-open" d="M3,1.5 L15,6 L3,10.5"/>',
    lolli: '<circle class="bmd-m-hollow" cx="9" cy="6" r="5"/>',
  };
  const m = (k, s) => `<marker id="${id}-c-${k}${s ? '-s' : ''}" viewBox="0 0 16 12" refX="15" refY="6" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="12" orient="${s ? 'auto-start-reverse' : 'auto'}">${b[k]}</marker>`;
  return Object.keys(b).map(k => m(k) + m(k, true)).join('');
}

export function toSVG(L, { id = 'bmd' + Math.random().toString(36).slice(2, 8), title = '' } = {}) {
  const { o } = L;
  const marker = (name, body, start) => `<marker id="${id}-${name}${start ? '-s' : ''}" viewBox="0 0 10 10" refX="${start ? 1 : 9}" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="${start ? 'auto-start-reverse' : 'auto'}">${body}</marker>`;
  const bodies = {
    point: '<path class="bmd-arrow" d="M0,1 L9,5 L0,9 Z"/>',
    circle: '<circle class="bmd-arrow-o" cx="5" cy="5" r="3.5"/>',
    cross: '<path class="bmd-arrow-x" d="M2,2 L8,8 M8,2 L2,8"/>',
  };
  const defs = Object.entries(bodies).map(([k, b]) => marker(k, b) + marker(k, b, true)).join('') + classMarkers(id);

  const rels = [];
  const edgeSvg = L.edges.map((e, ei) => {
    if (!e.pts && !e.self) return '';
    const head = /point/.test(e.type) ? 'point' : /circle/.test(e.type) ? 'circle' : /cross/.test(e.type) ? 'cross' : '';
    let ends = (head ? ` marker-end="url(#${id}-${head})"` : '') + (head && e.type.startsWith('double_') ? ` marker-start="url(#${id}-${head}-s)"` : '');
    if (e.cls) ends = (e.cls.end ? ` marker-end="url(#${id}-c-${e.cls.end})"` : '') + (e.cls.start ? ` marker-start="url(#${id}-c-${e.cls.start}-s)"` : '');
    const cls = `bmd-edge bmd-${e.stroke}${e.back ? ' bmd-back' : ''}`;
    const st = e.style?.line ? ` style="${esc(e.style.line)}"` : '';
    let d;
    if (e.self) { const { x, y } = e.self; d = `M${x + 10},${y} C${x + 14},${y - 26} ${x - 14},${y - 26} ${x - 10},${y}`; }
    else d = roundPath(e.pts, o.radius);
    const cards = '';
    let lab = '';
    if (e.lines) {
      let [lx, ly] = e.self ? [e.self.x, e.self.y - 24] : e.lab;
      if (e.rel) {
        const top = ly - e.lh / 2;
        lab = `<g class="bmd-elabel bmd-rel"><rect x="${(lx - e.lw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${e.lw.toFixed(1)}" height="${e.lh}" rx="${e.lh / 2}"/>` +
          `<text class="bmd-card" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(e.short)}</text></g>`;
        // The full chip goes into a layer above the boxes, shown while the relation is hovered.
        const W = e.relW, H = 16, x0 = Math.max(2, Math.min(L.width - W - 2, lx - W / 2)), t0 = ly - H / 2;
        let x = x0 + 6, out = `<g class="bmd-rel-full" data-i="${ei}"><rect x="${x0.toFixed(1)}" y="${t0.toFixed(1)}" width="${W.toFixed(1)}" height="${H}" rx="${H / 2}"/>`;
        e.rel.forEach((p, i) => {
          if (i) { out += `<line class="bmd-rel-sep" x1="${(x + 5.5).toFixed(1)}" y1="${(t0 + 4).toFixed(1)}" x2="${(x + 5.5).toFixed(1)}" y2="${(t0 + H - 4).toFixed(1)}"/>`; x += 11; }
          out += `<text${p.card ? ' class="bmd-card"' : ''} x="${(x + p.w / 2).toFixed(1)}" y="${ly.toFixed(1)}">${esc(p.t)}</text>`;
          x += p.w;
        });
        rels.push(out + '</g>');
      } else {
        const top = ly - e.lh / 2;
        lab = `<g class="bmd-elabel"><rect x="${(lx - e.lw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${e.lw.toFixed(1)}" height="${e.lh}" rx="6"/>` +
          e.lines.map((t, i) => `<text x="${lx.toFixed(1)}" y="${(top + 2 + o.labelLineH * (i + 0.5)).toFixed(1)}">${esc(t)}</text>`).join('') + '</g>';
      }
    }
    return `<g data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-i="${ei}"><path class="bmd-hit" d="${d}"/><path class="${cls}" d="${d}"${ends}${st}/>${lab}${cards}</g>`;
  }).join('');

  const nodeSvg = L.nodes.map(n => {
    const ty = n.cy - (n.lines.length * o.lineH) / 2;
    const ts = n.style?.text ? ` style="${esc(n.style.text)}"` : '';
    const text = n.lines.map((t, i) => `<text x="${n.cx.toFixed(1)}" y="${(ty + o.lineH * (i + 0.5)).toFixed(1)}"${ts}>${esc(t)}</text>`).join('');
    return `<g class="bmd-node bmd-shape-${n.shape} ${n.classes.map(c => 'bmd-c-' + esc(c)).join(' ')}" data-id="${esc(n.id)}">${shape(n)}${text}</g>`;
  }).join('');

  const clusterSvg = [...(L.clusters || [])].reverse().map(c =>
    `<g class="bmd-cluster" data-id="${esc(c.id)}"><rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${c.w.toFixed(1)}" height="${c.h.toFixed(1)}" rx="10"${c.style?.shape ? ` style="${esc(c.style.shape)}"` : ''}/>` +
    (c.title ? `<text class="bmd-cluster-title" x="${(c.x + 12).toFixed(1)}" y="${(c.y + 17).toFixed(1)}"${c.style?.text ? ` style="${esc(c.style.text)}"` : ''}>${esc(c.title)}</text>` : '') + '</g>').join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" class="bmd-flow" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}" role="img"${title ? ` aria-label="${esc(title)}"` : ''}><defs>${defs}${defs.replace(/<marker /g, '<marker class="bmd-mon" ').replace(/id="([^"]+)"/g, 'id="$1-on"')}</defs><g class="bmd-clusters">${clusterSvg}</g><g class="bmd-edges">${edgeSvg}</g><g class="bmd-nodes">${nodeSvg}</g>${rels.length ? `<g class="bmd-rels">${rels.join('')}</g>` : ''}</svg>`;
}
