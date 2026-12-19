# src/input: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: binds every input to the controller, and holds the held modifier keys once for all of them.
- `bindings.js`: every key and pointer binding, once: the keyboard dispatches from it, and the help list and Keys legend are generated from it.
- `gestures.js`: pure input rules, tested without a DOM: which tool the held keys select, the one-tenth fine factor, step sizes, angle wrapping.
- `keys.js`: the keyboard: how each action in the bindings table is carried out.
- `table.js`: the pointer on the table: aim, spin, cue angle, stroke and call drags, chosen by the keys held at the press.
- `panel.js`: the shot controls (spin control and cue-angle dial, power bar), the toolbar's rack and history buttons, the rules text's choices, settings.
- `controls.js`: the full-bleed phone layout's controls: a tap on the table, H or the Score and toolbar button shows and hides the score line and toolbar; a tap on the cue ball opens the spin control beside it; a tap on a ball, then a pocket, aims; finds the pocket mark under a press.
- `sound.js`: the sound controls: the first gesture wakes the audio, the Sound switch and Volume in Settings, the mute key, the `poolhall.sound` record.
- `settings.js`: the settings dialog's four tabs (Play, Equipment, Aim & view, Controls): arrow keys between them, the last one kept for the next visit.
- `lessons.js`: the first-run lessons' hints, built from `bindings.js`: each lesson's callout rows and the lit key strip's caps, for a desk, a keyboard alone or a touch screen.
- `onboarding.js`: the first-run flow's input: opens the screen picked at entry, wires the welcome, lesson and setup buttons, presses the strip's caps, follows the device in hand, and moves from lesson to lesson to the setup.
- `player.js`: the game screen's own chrome: full-screen player mode, the Keys legend, the toolbar's spin, playback speed and shot-link buttons, the replay controls.
