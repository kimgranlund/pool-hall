# src/app: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `controller.js`: the match controller: the mode state machine (aim, pull, adjust, place, run), the shot lifecycle, undo and redo, and `model()`, the one thing the view reads.
- `sim-port.js`: the in-thread `SimPort`: runs the shot on the frame clock in 2 ms samples.
- `worker-sim.js`: the worker `SimPort`: strikes here, lets `sim-worker.js` run the shot to rest, and plays the samples back.
- `sim-worker.js`: the shot worker's entry; `handle` is exported so tests drive it without a worker.
- `playback.js`: the balls at a frame's exact time, between two of a shot's 2 ms samples; the worker port and the replay draw through it.
- `sound.js`: sound events from a shot: how hard each contact was (read from the sample before it), landings, merging and the per-frame cap, and the frame's rolling balls; the ports and the replay feed it.
- `preview.js`: the aim preview: the predicted cue-ball and object-ball paths, from a real simulation of the stroke.
- `preview-worker.js`: the preview worker's entry.
- `replay.js`: keeps the last shots' samples and plays one back at any rate without running physics; opening a shot link re-runs that shot through `shotcode.js`.
- `shotcode.js`: the shot link: a shot as a short text code, and its format `VERSION`.
- `cues.js`: the cue rack: whole cues, the four slots they fill, which slot a stroke uses (the jump zone), each cue's metrics, and the experience points that unlock it.
- `gamelog.js`: the game log: recent shots of this visit (who, stroke, call, result, foul, rules text, the computer's plan, a replay link), as text to copy from Settings.
- `progress.js`: experience points: what earns them (`XP`, `featsOf`), the profile saved on the device with the cue racks, and the live profile the controller reports each shot to (undo and redo by shot tag).
- `level.js`: the player's own level (`poolhall.level`), for the coach's words and the plays' stroke error; an A player until they say otherwise.
- `tablerun.js`: the coach's look at a real table: a picture's balls, size and game settled with the fewest questions, then the run-out planned and put in words, and planned again when something is put right.
- `runwords.js`: a planned run in words for the player's level: pockets as seen from where they stand, position in diamonds, english.
- `record.js`: Player 1's record (`poolhall.record`): racks and matches won and lost, best runs and break and runs by game and opponent, and each drill's best set; undo and redo by shot tag.
- `daily.js`: the table of the day on this device (`poolhall.daily`): which day it is, each day's first result, a first try left part way, the text to share and the link that opens a day.
- `shape.js`: checks for data read back from the device, one per field of the type they must match, so a new saved field without its check fails `npm run check`.
- `savedgame.js`: the game in progress kept between visits (`poolhall.game`): the table at rest, the match, pockets, cloth and Player 2, checked whole before it is put back.
- `photolayout.js`: the layout read from a photo while the player checks it: which balls need a look and why, moving, relabelling, adding and removing them, undo, another table size, and the confirmed `CheckedLayout`.
- `photoread.js`: asks Claude about a photo in two or three looks (places, a closer look when the table is far off, names) and makes `PhotoMarks` of the answers.
- `photoreading.js`: one photo's reading from the file to a layout to check: the step it is at, what it asks the player and why it failed.
- `photoflow.js`: the phone's photo page as a state: which part of the way from a photo to its plays the player is on, the balls to choose from, and an action that waits for the plays.
- `photo-worker.js`: the photo worker's entry: solves one photo's marks away from the page's own thread.
- `photosteps.js`: the twelve steps from a photo to the best play: their names, what each score counts and how it is worked out, and which is under way.
- `playwatch.js`: a plan's strokes recorded and played on the photo's own table, one at a time or as one film that can be held, slowed and dragged, and how each is drawn and said.
- `plays.js`: the plays screen's session: what a confirmed layout leaves to ask, the play comparison run in small lots so it can be counted and stopped, and each plan's first shot worked out for drawing.
- `phototable.js`: a suggested shot played on the photo's table: its own controller in front of the match's, set up, reset and put away, and the one controller the page talks to.
- `practice.js`: guided practice of a suggested shot: the step the player is on (speed, english, aim), what is set for them, the marks to hit, whether a shot was good and what was off.
- `playchat.js`: the chat about the plays: asks Claude, has a play simulated when it was not, and shows only replies that pass the check.
- `agent.js`: the agent chat: a talk with Claude about the match, pool and the player's pictures, with the pro's plays and a fixed list of buttons as its tools, and the check on odds.
- `claudewords.js`: what Claude is told: the coach’s instructions and tools, the plays chat’s rules and the photo prompts; the coach’s server reads them too.
- `coachserver.js`: Claude on the public page, through the coach’s server: the answer as it streams, the rounds of tools, and no coach while the server is not ready.
- `playfacts.js`: every fact Claude may use about the plays, as the prompt gives it, and the check that its words hold no number of their own.
- `photosolve.js`: from marks in a photo (pockets, sights, noses, balls, in pixels) to the camera, the table's size and each ball's place, or why not.
- `photosights.js`: what the solver measures in the picture itself: the sights near where a pose puts them, and how wide the balls are.
- `onboarding.js`: the first-run onboarding: the lesson the player is on, the lessons passed, misses on this step (hint and Show me example after three), where the page opens (welcome, resume or nothing), and the `poolhall.onboarding` record.
- `ai-worker.js`: the AI worker's entry: evaluates a batch of candidate strokes, or of play-outs.
- `ai/`: the computer player (its own `INDEX.md`).
