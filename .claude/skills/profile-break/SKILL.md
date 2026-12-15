---
name: profile-break
description: Measure the rendering cost of a Pool Hall change - frames per second, main-thread and compositor time per frame, paint and layer counts during a scripted 9-ball break - before and after, at phone size with the CPU slowed 4x.
---
# Profile a break

Use it for any change to CSS, `src/view/` or the frame loop, and follow `.claude/rules/css-motion.md`.

1. Baseline first, on the unchanged code: `node tools/perf-break.js base 3` (add `desktop` as the third argument for
   1300x900). Keep the JSON. Three breaks minimum; frame rate varies by about 15% run to run.
2. Make the change, then run the same command. Compare medians: fps, main thread per frame (busy:CrRendererMain / fps),
   compositor per frame (busy:VizCompositorThread / fps), and the paint, layerize and commit rows.
3. To see which elements repaint: `node tools/perf-paints.js`, optionally with extra CSS as the argument to test a
   variant without editing files (for example `'.lightmap{display:none}'`).
4. Headless Chromium composites in software: compositor numbers are relative fill cost, not a phone GPU's time. Say so
   when reporting, and name real-device profiling (docs/issues/003-phone-break.md) as the open check.
5. A visual change must look the same: screenshot before and after with a seeded `Math.random` (the rack is random)
   and diff the images.
