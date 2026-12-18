// The write-up's engine charts (tools/charts.js): the check in tools/doc-figures.js must catch a stale chart, an
// unknown one and a broken series. Each case plants the fault it claims to catch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderChart, fillCharts } from '../tools/charts.js';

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
