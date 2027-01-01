// Shared contracts. Every module boundary passes one of these types, and `npm run check`
// (tsc --checkJs, strict) fails when code drifts from them. Plain data only: no closures, no
// DOM handles, nothing a structuredClone or a postMessage would lose. That keeps undo exact
// and lets the simulation move behind a worker later without changing these shapes.

// ---------------------------------------------------------------- random

/** Seeded random source returning [0, 1). Racks and ball orientations take one, so runs repeat. */
export type Rng = () => number;

// ---------------------------------------------------------------- physics

/** Ball-cloth trio that a cloth preset swaps. */
export interface Cloth {
  readonly name: string;
  readonly muS: number;
  readonly muR: number;
  readonly spinDecel: number;
}
export type ClothKey = 't860' | 't760' | 'worn';

/** Cue shaft preset: its endmass sets squirt (0 = none). */
export interface Cue {
  readonly name: string;
  /** effective shaft end mass, kg; 0 turns squirt off */
  readonly endMass: number;
  /** where the endmass comes from: `known: <source>` or `inferred: <how>` */
  readonly basis: string;
}
/** Shaft keys. Append only: a shot link stores a shaft by its index in CUES. */
export type CueKey = 'xld' | 'ld' | 'standard' | 'none' | 'kielwood' | 'ash' | 'birch' | 'hickory' | 'locust' | 'purpleheart' | 'carbon';

/** Cue tip preset: restitution (speed passed on) and miscue limit (largest offset / R a chalked tip grips). */
export interface Tip { readonly name: string; readonly eTip: number; readonly miscue: number; }
export type TipKey = 'supersoft' | 'soft' | 'medium' | 'hard' | 'phenolic';

/** The four cues a player carries; the game picks one per stroke (break, jump, then by game). */
export type CueSlot = 'break' | 'jump' | 'game' | 'straight';
/** One whole cue: shaft, tip, weight, and the share of the slate's rebound a ball it drives into the bed keeps. */
export interface CueBuild {
  readonly id: string;
  readonly name: string;
  /** which slots it may fill */
  readonly slots: readonly CueSlot[];
  readonly shaft: CueKey;
  readonly tip: TipKey;
  /** weight, ounces */
  readonly oz: number;
  /** Params.jumpKeep while this cue is on the ball */
  readonly jumpKeep: number;
  /** short description shown in the cue rack */
  readonly blurb: string;
  /** experience points that unlock it; 0: in the rack from the start (src/app/cues.js, issue #37) */
  readonly unlockXp: number;
}
/** A player's four cues, by cue build id. */
export type CueLoadout = Readonly<Record<CueSlot, string>>;

/** A table's nominal length. A 7 ft table is a bar table; an 8 ft one is the usual home table. */
export type TableSize = '7ft' | '8ft' | '9ft';
/** A table size preset: the bed between the cushion noses, m. */
export interface Bed {
  readonly name: string;
  readonly L: number; readonly W: number;
  /** where the measure comes from: `known: <source>` or `inferred: <how>` */
  readonly basis: string;
}

/** Physical constants, SI units. Immutable: a cloth, table size or cue change builds a new value with `withCloth`, `withTableSize` or `withCueBuild`. */
export interface Params {
  readonly R: number; readonly m: number; readonly g: number;
  /** moment of inertia of a solid ball, 2/5 m R^2 */
  readonly I: number;
  readonly muS: number; readonly muR: number; readonly spinDecel: number;
  readonly eBall: number;
  readonly muBall: readonly [number, number, number];
  readonly eSlate: number; readonly jumpKeep: number; readonly vzSettle: number; readonly eCushM: number; readonly eCushSlow: number; readonly eCushV0: number; readonly eCushV1: number; readonly eCushOblique: number; readonly cushRunLoss: number; readonly cushObliqueDeg: number; readonly cushRoll: number; readonly muCushM: number; readonly muCushSlip: number; readonly muCushSlip0: number; readonly muCushMax: number; readonly muSlateM: number; readonly cushH: number;
  readonly cueM: number; readonly eTip: number; readonly endMass: number; readonly miscue: number;
  /** the bed between the cushion noses, m: `TABLE_SIZES[size]`, set by `withTableSize` */
  readonly L: number; readonly W: number;
  readonly size: TableSize;
  readonly cloth: ClothKey;
  readonly cue: CueKey;
  readonly tip: TipKey;
  /** cue weight in ounces; cueM is the same weight in kg */
  readonly cueOz: number;
}

