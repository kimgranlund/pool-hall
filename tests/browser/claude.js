// A stand-in for claude.ai's page interface, and a made-up photo to send it (tests/photoscene.js).
import { VIEWS, h, photo, shown, w } from '../photoscene.js';

/** The marks of a photo of a table this long, seen from a side. @param {number} [L] */
export const marksOf = (L = 2.54) => photo(L, VIEWS['from a side'].map(v => v*L/2.54), 0, L > 2 ? 0.09 : 0.055);

/** The marks of a photo taken so near that a tenth of the table is out of it. */
export const nearMarks = () => shown(photo(2.54, VIEWS['from above'].map(v => v*0.8)));

/** The photo as a file for an input. @param {import('playwright').Page} page @param {import('../../src/contracts').PhotoMarks} marks */
export async function fileOf(page, marks) {
  const url = await page.evaluate(({ m, w, h }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const disc = (p, r, v) => { g.fillStyle = `rgb(${v} ${v} ${v})`; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); };
    g.fillStyle = 'rgb(60 60 60)'; g.fillRect(0, 0, w, h); for (const s of m.sights) disc(s, 4, 190); for (const b of m.balls) disc(b, b.d/2, 220);
    return c.toDataURL('image/png');
  }, { m: marks, w, h });
  return { name: 'table.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}

/**
 * Give the page a `window.claude` before it loads. It answers with the marks, in the pixels of the picture it is sent, and
 * is unsure of the last ball. `fail`: a code to fail with; `slow`: ms for each answer; `pockets`: how many it marks. Calls are kept in `window.__asked`.
 * @param {import('playwright').Page} page @param {import('../../src/contracts').PhotoMarks} marks @param {{ fail?: string, slow?: number, pockets?: number }} [how]
 */
export function withClaude(page, marks, how = {}) {
  return page.addInitScript(({ marks, how }) => {
    window.__asked = []; window.__how = how;
    const sample = async (prompt, opts) => {
      window.__asked.push({ prompt, tier: opts.modelTier, images: opts.images.map(b => b.type) });
      await new Promise((ok, no) => { setTimeout(ok, window.__how.slow ?? 0); opts.signal.addEventListener('abort', () => no(Object.assign(new Error('stopped'), { code: 'cancelled' }))); });
      if (window.__how.fail) throw Object.assign(new Error('refused'), { code: window.__how.fail });
      const size = /(\d+) pixels wide and (\d+) pixels high/.exec(prompt);
      if (!size) return { text: JSON.stringify({ balls: marks.balls.map((b, i) => ({ cell: i + 1, id: b.id, sure: i === marks.balls.length - 1 ? 0.4 : 0.95 })), missed: [] }) };
      const k = size[1]/marks.w, at = l => l.map(p => ({ ...p, x: p.x*k, y: p.y*k, ...(p.d ? { d: p.d*k } : {}) }));
      return { text: JSON.stringify({ table: true, pockets: at(marks.pockets).slice(0, window.__how.pockets), sights: at(marks.sights), nose: at(marks.nose), balls: at(marks.balls) }) };
    };
    sample.limits = async () => ({ images: { maxCount: 4 } });
    window.claude = { use: async name => name === 'sample' ? sample : null };
  }, { marks, how });
}
