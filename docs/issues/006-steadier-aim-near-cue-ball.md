# Steadier aim when dragging close to the cue ball

status: done
labels: controls

A drag aims the cue from the cue ball toward the pointer. Near the cue ball a pixel of pointer movement is many
degrees of aim, so the aim jumps.

## Acceptance
- [x] Aim sensitivity (degrees per pixel) is capped near the cue ball, so a drag that starts or passes close to it turns the aim smoothly.
- [x] Far from the cue ball, a drag still points the cue straight at the pointer (no change).
- [x] A unit test shows the cap: the same 1 px pointer step near the cue ball turns the aim no more than the cap, and far away it matches atan2 exactly.

## Done
The aim chases the pointer plus the offset Shift leaves, turning at most 1° per screen pixel (`AIM_CAP`); arming snaps
to the pointer anywhere off the cue ball (`AIM_SNAP`, 2R). tests/input.test.js covers the cap, far-field exactness,
catch-up, Shift release and the arming rule.
