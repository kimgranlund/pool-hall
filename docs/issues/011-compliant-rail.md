# Deaden angled rail hits with a soft-rubber rail model

status: done
labels: physics

The oblique measurements (30° and 50°) give a normal restitution of 0.53–0.61 slow and 0.62–0.71 fast; the
engine is livelier at both. Head-on rebounds already match.

## Acceptance
- [x] A rail model whose normal restitution falls with incidence angle, sourced or fitted to the measurements, keeping the head-on values.
- [x] The cross-check table in the write-up shows the oblique rows inside the measured ranges.
- [x] The bank, kick and 45° checks still pass.

## Done
`cushionOblique` (src/physics/collide.js) scales the whole rebound by `eCushOblique` = 0.84 from 30° incidence, rising
smoothly from 1 head-on, fitted to OpenBilliards' four no-english cells (crates/pool-core/tests/fixtures/anchors/
pool_9ft_measured_a_matrix.json). All four normal ratios are now inside the measured spread; head-on, banks (TP B.27)
and kicks hold (by construction: a uniform scale keeps angles). Scaling only the normal part was tried first and widened a fast
stun bank past TP B.27. The two-rail kick fan in the opponent was widened (±0.024 to ±0.064 rad); a review measured that the
old fan was already too narrow (58 of 88 aims hit before the rail change, 81 with the wide fan), and the rail change cost 3.

After the Fable review: past 50° the tangential speed and spins share less of the loss, none at 90°, because scaling
everything cost a grazing ball 37–40% of its speed in one touch (test: a 1° graze at 2 m/s keeps ≥ 0.95).
Open (taken up in issue 014): slow oblique rebounds really keep their tangential speed and come off about 5° wider than they go in, 8–10° wider
than ours, but fitting that sends Alciatore's slow 2-to-1 bank far long (1.56 against 1.26). With english the measured
loss follows spin (reverse deader, running livelier); ours does not.
