# tests/browser: the Chromium suites

Run with `npm run test:browser` (the preinstalled Chromium; never `playwright install`). `tests/CONTEXT.md` covers
this folder too. `node tools/check-context.js` fails when this list and the folder disagree.

- `ring.test.js`: what the ring round a tap says in its middle for speed, an aim arrow and English, and the pull from the speed sign.
- `ringglass.test.js`: the controls ring's glass bends a copy of the table that follows it, goes with the ring, and stays solid with forced colours.
- `serve.js`: the static server the suites and the profilers load the page from.
- `ui.js`: shared steps: open settings, pick a game, stroke with a Ctrl-drag, wait for touch cancellation.
- `table-cut.test.js`: probe the slate edge, pocket liner and both cushion surfaces at every mouth size.
- `record.test.js`: Player 1's record page: empty, after a won rack and a reload, narrowed by opponent, on a 320 px phone.
- `photosend.test.js`: sending a photo: read, placed and opened for checking with the match waiting, a smaller table, the twelve steps in the dialog, going on when part of the table is not shown, each failure, cancelling, the button only where the page can ask Claude, and the photo beside the table with its rings.
- `photopage.test.js`: the phone's photo page: the table filling itself in, a ball named by its picture, an action pressed early, the plans, the chat, the film dragged by a finger and switched to another plan, a shot tried; nothing off the screen or covered at four phone sizes.
- `claude.js`: a stand-in for claude.ai's page interface and a made-up photo to send it.
- `photolayout.test.js`: the photo layout check: every doubt cleared by mouse, touch and keys, the confirmed layout, phones on their side, and a match (balls rolling, a computer's turn) unchanged behind it.
- `plays.test.js`: the plays screen from a confirmed layout: questions, stop, the four strategies with every number counted again from its play-outs, the match untouched, and a phone turned while it is open.
- `playchat.test.js`: the chat under the plays with a stand-in for Claude: an explanation, a what-if simulated, shown and played, a made-up number kept off the page, a phone, and a page without Claude.
- `phototable.test.js`: a suggested shot struck, set up again and another tried; the match, its saved copy, points and replays unchanged, a rolling shot and a reload included; phones from 320 px.
- `savedgame.test.js`: a match, its opponent and its table come back after a reload; a shot link leaves the saved game alone; the rails, castings and ball set come back too.
- `smoke.test.js`: the opening break of every game: no page errors, the referee answers, every ball is drawn in place.
- `light.test.js`: the light pass: where shadows fall, how they soften, what they fall on, when it redraws, and a lost context.
- `controls.test.js`: the on-table drags by held modifier, keys, undo and redo, settings.
- `lesson-advance.test.js`: the cue raised in Cue angle, and still held at the pass, does not carry into Call.
- `keyboard.test.js`: keyboard-only play, and the generated help list and legend.
- `toolbar.test.js`: table focus, the icon toolbar and score line: names, target sizes, the turn, every shot control without a modifier.
- `spin-control.test.js`: the spin control, native axes, grip, cue-angle dial, touch hover and cancellation.
- `bleed.test.js`: the full-bleed phone layout behind `?bleed`: the turned table fills an upright phone, cut at the cushions.
- `player-mode.test.js`: the table on its side on an upright phone, player mode, the Keys legend.
- `player2.test.js`: the Player 2 control and the computer's "Thinking" line.
- `advice.test.js`: Ask a pro on the page: the shot in words and lines, hidden again by the button or key, cleared by a stroke, on a phone and in full bleed, not offered in drills or on the computer's turn.
- `ai.test.js`: the computer player plays its shot on AI workers.
- `cue-rack.test.js` covers cue selection, the jump cue angle and rating alignment when a player changes cues.
- `onboarding.test.js` covers welcome and resume, keyboard and touch hints, lesson progress, recovery and Show me examples, both orders of calling a shot, and the draft settings in Choose a game.
- `daily.test.js`: a day link opens that table without touching the saved game, the try and its result survive a reload, and a link to a later day does nothing.
- `daily-page.test.js`: the table of the day from Settings and Choose a game, its held pockets and cloth, the end card, sharing by clipboard, share sheet or hand, practice after the first clear, and links that do not open.
- `drills.test.js`: a drill played through to the end of its set.
- `end-of-rack.test.js` checks result actions, match stats, restored rulings after Undo and access to the buttons on a phone.
- `trays.test.js`: a potted ball rolls into its player's tray; undo takes it out.
- `page.test.js`: the page below the game starts games without losing a match, its tips fit the device, and the write-up works as its own page.
- `preview.test.js`: preview paths come from the preview worker and follow the aim.
- `preview-draw.test.js`: the drawn preview follows the predicted paths and hides when off.
- `preview-accuracy.test.js`: the full preview ends where the balls really stop.
- `gamelog.test.js`: a human and a computer shot are logged with links that replay them, and Settings copies the log.
- `settings-tabs.test.js` covers tab navigation, opening Play from a result, phone gestures, clipboard retries, change feedback and controls locked while the balls move.
- `sound.test.js`: nothing before the first gesture, the break schedules sounds, M turns them off and the choice survives a reload, the Settings switch and Volume, the saved room preference across welcome, setup, lessons and matches, and left and right as the table lies on screen.
- `replay.test.js`: playback, pause and resume, cancelled seeks, copy refusal and retry.
- `replay-keys.test.js`: replay from the keyboard, protected match history and Escape in More.
- `shotcode.test.js`: a shot link opened in a fresh page replays that shot ball for ball.
- `stale-call.test.js`: the stale called ball, in the page.
- `worker.test.js`: the shot runs in a module worker and keeps the main thread's frame work small; a page without workers falls back to this thread.
