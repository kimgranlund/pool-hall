# src/input: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: binds every input to the controller, and holds the held modifier keys once for all of them.
- `bindings.js`: every key and pointer binding, once: the keyboard dispatches from it, and the help list and Keys legend are generated from it.
- `gestures.js`: pure input rules, tested without a DOM: which tool the held keys select, the one-tenth fine factor, step sizes, angle wrapping.
- `keys.js`: the keyboard: how each action in the bindings table is carried out.
- `table.js`: the pointer on the table: aim, spin, cue angle, stroke and call drags, chosen by the keys held at the press.
- `panel.js`: the shot controls (spin control and cue-angle dial, power bar), the toolbar's rack and history buttons, the rules text's choices, settings.
- `pull.js`: the full-bleed phone layout's Pull to shoot button: drag from it in any direction to load power, release to shoot.
- `ring.js`: the signs of the ring round a tap (English, aim, speed): what its middle shows, and the cue ball's face there.
- `practice.js`: guided practice: opens the ring for each try, answers a press on a sign that is still set, and a tap after a shot sets it up again.
- `advice.js`: Ask a pro: the toolbar button and its key ask for the pro's shot or hide it, and the row that picks another of its plays.
- `controls.js` — Aim, first contact, placement and calls on desktop and phone, plus the full-bleed toolbar and spin face.
- `daily.js`: the table of the day's buttons: play or continue it from Settings, and share the result.
- `sound.js`: the sound controls: the first gesture wakes the audio, the Sound, Volume and pool hall ambience controls, the mute key, the `poolhall.sound` record.
- `settings.js`: the settings dialog's four tabs (Play, Equipment, Aim & view, Controls): arrow keys between them, the last one kept for the next visit.
- `agent.js`: the coach’s chat: the ways in, asking, adding pictures by camera, file, paste or drop, and what a reply’s buttons press.
- `photosend.js`: sending a photo of a real table: its button, choosing the file, progress, cancelling, and what each failure says.
- `photopicture.js`: the chosen photo, upright and scaled: the pieces and numbered cells Claude is sent, and its grey bytes.
- `photolayout.js`: the photo layout check's input: drag, nudge, relabel, add, remove, undo, change of table size and confirm in its dialog.
- `photoballs.js`: moving the balls read from a photo: a press picks one, a drag or an arrow key moves it.
- `photopage.js`: the phone's photo page: what each press, drag and key on it does.
- `plays.js`: the plays screen's input: the answers, compare and stop, which strategy is shown, back to the balls, the chat's box and buttons, and playing the shot: its bar over the table.
- `record.js`: opens and closes Player 1's record and picks the opponent it shows.
- `finish.js`: the rails, castings and ball set in Settings, and the `poolhall.finish` record that keeps them.
- `lessons.js`: the first-run lessons' hints, built from `bindings.js`: each lesson's callout rows and the lit key strip's caps, for a desk, a keyboard alone or a touch screen.
- `onboarding.js`: the first-run flow's input: opens the screen picked at entry, wires the welcome, lesson and setup buttons, presses the strip's caps, follows the device in hand, and moves from lesson to lesson to the setup.
- `menu.js`: the full-bleed phone layout's Menu, top left: New game, today's table, practice, a table photo, the record and Settings.
- `page.js`: the page below the game, and the two openers the Menu shares with it (`openShelf`, `playToday`): today's table, the game and drill tiles (each opens Choose a game with it picked) and the keys the shooting tips name.
- `player.js`: the game screen's own chrome: full-screen player mode, the Keys legend, the toolbar's spin, playback speed and shot-link buttons, the replay controls, and the four match controls grouped in the full-bleed toolbar.
