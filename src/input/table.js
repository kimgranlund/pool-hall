// Pointer on the table, turned into controller commands. What a press does depends on the keys
// held at that moment (gestures.toolOf):
//   drag: aim (once the pointer has moved DRAG_PX with a mouse, TAP_PX with a finger, the cue points at it and follows, turning at most AIM_CAP
//         per pixel near the cue ball; a click alone leaves the aim where it was)
//         Shift: one tenth, turning from the current aim; the refinement stays when Shift is let go
//   Cmd+Shift (Ctrl+Shift) drag: tip offset (english, follow, draw)     V held + drag: cue elevation (Shift: a tenth)
//   Cmd (Mac) / Ctrl drag back: load power, release to shoot (Shift pressed during the drag: a tenth)
//   Option/Alt is never used: in Claude's artifact viewer it opens commenting
//   C + click a ball: call it     click a pocket mark: call it
//   press the cue ball with ball in hand: place it

import { markAt } from './controls.js';
import { AIM_SNAP, ELEV_PX, FINE, SPIN_PX, aimFine, aimFollow, armPx, modsOf, pullDelta, snapsOnArm, wrap } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

/**
 * @typedef {({ kind: 'aim', at: [number, number], sx: number, sy: number, px: number, py: number, armed: boolean, off: number, arm: number }
 *   | { kind: 'power', at: [number, number], sx: number, sy: number, far: boolean }
 *   | { kind: 'spin' | 'angle', px: number, py: number }
 *   | { kind: 'place' }) & { id: number }} Drag   id: the pointer that drives it; a second finger is ignored
 */