export type PocketKey = 'regulation' | 'matchroom' | 'tv' | 'protight';
/** Pocket mouths in inches, jaw point to jaw point. */
export interface PocketCut { readonly name: string; readonly corner: number; readonly side: number; }

/** Row-major 3x3 rotation matrix, body frame to world frame. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

/** One ball. Physics state only: no render flags. */
export interface BallState {
  id: number;
  x: number; y: number;
  vx: number; vy: number;
  wx: number; wy: number; wz: number;
  /** height of the ball's bottom above the cloth (m) and its vertical speed (m/s, up +): 0 and 0 on the cloth.
   *  A ball leaves the cloth only from a slate bounce: a cue aimed down into it, or a landing. */
  z: number; vz: number;
  Q: Mat3;
  /** false once pocketed */
  on: boolean;
  /** index into Table.pockets where it dropped, null while on the table */
  pocket: number | null;
}

export interface Segment {
  ax: number; ay: number; bx: number; by: number;
  nx: number; ny: number; tx: number; ty: number; len: number;
  kind?: 'corner' | 'side';
}
export interface JawPoint { x: number; y: number; r: number; }
export interface Pocket {
  i: number; name: string; kind: 'corner' | 'side';
  /** drawn hole: centre and radius; its nearest edge is the slate lip (centre shelf + r behind the mouth chord, on the axis). The
   * drop rule also reads the centre, to credit a pot to the nearest pocket. */
  x: number; y: number; r: number;
  /** mouth centre, axis into the pocket, slate-lip shelf depth, mouth half-width */
  mx: number; my: number; ax: number; ay: number; shelf: number; half: number;
}
export interface JawArc { tip: [number, number]; pts: [number, number][]; }
export interface Table {
  /** collision segments (6 noses, then facings), trimmed to the rounded jaw tips */
  segs: Segment[];
  /** untrimmed segments, for drawing */
  outline: Segment[];
  arcs: JawArc[];
  points: JawPoint[];
  pockets: Pocket[];
  cfg: PocketCut;
}

/** What the physics logs during a shot. The rules read nothing else. */
export type PhysicsEvent =
  | { type: 'ball'; t: number; ids: [number, number] }
  | { type: 'cushion'; t: number; ids: [number] }
  | { type: 'jaw'; t: number; ids: [number] }
  | { type: 'pocket'; t: number; ids: [number]; pocket: number }
  /** a ball in the air went over a cushion with its bottom above the nose: it has left the table (WPA: jumped) */
  | { type: 'off'; t: number; ids: [number] };

export interface WorldStats { clusterSolves: number; cushionClamps: number; }

export interface World {
  readonly params: Params;
  table: Table;
  balls: BallState[];
  events: PhysicsEvent[];
  time: number;
  stepCount: number;
  stats: WorldStats;
}

/** A cue stroke: aim and elevation in radians, tip offsets as fractions of R, cue speed m/s. */
export interface ShotInput { phi: number; theta: number; a: number; b: number; V: number; }
export interface StrikeResult { miscue: boolean; J: number; squirtDeg: number; contact: [number, number, number]; }

/** First contact along the aim line, from the resting balls. */
export interface AimResult {
  /** id of the first ball on the line, or null when the line reaches a cushion first */
  hit: number | null;
  /** cue-ball centre at contact (the ghost ball) */
  ghost: { x: number; y: number };
  /** line of centres at contact, ghost to object ball; null when no ball is hit */
  objDir: [number, number] | null;
}

/** The first contact of a stroke as the physics plays it (throw, squirt and swerve included). */
export interface ContactPrediction {
  /** cue-ball centre at contact */
  at: { x: number; y: number };
  /** unit direction the object ball leaves in */
  objDir: [number, number];
  /** object-ball speed just after contact, m/s */
  speed: number;
}

