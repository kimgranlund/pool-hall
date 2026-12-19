# tests/browser: the Chromium suites

Run with `npm run test:browser` (the preinstalled Chromium; never `playwright install`). `tests/CONTEXT.md` covers
this folder too. `node tools/check-context.js` fails when this list and the folder disagree.

- `serve.js`: the static server the suites and the profilers load the page from.
- `ui.js`: shared steps: open settings, pick a game, stroke with a Ctrl-drag.
- `smoke.test.js`: the opening break of every game: no page errors, the referee answers, every ball is drawn in place.
- `controls.test.js`: the on-table drags by held modifier, keys, undo and redo, settings.
- `keyboard.test.js`: keyboard-only play, and the generated help list and legend.
- `toolbar.test.js`: the icon toolbar and score line: names, target sizes, the turn, every shot control without a modifier.
- `spin-control.test.js`: the spin control and its cue-angle dial.
- `bleed.test.js`: the full-bleed phone layout behind `?bleed`: the turned table fills an upright phone, cut at the cushions.
- `player-mode.test.js`: the table on its side on an upright phone, player mode, the Keys legend.
- `player2.test.js`: the Player 2 control and the computer's "Thinking" line.
- `ai.test.js`: the computer player plays its shot on AI workers.
- `cue-rack.test.js`: the cue rack's slots reach the strike; the jump cue follows the cue angle.
- `onboarding.test.js`: the first-run onboarding: the view's screens through its API (welcome, a lesson's callout, veil and lit caps from the bindings table, Show me after three misses, the setup shelf on a phone), then the flow as a player meets it: the first visit, Skip, Start, the keyboard alone through Aim, a miss laid out again, Esc then Skip, the resume line.
- `drills.test.js`: a drill played through to the end of its set.
- `end-of-rack.test.js`: the result card at the end of a rack or match, and its next steps.
- `trays.test.js`: a potted ball rolls into its player's tray; undo takes it out.
- `preview.test.js`: preview paths come from the preview worker and follow the aim.
- `preview-draw.test.js`: the drawn preview follows the predicted paths and hides when off.
- `preview-accuracy.test.js`: the full preview ends where the balls really stop.
- `gamelog.test.js`: a human and a computer shot are logged with links that replay them, and Settings copies the log.
- `settings-tabs.test.js`: the settings tabs: Play first, one panel at a time, arrow keys, the last tab kept, Change game opens Play, touch gestures on a phone only.
- `sound.test.js`: nothing before the first gesture, the break schedules sounds, M turns them off and the choice survives a reload, the Settings switch and Volume.
- `replay.test.js`: the last shot replays at quarter speed from the recording.
- `replay-keys.test.js`: replay from the keyboard.
- `shotcode.test.js`: a shot link opened in a fresh page replays that shot ball for ball.
- `stale-call.test.js`: the stale called ball, in the page.
- `worker.test.js`: the shot runs in a module worker and keeps the main thread's frame work small.
