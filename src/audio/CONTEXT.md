# src/audio: working here

## Invariants

- The audio layer imports nothing outside `src/audio/` (`tests/boundaries.test.js`). It reads only the `SoundFrame`
  the app reports in `Model.sounds` (`src/contracts.d.ts`), as the view reads the `Model`; `src/main.js` feeds it.
- Nothing plays before the player's own first gesture: the `AudioContext` is made in `unlock()`, which input calls on a
  pointerdown or keydown. Browsers start a context made earlier suspended (Chrome's autoplay policy, and Safari's).
- Sound never carries information alone: fouls, calls and results keep their text. The chrome is silent; only the
  table makes sound.
- An event at play time `t` in a frame whose playhead is `p` plays at `now + LOOKAHEAD - (p - t)/timeScale`, never
  before now: gaps stretch in slow motion and pitch stays fixed.

## Decisions

- Synthesized, not recorded (Kim, 2026-12-19: synthesize first, a recording only where a blind A/B against one says the
  synthesis falls short). A contact is modal synthesis (van den Doel and Pai): a half-sine force pulse into a few
  damped sines. The pulse length is the one physical input: ball on ball about 0.25 to 0.3 ms (Marlow; Sorokin; as
  Dr. Dave reports them), a cue tip about 1 ms (Billiards Digest, Jan 2017), and it falls as speed to the -1/5 (Hertz
  contact). The resonances' frequencies and decays in `RECIPES` are starting values tuned by ear, not measured.
- At most `MAX_VOICES` (24) voices sound at once; a new one past the cap cuts the quietest, or is dropped if it is
  quieter still. The app also hands on at most 24 sound events a frame (`src/app/sound.js`).
- The iOS silent switch is respected: Web Audio plays in the ambient session by default, as native games do, so the
  player's own music keeps playing. `navigator.audioSession.type = 'playback'` would play through the switch; that is
  Kim's call and not made here.

## Traps

- Each voice is a handful of nodes (an oscillator and a gain per partial, a panner); they are disconnected when the
  last source ends. A recipe with many modes multiplies the break's node count by its mode count.
- Headless Chromium has no sound device; tests use a recording fake (`tests/audio.test.js`), and a browser test that
  needs a running context launches Chromium with `--autoplay-policy=no-user-gesture-required`.
