// The write-up's engine charts (tools/charts.js): the check in tools/doc-figures.js must catch a stale chart, an
// unknown one and a broken series, and the measured ranges a chart draws must be the ones the cross-check table quotes.
// Each case plants the fault it claims to catch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderChart, fillCharts } from '../tools/charts.js';
import { charts, OB_RAIL } from '../tools/figures.js';
import { checkDoc } from '../tools/doc-figures.js';

const page = readFileSync(new URL('../doc.html', import.meta.url), 'utf8');

/** @returns {import('../tools/charts.js').Chart} */
const spec = (pts = [[0, 0.5], [1, 0.8], [2, 0.9]]) => ({
  key: 'demo', label: 'A demo chart', x: { min: 0, max: 2, ticks: [0, 1, 2], label: 'x' }, y: { min: 0.5, max: 1, ticks: [0.5, 1], label: 'y' },
  series: [{ name: 'engine', accent: true, pts: /** @type {[number, number][]} */ (pts) }],
  boxes: [{ x0: 0.5, x1: 1, y0: 0.6, y1: 0.7, lx: 0.5, ly: 0.75, label: 'measured' }],
});

test('a chart renders the same markup every time, with the figure classes', () => {
  const a = renderChart(spec()), b = renderChart(spec());
  assert.equal(a, b);
  assert.match(a, /^<svg data-chart="demo" viewBox="0 0 640 300" role="img" aria-label="A demo chart">/);
  assert.match(a, /<polyline points="[^"]+" class="ln acc"\/>/);
  assert.match(a, /class="ref-fill"/);
  assert.match(renderChart({ ...spec(), series: [{ name: 'ref', ref: true, pts: [[0, 0.6], [2, 0.6]] }], boxes: [{ x0: 0, x1: 1, y0: 0.5, y1: 1, lx: 0, ly: 0.9, label: 'zone', band: true }] }), /class="band-fill"[\s\S]*class="ln m dash"/);
  const mixed = renderChart({ ...spec(), series: [{ name: 'a', accent: true, pts: [[0, 0.7], [2, 0.7]] }, { name: 'b', pts: [[0, 0.8], [2, 0.8]] }, { name: 'r', ref: true, pts: [[0, 0.6], [2, 0.6]] }] });
  assert.deepEqual([...mixed.matchAll(/<polyline [^>]*class="([^"]+)"/g)].map(m => m[1]), ['ln acc', 'ln', 'ln m dash'], 'only the reference line is dashed');
});

test('a page whose chart is current passes, and an empty placeholder is filled', () => {
  const filled = fillCharts('<p>a</p><svg data-chart="demo"></svg><p>b</p>', { demo: spec() });
  assert.deepEqual(filled.stale, ['demo']);
  const again = fillCharts(filled.doc, { demo: spec() });
  assert.deepEqual([again.stale, again.unknown, again.unused], [[], [], []]);
  assert.equal(again.doc, filled.doc);
});

test('a chart the engine now draws differently is stale', () => {
  const doc = fillCharts('<svg data-chart="demo"></svg>', { demo: spec() }).doc;
  const moved = fillCharts(doc, { demo: spec([[0, 0.5], [1, 0.81], [2, 0.9]]) });
  assert.deepEqual(moved.stale, ['demo']);
});

test('a chart the page names but the code does not compute is unknown, and one not drawn is unused', () => {
  const r = fillCharts('<svg data-chart="gone"></svg>', { demo: spec() });
  assert.deepEqual(r.unknown, ['gone']);
  assert.deepEqual(r.unused, ['demo']);
});

test('a series with a missing or non-finite point, or an empty axis, fails loudly', () => {
  assert.throws(() => renderChart(spec([[0, 0.5], [1, NaN]])), /non-finite/);
  assert.throws(() => renderChart(spec([])), /missing/);
  assert.throws(() => renderChart({ ...spec(), x: { min: 1, max: 1, ticks: [], label: 'x' } }), /max <= min/);
});

test('a series or box outside the axes fails loudly, so a moved series cannot draw off the plot', () => {
  assert.throws(() => renderChart(spec([[0, 0.5], [1, 0.49]])), /outside the axes/);
  assert.throws(() => renderChart({ ...spec(), boxes: [{ x0: 0.5, x1: 3, y0: 0.6, y1: 0.7, lx: 0, ly: 0, label: 'wide' }] }), /outside the axes/);
});

test('a chart is found whatever order its attributes are in, and a data-chart off a closed svg fails', () => {
  const r = fillCharts('<svg viewBox="0 0 1 1" data-chart="demo"></svg>', { demo: spec() });
  assert.deepEqual([r.stale, r.unused], [['demo'], []]);
  assert.throws(() => fillCharts('<div data-chart="demo"></div>', { demo: spec() }), /names 1 charts but only 0/);
});

test('the page wires both checks: a stale or unknown figure or chart is reported, timings are not checked', () => {
  const doc = fillCharts('<span data-fig="a">1</span><span data-fig="t-x">9</span><svg data-chart="demo"></svg>', { demo: spec() }).doc;
  const ok = checkDoc(doc, { a: '1' }, { demo: spec() }, false);
  assert.deepEqual([ok.stale, ok.unknown], [[], []]);
  assert.deepEqual(checkDoc(doc, { a: '2' }, { demo: spec() }, false).stale, ['a: page says 1, code gives 2']);
  assert.deepEqual(checkDoc(doc, { a: '1' }, { demo: spec([[0, 0.5], [2, 1]]) }, false).stale, ["chart demo: the page's copy differs from what the engine draws"]);
  assert.deepEqual(checkDoc(doc, {}, {}, false).unknown, ['a', 'chart demo']);
});

test('doc.html draws every chart the code computes, as the engine draws it now', () => {
  const r = fillCharts(page, charts());
  assert.deepEqual([r.stale, r.unknown, r.unused], [[], [], []]);
});

test('the measured rail ranges a chart draws are the ones the cross-check table quotes', () => {
  /** @param {string} label @returns {[number, number][]} speeds and rebound as the table row gives them */
  const row = label => {
    const m = page.match(new RegExp(`<tr><td>Rail rebound, ${label} at ([\\d.]+)(?:–([\\d.]+))? m/s</td><td class="n">([\\d.]+)(?: ± ([\\d.]+)|–([\\d.]+))</td>`));
    assert.ok(m, `cross-check row "${label}" not found`);
    const v0 = +m[1], v1 = m[2] ? +m[2] : v0, e = +m[3];
    return [[v0, v1], m[4] ? [+(e - +m[4]).toFixed(3), +(e + +m[4]).toFixed(3)] : [e, +m[5]]];
  };
  const same = (/** @type {{ v: number[], e: number[] }} */ o, /** @type {[number, number][]} */ [v, e]) => assert.deepEqual([o.v, o.e], [v, e]);
  same(OB_RAIL.roll, row('rolling arrival'));
  same(OB_RAIL.rollFast, row('near-rolling arrival'));
  same(OB_RAIL.slide, row('sliding arrival(?= at 1)'));
  same(OB_RAIL.slideFast, row('sliding arrival(?= at 3)'));
});
