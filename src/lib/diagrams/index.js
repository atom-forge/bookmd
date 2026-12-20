// @ts-nocheck
// From the bookmd-mermaid prototype (../bookmd-mermaid).
// BookMD diagram renderer.
// Flowcharts and state diagrams (every direction, with subgraphs and styles) are drawn by BookMD's own layout;
// left-to-right ones wrap into several rows to fit the column.
// Pie charts and timelines are BookMD's own HTML + SVG.
// Every other diagram (sequence, class, Gantt, ...) goes to Mermaid with the BookMD theme and finish.

import { graphFromDb, graphFromStateDb, graphFromClassDb, layout, toSVG } from './flowchart.js';
import { pieFromDb, pieHTML, timelineFromDb, timelineHTML } from './simple.js';
import { sequenceFromDb, sequenceSVG } from './sequence.js';
import { mermaidConfig } from './theme.js';

export { graphFromDb, graphFromStateDb, graphFromClassDb, layout, toSVG, mermaidConfig, pieFromDb, pieHTML, timelineFromDb, timelineHTML };

let seq = 0;

/**
 * Parse once. Returns { kind: 'flow', graph } | { kind: 'pie', data } | { kind: 'timeline', data }
 * for what BookMD draws itself, or { kind: 'mermaid', type } when Mermaid draws it.
 */
export async function analyse(mermaid, source) {
  // parse() also registers Mermaid's diagram types, which getDiagramFromText needs.
  if (!(await mermaid.parse(source, { suppressErrors: true }))) return { kind: 'mermaid', type: '' };
  const d = await mermaid.mermaidAPI.getDiagramFromText(source);
  const db = d.db;
  if (db?.getVertices && db.getEdges) return { kind: 'flow', graph: graphFromDb(db) };
  if (db?.getData && db.getStates) return { kind: 'flow', graph: graphFromStateDb(db) };
  if (/^class/.test(d.type)) return { kind: 'flow', graph: graphFromClassDb(db) };
  if (d.type === 'pie') return { kind: 'pie', data: pieFromDb(db) };
  if (d.type === 'timeline') return { kind: 'timeline', data: timelineFromDb(db) };
  if (d.type === 'sequence') return { kind: 'sequence', data: sequenceFromDb(db) };
  return { kind: 'mermaid', type: d.type };
}

async function drawMermaid(mermaid, source, theme, width) {
  mermaid.initialize(mermaidConfig(theme, width));
  const { svg } = await mermaid.render(`bmd-m-${++seq}`, source);
  return svg;
}

const expandIcon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>';

function hover(svg) {
  const flow = svg.querySelector('.bmd-flow');
  if (!flow) return;
  // A lit edge switches to the accent copies of its end markers (marker contents cannot inherit a hover class).
  const markers = (g, on) => g.querySelectorAll('.bmd-edge').forEach(p => ['marker-start', 'marker-end'].forEach(a => {
    const v = p.getAttribute(a); if (!v) return;
    p.setAttribute(a, on ? v.replace(/(-on)?\)$/, '-on)') : v.replace(/-on\)$/, ')'));
  }));
  new MutationObserver(ms => ms.forEach(m => m.target.parentNode?.classList?.contains('bmd-edges') && markers(m.target, m.target.classList.contains('is-on'))))
    .observe(flow.querySelector('.bmd-edges') || flow, { subtree: true, attributes: true, attributeFilter: ['class'] });
  const edges = [...flow.querySelectorAll('.bmd-edges > g')];
  // An arrow under the pointer lights up with the two boxes it joins.
  for (const e of edges) {
    e.addEventListener('pointerenter', () => {
      flow.classList.add('is-focus'); e.classList.add('is-on');
      flow.querySelector(`.bmd-rel-full[data-i="${e.dataset.i}"]`)?.classList.add('is-on');
      flow.querySelectorAll('.bmd-node').forEach(m => m.classList.toggle('is-on', m.dataset.id === e.dataset.from || m.dataset.id === e.dataset.to));
    });
    e.addEventListener('pointerleave', () => { flow.classList.remove('is-focus'); flow.querySelectorAll('.is-on').forEach(x => x.classList.remove('is-on')); });
  }
  flow.querySelectorAll('.bmd-node').forEach(n => {
    n.addEventListener('pointerenter', () => {
      const id = n.dataset.id, on = new Set([id]);
      flow.classList.add('is-focus');
      for (const e of edges) if (e.dataset.from === id || e.dataset.to === id) { e.classList.add('is-on'); on.add(e.dataset.from); on.add(e.dataset.to); }
      flow.querySelectorAll('.bmd-node').forEach(m => m.classList.toggle('is-on', on.has(m.dataset.id)));
    });
    n.addEventListener('pointerleave', () => {
      flow.classList.remove('is-focus');
      flow.querySelectorAll('.is-on').forEach(x => x.classList.remove('is-on'));
    });
  });
}

