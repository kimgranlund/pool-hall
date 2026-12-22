// Controller: the shot lifecycle without a DOM. Includes the regression test for the stale
// called ball: the old renderer computed the aimed-at ball only while drawing the aim guide,
// so with the guide off a stroke sent the rules whatever ball had been aimed at last.
import * as PP from '../src/physics/index.js';
import { createController } from '../src/app/controller.js';
import { check } from './helpers.js';

const play = c => { let n = 0; while (c.model().mode === 'run' && n++ < 20000) c.tick(1/60); };

{ // 14.1 calls a ball on every shot, the break included
  const c = createController({ game: 'straight', seed: 3 });
  const m0 = c.model(), apex = m0.balls.find(b => b.on && b.id && Math.abs(b.x - 3*m0.params.L/4) < 1e-6);
  c.aimAt(apex.x, apex.y);
  const first = c.model().aim.hit;                 // what a drawn guide would show
  // find another aim that hits a different ball
  let phi2 = null, want = null;
  for (let p = -0.06; p <= 0.06; p += 0.0005) { const h = PP.aimQuery(m0.params, m0.balls, p).hit; if (h != null && h !== first) { phi2 = p; want = h; break; } }
  c.setAim(phi2);
  c.beginPull(); c.setPull(0.3);
  const shot = c.endPull(), call = c.lastCall();
  check('stale call: the call names the ball on the aim line at the stroke, not the one aimed at before', () => [shot && first != null && want !== first && call.ball === want, `first aim hit ${first}, stroke aim hit ${want}, called ${call && call.ball}`]);
  play(c);
  check('controller: the shot settles and the rules take over', () => [c.model().mode === 'aim' && typeof c.model().match.msg === 'string', c.model().match.msg]);
}
{ // aiming away from every ball: the shot goes uncalled instead of carrying an old call
  const c = createController({ game: 'straight', seed: 4 });
  const m0 = c.model(), apex = m0.balls.find(b => b.on && b.id && Math.abs(b.x - 3*m0.params.L/4) < 1e-6);
  c.aimAt(apex.x, apex.y); const before = c.model().aim.hit;
  const cue = m0.balls[0];
  c.aimAt(cue.x - 0.3, cue.y); c.beginPull(); c.setPull(0.2); c.endPull();
  check('stale call: a kick away from the rack is uncalled', () => [before != null && c.lastCall().ball === null && c.lastCall().pocket === null, `aimed at ${before} first, then away: called ${c.lastCall().ball}`]);
}
{ // undo restores the table and the match exactly
  const c = createController({ game: 'nine', seed: 5 });
  const before = JSON.stringify({ b: c.model().balls, m: c.model().match });
  c.setAim(0); c.beginPull(); c.setPull(0.4); c.endPull(); play(c);
  const undone = c.undo(), after = c.model();
  check('undo restores balls and match state', () => [undone && after.match.msg === 'Shot undone.' && JSON.stringify({ b: after.balls, m: { ...after.match, msg: JSON.parse(before).m.msg } }) === before, after.match.msg]);
}
{ // cue speed: the readout uses the physics launch speed
  const c = createController({ game: 'eight', seed: 6 });
  const cue = c.model().balls[0];
  c.aimAt(cue.x + 0.5, cue.y); c.beginPull(); c.setPull(0.2);
  const p = c.power(); c.endPull();
  check('power readout predicts the centre-ball launch speed', () => [Math.abs(p.launch - c.model().lastStrike.launch) < 1e-9, `${p.launch.toFixed(3)} vs ${c.model().lastStrike.launch.toFixed(3)} m/s`]);
}
{ // ball in hand is confined to the kitchen on the break
  const c = createController({ game: 'eight', seed: 8 });
  const m = c.model(), cue = m.balls[0];
  c.beginPlace(cue.x, cue.y); c.dragCue(2.0, 0.5); c.endPlace();
  const x = c.model().balls[0].x;
  check('ball in hand behind the head string stays in the kitchen', () => [x <= m.params.L/4, `x=${x.toFixed(3)}`]);
}
{ // redo replays the recorded result; a new shot drops what was undone
  const c = createController({ game: 'nine', seed: 9 });
  c.setAim(0); c.setPower(0.9); const fired = c.fire(); play(c);
  const after = JSON.stringify({ b: c.model().balls, m: c.model().match });
  c.undo(); const redone = c.redo();
  check('redo restores the table after the undone shot', () => [fired && redone && JSON.stringify({ b: c.model().balls, m: c.model().match }) === after, 'state after redo differs']);
  c.undo(); c.setPower(0.5); c.fire(); play(c);
  check('a new shot clears redo', () => [!c.model().canRedo && !c.redo(), `canRedo ${c.model().canRedo}`]);
}
{ // restart is undoable, across a game change too
  const c = createController({ game: 'eight', seed: 10 });
  const before = JSON.stringify(c.model().balls);
  c.newGame('straight', 50);
  const undone = c.undo();
  const prior = c.model();
  const snapshot = c.snapshot(), msg = 'Player 1 pockets the 8.';
  c.restore({ ...snapshot, match: { ...snapshot.match, winner: 0, msg } });
  c.nextRack();
  const restored = c.undo() && c.model().match.msg === msg && c.model().match.winner === 0;
  check('undo after a restart brings back the previous game, table and ruling', () => [undone && prior.match.game === 'eight' && JSON.stringify(prior.balls) === before && restored, c.model().match.msg]);
}
{ // loaded power: fire() needs power, and the aim does not move while loading
  const c = createController({ game: 'eight', seed: 11 });
  c.setAim(0.1);
  check('fire with no power loaded does nothing', () => [!c.fire() && c.model().mode === 'aim', c.model().mode]);
  c.beginPull(); c.setPull(0.1);
  check('loading a stroke keeps the aim', () => [c.model().stroke.phi === 0.1, String(c.model().stroke.phi)]);
  c.cancelPull();
  check('cancel drops the loaded stroke', () => [c.model().mode === 'aim' && c.pull() === 0, `${c.model().mode} ${c.pull()}`]);
  c.setPower(2);
  check('power clamps to full', () => [c.power().fraction === 1, String(c.power().fraction)]);
}
{ // elevation and tip limits
  const c = createController({ game: 'eight', seed: 12 });
  c.setElevation(120); const hi = c.elevation(); c.setElevation(-5); const lo = c.elevation();
  c.nudgeTip(0.9, 0.9); const s = c.model().stroke;
  check('elevation stays within 0..80 degrees', () => [Math.abs(hi - 80) < 1e-9 && lo === 0, `${hi} ${lo}`]);
  check('tip nudges stop at the miscue limit', () => [Math.hypot(s.a, s.b) <= c.model().params.miscue + 1e-12, `${Math.hypot(s.a, s.b)}`]);
  c.aimAt(c.model().balls[0].x, c.model().balls[0].y); 
  check('a press on the cue ball itself does not swing the aim', () => [c.model().stroke.phi === 0, String(c.model().stroke.phi)]);
}
{ // spin is per shot: the tip returns to centre once the stroke is played, the cue angle stays
  const c = createController({ game: 'nine', seed: 13 });
  c.setTip(0.3, -0.3); c.setElevation(12); c.setAim(0); c.setPower(0.6);
  const fired = c.fire(), s = c.model().stroke;
  check('spin resets to a centre hit after each shot', () => [fired && s.a === 0 && s.b === 0 && Math.abs(c.elevation() - 12) < 1e-9, `a ${s.a}, b ${s.b}, elevation ${c.elevation()}`]);
  check('the shot itself used the spin that was set', () => [c.model().lastStrike && c.model().lastStrike.squirtDeg > 0, String(c.model().lastStrike?.squirtDeg)]);
}
{ // the cue rack: four cues per seat, the stroke picks one (break, jump, the game's playing cue), undo leaves them be
  const c = createController({ game: 'nine', seed: 14 });
  const m0 = c.model();
  check('cue rack: player 1 starts with the Predator break and jump cues and Meucci playing cues (Kim)', () => [m0.loadouts[0].break === 'brk-predator' && m0.loadouts[0].jump === 'jmp-predator' && m0.loadouts[0].game === 'pl-meucci-carbon' && m0.loadouts[0].straight === 'pl-meucci-maple', JSON.stringify(m0.loadouts[0])]);
  check('cue rack: the break is played with the break cue', () => [m0.cueSlot === 'break' && m0.cueBuild.id === 'brk-predator' && m0.params.tip === 'phenolic' && m0.params.eTip === 0.85, `${m0.cueSlot} ${m0.cueBuild.id} ${m0.params.eTip}`]);
  c.setTip(0.5, 0);
  check('cue rack: a phenolic tip grips to 0.45 R, so the tip stops there', () => [Math.abs(Math.hypot(c.model().stroke.a, c.model().stroke.b) - 0.45) < 1e-12, String(c.model().stroke.a)]);
  const shot = () => { c.setTip(0.4, 0); c.setAim(0); c.setPower(0.6); c.fire(); play(c); return /** @type {any} */ (c.model().lastStrike); };
  const pred = shot(); c.undo(); c.setCueSlot(0, 'break', 'brk-hickory'); const hick = shot();
  check('cue rack: the strike names the cue and slot it was played with', () => [pred.cue === 'Predator BK Rush' && pred.slot === 'break' && hick.cue === 'Hickory break', `${pred.cue} ${hick.cue}`]);
  check('cue rack: a denser shaft squirts more (hickory over the low-deflection break)', () => [hick.squirtDeg > pred.squirtDeg + 0.5, `${pred.squirtDeg.toFixed(2)} vs ${hick.squirtDeg.toFixed(2)} deg`]);
  check('cue rack: a 21 oz break sends the ball off faster than a 19 oz one at the same stroke', () => [hick.launch > pred.launch, `${pred.launch.toFixed(3)} vs ${hick.launch.toFixed(3)} m/s`]);
  c.undo();
  check('cue rack: undo leaves the rack as set', () => [c.model().loadouts[0].break === 'brk-hickory', c.model().loadouts[0].break]);
  check('cue rack: a cue cannot fill a slot it is not made for', () => { try { c.setCueSlot(0, 'break', 'jmp-predator'); return [false, 'accepted']; } catch { return [true, '']; } });
  check('cue rack: an unknown cue throws', () => { try { c.setCueSlot(0, 'game', 'nope'); return [false, 'accepted']; } catch { return [true, '']; } });
  // past the break: the shooter's own cues, and the jump cue for a jump-steep cue angle only
  c.setCueSlot(1, 'game', 'pl-hickory'); shot();
  const m1 = c.model(), seat = m1.match.turn, mine = m1.loadouts[seat];
  check('cue rack: after the break each shooter plays their own game cue', () => [!m1.match.brk && m1.cueSlot === 'game' && m1.cueBuild.id === mine.game, `turn ${seat}, ${m1.cueBuild.id}`]);
  c.setTip(0.5, 0); c.setElevation(30);
  check('cue rack: 30 degrees picks up the jump cue (light, phenolic, keeps more of the rebound)', () => [c.model().cueSlot === 'jump' && c.model().params.cueOz <= 10 && c.model().params.jumpKeep > PP.DEFAULT_PARAMS.jumpKeep, `${c.model().cueSlot} ${c.model().params.cueOz} oz`]);
  check('cue rack: picking up a phenolic jump cue pulls the tip inside its miscue limit', () => [Math.hypot(c.model().stroke.a, c.model().stroke.b) <= 0.45 + 1e-12, String(c.model().stroke.a)]);
  c.setElevation(25);
  check('cue rack: exactly 25 degrees picks up the jump cue', () => [c.model().cueSlot === 'jump', c.model().cueSlot]);
  c.setElevation(60);
  check('cue rack: exactly 60 degrees is a massé: the playing cue', () => [c.model().cueSlot === 'game', c.model().cueSlot]);
  c.setElevation(70);
  check('cue rack: a massé (70 degrees) is played with the playing cue', () => [c.model().cueSlot === 'game', c.model().cueSlot]);
  c.setElevation(10);
  check('cue rack: a little elevation keeps the playing cue', () => [c.model().cueSlot === 'game', c.model().cueSlot]);
  const c2 = createController({ game: 'straight', seed: 3 }); c2.setAim(0); c2.setPower(0.5); c2.fire(); play(c2);
  check('cue rack: 14.1 plays the 14.1 cue after the break', () => [c2.model().cueSlot === 'straight' && c2.model().cueBuild.id === c2.model().loadouts[c2.model().match.turn].straight, `${c2.model().cueSlot} ${c2.model().cueBuild.id}`]);
  for (const game of /** @type {const} */ (['onepocket', 'bank', 'eight', 'ten'])) {
    // break until the break is over, taking the first option of any choice, then the cue in hand must be the playing cue
    const g = createController({ game, seed: 4 });
    for (let i = 0; i < 12 && (g.model().match.brk || g.model().match.choice); i++) {
      const ch = g.model().match.choice; if (ch) { g.choose(ch.options[0].id); continue; }
      g.setAim(0); g.setPower(0.9); g.fire(); play(g);
    }
    check(`cue rack: ${game} plays the 8, 9 and 10-ball cue after the break`, () => [!g.model().match.brk && !g.model().match.choice && g.model().cueSlot === 'game', `brk ${g.model().match.brk} ${g.model().cueSlot}`]);
  }
  check('cue rack: setLoadouts checks both racks before changing either', () => { const before = c.model().loadouts; try { c.setLoadouts([{ break: 'brk-maple', jump: 'jmp-maple', game: 'pl-house', straight: 'pl-house' }, { break: 'nope', jump: 'jmp-maple', game: 'pl-house', straight: 'pl-house' }]); return [false, 'accepted']; } catch { return [c.model().loadouts[0] === before[0], c.model().loadouts[0].break]; } });
  check('cue rack: a bad rack given at start throws the rack error', () => { try { createController({ game: 'nine', loadouts: /** @type {any} */ ([{ break: 'x' }, {}]) }); return [false, 'accepted']; } catch (e) { return [/unknown cue/.test(String(e)), String(e)]; } });
  const rack = c.cueRack(), sheet = rack.sheet('pl-purpleheart');
  check('cue rack: every slot lists cues, and each sheet carries metrics, scores and a slot rating', () => [rack.slots.every(k => rack.options(k).length >= 2) && sheet.metrics.squirt > 0 && sheet.scores.accuracy >= 0 && sheet.rating.game != null && /inferred/.test(sheet.basis), sheet.basis]);
}
{ // the start of a turn points the cue at the one legal first ball: the break, after a shot, a new rack
  const c = createController({ game: 'nine', seed: 15 });
  /** angle between the aim and the line from the cue ball to ball `id` */
  const off = id => { const m = c.model(), cb = m.balls.find(b => b.id === 0), t = m.balls.find(b => b.id === id);
    if (!cb || !t) return NaN; const d = Math.atan2(t.y - cb.y, t.x - cb.x) - m.stroke.phi; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
  check('the break aims at the 1 ball', () => [off(1) < 1e-9, String(off(1))]);
  c.setAim(2); c.setPower(0.9); c.fire(); play(c);
  const st = c.model().match, legal = c.model().legal;
  check('after the shot the cue points at the lowest ball on the table', () => [st.winner != null || st.choice != null || (legal.length === 1 && off(legal[0]) < 1e-9), `${legal} ${off(legal[0])}`]);
  const e = createController({ game: 'eight', seed: 15 });
  check('8-ball with an open table leaves the aim alone', () => [e.model().stroke.phi === 0, String(e.model().stroke.phi)]);
}
{ // the guide's contact: the physics' first contact at the loaded power, else the last stroke's
  const c = createController({ game: 'nine', seed: 2 });
  const m0 = c.model(), hit = m0.balls.find(b => b.id === m0.aim.hit);
  c.setAim(m0.stroke.phi + 0.6*2*m0.params.R/Math.hypot(hit.x - m0.balls[0].x, hit.y - m0.balls[0].y));   // a cut on the same ball
  const g0 = c.model().contact;
  check('guide contact: predicted when a ball is on the aim line, at the default power', () => [!!g0 && !g0.loaded && g0.V > 0, JSON.stringify(g0)]);
  c.beginPull(); c.setPull(0.4);
  const g1 = c.model().contact;
  check('guide contact: follows the loaded power, and the direction changes with it', () => [!!g1 && g1.loaded && g1.V > g0.V && g1.objDir[0] !== g0.objDir[0], `${g0.V} -> ${g1.V}`]);
  c.cancelPull?.();
}

// aim preview drawing: a path is reduced to its corners before it becomes dashed segments
import { simplifyPath } from '../src/view/overlay.js';
{ const straight = Array.from({ length: 50 }, (_, i) => /** @type {[number, number]} */ ([i*4, 10]));
  const bent = [...straight, ...Array.from({ length: 30 }, (_, i) => /** @type {[number, number]} */ ([196, 10 + (i + 1)*4]))];
  check('preview: a straight run of samples is one segment', () => { const s = simplifyPath(straight, 1.2); return [s.length === 2 && s[1][0] === 196, JSON.stringify(s)]; });
  check('preview: a corner is kept, nothing else', () => { const s = simplifyPath(bent, 1.2); return [s.length === 3 && s[1][0] === 196 && s[1][1] === 10, JSON.stringify(s)]; });
  const arc = Array.from({ length: 200 }, (_, i) => /** @type {[number, number]} */ ([100*Math.cos(i/100), 100*Math.sin(i/100)]));
  check('preview: a curve stays within the tolerance of its samples', () => { const s = simplifyPath(arc, 1.2);
    const worst = Math.max(...arc.map(([x, y]) => Math.min(...s.slice(1).map(([bx, by], j) => { const [ax, ay] = s[j], L = Math.hypot(bx - ax, by - ay); return Math.abs((bx - ax)*(ay - y) - (ax - x)*(by - ay))/L; }))));
    return [s.length > 3 && s.length < 40 && worst <= 1.2 + 1e-9, `${s.length} points, worst ${worst.toFixed(3)} px`]; }); }

// rounded rack outline: each corner arc meets both edges where they end, bulges outward, and stays clear of the rack
{ const { roundCorners } = await import('../src/view/scene.js'), RU = await import('../src/rules/index.js'), LAY = await import('../src/rules/layout.js');
  const P = (await import('../src/physics/index.js')).DEFAULT_PARAMS, poly = RU.GAMES.straight.rackOutline?.(P) ?? [], r = 0.6*P.R;
  const rp = roundCorners(poly, r), at = (a, t) => [a.cx + a.r*Math.cos(t), a.cy + a.r*Math.sin(t)];
  const gx = poly.reduce((s, p) => s + p[0], 0)/3, gy = poly.reduce((s, p) => s + p[1], 0)/3;
  check('rack corners: each arc starts where one edge ends and ends where the next begins', () => {
    const gap = Math.max(...rp.arcs.map((a, i) => { const e0 = rp.edges[(i + 2) % 3], e1 = rp.edges[i], s = at(a, a.from), f = at(a, a.from + a.span);
      return Math.min(Math.hypot(s[0] - e0[2], s[1] - e0[3]) + Math.hypot(f[0] - e1[0], f[1] - e1[1]), Math.hypot(f[0] - e0[2], f[1] - e0[3]) + Math.hypot(s[0] - e1[0], s[1] - e1[1])); }));
    return [gap < 1e-9 && rp.arcs.every(a => Math.abs(a.span - 2*Math.PI/3) < 1e-9), `${gap.toExponential(1)} m`]; });
  check('rack corners: the arcs bulge outward, toward the old corners', () => [rp.arcs.every((a, i) => { const m = at(a, a.from + a.span/2), p = poly[i];
    return Math.hypot(m[0] - p[0], m[1] - p[1]) < Math.hypot(a.cx - p[0], a.cy - p[1]) && Math.hypot(m[0] - gx, m[1] - gy) > Math.hypot(a.cx - gx, a.cy - gy); }), '']);
  check('rack corners: the rounded outline keeps a ball radius clear of every rack slot', () => { const sl = LAY.slots(P, LAY.TRI15);
    const d = Math.min(...rp.arcs.flatMap(a => Array.from({ length: 21 }, (_, k) => at(a, a.from + a.span*k/20))).flatMap(q => sl.map(s => Math.hypot(q[0] - s.x, q[1] - s.y))));
    return [d >= P.R, `${(d/P.R).toFixed(3)} R`]; });
  check('rack corners: a radius too big for the edges throws', () => { try { roundCorners(poly, 10*P.R); return [false, 'no throw']; } catch { return [true, '']; } }); }

// cue weight: a heavier cue sends the ball off faster at the same stroke; spin per ball speed is unchanged; unknown weights throw
{ const launch = (/** @type {number} */ oz) => { const P = PP.withCueBuild(PP.DEFAULT_PARAMS, { shaft: 'standard', tip: 'hard', oz, jumpKeep: 0.6 }); return (1 + P.eTip)/(1 + P.m/P.cueM); };
  const l18 = launch(18), l21 = launch(21);
  check('cue weight: 21 oz sends a centre hit off faster than 18 oz (about 1% per ounce)', () => [l21 > l18 && l21/l18 - 1 > 0.02 && l21/l18 - 1 < 0.06, `${l18.toFixed(3)} → ${l21.toFixed(3)} × cue speed`]);
  const spinRatio = (/** @type {number} */ oz) => { const P = PP.withCueWeight(PP.DEFAULT_PARAMS, oz), b = PP.makeBall(0, 1, 0.6); PP.strike(P, b, { phi: 0, theta: 0, a: 0, b: 0.4, V: 2 }); return b.wy*P.R/b.vx; };
  check('cue weight: spin per ball speed does not depend on it', () => [Math.abs(spinRatio(18) - spinRatio(21)) < 1e-12, spinRatio(21).toFixed(4)]);
  check('cue weight: a weight outside the cue range throws', () => { try { launch(30); return [false, 'accepted 30 oz']; } catch { return [true, '']; } }); }

{ // potted-ball trays: one per player, in the order the balls dropped, and only while the ball is off the table
  const c = createController({ game: 'nine', seed: 5 });
  const s0 = c.snapshot(), m = c.model(), T = m.table, P = m.params;
  const pk = T.pockets[0], ux = pk.ax, uy = pk.ay;
  // player 2 to shoot, with the 1 a hand's width from a corner pocket on its axis and the cue ball straight behind it
  // (along the line from the table centre the 1 met the jaw first, and went in only while the rail was livelier)
  const at = (/** @type {number} */ k) => [pk.mx - ux*k, pk.my - uy*k];
  const balls = s0.balls.map(b => b.id === 0 ? { ...b, x: at(0.45)[0], y: at(0.45)[1] } : b.id === 1 ? { ...b, x: at(0.2)[0], y: at(0.2)[1] } : { ...b, on: false, pocket: 3 });
  // balls 2-9 start off the table, as if the player 1 had potted them earlier: only 4 and 7 are in a tray
  c.restore({ ...s0, balls, match: { ...s0.match, turn: 1, brk: false }, potted: [{ id: 7, seat: 0 }, { id: 4, seat: 0 }, { id: 1, seat: 0 }] });
  const t0 = c.model().trays;
  check('trays: a restored ball back on the table leaves its tray', () => [JSON.stringify(t0) === '[[7,4],[]]', JSON.stringify(t0)]);
  c.setAim(Math.atan2(uy, ux)); c.beginPull(); c.setPull(0.15); c.endPull(); play(c);
  const t1 = c.model().trays, one = c.model().balls.find(b => b.id === 1);
  check('trays: a ball potted by player 2 goes to player 2\'s tray, after the ones already there', () => [!one.on && JSON.stringify(t1) === '[[7,4],[1]]', JSON.stringify(t1)]);
  c.undo();
  check('trays: undo takes the ball back out of the tray', () => [JSON.stringify(c.model().trays) === '[[7,4],[]]', JSON.stringify(c.model().trays)]);
  c.redo();
  check('trays: redo puts it back', () => [JSON.stringify(c.model().trays) === '[[7,4],[1]]', JSON.stringify(c.model().trays)]);
  c.newGame('nine');
  check('trays: a new game empties both trays', () => [JSON.stringify(c.model().trays) === '[[],[]]', JSON.stringify(c.model().trays)]);
}

{ // keyboard calls (issue #8): B and O cycle the called ball by number and the called pocket around the table
  const c = createController({ game: 'straight', seed: 2 });
  const ids = c.model().balls.filter(b => b.id && b.on).map(b => b.id).sort((a, b) => a - b);
  c.cycleCall('ball', 1); const first = c.model().picks.ball; c.cycleCall('ball', 1); const second = c.model().picks.ball; c.cycleCall('ball', -1); c.cycleCall('ball', -1); const back = c.model().picks.ball; c.cycleCall('ball', -1);
  check('keyboard call: the next ball is the lowest number first, then the next number; back past the first returns to "from your aim", then wraps', () => [first === ids[0] && second === ids[1] && back === null && c.model().picks.ball === ids.at(-1), `${first} ${second} ${back} ${c.model().picks.ball}`]);
  const seen = []; for (let k = 0; k < 6; k++) { c.cycleCall('pocket', 1); seen.push(c.model().picks.pocket); }
  c.cycleCall('pocket', 1);
  check('keyboard call: after the sixth pocket the call returns to "from your aim"', () => [c.model().picks.pocket === null, `${c.model().picks.pocket}`]);
  const T = c.model().table, ang = seen.map(i => Math.atan2(T.pockets[i].y - c.model().params.W/2, T.pockets[i].x - c.model().params.L/2));
  check('keyboard call: the pockets come round the table in order, each once', () => [new Set(seen).size === 6 && ang.every((a, i) => i === 0 || a > ang[i - 1]), seen.join(' ')]);
  const n = createController({ game: 'nine', seed: 2 });
  check('keyboard call: a game that calls nothing says so', () => [n.cycleCall('ball', 1) === 'no-call' && n.cycleCall('pocket', 1) === 'no-call', '']);
  const w = createController({ game: 'straight', seed: 2 }), ws = w.snapshot();
  w.restore({ ...ws, match: { ...ws.match, choice: /** @type {any} */ ({ kind: 'test' }) } });
  check('keyboard call: nothing is called while an option is pending', () => [w.cycleCall('ball', 1) === 'busy' && w.model().picks.ball == null, '']);
}
{ // keyboard placement (issue #8): with ball in hand the cue ball moves by the step, never onto another ball
  const c = createController({ game: 'nine', seed: 2 }), s = c.snapshot();
  c.restore({ ...s, match: { ...s.match, inHand: 'none', brk: false } });
  check('keyboard place: without ball in hand nothing moves', () => [c.nudgeCue(0.01, 0) === 'no-hand', '']);
  c.restore({ ...s, match: { ...s.match, inHand: 'anywhere', brk: false } });
  const c0 = c.model().balls[0], x0 = c0.x, y0 = c0.y, phi0 = c.model().stroke.phi;
  const moved = c.nudgeCue(0.01, -0.001), c1 = c.model().balls[0];
  check('keyboard place: ball in hand moves the cue ball by the step and keeps the aim', () => [moved === 'moved' && Math.abs(c1.x - x0 - 0.01) < 1e-12 && Math.abs(c1.y - y0 + 0.001) < 1e-12 && c.model().stroke.phi === phi0, `${c1.x - x0} ${c1.y - y0}`]);
  const R = c.model().params.R, o = c.model().balls.find(b => b.id === 1);
  c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, x: o.x - 2.03*R, y: o.y } : b), match: { ...s.match, inHand: 'anywhere', brk: false } });
  const blocked = c.nudgeCue(0.01, 0), c2 = c.model().balls[0];
  check('keyboard place: a step onto another ball is refused', () => [blocked === 'blocked' && Math.hypot(c2.x - o.x, c2.y - o.y) >= 2.02*R, `${blocked}`]);
  c.restore({ ...s, match: { ...s.match, inHand: 'anywhere', brk: false, choice: /** @type {any} */ ({ kind: 'test' }) } });
  check('keyboard place: the cue ball stays put while an option is pending', () => [c.nudgeCue(0.01, 0) === 'busy', '']);
}
