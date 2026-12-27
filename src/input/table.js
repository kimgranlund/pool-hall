// Pointer on the table, turned into controller commands. What a press does depends on the keys
// held at that moment (gestures.toolOf):
//   drag: aim (once the pointer has moved DRAG_PX with a mouse, TAP_PX with a finger, the aim turns by as much as the pointer
//         turns around the cue ball, at most AIM_CAP per pixel; the cue never points at the pointer, and a click on bare cloth leaves the aim alone)
//         Shift: one tenth. A finger in the full-bleed phone layout drives the lever instead: the same turn, at a rate set
//         by its distance from the cue ball (leverTurn), finer the farther out, and much faster in a quick swipe
//         two fingers dragged together: the finest aim, at one rate everywhere (pairTurn), by the point midway between them
//   Cmd+Shift (Ctrl+Shift) drag: tip offset (english, follow, draw)     V held + drag: cue elevation (Shift: a tenth)
//   Cmd (Mac) / Ctrl drag: the distance from the press, any direction, loads power; release to shoot (Shift during the drag: a tenth);
//         letting go of Cmd/Ctrl before the button calls the stroke off and drops the new pull (the previous power returns)
//   touch: press on the drawn cue behind the cue ball and pull back along it; release to shoot, back to the start calls it off
//   Option/Alt is never used: in Claude's artifact viewer it opens commenting
//   C + click a ball: call it     click a pocket mark: call it
//   drag the cue ball with ball in hand: place it (it moves once the pointer has really moved, so a tap on it is still a tap)

import { dropCue, markAt, setPlacement } from './controls.js';
import { CUE_GRAB_PX, ELEV_PX, FINE, SPIN_PX, aimRotate, aimTurn, armPx, leverTurn, pairTurn, modsOf, onCueStick, pullDelta, radialPull, screenToWorldStep, swipeSpeed } from './gestures.js';

/** @typedef {import('../app/controller.js').Controller} Controller */
/** @typedef {import('./index.js').InputView} InputView */
/** @typedef {import('./index.js').Shared} Shared */

/**
 * @typedef {({ kind: 'aim', phi: number, at: [number, number], sx: number, sy: number, px: number, py: number, armed: boolean, arm: number, lever: boolean, speed: number, t: number, pair?: number }
 *   | { kind: 'power', at: [number, number], before: number, r: number, sx: number, sy: number, armed: boolean, line: boolean }
 *   | { kind: 'spin' | 'angle', px: number, py: number }
 *   | { kind: 'place', at: [number, number], sx: number, sy: number, arm: number, moving: boolean }) & { id: number }} Drag   id: the pointer that drives it; `pair` is the second finger of a fine aim, and any other finger is ignored
 */

