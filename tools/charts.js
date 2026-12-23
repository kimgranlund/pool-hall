// Line and dot charts for the write-up, drawn as static SVG from engine series. tools/figures.js holds each chart's spec
// (computed from the engine); tools/doc-figures.js fills <svg data-chart="key"> in doc.html with renderChart's output,
// or fails when the page's copy differs. The markup uses the write-up's figure classes (.ln, .acc, .s, .grid,
// .ref-fill and .band-fill in styles/game.css), so the colours stay tokens.

/**
 * @typedef {{ min: number, max: number, ticks: number[], label: string, names?: string[] }} Axis  names: printed at the ticks instead of the numbers, one per tick
 * @typedef {{ name: string, pts: [number, number][], accent?: boolean, ref?: boolean, lx?: number, ly?: number, dots?: boolean }} Series  ref: a reference line, drawn thin and dashed; dots: one dot per point, no line
 * @typedef {{ x0: number, x1: number, y0: number, y1: number, label: string, lx: number, ly: number, anchor?: 'start' | 'middle' | 'end', band?: boolean }} Box  a measured range (or, with band, a zone of the x axis), label (may be empty) at data (lx, ly)
 * @typedef {{ key: string, label: string, w?: number, h?: number, x: Axis, y: Axis, series: Series[], boxes?: Box[] }} Chart
 */

const r1 = (/** @type {number} */ v) => (Math.round(v*10)/10).toString();
const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The chart's <svg> element, attributes and all. Deterministic: the same spec gives the same string. @param {Chart} c */
export function renderChart(c) {
  const w = c.w ?? 640, h = c.h ?? 300, L = 52, R = 110, T = 30, B = 44, W = w - L - R, H = h - T - B;
  for (const a of [c.x, c.y]) {
    if (!(a.max > a.min)) throw new Error(`chart ${c.key}: axis ${a.label} has max <= min`);
    if (a.names && a.names.length !== a.ticks.length) throw new Error(`chart ${c.key}: axis ${a.label} has ${a.names.length} names for ${a.ticks.length} ticks`);
  }
  const X = (/** @type {number} */ v) => L + (v - c.x.min)/(c.x.max - c.x.min)*W, Y = (/** @type {number} */ v) => T + H - (v - c.y.min)/(c.y.max - c.y.min)*H;
  const inside = (/** @type {number} */ x, /** @type {number} */ y) => x >= c.x.min && x <= c.x.max && y >= c.y.min && y <= c.y.max;
  const o = [`<svg data-chart="${c.key}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(c.label)}">`];
  for (const v of c.y.ticks) o.push(`<line x1="${L}" x2="${L + W}" y1="${r1(Y(v))}" y2="${r1(Y(v))}" class="grid"/><text x="${L - 8}" y="${r1(Y(v) + 4)}" class="s" text-anchor="end">${v}</text>`);
  c.x.ticks.forEach((v, i) => o.push(`<text x="${r1(X(v))}" y="${T + H + 18}" class="s" text-anchor="middle">${esc(c.x.names?.[i] ?? String(v))}</text>`));
  o.push(`<line x1="${L}" x2="${L + W}" y1="${T + H}" y2="${T + H}" class="ln m"/>`);
  o.push(`<text x="${L + W/2}" y="${h - 6}" class="s" text-anchor="middle">${esc(c.x.label)}</text><text x="${L}" y="${T - 14}" class="s">${esc(c.y.label)}</text>`);
  for (const b of c.boxes ?? []) {
    if (!inside(b.x0, b.y0) || !inside(b.x1, b.y1)) throw new Error(`chart ${c.key}: box ${b.label || '(unlabelled)'} reaches outside the axes`);
    o.push(`<rect x="${r1(X(b.x0))}" y="${r1(Y(b.y1))}" width="${r1(Math.max(2, X(b.x1) - X(b.x0)))}" height="${r1(Y(b.y0) - Y(b.y1))}" class="${b.band ? 'band-fill' : 'ref-fill'}"/>`);
    if (b.label) o.push(`<text x="${r1(X(b.lx))}" y="${r1(Y(b.ly))}" class="s"${b.anchor ? ` text-anchor="${b.anchor}"` : ''}>${esc(b.label)}</text>`);
  }
  for (const s of c.series) {
    if (!s.pts.length || s.pts.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) throw new Error(`chart ${c.key}: series ${s.name} has a missing or non-finite point`);
    const out = s.pts.find(([x, y]) => !inside(x, y));
    if (out) throw new Error(`chart ${c.key}: series ${s.name} has a point outside the axes, (${out[0]}, ${out[1]})`);
    if (s.dots) o.push(s.pts.map(([a, b]) => `<circle cx="${r1(X(a))}" cy="${r1(Y(b))}" r="4" class="dot"/>`).join(''));
    else o.push(`<polyline points="${s.pts.map(([a, b]) => `${r1(X(a))},${r1(Y(b))}`).join(' ')}" class="ln${s.accent ? ' acc' : s.ref ? ' m dash' : ''}"/>`);
    const [a, b] = s.pts[s.pts.length - 1];
    o.push(`<text x="${r1(X(s.lx ?? a) + 6)}" y="${r1(Y(s.ly ?? b) + 4)}" class="s${s.accent ? ' acc' : ''}">${esc(s.name)}</text>`);
  }
  return o.join('') + '</svg>';
}

/**
 * Put each chart into the page: every <svg data-chart="key">…</svg> is replaced by renderChart(specs[key]).
 * Returns the new page, the keys whose copy differed (stale) and the keys the page names but specs lack (unknown).
 * @param {string} doc @param {Record<string, Chart>} specs
 */
export function fillCharts(doc, specs) {
  /** @type {string[]} */ const stale = [], unknown = [];
  let matched = 0;
  const out = doc.replace(/<svg\b[^>]*\bdata-chart="([^"]+)"[^>]*>[\s\S]*?<\/svg>/g, (m, key) => {
    matched++;
    const c = specs[key];
    if (!c) { unknown.push(key); return m; }
    const want = renderChart(c);
    if (m !== want) stale.push(key);
    return want;
  });
  const named = [...doc.matchAll(/\bdata-chart="([^"]+)"/g)].map(m => m[1]);
  if (named.length !== matched) throw new Error(`doc.html names ${named.length} charts but only ${matched} sit on a closed <svg>: ${named.join(', ')}`);
  const used = new Set(named);
  return { doc: out, stale, unknown, unused: Object.keys(specs).filter(k => !used.has(k)) };
}
