# Balls in the air skip the rails instead of bouncing off them

status: done
labels: physics

A jumped ball meets the cushions as if it were on the cloth. A ball in the air above the cushion nose height
should pass over the cushion (and leave the table, or land on the rail), and one below it should hit the
cushion normally.

## Acceptance
- [x] A ball whose bottom is above the cushion nose (about 0.63·2R from the cloth, WPA) at the moment it reaches the cushion line passes over it.
- [x] A ball that clears the rail top leaves the table and is treated as off the table by the rules (a foul in WPA rules: ball off the table).
- [x] A ball below the nose height rebounds as now.
- [x] Tests for each case, with the stepper and the event solver agreeing.

## Done
`fateOf` in src/physics/world.js decides on the table, pocketed or off for both solvers; the event solver schedules
the off lines, the mouth-band exits and the moment a ball comes down below the nose. tests/physics.test.js has the
cases and a 200-shot agreement sweep (stepper, event solver in 2 ms calls, event solver in one call).

Known gaps (from the Fable review): object balls cannot leave the slate yet, because ball-ball contacts are planar,
so the object-ball foul and spotting are tested only from hand-built shot records. When they can, the break paths of
8-ball, bank and one-pocket and the 9/10-ball push-out need the jumped-ball check too. The nose is a level contact
(no ride-up) and the rail top is not modelled.