/** @param {HTMLElement} tableEl @param {Controller} c @param {InputView} view @param {Shared} sh */
export function bindTable(tableEl, c, view, sh) {
  /** @type {Drag | null} */ let drag = null;
  /** Fingers down on the table, by pointer id: where each is on screen. @type {Map<number, { x: number, y: number }>} */
  const fingers = new Map();
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, e => { fingers.delete(/** @type {PointerEvent} */ (e).pointerId); }, true);
  /** The point midway between two fingers. @param {number} a @param {number} b */
  const midway = (a, b) => { const p = fingers.get(a), q = fingers.get(b); return p && q ? { x: (p.x + q.x)/2, y: (p.y + q.y)/2 } : null; };
  /** A second finger turns a press that has not begun a stroke or a placement into the fine aim. @param {PointerEvent} e */
  const pairUp = e => {
    if (!drag || drag.id === e.pointerId || c.model().mode !== 'aim' || !(drag.kind === 'aim' ? drag.pair == null : drag.kind === 'power' ? !drag.armed && drag.line : drag.kind === 'place' && !drag.moving && !tableEl.hasAttribute('data-placing'))) return;
    const mid = midway(drag.id, e.pointerId); if (!mid) return;
    e.preventDefault();
    drag = { kind: 'aim', phi: drag.kind === 'aim' ? drag.phi : c.model().stroke.phi, at: view.toWorld(mid.x, mid.y), sx: mid.x, sy: mid.y, px: mid.x, py: mid.y, armed: false, arm: armPx(e.pointerType), lever: false, speed: 0, t: 0, id: drag.id, pair: e.pointerId };
  };
  /** @param {PointerEvent} e @returns {[number, number]} */
  const world = e => view.toWorld(e.clientX, e.clientY);
  /** Whether a press lands on the drawn cue stick. @param {PointerEvent} e @param {[number, number]} p */
  const onStick = (e, p) => {
    const cue = c.cuePos(); if (!cue) return false;
    const q = view.toWorld(e.clientX + CUE_GRAB_PX, e.clientY), tol = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return onCueStick(cue, c.aimDir(), p, tol);
  };

  tableEl.addEventListener('pointerdown', e => {
    if (sh.replaying()) return;
    if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag) pairUp(e);
    if (e.button !== 0 || drag) return;
    const id = e.pointerId;
    const m = c.model();
    sh.setMods(modsOf(e, sh.mac, sh.held()));
    if (m.mode !== 'aim') return;
    const { tool, fine } = sh.tool();
    const p = world(e);
    // Placement owns the press even with a stroke modifier. bindControls
    // captured it for a tap. A drag uses the same path as ordinary ball in hand.
    const holdCue = () => {
      drag = { kind: 'place', at: p, sx: e.clientX, sy: e.clientY, arm: armPx(e.pointerType), moving: false, id };
    };
    if (tableEl.hasAttribute('data-placing')) {
      if (e.isPrimary) holdCue();
      return;
    }
    const pm = tool === 'aim' && !fine ? markAt(tableEl, e, m, p) : null;
    if (pm) {
      sh.acted();
      const choice = m.match.choice?.options.find(o => o.id === `pocket:${pm.dataset.pocket}`);
      if (choice) c.choose(choice.id);
      else {
        const i = Number(pm.dataset.pocket), name = m.table.pockets[i].name;
        c.callPocket(i);
        if (m.match.drill?.key !== 'lesson-call') view.status(m.picks.pocket === i ? 'Released the ' + name + '. Pocket follows your aim.' : 'Called the ' + name + '.');
      }
      return;
    }
    if (m.match.choice) { e.preventDefault(); sh.acted(); sh.showChoice(); return; }
    e.preventDefault();
    tableEl.focus({ preventScroll: true });
    if (tool === 'call') { sh.acted(); c.callBallAt(p[0], p[1]); return; }
    tableEl.setPointerCapture(e.pointerId);
    if (tool === 'spin' || tool === 'angle') { if (c.beginAdjust()) { sh.acted(); drag = { kind: tool, px: e.clientX, py: e.clientY, id }; sh.lock(tool); } return; }
    // Ball in hand takes priority over pulling the cue with a finger.
    if (tool !== 'power' && !fine && c.grabs(...p)) return holdCue();
    // Reserve the pointer now, but beginPull clears the previous power. Wait until the drag arms.
    if (tool === 'power' || (!fine && e.pointerType !== 'mouse' && onStick(e, p))) {
      if (!c.cuePos()) { view.status('Nothing to shoot right now.'); return; }
      sh.acted();
      drag = { kind: 'power', before: c.pull(), at: p, r: 0, sx: e.clientX, sy: e.clientY, armed: false, line: tool !== 'power', id };
      return;
    }
    // a press alone never moves the aim: a drag turns it once it has really moved (4 px with a mouse, 10 with a finger,
    // a ball tap instead selects the target in controls.js)
    if (fine) sh.acted();
    const lever = e.pointerType !== 'mouse' && !!tableEl.closest('.game')?.hasAttribute('data-bleed');
    drag = { kind: 'aim', phi: m.stroke.phi, at: p, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, armed: fine, arm: armPx(e.pointerType), lever, speed: 0, t: e.timeStamp, id };
  });

  tableEl.addEventListener('pointermove', e => {
    sh.setMods(modsOf(e, sh.mac, sh.held()));
    const m = c.model();
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pair = drag?.kind === 'aim' ? drag.pair : undefined;
    if (drag && e.pointerId !== drag.id && e.pointerId !== pair) return;
    if (drag?.kind === 'aim' && pair != null) {
      const mid = midway(drag.id, pair), cue = c.cuePos(); if (!mid || !cue) return;
      const p = view.toWorld(mid.x, mid.y);
      if (!drag.armed) {
        if (Math.hypot(mid.x - drag.sx, mid.y - drag.sy) < drag.arm) return;
        drag.armed = true; sh.acted();
      }
      const q = view.toWorld(mid.x + 1, mid.y), perPx = Math.hypot(q[0] - p[0], q[1] - p[1]);
      c.nudgeAim(pairTurn(aimTurn(cue, drag.at, p, false), Math.hypot(p[0] - cue[0], p[1] - cue[1])/perPx));
      drag.at = p;
      return;
    }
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
        drag.speed = swipeSpeed(drag.speed, travel, e.timeStamp - drag.t); drag.t = e.timeStamp;
        if (!drag.armed) {
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.arm) break;   // still a click
          drag.armed = true; sh.acted();
          travel = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);   // the arming move carries the turn since the press
        }
        if (drag.lever) {
          const q = view.toWorld(e.clientX + 1, e.clientY), perPx = Math.hypot(q[0] - p[0], q[1] - p[1]);
          c.nudgeAim(leverTurn(aimTurn(cue, drag.at, p, fine), Math.hypot(p[0] - cue[0], p[1] - cue[1])/perPx, drag.speed));
        } else c.nudgeAim(aimRotate(cue, drag.at, p, travel, fine));
        drag.at = p; break;
      }
      case 'power': {
        if (m.mode !== (drag.armed ? 'pull' : 'aim')) { drag = null; sh.lock(null); sh.setMods(modsOf(e, sh.mac, sh.held())); break; }   // Escape cancelled the stroke
        if (!drag.line && !(sh.mac ? e.metaKey : e.ctrlKey)) { finish(true); sh.setMods(modsOf(e, sh.mac, sh.held())); break; }   // the stroke key let go (its keyup was missed): called off
        // Shift that lands before the pointer has really moved means Cmd+Shift, a spin drag, not a fine stroke: switch
        // without shooting (later, Shift makes the stroke fine and the power bar stays up)
        if (fine && !drag.armed && !drag.line) {
          if (c.beginAdjust()) { drag = { kind: 'spin', px: e.clientX, py: e.clientY, id: drag.id }; sh.lock('spin'); } else { drag = null; sh.lock(null); }
          sh.setMods(modsOf(e, sh.mac, sh.held())); break;
        }
        if (!drag.armed) {
          // The modifier accepts any direction. On the cue only the backward
          // component counts, so a sideways wobble cannot arm a small pull.
          const [dx, dy] = screenToWorldStep(e.clientX - drag.sx, drag.sy - e.clientY, view.rotated());
          const [ux, uy] = c.aimDir();
          const travel = drag.line ? -(dx*ux + dy*uy) : Math.hypot(dx, dy);
          if (travel < armPx(e.pointerType)) break;
          if (!c.beginPull()) { finish(true); break; }
          drag.armed = true; sh.lock('power'); sh.setMods(modsOf(e, sh.mac, sh.held()));
        }
        const p = world(e);
        const finePull = fine || document.getElementById('finepull')?.ariaPressed === 'true';
        if (drag.line) { c.setPull(c.pull() + pullDelta(c.aimDir(), drag.at, p, finePull)); drag.at = p; break; }
        const r = radialPull(drag.at, p); c.setPull(c.pull() + (r - drag.r)*(finePull ? FINE : 1)); drag.r = r; break;
      }
      case 'spin': {
        c.nudgeTip((e.clientX - drag.px)/SPIN_PX, (drag.py - e.clientY)/SPIN_PX);
        drag.px = e.clientX; drag.py = e.clientY; break;
      }
      case 'angle': c.setElevation(c.elevation() - (e.clientY - drag.py)/ELEV_PX*(fine ? FINE : 1)); drag.px = e.clientX; drag.py = e.clientY; break;
      case 'place': {
        const p = world(e);
        if (!drag.moving) {
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.arm) break;
          if (!c.beginPlace(...drag.at)) {
            sh.acted();
            drag = null;
            view.status('Drag the cue ball or tap a spot.');
            break;
          }
          drag.moving = true; sh.acted(); tableEl.style.cursor = 'grabbing';
        }
        c.dragCue(p[0], p[1]); break;
      }
    }
  });

  /** @param {boolean} cancelled */
  const finish = (cancelled, /** @type {PointerEvent | undefined} */ release = undefined) => {
    const d = drag; drag = null; if (!d) return;
    sh.lock(null);
    if (cancelled) {
      // Even a press cancelled before the drag threshold must not become a phone tap.
      sh.acted();
      if (tableEl.hasPointerCapture(d.id)) tableEl.releasePointerCapture(d.id);
    }
    if (d.kind === 'power') {
      // Touch has no modifier keyup to dismiss the power display.
      if (d.line) sh.setMods({ shift: false, stroke: false, angle: false, call: false });
      if (!d.armed || (!cancelled && c.endPull())) return;
      c.cancelPull();
      c.setPull(d.before);
      view.status('Stroke cancelled. Power restored to ' + Math.round(c.power().fraction * 1000) / 10 + '%.');
      return;
    }
    else if (d.kind === 'spin' || d.kind === 'angle') c.endAdjust(cancelled);
    else if (d.kind === 'place' && d.moving) {
      if (release) dropCue(c, view, world(release), false); else c.endPlace(true);
      if (tableEl.hasAttribute('data-placing')) setPlacement(tableEl, null);
      tableEl.style.cursor = '';
    }
    else if (d.kind === 'aim' && d.armed && cancelled) c.setAim(d.phi);
    if (cancelled) {
      const name = { aim: 'Aim', place: 'Placement', angle: 'Cue angle', spin: 'Spin', power: 'Stroke' }[d.kind];
      view.status(name + ' cancelled.');
    }
  };
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !drag) return;
    e.preventDefault(); e.stopImmediatePropagation();
    finish(true);
    sh.setMods(modsOf(e, sh.mac, sh.held()));
  }, true);
  const interrupt = () => {
    if (!drag) return;
    finish(true);
    sh.setMods({ shift: false, stroke: false, angle: false, call: false });
  };
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  // letting go of the stroke key mid-stroke calls it off and restores the power: the player has changed their mind (Kim, 19 Dec 2026)
  window.addEventListener('keyup', e => {
    if (drag?.kind !== 'power' || drag.line || e.key !== (sh.mac ? 'Meta' : 'Control')) return;
    finish(true);
    sh.setMods(modsOf(e, sh.mac, sh.held()));
  });
  // lifting either finger of a pair ends the fine aim, so the finger left behind cannot turn it at the coarse rate
  const drives = (/** @type {PointerEvent} */ e) => drag?.id === e.pointerId || (drag?.kind === 'aim' && drag.pair === e.pointerId);
  tableEl.addEventListener('pointerup', e => { if (drives(e)) finish(false, e); });
  tableEl.addEventListener('pointercancel', e => { if (drives(e)) finish(true); });
  // a pointer whose up never arrives (a system gesture) releases its capture: end the drag, or the table would ignore every press after it
  document.addEventListener('lostpointercapture', e => { if (drives(e)) finish(true); });
  tableEl.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
}
