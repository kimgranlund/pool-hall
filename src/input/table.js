// Pointer on the table, turned into controller commands. What a press does depends on the keys
// held at that moment (gestures.toolOf):
//   drag: aim (once the pointer has moved DRAG_PX with a mouse, TAP_PX with a finger, the aim turns by as much as the pointer
//         turns around the cue ball, at most AIM_CAP per pixel; the cue never points at the pointer, and a click leaves the aim alone)
//         Shift: one tenth. A finger in the full-bleed phone layout drives the lever instead: the same turn, at a rate set
//         by its distance from the cue ball (leverTurn), finer the farther out
//   Cmd+Shift (Ctrl+Shift) drag: tip offset (english, follow, draw)     V held + drag: cue elevation (Shift: a tenth)
//   Cmd (Mac) / Ctrl drag: the distance from the press, any direction, loads power; release to shoot (Shift during the drag: a tenth);
//         letting go of Cmd/Ctrl before the button calls the stroke off and drops the power (the player changed their mind)
//   touch: press on the drawn cue behind the cue ball and pull back along it; release to shoot, back to the start calls it off
//   Option/Alt is never used: in Claude's artifact viewer it opens commenting
//   C + click a ball: call it     click a pocket mark: call it
//   drag the cue ball with ball in hand: place it (it moves once the pointer has really moved, so a tap on it is still a tap)

import { markAt } from './controls.js';
import { CUE_GRAB_PX, ELEV_PX, FINE, SPIN_PX, aimRotate, aimTurn, armPx, leverTurn, modsOf, onCueStick, pullDelta, radialPull } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

/**
 * @typedef {({ kind: 'aim', at: [number, number], sx: number, sy: number, px: number, py: number, armed: boolean, arm: number, lever: boolean }
 *   | { kind: 'power', at: [number, number], r: number, sx: number, sy: number, far: boolean, line?: boolean }
 *   | { kind: 'spin' | 'angle', px: number, py: number }
 *   | { kind: 'place', at: [number, number], sx: number, sy: number, arm: number, moving: boolean }) & { id: number }} Drag   id: the pointer that drives it; a second finger is ignored
 */

