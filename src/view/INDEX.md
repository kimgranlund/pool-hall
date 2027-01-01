# src/view: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: the view: reads the controller's `Model` each frame and writes the DOM; builds and owns the parts below.
- `scene.js`: scene constants (rail and cushion widths, lamps) and the world-to-pixel mapping every part shares.
- `table.js`: the static table (rails, sights, cloth, pockets, cushions, light map), rebuilt only on resize, a pocket change or a ball-set change.
- `balls.js`: ball views: the disc and its turning interior, stripe caps, motion-blur rings and shading, and its plain shadow where there is no light pass.
- `light.js`: the light pass: every shadow on the table worked out per pixel from the one key light, on a WebGL canvas over the balls; the cue's plain shadow where there is no graphics chip.
- `overlay.js`: what is drawn over the cloth: the cue, aim guide and ghost ball, call marks, head string, cue-ball trace, the pod.
- `hud.js`: the chrome round the table: score line (with the potted-ball dots full bleed shows instead of trays), status, choices, hint, toolbar state, end-of-rack card, shot controls' display, settings pickers.
- `glass.js`: liquid glass: how far a pane's curved edge bends what is behind it, drawn as pictures, and the SVG filter that bends by them.
- `ringglass.js`: the controls ring's glass pane, and the copy of the table it bends while the ring is open.
- `ringmiddle.js`: what the middle of the ring round a tap says: Pull to shoot, the speed gauge, or the turn and how much of the ball is hit.
- `daily.js`: the table of the day's words: its row on Settings' Play tab and below the game, the day in the score line and its end card.
- `icons.js`: shared SVG drawings and mask renderer for controls, game tiles and pocket settings.
- `onboarding.js`: the first-run onboarding's screens: the welcome or resume card, a lesson's spotlight (a veil with one lit circle that follows the balls), its callout and the lit key strip, and the setup shelf of games.
- `photolayout.js`: the photo layout check: its table in the game's finish, the marks on balls that need a look, the number picker and what the panel says.
- `pageglass.js`: liquid glass under the photo page's short bars: a lens for each, over a copy of the parts of the table beneath it.
- `rundiagram.js`: a planned run drawn as a pool book does, from where the player stands, one shot at a time, with the list that changes the shot.
- `agent.js`: the coach’s chat: the talk, the answer as it comes, the pro’s plays and the buttons under a reply, and the pictures waiting to be sent.
- `photopage.js`: the phone's photo page: the live line, the panel at the foot, the balls to choose from beside the one in doubt, and the chat.
- `practice.js`: guided practice on the full-bleed phone: the coach's line and its words, the buttons at the foot, the plan's tip on the ring's cue ball, and the signs that are set.
- `ballpicture.js`: a flat picture of one ball, to choose it by.
- `photoshot.js`: the photo beside that table: cropped to the table, a ring where each ball of the layout shows in it, enlarged round a ball by a press.
- `plays.js`: the plays screen over the photo check: its questions, the wait, the four strategies and the chosen one's first shot on the table; the chat under them; and the bar over the game's table while that shot is played.
- `planview.js`: a plan drawn on a still table, written out with every value's source, and the talk about it: what the plays screen is made of.
- `playtext.js`: the plays screen's words, each value kept with where it came from.
- `steps.js`: the steps from a photo to the best play as a list, an icon, a name and a score each; the photo dialog, the plays wait and the answer each show one.
- `stilltable.js`: a table with balls at rest inside a dialog, fitted and turned to its room; the photo layout check draws on it.
- `record.js`: Player 1's record page over Settings: results by game and opponent, and the drills' best sets.
- `tray.js`: the potted-ball trays, one per player.
