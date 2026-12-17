// The game log: every shot played this visit, so a session can be passed on and reviewed (Kim, 17 Dec 2026). One
// entry per resolved shot: who shot, the stroke, the call, what the rules saw and said, the computer's plan when it
// was the computer's shot, and the shot link that replays it. No DOM: main.js feeds it and Settings copies `text()`.

/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').Call} Call */

/** Entries kept; the oldest go first. A shot is about 300 bytes of text. */
export const LOG_MAX = 500;

/**
 * What the controller hands over when a shot settles.
 * @typedef {{ seat: 0 | 1, record: ShotRecord, before: MatchState, after: MatchState, call: Call,
 *   stroke: { phi: number, a: number, b: number, elevationDeg: number, V: number }, cue: [number, number] }} Settled
 */
/** The computer's plan for a shot, as the log keeps it. @typedef {{ shot: string, p?: number, value: number }} PlanNote */
/**
 * One shot in the log.
 * @typedef {{ n: number, seat: 0 | 1, by: string, game: string, aimDeg: number, tip: [number, number], elevationDeg: number,
 *   speed: number, call: { ball: number | null, pocket: number | null, push: boolean }, brk: boolean, first: number | null,
 *   pots: number[], scratch: boolean, foul: string | null, msg: string, plan?: PlanNote, link: string | null, cue: [number, number] }} LogShot
 */

const r3 = (/** @type {number} */ x) => Math.round(x*1000)/1000;

/** @param {{ max?: number }} [opts] */
export function createGameLog(opts = {}) {
  const max = opts.max ?? LOG_MAX;
  /** @type {LogShot[]} */ const shots = [];
  /** links that arrived before their shot settled, by the cue ball's start @type {{ cue: [number, number], link: string }[]} */
  const early = [];
  let n = 0;
  const same = (/** @type {[number, number]} */ p, /** @type {[number, number]} */ q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;

  return {
    /**
     * Log a settled shot. @param {Settled} s @param {{ by: string, plan?: PlanNote | null }} who
     * @returns {LogShot}
     */
    add(s, who) {
      const i = early.findIndex(e => same(e.cue, s.cue)), link = i >= 0 ? early.splice(i, 1)[0].link : null;
      /** @type {LogShot} */ const e = {
        n: ++n, seat: s.seat, by: who.by, game: s.before.game,
        aimDeg: r3(((s.stroke.phi*180/Math.PI) % 360 + 360) % 360), tip: [r3(s.stroke.a), r3(s.stroke.b)],
        elevationDeg: r3(s.stroke.elevationDeg), speed: r3(s.stroke.V),
        call: { ball: s.call.ball, pocket: s.call.pocket, push: s.call.push },
        brk: s.record.brk, first: s.record.first, pots: s.record.pots.map(p => p.id), scratch: s.record.scratch,
        foul: s.after.foul, msg: s.after.msg, link, cue: [r3(s.cue[0]), r3(s.cue[1])],
      };
      if (who.plan) e.plan = who.plan;
      shots.push(e); if (shots.length > max) shots.shift();
      return e;
    },
    /**
     * The link that replays a shot, which may come before or after the shot settles; matched by the cue ball's start.
     * @param {[number, number]} cue @param {string} link
     */
    attachLink(cue, link) {
      const at = [...shots].reverse().find(e => e.link == null && Math.abs(e.cue[0] - r3(cue[0])) < 1e-9 && Math.abs(e.cue[1] - r3(cue[1])) < 1e-9);
      if (at) at.link = link; else { early.push({ cue, link }); if (early.length > 4) early.shift(); }
    },
    /** @returns {readonly LogShot[]} */
    shots: () => shots,
    /**
     * The log as text to paste: one header line, then JSON with one shot a line.
     * @param {{ at: string, players: string[] }} meta
     */
    text(meta) {
      const head = `Pool Hall game log · ${meta.at} · ${meta.players.join(' v ')} · ${shots.length} shot${shots.length === 1 ? '' : 's'}`
        + (n > shots.length ? ` (the first ${n - shots.length} dropped)` : '');
      const body = shots.map(e => '  ' + JSON.stringify({ ...e, cue: undefined })).join(',\n');
      return `${head}\n{"log":"pool-hall","v":1,"shots":[\n${body}\n]}\n`;
    },
  };
}
