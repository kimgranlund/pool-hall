// The page below the game (index.html) and the write-up it links to (doc.html) agree: old section links go to the
// write-up, and the real-table numbers beside the engine's are the write-up's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const page = read('index.html'), doc = read('doc.html');
const ids = (/** @type {string} */ s) => [...s.matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]);

test('every write-up section linked before the write-up moved still goes to it', () => {
  const pattern = page.match(/if \(\/(.+)\/\.test\(location\.hash\)\)/)?.[1];
  assert.ok(pattern, 'index.html forwards section links');
  const forwards = new RegExp(pattern), sections = ids(doc).filter(id => !/^af\d$/.test(id));   // af1 and up are arrowheads
  assert.ok(sections.length > 30);
  assert.deepEqual(sections.filter(id => !forwards.test('#' + id)), []);
  // and nothing the game uses is taken: its own sections, player mode, shot links and the table of the day
  for (const h of ['', '#writeup', '#page-games', '#play', '#shot-1abc', '#day-2026-12-20', '#table']) assert.ok(!forwards.test(h), h);
  assert.deepEqual(ids(page).filter(id => forwards.test('#' + id)), ['sound'], 'only the Sound switch shares an id with a section');
});

test('ids are unique on each page', () => {
  for (const s of [page, doc]) { const all = ids(s); assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), []); }
});

/** Each reference figure's real-table cell, tags off. @param {string} html @param {number} at the cell's column @returns {Map<string, string>} */
const targets = (html, at) => new Map([...html.matchAll(/<tr>.*?<\/tr>/gs)].flatMap(([row]) => {
  const cells = [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(c => c[1].replace(/<[^>]+>/g, ''));
  return [...row.matchAll(/data-fig="(ob-[\w-]+)"/g)].map(m => /** @type {[string, string]} */ ([m[1], cells[at]]));
}));
const numbers = (/** @type {string | undefined} */ s) => s?.match(/\d+(\.\d+)?/g) ?? [];
/** The page's real-table cells that are not the write-up's. @param {string} html */
const uncited = html => { const cited = targets(doc, 1); return [...targets(html, 2)].filter(([k, real]) => !numbers(real).length || numbers(real).join() !== numbers(cited.get(k)).join()).map(([k]) => k); };

test('the real-table numbers under How we know are the ones the write-up cites', () => {
  assert.equal(targets(page, 2).size, 4);
  assert.deepEqual(uncited(page), []);
  // negative control: numbers found elsewhere in the write-up's row do not count
  assert.deepEqual(uncited(page.replace('>4–6°<', '>4–9°<')), ['ob-throw']);
});
