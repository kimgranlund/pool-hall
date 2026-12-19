# src/audio: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: `createAudio`: the context made on the first gesture, the frame's sound events scheduled on the audio clock, the voice cap, rolling noise, sound on or off, volume, and suspending while the page is hidden.
- `voices.js`: the synthesized voices: one recipe per sound kind (resonances, pulse length, level), the half-sine pulse spectrum, and the partials a contact plays.