// ---------------------------------------------------------------- rules

/** The six games, and `drill`: one player practising a set shot (which one is `MatchState.drill.key`). */
export type GameKey = 'eight' | 'nine' | 'ten' | 'straight' | 'onepocket' | 'bank' | 'drill';
/**
 * Practice drills (rules/drills.js): a stop shot, a cut into a corner, and a line of balls to run; the table of the day
 * (`daily`), one layout from its date to clear in as few visits as possible; and the first-run lessons (`LessonKey`),
 * each one fixed layout with a pass test, played as a drill of one attempt.
 */
export type DrillKey = 'stop' | 'cut' | 'lineup' | 'daily' | LessonKey;
/**
 * The first-run lessons, in the order the onboarding plays them (rules/drills.js `LESSONS`). Aim and cue angle pass on
 * the aim or the cue angle (into the jump zone) before any stroke, which the controller judges; a stroke in aim is judged
 * as a pot and never passes cue angle.
 */
export type LessonKey = 'lesson-aim' | 'lesson-shoot' | 'lesson-power' | 'lesson-draw' | 'lesson-angle' | 'lesson-call';
export type InHand = 'none' | 'kitchen' | 'kitchen-rerack' | 'anywhere';
export type CallType = 'none' | 'pocket' | 'ball';
export type Group = 'solids' | 'stripes';
export type Seat = 0 | 1;

/** What the shooter called, fixed at the moment of the stroke. */
export interface Call {
  /** null with a pocket set: a kick's ball is taken at contact (ShotRecord.calledAtContact) */
  ball: number | null;
  pocket: number | null;
  push: boolean;
  /** lowest object ball and legal first targets, as they were before the shot */
  lowestBefore: number;
  legalBefore: number[];
}

export interface Pot { id: number; pocket: number; }
export interface BallHistory { cushions: number; kissed: boolean; }
/** One shot, folded from the physics event log. Plain arrays, so it clones and serializes. */
export interface ShotRecord {
  brk: boolean;
  first: number | null;
  pots: Pot[];
  /** the cue ball was pocketed or left the table */
  scratch: boolean;
  /** object balls that left the table (they are spotted before the game rules see the board) */
  jumped: number[];
  railAfter: boolean;
  /** object balls that touched a cushion or jaw */
  railBalls: number[];
  /** per object ball after first contact */
  hist: Record<number, BallHistory>;
  /** the Call's ball; on a kick (cue ball to a rail before any ball) with a pocket but no ball called, the first ball hit */
  calledBall: number | null;
  /** calledBall was taken from the first ball hit on a kick, not called at the stroke */
  calledAtContact: boolean;
  /** a kick: the cue ball met a cushion or jaw before any ball, and then hit one */
  kick: boolean;
  calledPocket: number | null;
  push: boolean;
  lowestBefore: number;
  legalBefore: number[];
}

export interface Player {
  name: string;
  score: number;
  /** consecutive fouls */
  fouls: number;
  group: Group | null;
  /** one-pocket target pocket index */
  pocket: number | null;
  racks: number;
  /** this match's numbers, kept across racks and reset by a new match */
  stats: PlayerStats;
}

/** What a player did over a match, counted by the match reducer from each referee'd shot. */
export interface PlayerStats {
  /** strokes played, push outs and breaks included */
  shots: number;
  /** object balls pocketed on shots that were not fouls */
  pots: number;
  /** shots that pocketed at least one object ball without a foul */
  made: number;
  fouls: number;
  /** most object balls pocketed in one visit to the table */
  bestRun: number;
  /** racks won from this player's own break without the opponent shooting */
  breakAndRuns: number;
}

/**
 * Advanced shots that earn experience points, each on a legal shot that is not a break or a push out
 * (`featsOf` in src/app/progress.js holds the exact conditions): english on a shot that pockets, a kick that hits a
 * ball, a bank, a combination, a jump over a ball in the cue ball's way, a massé that curves to a ball off the aim line.
 */
