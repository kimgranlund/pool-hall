# src/audio: what each file holds

The why and the traps are in `CONTEXT.md` beside this file. `node tools/check-context.js` fails when this list and the
folder disagree.

- `index.js`: `createAudio`: the context made on the first gesture, the frame's sound events scheduled on the audio clock, the voice cap, contact reflections, rolling noise, ambience, mute, volume, and suspending while the page is hidden.
- `room.js`: `createRoom` synthesizes the optional crowd murmur and distant shots and returns a function to fade them out.
- `stage.js`: where a point on the table lies on screen, flat or turned, and from that a contact's direction and distance around the listener and the rolling noise's left and right levels.
- `voices.js`: the synthesized voices: one recipe per sound kind (resonances, pulse length, level), the half-sine pulse spectrum, and the generated samples for each contact, including the secondary pocket knock.
