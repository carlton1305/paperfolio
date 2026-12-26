// A small SVG line/bar chart with a crosshair that follows the pointer or the arrow keys.
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

function ticks(lo, hi, n) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

/**
 * o: { label, times, series:[{name,color,values,width?}], bars?:{name,values}, area?:{hi,lo,name}, area0?:bool,
 *      candles?:[{o,h,l,c}], marks?:[{i,side}], guides?:[n], range?:[lo,hi], height, fmt, when, xfmt, ends?:bool }
 */
export function chart(box, o) {
  box.classList.add('chart');
  box._ro?.disconnect();
  let current = null;
  const n = o.times.length;
  const draw = () => {
    const W = box.clientWidth;
    if (!W) return;
    box.replaceChildren();
    const H = o.height, all = [];
    const add = (v) => { for (const x of v) if (x != null && Number.isFinite(x)) all.push(x); };
    o.series.forEach((x) => add(x.values));
    if (o.area) { add(o.area.hi); add(o.area.lo); }
    if (o.candles) o.candles.forEach((c) => all.push(c.h, c.l));
    if (o.bars) add([...o.bars.values, 0]);
    let [lo, hi] = o.range ?? [Math.min(...all), Math.max(...all)];
    if (!o.range) { const pad = (hi - lo || Math.abs(hi) || 1) * 0.06; lo -= pad; hi += pad; }
    const ys = o.guides ?? ticks(lo, hi, H > 200 ? 5 : 2);
    const left = Math.max(...ys.map((v) => o.fmt(v).length)) * 8.2 + 12;
    const right = o.ends ? Math.max(...o.series.map((x) => x.name.length)) * 8 + 14 : 8;
    const top = 10, bottom = 24, iw = W - left - right;
    const X = (i) => left + (n > 1 ? (i / (n - 1)) * iw : iw / 2), Y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
    const svg = s('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${o.label}. Use the left and right arrow keys to read values.`, tabindex: 0 });
    for (const v of ys) {
      svg.append(s('line', { x1: left, x2: W - right, y1: Y(v), y2: Y(v), stroke: 'var(--grid)' }), s('text', { x: left - 8, y: Y(v) + 4, 'text-anchor': 'end' }, o.fmt(v)));
    }
    const count = Math.max(2, Math.min(6, Math.floor(iw / 95)));
    let lastLabel = '';
    for (let k = 0; k < count && n > 1; k++) {
      const i = Math.round((k / (count - 1)) * (n - 1)), label = o.xfmt(o.times[i]);
      if (label !== lastLabel) svg.append(s('text', { x: X(i), y: H - 5, 'text-anchor': k === 0 ? 'start' : k === count - 1 ? 'end' : 'middle' }, label));
      lastLabel = label;
    }
    const path = (values) => { let d = '', pen = 'M'; values.forEach((v, i) => { if (v == null) { pen = 'M'; return; } d += `${pen}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = 'L'; }); return d; };
    if (o.area) {
      const from = o.area.hi.findIndex((v) => v != null);
      if (from >= 0) {
        const idx = o.times.map((_, i) => i).slice(from);
        svg.append(s('path', { fill: 'var(--band)', d: `M${idx.map((i) => `${X(i)} ${Y(o.area.hi[i])}`).join('L')}L${idx.reverse().map((i) => `${X(i)} ${Y(o.area.lo[i])}`).join('L')}Z` }));
      }
    }
    if (o.fill && n > 1) svg.append(s('path', { fill: o.series[0].color, opacity: 0.1, d: `${path(o.series[0].values)}L${X(n - 1)} ${H - bottom}L${X(0)} ${H - bottom}Z` }));
    const bw = Math.max(1, Math.min(14, (iw / n) * 0.7));
    if (o.bars) o.bars.values.forEach((v, i) => { if (v != null) svg.append(s('rect', { x: X(i) - bw / 2, width: bw, y: Math.min(Y(v), Y(0)), height: Math.max(0.5, Math.abs(Y(v) - Y(0))), fill: 'var(--soft)', opacity: 0.45 })); });
    if (o.candles) o.candles.forEach((c, i) => {
      const color = c.c >= c.o ? 'var(--up)' : 'var(--down)', up = c.c >= c.o;
      svg.append(s('line', { x1: X(i), x2: X(i), y1: Y(c.h), y2: Y(c.l), stroke: color }),
        s('rect', { x: X(i) - bw / 2, width: bw, y: Y(Math.max(c.o, c.c)), height: Math.max(1, Math.abs(Y(c.o) - Y(c.c))), stroke: color, fill: up ? 'var(--bg)' : color }));
    });
    for (const x of [...o.series].reverse()) if (!x.hidden) svg.append(s('path', { d: path(x.values), fill: 'none', stroke: x.color, 'stroke-width': x.width ?? 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(x.dash ? { 'stroke-dasharray': x.dash } : {}) }));
    for (const m of o.marks ?? []) {
      svg.append(s('circle', { cx: X(m.i), cy: Y(o.series[0].values[m.i]), r: 6, fill: m.side === 'buy' ? 'var(--up)' : 'var(--down)', stroke: 'var(--bg)', 'stroke-width': 2 }));
    }
    if (o.ends) {
      const labels = o.series.map((x) => ({ name: x.name, y: Y(x.values.at(-1)) })).sort((a, b) => a.y - b.y);
      labels.forEach((l, i) => { if (i) l.y = Math.max(l.y, labels[i - 1].y + 16); });
      const over = labels.at(-1).y - (H - bottom);
      if (over > 0) labels.reverse().forEach((l, i) => { l.y = i ? Math.min(l.y, labels[i - 1].y - 16) : l.y - over; });
      labels.forEach((l) => svg.append(s('text', { x: W - right + 8, y: l.y + 4, class: 'name' }, l.name)));
    }
    const cross = s('line', { y1: top, y2: H - bottom, stroke: 'var(--soft)', visibility: 'hidden' });
    svg.append(cross);
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
    const show = (i) => {
      current = i;
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      tip.replaceChildren();
      const line = (color, value, name) => { const d = document.createElement('div'), b = document.createElement('b'); if (color) { const k = document.createElement('i'); k.style.background = color; d.append(k); } b.textContent = value; d.append(b, ` ${name}`); tip.append(d); };
      for (const x of o.series) if (x.values[i] != null) line(x.color, (o.tipfmt ?? o.fmt)(x.values[i]), x.name);
      if (o.candles) { const c = o.candles[i]; line(null, `${o.fmt(c.l)} to ${o.fmt(c.h)}`, 'Low to high'); }
      if (o.bars?.values[i] != null) line('var(--soft)', (o.tipfmt ?? o.fmt)(o.bars.values[i]), o.bars.name);
      for (const m of o.marks ?? []) if (m.i === i) { const d = document.createElement('div'); d.textContent = m.side === 'buy' ? 'You bought here' : 'You sold here'; tip.append(d); }
      const d = document.createElement('div'); d.textContent = o.when(o.times[i]); tip.append(d);
      tip.hidden = false;
      const w = tip.offsetWidth, x = X(i);
      tip.style.left = `${Math.max(0, x + 14 + w > W ? x - 14 - w : x + 14)}px`;
    };
    const hide = () => { current = null; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', (e) => show(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - svg.getBoundingClientRect().left - left) / iw) * (n - 1))))));
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (step) { e.preventDefault(); show(Math.max(0, Math.min(n - 1, (current ?? n - 1) + step))); }
    });
    box.append(svg, tip);
  };
  let width = 0;
  box._ro = new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; draw(); } });
  box._ro.observe(box);
}