export type Feat = 'english' | 'kick' | 'bank' | 'combo' | 'jump' | 'masse';
/** What a device's players have done, summed over every session. Experience points are computed from it, never stored. */
export interface XpCounts {
  /** seconds at the table (gaps between a player's strokes, each capped) */
  seconds: number;
  /** racks (games) won by a player, not the computer; drills excluded */
  racks: number;
  /** matches won (a race of more than one rack, won) */
  matches: number;
  breakAndRuns: number;
  feats: Record<Feat, number>;
}
/** The saved profile, one per device (localStorage). Bump `v` when its shape changes. */
export interface Profile {
  v: 1;
  counts: XpCounts;
  /** each seat's cue rack as last set, or null for the defaults */
  loadouts: [CueLoadout, CueLoadout] | null;
}
/** Experience points for the view: the total, the next cue to unlock, this rack's points and the last unlock notice. */
export interface XpSummary {
  xp: number;
  /** the next cue still locked and the points it needs, or null when every cue is unlocked */
  next: { id: string; name: string; at: number } | null;
  /** points earned since this rack, match or drill set started */
  rack: number;
  /** the cues named by the latest unlock notice (kept until the next one) */
  unlocked: string[];
  /** counts up with each unlock notice, so a view can say so once */
  seq: number;
  /** false when the device refused storage: the points last only for this visit */
  saved: boolean;
}

/** A drill in progress: one player, a set of attempts, a score. */
export interface DrillState {
  key: DrillKey;
  /** the drill's name, for the score line */
  name: string;
  /** attempts finished (a shot in stop and cut, a run in line-up, a visit in the table of the day) and how many make the
   *  set: 0 for the table of the day, which takes as many as it takes */
  tries: number;
  of: number;
  /** successful attempts (stop, cut), balls pocketed over all runs (line-up), or balls down (the table of the day) */
  score: number;
  /** successes in a row (stop, cut), or balls in the run so far (line-up, the table of the day) */
  streak: number;
  /** longest streak or run in the set */
  best: number;
  /** where the cue ball must stop (stop shot, the power and draw lessons): a circle in table metres, or null */
  target: { x: number; y: number; r: number } | null;
  /** the pocket the object ball must go in (stop, cut), or null for any */
  pocket: number | null;
  /** the attempt's starting layout as [id, x, y], kept so the same shot can be set up again */
  layout: [number, number, number][];
  /** which table of the day, YYYY-MM-DD; set for `daily` only */
  day?: string;
}

/** A pending choice. Options are data; `applyChoice` resolves the picked id. */
export type ChoiceId = 'take' | 'give' | 'accept' | 'rerack' | `pocket:${number}` | 'next' | 'again';
export interface ChoiceOption { id: ChoiceId; label: string; }
export interface Choice { prompt: string; options: ChoiceOption[]; }

/**
 * Why a shot was a foul: the closed set every game reports from. The player-facing text is
 * `FOUL_TEXT` in rules/outcome.js, a Record over this union, so a kind without text fails `npm run check`.
 */
export type FoulKind = 'scratch' | 'break-scratch' | 'no-hit' | 'wrong-first' | 'no-rail' | 'illegal-break' | 'jumped';

export interface MatchState {
  game: GameKey;
  turn: Seat;
  brk: boolean;
  inHand: InHand;
  winner: Seat | null;
  /** the foul the last resolved shot committed, or null; `msg` is its rendering, this is the record */
  foul: FoulKind | null;
  /** Object balls actually spotted after this shot: those that left the table, and in the table of the day those a foul potted. */
  returned?: number[];
  msg: string;
  choice: Choice | null;
  pushAvail: boolean;
  goal: number;
  /** who broke this rack */
  breaker: Seat;
  /** racks (games, in a points game) a player must win to take the match; 0 is open play, with no match end */
  race: number;
  /** object balls the shooter has pocketed in this visit to the table */
  run: number;
  /** true while the breaker has not yet given up the table this rack: a win now is a break and run */
  clean: boolean;
  /** the drill being practised when `game` is 'drill', else null */
  drill: DrillState | null;
  players: [Player, Player];
}

