# src: working here

## Invariants

- Imports run one way: rules may import physics, app may import both, view, input and audio import no other layer at runtime,
  and `src/main.js` wires them (`tests/boundaries.test.js` holds the table; README's Layout says it in prose).
- No bare imports in `src/`: every import is a relative path, so the page loads as plain ES modules with no build step.
- A type that crosses a layer lives in `src/contracts.d.ts`; `npm run check` type-checks the JavaScript against it
  (strict). A shared contract changes in one pull request that merges before work that depends on it.

## Decisions

- Pages copies `src/` as a directory, so the web app manifest travels with the game. Its relative URLs resolve to the game root at any address, a domain's root or a folder under it. Only home-screen launches start at `#play` automatically.
- During a lesson example, render its own power and suspend the live controller. Otherwise the aim hold can pass while the player watches.

- Copy link and the game log share the published game address in `main.js` (see README). A viewer can intercept the shot fragment before it reaches the game.

- Pass the same model to the view and the input controls after advancing play. This keeps aim feedback in sync with the balls and lets a history receipt follow the referee redraw.

- No bundler and no framework: the page is `index.html` plus these modules, served over HTTP as they are.
- One `requestAnimationFrame` loop in `src/main.js` drives every frame; the controller advances, then the view draws.

## Traps

- A new folder directly under `src/` needs a row in `src/INDEX.md`, in the boundaries table of
  `tests/boundaries.test.js`, and in `FOLDERS` of `tools/check-context.js` with its own `INDEX.md` and `CONTEXT.md`.
