# src: what each entry holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree. Each layer folder has its own `INDEX.md` and `CONTEXT.md`.

- `contracts.d.ts`: every type that crosses a module boundary (stroke, shot record, match state, `SimPort`).
- `main.js`: the entry point: wires controller, view and input, runs the one frame loop, keeps hot-reload state.
- `manifest.webmanifest`: home-screen launch in player mode, with the published icon.
- `rng.js`: the seeded random source (mulberry32), shared by physics callers and rules; imports nothing.
- `writeup.js`: the page script of `doc.html`, and the figure-drawn diagrams under the game; imports nothing.
- `physics/`: the engine.
- `rules/`: the referee: games, drills, racks, the call and the shot record.
- `app/`: the controller, the shot ports and workers, preview, replay, shot links, the cue rack, the computer player.
- `view/`: the DOM writer.
- `input/`: pointer, keys and controls turned into controller commands.
- `audio/`: the table's sounds, synthesized and scheduled on the Web Audio clock from the frame's sound events.
