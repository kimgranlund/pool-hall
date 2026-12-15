# Build the key-bindings table and check the copies against it

status: done
labels: controls, docs

Keys are defined in `src/input/keys.js` and repeated by hand in the `#legend` and the help list in `index.html`,
and in the comment at the top of `keys.js`. Nothing checks that they agree.

## Acceptance
- [x] One typed table (`src/input/bindings.js`) lists every key and drag modifier: keys, action, context.
- [x] `keys.js` dispatches from that table, not from its own switch.
- [x] The help list is generated from the table, or a check fails when it disagrees.
- [x] `npm run verify` fails if a copy drifts (negative control shown).

## Done
src/input/bindings.js is the one table. Keys, replay keys and player mode read it, the help and legend are generated
from it with step sizes printed from the constants, and tests/bindings.test.js checks cross-context collisions,
both directions of the replay keys, and the key names in the table hints.
