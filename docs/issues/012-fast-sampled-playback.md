# Make playback fast so the event solver can run live play and replays

status: done
labels: engine, performance

The event solver was 1.5–6× faster run to rest but 2–3× slower sampled every 2 ms, because each sample restarted
the search for the next event.

## Acceptance
- [x] Sampled runs reuse the next-event search between samples, so 2 ms sampling costs about the same as running to rest plus the cost of the samples. A search looks 0.2 s ahead (`LOOK` in src/physics/events.js); the event time it finds is kept in a per-world memo with a snapshot of every ball, and a later `advance` skips the search while the snapshot still matches and that time is ahead. Warm, 20 straight shots: 120 ms sampled against 70 ms to rest.
- [x] Live play (src/app/sim-port.js) and replays and shot links (src/physics/shot.js `runShot`) run on the event solver; the worker, replay and shot-link tests pass. tests/shot.test.js holds a live shot within 2 mm of the stepper's end on ordinary shots and 50 mm on breaks.
- [x] The comparison table in the write-up is re-measured (`node tools/solver-compare.js`), and the break timing figure is measured the way live play runs.

## Notes
- Shot codes are now version 2. A version 1 code still opens; the note says it was recorded with an earlier physics version.
- The memo is invalidated by any change in the balls (position, velocity, spin, height, on/off) or a different params or table object.

## After the Fable review
- No skipped event found (memo against no memo, ball for ball: 850 shots, 1.9M calls, 0 differences), but nothing tested invalidation: dropping the snapshot check passed all 336 tests. tests/events.test.js now runs 60 random shots with and without the memo, plus strike-after-idle and a ball moved between calls; it fails with the snapshot check removed.
- The golden fixture now also pins the event solver in 2 ms calls for every scenario, since the stepper no longer runs in the game.
- The memo also keys on params and table identity; the fateOf fast path's margin is derived from each table's mouth bands (2.6–2.8 R, plus R) instead of a fixed 4 R.
- Fixed: the #loop paragraph in the write-up, a dead branch in runShot, a version 0 refusal test.