/** @param {HTMLElement} tableEl @param {Controller} c @param {InputView} view @param {Shared} sh */
export function bindTable(tableEl, c, view, sh) {
  /** @type {Drag | null} */ let drag = null;
  /** @param {PointerEvent} e @returns {[number, number]} */
  const world = e => view.toWorld(e.clientX, e.clientY);
  /** Whether a press lands on the drawn cue stick. @param {PointerEvent} e @param {[number, number]} p */
  const onStick = (e, p) => {
    const cue = c.cuePos(); if (!cue) return false;
    const q = view.toWorld(e.clientX + CUE_GRAB_PX, e.clientY), tol = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return onCueStick(cue, c.aimDir(), p, tol);
  };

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
    if (tool === 'power') { if (c.beginPull()) { sh.acted(); drag = { kind: 'power', at: p, r: 0, sx: e.clientX, sy: e.clientY, far: false, id }; sh.lock('power'); } else view.status('Nothing to shoot right now.'); return; }
    // ball in hand: the press holds the ball, and it moves only once the pointer has (a tap on it opens the spin face)
    if (!fine && c.grabs(p[0], p[1])) { drag = { kind: 'place', at: p, sx: e.clientX, sy: e.clientY, arm: armPx(e.pointerType), moving: false, id }; return; }
    // a finger on the drawn cue pulls it back along the line (power by the pull, release shoots)
    if (!fine && e.pointerType !== 'mouse' && onStick(e, p)) {
      if (c.beginPull()) { sh.acted(); drag = { kind: 'power', at: p, r: 0, sx: e.clientX, sy: e.clientY, far: false, line: true, id }; sh.lock('power'); }
      return;
    }
    // a press alone never moves the aim: a drag turns it once it has really moved (4 px with a mouse, 10 with a finger,
    // so a tap never aims)
    if (fine) sh.acted();
    const lever = e.pointerType !== 'mouse' && !!tableEl.closest('.game')?.hasAttribute('data-bleed');
    drag = { kind: 'aim', at: p, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, armed: fine, arm: armPx(e.pointerType), lever, id };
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
        let travel = Math.hypot(e.clientX - drag.px, e.clientY - drag.py); drag.px = e.clientX; drag.py = e.clientY;
        if (!drag.armed) {
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.arm) break;   // still a click
          drag.armed = true; sh.acted();
          travel = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);   // the arming move carries the turn since the press
        }
        if (drag.lever) {
          const q = view.toWorld(e.clientX + 1, e.clientY), perPx = Math.hypot(q[0] - p[0], q[1] - p[1]);
          c.nudgeAim(leverTurn(aimTurn(cue, drag.at, p, fine), Math.hypot(p[0] - cue[0], p[1] - cue[1])/perPx));
        } else c.nudgeAim(aimRotate(cue, drag.at, p, travel, fine));
        drag.at = p; break;
      }
      case 'power': {
        if (m.mode !== 'pull') { drag = null; sh.lock(null); sh.setMods(modsOf(e, sh.mac, sh.held())); break; }   // Escape cancelled the stroke
        if (!drag.line && !(sh.mac ? e.metaKey : e.ctrlKey)) { finish(true); sh.setMods(modsOf(e, sh.mac, sh.held())); break; }   // the stroke key let go (its keyup was missed): called off
        // Shift that lands before the pointer has really moved means Cmd+Shift, a spin drag, not a fine stroke: switch
        // without shooting (later, Shift makes the stroke fine and the power bar stays up)
        if (fine && !drag.far) {   // far is from the moves before this one, so Shift that came with the first real move still counts
          c.cancelPull();
          if (c.beginAdjust()) { drag = { kind: 'spin', px: e.clientX, py: e.clientY, id: drag.id }; sh.lock('spin'); } else { drag = null; sh.lock(null); }
          sh.setMods(modsOf(e, sh.mac, sh.held())); break;
        }
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) >= armPx(e.pointerType)) drag.far = true;
        const p = world(e);
        if (drag.line) { c.setPull(c.pull() + pullDelta(c.aimDir(), drag.at, p, fine)); drag.at = p; break; }
        const r = radialPull(drag.at, p); c.setPull(c.pull() + (r - drag.r)*(fine ? FINE : 1)); drag.r = r; break;
      }
      case 'spin': {
        const s = m.stroke; c.setTip(s.a + (e.clientX - drag.px)/SPIN_PX, s.b - (e.clientY - drag.py)/SPIN_PX);
        drag.px = e.clientX; drag.py = e.clientY; break;
      }
      case 'angle': c.setElevation(c.elevation() - (e.clientY - drag.py)/ELEV_PX*(fine ? FINE : 1)); drag.px = e.clientX; drag.py = e.clientY; break;
      case 'place': {
        const p = world(e);
        if (!drag.moving) {
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.arm || !c.beginPlace(drag.at[0], drag.at[1])) break;   // grabbed where it was pressed
          drag.moving = true; sh.acted(); tableEl.style.cursor = 'grabbing';
        }
        c.dragCue(p[0], p[1]); break;
      }
    }
  });

  /** @param {boolean} cancelled */
  const finish = cancelled => {
    const d = drag; drag = null; if (!d) return;
    sh.lock(null);
    if (d.kind === 'power') { if (cancelled) c.cancelPull(); else c.endPull(); }
    else if (d.kind === 'spin' || d.kind === 'angle') c.endAdjust();
    else if (d.kind === 'place' && d.moving) { c.endPlace(); tableEl.style.cursor = ''; }
  };
  // letting go of the stroke key mid-stroke calls it off and drops the power: the player has changed their mind (Kim, 19 Dec 2026)
  window.addEventListener('keyup', e => {
    if (drag?.kind !== 'power' || drag.line || e.key !== (sh.mac ? 'Meta' : 'Control')) return;
    const id = drag.id; finish(true);
    if (tableEl.hasPointerCapture(id)) tableEl.releasePointerCapture(id);
    sh.setMods(modsOf(e, sh.mac, sh.held()));
  });
  tableEl.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) finish(false); });
  tableEl.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) finish(true); });
  // a pointer whose up never arrives (a system gesture) releases its capture: end the drag, or the table would ignore every press after it
  tableEl.addEventListener('lostpointercapture', e => { if (drag?.id === e.pointerId) finish(true); });
  tableEl.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
}
