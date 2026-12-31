// Liquid glass (src/view/glass.js): the bend a pane's edge gives, from its shape and Snell's law, without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bend, inset, lensFilter } from '../src/view/glass.js';

const PANE = { w: 236, h: 236, r: 118, bevel: 26, depth: 32 };

test('glass: the flat middle does not bend, and the edge bends most at the rim', () => {
  assert.equal(bend(26, PANE), 0); assert.equal(bend(100, PANE), 0); assert.equal(bend(-1, PANE), 0, 'nothing outside the pane');
  const steps = [4, 8, 12, 16, 20, 25].map(d => bend(d, PANE));
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] < steps[i - 1] && steps[i] > 0, 'less with each step in: ' + steps);
  assert.ok(steps[5] < .05, 'and it meets the middle without a jump');
  // halfway in, by hand: height (1 - .5^4)^.25, slope depth/bevel*.5^3/height^3, and sin(out) = sin(in)/1.5
  const high = .9375**.25, into = Math.atan(32/26*.125/high**3), out = Math.asin(Math.sin(into)/1.5);
  assert.ok(Math.abs(bend(13, PANE) - 32*high*Math.tan(into - out)) < 1e-9);
});

test('glass: the way in from the edge of a circle and of a bar', () => {
  const [d, x, y] = inset(218, 118, PANE); assert.ok(Math.abs(d - 18) < 1e-9 && x === -1 && y === 0, 'from the right, to the left');
  assert.deepEqual(inset(200, 5, { ...PANE, w: 400, h: 58, r: 29 }), [5, 0, 1], 'from the top of a bar, straight down');
  assert.ok(inset(1, 1, PANE)[0] < 0, 'a corner outside the circle');
});

test('glass: the filter is in parts of its box, as WebKit draws nothing for one in pixels', () => {
  const f = lensFilter('x', { side: 236, map: 'data:,', shine: '', scale: .2 });
  assert.match(f, /primitiveUnits="objectBoundingBox"/);
  assert.equal(f.match(/<feDisplacementMap/g)?.length, 3, 'red, green and blue bend apart');
  for (const [, v] of f.matchAll(/(?:scale|stdDeviation|width|height)="([\d.]+)/g)) assert.ok(+v <= 1, 'no length in pixels: ' + v);
});