/** A reducer result: the next state and the resting balls the table should hold. */
export interface RuleOutcome { state: MatchState; balls: BallState[]; }

/** Read-only view of the table that rules and the HUD need. */
export interface TableInfo { pockets: readonly Pick<Pocket, 'i' | 'name'>[]; }

/** The resting balls a rule may rewrite: spot, rerack, move the cue ball. */
export interface Board { balls: BallState[]; }

export interface GameDef {
  name: string;
  short: string;
  target(st: MatchState): string;
  /** replace board.balls with a fresh rack (keeps the cue ball); a drill reads `st` for its layout */
  rack(board: Board, ctx: RuleCtx, st: MatchState): void;
  /** the rack places the cue ball itself (a drill); otherwise it goes on the head spot */
  placesCue?: boolean;
  /** a kick with only a pocket picked does not score: the ball must be called at the stroke too (bank pool) */
  kickNeedsBall?: boolean;
  /** what the shooter must call; `push` when a push out is armed */
  call(st: MatchState, push: boolean): CallType;
  legalFirst(st: MatchState, balls: readonly BallState[]): number[];
  /** mutates its own copies of st and board; the public reducer clones first */
  resolve(st: MatchState, board: Board, shot: ShotRecord, ctx: RuleCtx): void;
  /** score line text for one player, or '' for none (the HUD drops empty parts) */
  scoreLine(p: Player, st: MatchState, table: TableInfo): string;
  /** the big number in a player's score line: racks won, or points in a points game */
  points(p: Player): number;
  /** game-specific aiming hint, or '' */
  hint(st: MatchState, legal: number[]): string;
  /** whether the score line adds rack counts after the score line (false where points() already counts racks) */
  showRacks: boolean;
  /** the rack outline drawn on the cloth (14.1 marks where the balls are reracked), as a closed polygon in table metres, or null */
  rackOutline: ((P: Params) => [number, number][]) | null;
}

/** What a game's resolve may use besides state and balls. */
export interface RuleCtx { params: Params; rng: Rng; }

/** Where the cue ball may be placed with ball in hand: x range in metres. */
export interface PlacementZone { maxX: number; }

// ---------------------------------------------------------------- simulation seam

/** What one `advance` produced. */
export interface SimFrame {
  /** live ball states; read-only for callers */
  balls: readonly BallState[];
  /** false once every ball has stopped */
  moving: boolean;
  /** simulated seconds this call covered (drives motion blur) */
  simDt: number;
  /** cue-ball positions sampled every 12 ms of play while it moves */
  cuePath: { x: number; y: number }[];
  /** the sound events whose time this call's play passed (app/sound.js), the stroke's on the first call */
  sounds: SoundEvent[];
}

/**
 * The only way the controller runs a shot: in-thread (`app/sim-port.js`, stepped on the frame clock)
 * or the worker port (`app/worker-sim.js`, simulated ahead and played back), with the same calls.
 */
export interface SimPort {
  /** take the resting table before a stroke */
  load(params: Params, table: Table, balls: readonly BallState[]): void;
  /** strike the cue ball; `launch` is its speed just after the strike, m/s */
  strike(input: ShotInput): StrikeResult & { launch: number };
  /** advance by wall-clock seconds times the time scale */
  advance(dt: number, scale: number): SimFrame;
  /** everything the physics logged since `strike` */
  events(): readonly PhysicsEvent[];
}

/** How a whole shot ends: the exact world at rest, for the rules and the next turn. */
export interface ShotEnd {
  /** substeps run; play lasted steps * H seconds */
  steps: number;
  balls: BallState[];
  events: PhysicsEvent[];
}
/**
 * Part of a shot simulated ahead (option C): `count` samples of every ball, 2 ms of play apart
 * (`physics/shot.js` STRIDE numbers per ball, in the order the balls were sent), starting at
 * sample `start`. The last chunk of a shot carries `end`.
 */