/**
 * Render `source` into `el` and keep it fitted to the width of `el`.
 * Returns { update(theme), destroy() }.
 */
export async function mountDiagram(el, source, { mermaid, theme = 'light', wrap = true, expand = true } = {}) {
  el.classList.add('bmd-diagram');
  el.innerHTML = '';
  const canvas = document.createElement('div');
  canvas.className = 'bmd-canvas';
  el.append(canvas);
  let a, current = theme, lastW = 0;

  try { a = await analyse(mermaid, source); } catch { a = { kind: 'mermaid', type: '' }; }
  const graph = a.kind === 'flow' ? a.graph : null;
  // Drawn to the width of the column, so drawn again when it changes.
  const fitted = a.kind === 'flow' || a.kind === 'sequence' || a.type === 'gantt';

  const draw = async (target, width) => {
    target.classList.toggle('is-mermaid', a.kind === 'mermaid');
    if (graph) {
      target.innerHTML = toSVG(layout(graph, { width, wrap }));
      hover(target);
    } else if (a.kind === 'pie') target.innerHTML = pieHTML(a.data);
    else if (a.kind === 'timeline') target.innerHTML = timelineHTML(a.data);
    else if (a.kind === 'sequence') target.innerHTML = sequenceSVG(a.data, { width });
    else {
      try { target.innerHTML = await drawMermaid(mermaid, source, current, width); }
      catch { target.textContent = source; el.classList.add('diagram-error'); }
    }
  };
  await draw(canvas, el.clientWidth);
  lastW = el.clientWidth;

  let timer;
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth;
    if (fitted && Math.abs(w - lastW) > 4) { lastW = w; clearTimeout(timer); timer = setTimeout(() => draw(canvas, w), a.type === 'gantt' ? 150 : 0); }
  });
  ro.observe(el);

  if (expand) {
    const btn = document.createElement('button');
    btn.className = 'bmd-expand'; btn.type = 'button'; btn.title = 'Full screen'; btn.setAttribute('aria-label', 'Full screen');
    btn.innerHTML = expandIcon;
    btn.addEventListener('click', async () => {
      const ov = document.createElement('div');
      ov.className = 'bmd-diagram bmd-overlay';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = '<div class="bmd-bar"><button type="button" data-k="wrap">One row</button><button type="button" data-k="close">Close</button></div><div class="bmd-canvas"></div>';
      document.body.append(ov);
      const c = ov.querySelector('.bmd-canvas');
      let one = false;
      const paint = () => (graph ? (c.innerHTML = toSVG(layout(graph, { width: c.clientWidth - 48, wrap: !one })), hover(c)) : draw(c, c.clientWidth));
      await paint();
      const wb = ov.querySelector('[data-k=wrap]');
      if (!graph) wb.remove();
      wb.addEventListener('click', () => { one = !one; wb.textContent = one ? 'Wrapped' : 'One row'; paint(); });
      const close = () => { ov.remove(); removeEventListener('keydown', onKey); btn.focus(); };
      const onKey = e => e.key === 'Escape' && close();
      addEventListener('keydown', onKey);
      ov.querySelector('[data-k=close]').addEventListener('click', close);
      ov.querySelector('[data-k=close]').focus();
    });
    el.append(btn);
  }

  return {
    async update(theme) { if (theme === current) return; current = theme; if (a.kind === 'mermaid') await draw(canvas, el.clientWidth); },
    destroy() { ro.disconnect(); el.innerHTML = ''; },
  };
}
