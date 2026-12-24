# src/audio: working here

## Invariants

- The audio layer imports nothing outside `src/audio/` (`tests/boundaries.test.js`). It reads only the `SoundFrame`
  the app reports in `Model.sounds` (`src/contracts.d.ts`), as the view reads the `Model`; `src/main.js` feeds it.
- Nothing plays before the player's own first gesture: the `AudioContext` is made in `unlock()`, which `bindSound` in
  `src/input/sound.js` calls on the first pointerdown or keydown. Browsers start a context made
  earlier suspended (Chrome's autoplay policy, and Safari's).
- Fouls, calls and results keep their text. Controls stay silent. During play only the table makes sound.
- An event at play time `t` in a frame whose playhead is `p` plays at `now + LOOKAHEAD - (p - t)/timeScale`, never
  before now: gaps stretch in slow motion and pitch stays fixed.

## Decisions

- The optional [room](room.js) uses a [pool hall recording](https://www.youtube.com/watch?v=jcOthrKND2Y)
  as a listening reference. The game generates all the audio locally. Varying vowel resonances and pauses
  suggest a crowd without words. Two loops of different lengths drift past each other across the stereo field.
  Distant shots reuse the table resonances with softer reflections. A private random stream keeps ambience
  independent of gameplay. Only one distant shot is scheduled ahead. Stopping the room also stops the
  loops and prevents the last shot’s end event from scheduling another.

- Generate audio on demand. Each hit drives both short damped modes and irregular pressure bursts in
  material-specific frequency bands. Seed the excitation from the contact time and ball IDs so the same
  physical replay has the same sound. Normalize the first three milliseconds to control loudness across
  seeds and sample rates. The half-sine pulse length follows Hertz contact scaling with speed.
- The [references](../../design-system/index.html#sound) informed the attack and decay. In the isolated
  hit clip, the cue has strong energy around 500–900 Hz and the first few milliseconds of the ball
  crack cluster around 2–3 kHz. These are listening targets from playback including room and microphone
  colour. The published contact times are separate physical inputs (see the [write-up](../../doc.html#sound)).
  The mixer adds shared reflections after the direct attack. The diagnostic mix measures dry impacts.
- Left and right are the screen's, not the table's (Kim, 2026-12-24): a turned table puts its long rails left and
  right, so `play()` takes whether it is drawn turned and `stage.js` maps the place. The app reports places in table
  fractions and knows nothing of the turn.
- Contacts play through a `PannerNode` with `HRTF` (Kim chose 3D headphone sound, 2026-12-24): on headphones each ear
  gets its own delay and filter. The place is the screen's, not a measured room's: 60 degrees to each side in both
  layouts, since true angles would put the far pockets of a turned table only about 12 degrees off centre. The direct
  sound at the far edge is 6 dB under the near edge.
- The page cannot tell headphones from speakers, so one mix serves both. Kim listened to it on both and kept it,
  over a headphone switch in Settings (2026-12-24). A head hardly shadows low notes: with HRTF
  alone a cushion hit at one end came out 3 dB apart between the channels, against 10 dB with the plain pan before it.
  A mild pan after the head model (`LEAN`) wins back part of that for a phone's own speakers.
- The reflections take a contact before its panner, so the room is as loud for a far hit as for a near one and the
  direct sound against it tells the distance. Each ear has its own reflections; the same ones on both would sound
  inside the head.
- Rolling is two noise loops, one each side, not a loop per ball: `rollSides` splits each ball's share, so
  the cost is the same for one ball or fifteen and no ball has to be left out. The loops must play different noise (one
  buffer from two offsets): the same noise on both sides is heard as one source at the balls' average place.
- At most `MAX_VOICES` (24) voices sound at once; a new one past the cap cuts the quietest by level (`levelOf`, not
  speed: the kinds reach full level at different speeds), fading it in 2 ms, or is dropped if it is quieter still. The app also hands on at most 24 sound events a frame (`src/app/sound.js`).
- The iOS silent switch is respected: Web Audio plays in the ambient session by default, as native games do, so the
  player's own music keeps playing. `navigator.audioSession.type = 'playback'` would play through the switch, at the
  risk of interrupting that music. Kim chose to stay silent (2026-12-24).

## Traps

- Each contact uses one generated buffer, with a second one for the ball in an occupied pocket. Keep
  the voice alive until the longest source ends so the later knock cannot cut off the liner decay.
- The master runs into a compressor at -3 dB, ratio 20, 1 ms attack: a fast limiter, not a brick wall. The break's
  first contacts sum past full scale without it. Keep 6 dB of output headroom after compression.
  The compressor alone let short transients exceed full scale in Chromium at 44.1 and 48 kHz.
- Headless Chromium has no sound device; tests use a recording fake (`tests/audio.test.js`). A browser test that needs a
  running context has to launch Chromium with `--autoplay-policy=no-user-gesture-required`.
