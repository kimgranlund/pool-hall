// The middle of the ring round a tap: it answers whatever the ring is used for. Pull to shoot at rest, the speed on a gauge while a
// stroke loads or the speed sign is on, and after an aim arrow how far the aim has turned and how much of the ball it hits.

import { SETS, colorOf, endsOf } from './scene.js';

/** How much of the gauge's circle its arc covers, degrees. */
const SWEEP = 270;
const MPH = 2.237;
/** The width of a plan's mark on the gauge, degrees; and how near it the load reads as right, a share of full power. */
const MARK = 4, CLOSE = 0.035;

/**
 * How full the aim hits its first ball, and on which side: 1 is straight through its centre, 0 a graze.
 * @param {import('../contracts').AimResult} aim @param {number} phi the aim, radians @param {number} R
 * @returns {{ id: number, share: number, off: number } | null} `off` is where the ball lies right of the aim, in ball widths
 */
export function hitOf(aim, phi, R) {
  if (aim.hit == null || !aim.objDir) return null;
  const off = (aim.objDir[0]*Math.sin(phi) - aim.objDir[1]*Math.cos(phi))/(2*R);
  return { id: aim.hit, share: 1 - Math.min(1, Math.abs(off)), off };
}

/** Write a changing text into the text node it has. A new node would set the page's `:has()` rules off again, 6 ms a frame on a slow phone. @param {Element} e @param {string} text */
const put = (e, text) => {
  if (e.textContent === text) return;
  if (text && e.firstChild instanceof Text) e.firstChild.data = text; else e.textContent = text;
};
/** The last look given to the ball that is hit, so an aim that did not move writes nothing. */
let looked = '';

/**
 * @param {HTMLElement} btn the button in the middle
 * @param {{ show: 'pull' | 'load' | 'speed' | 'aim', power: { V: number, launch: number, fraction: number }, turn: number,
 *   hit: ReturnType<typeof hitOf>, want?: number }} s  `turn` is how far the arrows have turned the aim, radians, left positive;
 *   `want` is the share of full power a practised plan has, marked on the gauge
 * @param {keyof typeof SETS} set the balls in play
 */
export function renderRingMiddle(btn, s, set) {
  const q = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (btn.querySelector(sel));
  if (btn.dataset.show !== s.show) btn.dataset.show = s.show;
  const label = q('.label'), note = q('.note');
  if (s.show === 'pull') { put(label, 'Pull to shoot'); put(note, ''); return; }
  if (s.show === 'aim') {
    const deg = Math.abs(s.turn)*180/Math.PI, h = s.hit, ball = q('.ballhit i');
    put(label, `${deg.toFixed(2)}°${deg < .005 ? '' : s.turn > 0 ? ' left' : ' right'}`);
    put(note, h ? `${Math.round(h.share*100)}% of the ${h.id}` : 'No ball on this line');
    q('.ballhit').hidden = !h;
    if (!h) return;
    const look = `translate:${(h.off*100).toFixed(1)}%;--dot:${colorOf(SETS[set], h.id)};--iv:${endsOf(SETS[set])}`;
    if (looked !== look) { looked = look; ball.style.cssText = look; }
    ball.toggleAttribute('data-stripe', h.id > 8);
    return;
  }
  const mph = s.power.V ? s.power.launch*MPH : 0, off = s.show === 'load' && !s.power.V;
  put(label, off ? 'Cancel' : mph.toFixed(mph && mph < 10 ? 1 : 0));
  const over = s.want == null || !s.power.V ? null : s.power.fraction - s.want;
  put(note, off ? '' : over == null ? 'mph' : Math.abs(over) < CLOSE ? s.show === 'load' ? 'let go' : 'right there' : over < 0 ? 'a bit more' : 'too much');
  const want = q('.want'), at = s.want == null ? '' : (MARK/2 - s.want*SWEEP).toFixed(1);
  if ((want.getAttribute('stroke-dashoffset') ?? '') !== at) { if (at) want.setAttribute('stroke-dashoffset', at); else want.removeAttribute('stroke-dashoffset'); }
  const dash = `${(Math.min(1, s.power.fraction)*SWEEP).toFixed(1)} 360`, load = q('.load');
  if (load.getAttribute('stroke-dasharray') !== dash) load.setAttribute('stroke-dasharray', dash);
}
