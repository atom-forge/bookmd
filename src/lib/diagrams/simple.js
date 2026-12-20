// @ts-nocheck
// From the bookmd-mermaid prototype (../bookmd-mermaid).
// Pie charts and timelines, drawn by BookMD as plain HTML + SVG.
// Both read the data Mermaid's own parser produced.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = t => String(t ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim();
const num = v => (Math.round(v * 10) / 10).toLocaleString('hu-HU');

// ---------- pie ----------

export function pieFromDb(db) {
  const sections = [...db.getSections().entries()].map(([label, value]) => ({ label: clean(label), value: +value }));
  return { title: clean(db.getDiagramTitle?.() || ''), showData: !!db.getShowData?.(), sections };
}

/** A donut with a legend beside it (below it in a narrow column). Slices biggest first. */
export function pieHTML(p) {
  const total = p.sections.reduce((a, s) => a + s.value, 0) || 1;
  const list = [...p.sections].sort((a, b) => b.value - a.value);
  const R = 80, r = 50, C = 100;
  let a0 = -Math.PI / 2;
  const pt = (rad, a) => `${(C + rad * Math.cos(a)).toFixed(2)},${(C + rad * Math.sin(a)).toFixed(2)}`;
  const slices = list.map((s, i) => {
    const share = s.value / total;
    const a1 = a0 + share * 2 * Math.PI;
    const big = share > 0.5 ? 1 : 0;
    const d = share >= 0.9999
      ? `M${pt(R, -Math.PI / 2)} A${R},${R} 0 1 1 ${pt(R, Math.PI * 1.5 - 0.0001)} L${pt(r, Math.PI * 1.5 - 0.0001)} A${r},${r} 0 1 0 ${pt(r, -Math.PI / 2)} Z`
      : `M${pt(R, a0)} A${R},${R} 0 ${big} 1 ${pt(R, a1)} L${pt(r, a1)} A${r},${r} 0 ${big} 0 ${pt(r, a0)} Z`;
    a0 = a1;
    return `<path class="bmd-pc${i % 8}" d="${d}"><title>${esc(s.label)}: ${num(share * 100)}%</title></path>`;
  }).join('');
  const top = list[0];
  const centre = top ? `<text x="100" y="96" class="bmd-pie-big">${num((top.value / total) * 100)}%</text><text x="100" y="116" class="bmd-pie-small">${esc(top.label.length > 14 ? top.label.slice(0, 13) + '…' : top.label)}</text>` : '';
  const legend = list.map((s, i) => `<li><span class="bmd-dot bmd-pc${i % 8}"></span><span class="bmd-pie-label">${esc(s.label)}</span>` +
    `<span class="bmd-pie-val">${p.showData ? `${esc(num(s.value))} · ` : ''}${num((s.value / total) * 100)}%</span>` +
    `<span class="bmd-pie-bar"><i class="bmd-pc${i % 8}" style="width:${((s.value / list[0].value) * 100).toFixed(1)}%"></i></span></li>`).join('');
  return `<figure class="bmd-pie">${p.title ? `<figcaption>${esc(p.title)}</figcaption>` : ''}<div class="bmd-pie-body">` +
    `<svg viewBox="0 0 200 200" role="img" aria-label="${esc(p.title || 'Pie chart')}">${slices}${centre}</svg><ul>${legend}</ul></div></figure>`;
}

// ---------- timeline ----------

export function timelineFromDb(db) {
  const tasks = db.getTasks();
  const title = clean(db.getCommonDb?.().getDiagramTitle?.() || '');
  const sections = [];
  for (const t of tasks) {
    let s = sections.at(-1);
    if (!s || s.name !== (t.section || '')) sections.push((s = { name: clean(t.section || ''), items: [] }));
    s.items.push({ period: clean(t.task), events: (t.events || []).map(clean).filter(Boolean) });
  }
  return { title, sections };
}

/** Periods along a line: across the column when there is room, down the column when narrow (CSS container query). */
export function timelineHTML(t) {
  const item = it => `<li><div class="bmd-tl-period">${esc(it.period)}</div><div class="bmd-tl-rail"><span class="bmd-tl-dot"></span></div>` +
    `<div class="bmd-tl-events">${it.events.map(e => `<span>${esc(e)}</span>`).join('')}</div></li>`;
  const sections = t.sections.map(s => `<section>${s.name ? `<h4>${esc(s.name)}</h4>` : ''}<ol>${s.items.map(item).join('')}</ol></section>`).join('');
  return `<figure class="bmd-tl">${t.title ? `<figcaption>${esc(t.title)}</figcaption>` : ''}<div class="bmd-tl-body">${sections}</div></figure>`;
}