export interface ShotChunk {
  start: number;
  count: number;
  data: Float32Array;
  /**
   * The events logged after the previous chunk's last sample, up to and including this chunk's
   * last sample (the last chunk: up to the end). Joined in order they are `end.events`, so the
   * page can play a sound for a contact while the rest of the shot is still being simulated.
   */
  events: PhysicsEvent[];
  end: ShotEnd | null;
}
/** What a sound event is the sound of: one per physics event type, plus the stroke and a landing from the air. */
export type SoundKind = 'ball' | 'cushion' | 'jaw' | 'pocket' | 'off' | 'strike' | 'miscue' | 'land';
/**
 * One sound to play (app/ to audio/): a contact, the stroke or a landing, worked out from the
 * physics event log and the 2 ms samples. The word is sound event: cue means the stick (vocabulary.json).
 */
export interface SoundEvent {
  kind: SoundKind;
  /** seconds of play after the strike */
  t: number;
  /** how hard, m/s: the normal closing speed of a contact, the cue speed of a stroke, the downward speed of a landing */
  speed: number;
  /** where along the table's length it happened, 0 (head rail) to 1 (foot rail) */
  x: number;
  /** where across the table's width, 0 to 1 as world y runs: 0 is the bottom rail on a flat table, the right one on a turned table */
  y: number;
  /** the balls involved */
  ids: number[];
  /** pocket drops only: how many balls already lie in that pocket */
  depth?: number;
}
/** A ball moving on the cloth, for the rolling sound: where it is (x and y as in SoundEvent) and its speed, m/s. */
export interface RollingBall { x: number; y: number; speed: number; }
/** The sound for one frame: the sound events whose time the playhead passed, and the balls that roll. */
export interface SoundFrame {
  events: SoundEvent[];
  /** the balls moving on the cloth; empty when nothing rolls */
  rolling: RollingBall[];
  /** some ball is sliding (not yet rolling), which brightens the rolling noise */
  sliding: boolean;
  /** play seconds per wall second: 1 live, the replay rate in a replay; audio stretches the gaps by it */
  timeScale: number;
  /**
   * seconds of play since the strike at the end of this frame: an event at t sounds (playhead - t)/timeScale before
   * now. A ball off the table is reported with the fall already added to its t, so it sounds after now.
   */
  playhead: number;
}

/** Main thread to the simulation worker: run this struck table to rest. */
export interface ShotRequest { job: number; params: Params; table: Table; balls: BallState[]; }
/** Simulation worker to main thread. */
export type ShotReply = { job: number; chunk: ShotChunk } | { job: number; error: string };

/**
 * What a drag on the table does right now, from the held modifiers (input decides, view shows it):
 * aim (no modifier), spin (Cmd+Shift, Ctrl+Shift elsewhere), angle (V held: cue elevation), power
 * (Cmd on a Mac, Ctrl elsewhere: load a stroke), call (C held: click a ball to call it). `fine` is
 * Shift with aim or angle (and Shift pressed during a stroke drag): one tenth of the pointer's movement.
 */
/** The aim preview: the cue ball's and the first object ball's paths for the stroke as set now, sampled every
 *  10 ms of simulated time, in table metres (app/preview.js). */
export type PreviewPaths = { cue: [number, number][]; obj: [number, number][] | null; objId: number | null; V: number };

export type ShotTool = 'aim' | 'spin' | 'angle' | 'power' | 'call';
export interface ToolState { tool: ShotTool; fine: boolean; }

// ---------------------------------------------------------------- photo advisor

/** One ball as read from a photo. x and y are metres along and across that table's own bed, from the noses as in
 *  BallState, but a photo cannot say which end is the head: x may run from either. `sure` is the reader's confidence in the
 *  number and the place, 0 to 1. Two balls may carry the same id: a reader can mistake one for the other. */
export interface PhotoBall { id: number; x: number; y: number; sure: number; }
/** What reading a photo of a table gives, before a person has looked at it (app/photolayout.js). A reader that cannot
 *  place the table well (its sights fit badly) refuses the photo: no ball's `sure` can say that all of them are off. */