/** @param {HTMLElement} tableEl @param {Controller} c @param {InputView} view @param {Shared} sh */
export function bindTable(tableEl, c, view, sh) {
  /** @type {Drag | null} */ let drag = null;
  /** @param {PointerEvent} e @returns {[number, number]} */
  const world = e => view.toWorld(e.clientX, e.clientY);

  tableEl.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;   // a second finger while one drives a drag changes nothing
    const id = e.pointerId;
    const m = c.model();
    sh.setMods(modsOf(e, sh.mac, sh.held()));
    if (m.mode !== 'aim') return;
    const { tool, fine } = sh.tool();
    const pm = markAt(tableEl, e);
    if (pm && tool === 'aim' && !fine) { sh.acted(); c.callPocket(Number(pm.dataset.pocket)); return; }
    if (m.match.choice) { view.status('Choose an option first.'); return; }
    const p = world(e);
    e.preventDefault();
    if (tool === 'call') { sh.acted(); c.callBallAt(p[0], p[1]); return; }
    tableEl.setPointerCapture(e.pointerId);
    if (tool === 'spin' || tool === 'angle') { if (c.beginAdjust()) { sh.acted(); drag = { kind: tool, px: e.clientX, py: e.clientY, id }; sh.lock(tool); } return; }
    if (tool === 'power') { if (c.beginPull()) { sh.acted(); drag = { kind: 'power', at: p, sx: e.clientX, sy: e.clientY, far: false, id }; sh.lock('power'); } else view.status('Nothing to shoot right now.'); return; }
    if (!fine && c.beginPlace(p[0], p[1])) { sh.acted(); drag = { kind: 'place', id }; tableEl.style.cursor = 'grabbing'; return; }
    // a press alone never moves the aim: a plain drag points the cue once it has really moved (4 px with a mouse, 10 with a
    // finger, so a tap never aims); Shift refines from the current aim
    if (fine) sh.acted();
    drag = { kind: 'aim', at: p, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, armed: fine, off: 0, arm: armPx(e.pointerType), id };
  });

  tableEl.addEventListener('pointermove', e => {
    sh.setMods(modsOf(e, sh.mac, sh.held()));
    const m = c.model();
    if (drag && e.pointerId !== drag.id) return;
    if (!drag) {
      const p = world(e);
      tableEl.style.cursor = sh.tool().tool === 'aim' && !sh.tool().fine && m.mode === 'aim' && c.grabs(p[0], p[1]) ? 'grab' : '';
      return;
    }
    const fine = e.shiftKey;
    switch (drag.kind) {
      case 'aim': {
        const cue = c.cuePos(), p = world(e); if (!cue) break;
        const travel = Math.hypot(e.clientX - drag.px, e.clientY - drag.py); drag.px = e.clientX; drag.py = e.clientY;
        const pointerAngle = () => Math.atan2(p[1] - cue[1], p[0] - cue[0]), aim = () => { const [dx, dy] = c.aimDir(); return Math.atan2(dy, dx); };
        if (!drag.armed) {
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.arm) break;   // still a click
          drag.armed = true; sh.acted();
          // arming is one deliberate jump: the cue points at the pointer unless the pointer is still on the cue ball
          if (snapsOnArm(cue, p, fine)) { c.aimAt(p[0], p[1]); drag.at = p; break; }
        }
        // Shift refines from the current aim and remembers the offset it leaves; a plain drag chases pointer + offset,
        // turning at most AIM_CAP per pixel, so releasing Shift keeps the refinement and nothing jumps near the cue ball
        if (fine) { c.nudgeAim(aimFine(cue, drag.at, p, travel)); if (Math.hypot(p[0] - cue[0], p[1] - cue[1]) >= AIM_SNAP) drag.off = wrap(aim() - pointerAngle()); }
        else c.setAim(aimFollow(cue, aim(), drag.off, p, travel));
        drag.at = p; break;
      }
      case 'power': {
        if (m.mode !== 'pull') { drag = null; sh.lock(null); sh.setMods(modsOf(e, sh.mac, sh.held())); break; }   // Escape cancelled the stroke
        // Shift that lands before the pointer has really moved means Cmd+Shift, a spin drag, not a fine stroke: switch
        // without shooting (later, Shift makes the stroke fine and the power bar stays up)
        if (fine && !drag.far) {   // far is from the moves before this one, so Shift that came with the first real move still counts
          c.cancelPull();
          if (c.beginAdjust()) { drag = { kind: 'spin', px: e.clientX, py: e.clientY, id: drag.id }; sh.lock('spin'); } else { drag = null; sh.lock(null); }
          sh.setMods(modsOf(e, sh.mac, sh.held())); break;
        }
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) >= armPx(e.pointerType)) drag.far = true;
        const p = world(e); c.setPull(c.pull() + pullDelta(c.aimDir(), drag.at, p, fine)); drag.at = p; break;
      }
      case 'spin': {
        const s = m.stroke; c.setTip(s.a + (e.clientX - drag.px)/SPIN_PX, s.b - (e.clientY - drag.py)/SPIN_PX);
        drag.px = e.clientX; drag.py = e.clientY; break;
      }
      case 'angle': c.setElevation(c.elevation() - (e.clientY - drag.py)/ELEV_PX*(fine ? FINE : 1)); drag.px = e.clientX; drag.py = e.clientY; break;
      case 'place': { const p = world(e); c.dragCue(p[0], p[1]); break; }
    }
  });

  /** @param {boolean} cancelled */
  const finish = cancelled => {
    const d = drag; drag = null; if (!d) return;
    sh.lock(null);
    if (d.kind === 'power') { if (cancelled) c.cancelPull(); else c.endPull(); }
    else if (d.kind === 'spin' || d.kind === 'angle') c.endAdjust();
    else if (d.kind === 'place') { c.endPlace(); tableEl.style.cursor = ''; }
  };
  tableEl.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) finish(false); });
  tableEl.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) finish(true); });
  // a pointer whose up never arrives (a system gesture) releases its capture: end the drag, or the table would ignore every press after it
  tableEl.addEventListener('lostpointercapture', e => { if (drag?.id === e.pointerId) finish(true); });
  tableEl.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
}
