// Draws thumbnail.jpg, the picture of the game on Kim's claude.ai profile and in the artifact gallery (the
// artifact-thumbnail link in index.html): the game's own table, posed and photographed close up. Without it claude.ai
// uses an automatic screenshot, which shows the toolbar and an empty right-hand side (docs/brand.md, Marks).
// Run: node tools/thumbnail.js [out.jpg] [break|nine]
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';

const out = process.argv[2] || 'thumbnail.jpg', name = process.argv[3] || 'break';
/** claude.ai asks for about 1.91:1, at most 2048 px a side and 1 MB; twice the size its card draws. */
const W = 2000, H = 1050;
/**
 * The poses. balls: id to [x, y, turn, tilt], metres on the bed, then where the number faces (radians: turn in the
 * picture's plane, tilt away from straight up). at: the picture's centre on the bed. span: metres across. roll: degrees
 * the camera is turned.
 * break: a full-power 9-ball break just after contact; the positions are the engine's own, only the numbers are turned to face up.
 * nine: the 9 ball hanging by a corner pocket, with the aim line and the cue.
 * @type {Record<string, { balls: Record<number, number[]>, at: number[], span: number, roll: number, hide: string, aim?: number }>}
 */
const POSES = {
  break: { at: [1.99, .635], span: .57, roll: -14, hide: '.cue,.cueshadow,.overlay,.spotmark', balls: {
    0: [1.8439, .646, 0, .9], 1: [1.9005, .6341, .1, .35], 2: [2.1264, .6369, -.4, .3], 3: [2.0235, .7171, .3, .4], 4: [2.0262, .5478, 0, .3],
    5: [1.9534, .5956, -.3, .3], 6: [1.9539, .6713, -.1, .45], 7: [2.0634, .6686, .2, .35], 8: [2.0614, .6029, -.1, .3], 9: [2.0072, .6349, -.2, .4] } },
  nine: { at: [2.31, 1.115], span: .83, roll: 0, hide: '.spotmark', aim: Math.atan2(.153, .208), balls: { 0: [2.27, 1.045, 0, 0], 9: [2.478, 1.198, -.15, .42] } },
};
const pose = POSES[name];
if (!pose) throw new Error(`unknown pose ${name}: one of ${Object.keys(POSES).join(', ')}`);

const srv = await serve(), browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 2000, height: 1125 }, deviceScaleFactor: 6 });
  await page.goto(srv.url); await page.waitForSelector('.ball[data-id="0"]');
  await page.addStyleTag({ content: `:is(${pose.hide}){visibility:hidden!important}:is(${pose.hide}) *{visibility:hidden!important}` });
  await page.evaluate(({ balls, aim }) => {
    const { controller: c, ai } = /** @type {any} */ (window).__pool, s = structuredClone(c.snapshot()), { cos, sin } = Math;
    ai.setLevel(null);
    for (const b of s.balls) {
      const p = balls[b.id]; b.on = !!p; if (!p) continue;
      const [x, y, a, t] = p;
      Object.assign(b, { x, y, Q: [cos(a), -sin(a), 0, sin(a)*cos(t), cos(a)*cos(t), -sin(t), sin(a)*sin(t), cos(a)*sin(t), cos(t)] });
    }
    s.match.brk = false; s.match.inHand = null; c.restore(s); c.setAim(aim ?? 0); c.setPower(.45);
  }, pose);
  await page.waitForTimeout(1000);   // the aim lines come from a worker
  // two balls on a known line give the bed's scale and origin on the page
  const map = await page.evaluate(() => {
    const b = /** @type {any} */ (window).__pool.model().balls, at = (/** @type {number} */ id) => { const r = /** @type {Element} */ (document.querySelector(`.ball[data-id="${id}"]`)).getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; };
    const p = at(0), q = at(9), k = (q[0] - p[0])/(b[9].x - b[0].x);
    return { k, x0: p[0] - b[0].x*k, y0: p[1] + b[0].y*k };
  });
  const a = Math.abs(pose.roll)*Math.PI/180, w = pose.span*map.k, h = w*H/W;
  // the upright box that holds the turned picture
  const bw = w*Math.cos(a) + h*Math.sin(a), bh = w*Math.sin(a) + h*Math.cos(a), cx = map.x0 + pose.at[0]*map.k, cy = map.y0 - pose.at[1]*map.k;
  const shot = await page.screenshot({ clip: { x: cx - bw/2, y: cy - bh/2, width: bw, height: bh } });
  const card = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await card.setContent(`<!doctype html><style>body{margin:0;overflow:hidden}img{position:absolute;width:${bw/w*W}px;left:50%;top:50%;transform:translate(-50%,-50%) rotate(${pose.roll}deg)}</style><img alt="" src="data:image/png;base64,${shot.toString('base64')}">`);
  await card.evaluate(() => document.images[0].decode());
  await card.screenshot({ path: out, type: 'jpeg', quality: 88 });
  console.log(`wrote ${out} (${name})`);
} finally { await browser.close(); await srv.close(); }