export interface PhotoLayout { size: TableSize; balls: PhotoBall[]; }
/** What a reader marked in a photo, all in the photo's own pixels from its top left corner: the pockets' openings, the
 *  sights (the marks on the rails), points on the cushions' noses, and each ball's middle and width (0 when not given).
 *  Which sight or rail each mark is, the reader does not say: app/photosolve.js works it out. */
export interface PhotoMarks {
  w: number; h: number;
  pockets: { kind: 'corner' | 'side'; x: number; y: number }[];
  sights: { x: number; y: number }[];
  nose: { x: number; y: number }[];
  balls: { id: number; x: number; y: number; d: number; sure: number }[];
}
/** A layout a person has checked and confirmed: each id once, no two balls overlapping, every ball resting on the
 *  slate with regulation pockets. Which end is the head is still open, so ask before anything uses the head string.
 *  Advice takes this and never a PhotoLayout. Without id 0 the cue ball is in hand. */
export interface CheckedLayout { checked: true; size: TableSize; balls: { id: number; x: number; y: number }[]; }

/** How well a player strikes, for the simulated error of every stroke (app/ai/playahead.js `ERRORS`). */
export type SkillKey = 'beginner' | 'club' | 'strong' | 'pro';
/** What a photo cannot show, asked of the person. Everything is about the player to shoot (seat 0 of the simulation). */
export interface PlaySituation {
  game: 'eight' | 'nine';
  /** the shooter's group in 8-ball; null: open table, and always null in 9-ball */
  group: Group | null;
  /** ball in hand anywhere; needed when the layout has no cue ball. Behind the head string is not offered: a photo
   *  cannot say which end is the head */
  inHand: boolean;
  /** consecutive fouls, shooter then opponent; the third loses in 9-ball */
  fouls: [number, number];
  skill: SkillKey;
  /** null: the same as the shooter's */
  opponent: SkillKey | null;
}
/** A stroke to try: where the cue ball is put first (ball in hand) or null, the stroke, and what it is played for (`pocket` null: a safety). */
export interface PlayStroke extends ShotInput { place: [number, number] | null; ball: number | null; pocket: number | null; }
/** One stroke of a simulated play-out, as the rules settled it. */
export interface TrialShot {
  seat: Seat;
  ball: number | null; pocket: number | null;
  /** the shooter stays at the table, or has won */
  kept: boolean;
  foul: FoulKind | null;
  /** a hook: the next player sees no part of a ball they may hit first (false after a foul, a kept turn or the end) */
  hidden: boolean;
  /** the next player has a pot worth trying, or ball in hand (false after a kept turn or the end) */
  open: boolean;
}
/** One simulated play-out: this visit, the opponent's, and the shooter's next one, or less when the rack ends. `seed` replays it exactly. */
export interface PlayTrial { seed: number; winner: Seat | null; shots: TrialShot[]; }
/** What is counted over a batch of play-outs; each is defined once, in `EVENTS` (app/ai/rates.js). */
export type TrialEvent = 'win' | 'loss' | 'out' | 'kept' | 'two' | 'three' | 'scratch' | 'hidden' | 'closed' | 'replyFoul' | 'replyKept' | `ends:${number}`;
/** A rate as counted: `hits` of `of` rows of batch `batch` had `event`. Never a bare number, so it can always be counted again. */
export interface Rate { batch: string; event: TrialEvent; hits: number; of: number; }
/** Play-outs of one stroke, with what replays them. visits 1: only that stroke; 2: up to the opponent's first; 3: this
 *  visit, the opponent's and the next. shifted: every row moves the balls by
 *  the photo's error, the player re-aims, and nobody errs. */
export interface TrialBatch { stroke: PlayStroke; visits: 1 | 2 | 3; shifted: boolean; trials: PlayTrial[]; }

export type StrategyKey = 'run-out' | 'safety' | 'hook' | 'next-shots';
/** One stroke of the line a plan is drawn from, struck without error: where the cue ball is struck from and where it stops (null: it left the table). */
export interface PlannedShot { seat: Seat; stroke: PlayStroke; from: [number, number]; to: [number, number] | null; }
/** Something to avoid or know about a plan's first stroke, with the counts it rests on. */
export type Caution =
  /** the same shot with this spin or speed keeps the table (a safety: leaves no shot) clearly less often than the plan's */
  | { kind: 'spin'; spin: 'follow' | 'draw' | 'left' | 'right'; rate: Rate; plan: Rate }
  | { kind: 'power'; power: 'softer' | 'harder'; rate: Rate; plan: Rate }
  | { kind: 'scratch'; rate: Rate }
  /** the shot after this one is missed often even when this one is made */
  | { kind: 'tight-position'; ball: number; rate: Rate; plan: Rate }
  /** the plan's first stroke is a hard one, and this one works about as often (what follows it is not compared) */
  | { kind: 'simpler'; stroke: PlayStroke; rate: Rate; plan: Rate };
/** A plan with its evidence. All rates are over the same play-outs except `holds`. */
export interface PlayPlan {
  strategy: StrategyKey;
  stroke: PlayStroke;
  /** the stroke and what follows it as meant: this visit, then the opponent's reply (after a hook, their best escape) */
  line: PlannedShot[];
  /** every ball after the first stroke, as meant */
  rest: { id: number; x: number; y: number }[];
  win: Rate; loss: Rate; out: Rate; kept: Rate; two: Rate; three: Rate; scratch: Rate; hidden: Rate; closed: Rate; replyFoul: Rate; replyKept: Rate;
  /** the ball a failed run-out most often stops on, or null when none failed or the stroke is a safety */
  ends: { ball: number; rate: Rate } | null;
  /** how often the plan still works with the balls moved by the photo's error */
  holds: Rate;
  /** true when it works where the photo put the balls and too seldom once they move: check their places before playing it */
  fragile: boolean;
}
/** Why a strategy is not offered: no pot worth trying; too few play-outs finish the rack; the best safety leaves a shot; the best hook seldom
 *  hides the cue ball; or it does, and the opponent still seldom fouls. */
export type NotOn = 'no-pot' | 'seldom-finishes' | 'leaves-a-shot' | 'seldom-hides' | 'seldom-fouls';
export type StrategyResult = { strategy: StrategyKey; on: true; plan: PlayPlan } | { strategy: StrategyKey; on: false; why: NotOn; rate: Rate | null };
/** The answer for one confirmed layout. Whoever words it may use only the numbers in it. */
export interface PlayComparison {
  situation: PlaySituation;
  strategies: StrategyResult[];
  recommended: StrategyKey;
  /** the best plan with another first stroke; null when nothing else is on */
  runnerUp: StrategyKey | null;
  /** wins: more racks won than lost, by more than the chance spread of the difference. make: too close on that, so
   *  a pot made half the time or more, else the hook, else the safety, else the other pot. only: nothing to compare with */
  because: 'wins' | 'make' | 'only';
  /** about the recommended plan */
  cautions: Caution[];
  /** every play-out a rate counts, by batch */
  batches: Record<string, TrialBatch>;
}
/** A play the player asks about after the comparison. pocket, kind, spin and power are null when they did not say; harder and
 *  softer are against the recommended plan when it plays the same ball. */
export interface WhatIfAsk {
  ball: number; pocket: number | null; kind: 'pot' | 'safety' | null;
  spin: 'follow' | 'draw' | 'left' | 'right' | 'centre' | null; power: 'softer' | 'harder' | null;
}
/** That play simulated (app/ai/whatif.js), and how it stands against the recommended plan by the rule that chose that one (close: the
 *  play-outs do not tell them apart and neither kind of play goes first). Off: the recommended
 *  play already is that; the ball is not on the table; it may not be hit first and no combination that pots it and keeps the table was found; or no stroke found does what was asked. */
export type WhatIf = { ask: WhatIfAsk; on: true; plan: PlayPlan; verdict: 'better' | 'worse' | 'close'; because: 'wins' | 'make' | 'close'; batches: Record<string, TrialBatch> }
  | { ask: WhatIfAsk; on: false; why: 'recommended' | 'not-there' | 'not-first' | 'no-way' };
