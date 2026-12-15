# Lower jump height to match a real cue

status: done, height unvalidated (no measured jump heights found)
labels: physics

With a full-length cue the tip stays on the ball after a steep stroke; the model treats the strike as an
instant impulse from a free cue mass, so jumps come out higher than on a real table.

## Acceptance
- [ ] (not met: no measured jump heights found; the mechanism is from Alciatore, drdavepoolinfo.com/cue/jump/) A source for real jump heights or the effective cue mass in an elevated stroke.
- [ ] (not met: no range to compare with) The model's jump height for a 30° stroke at a stated speed falls inside the measured range.
- [x] The level-stroke results (squirt, draw, follow) are unchanged; goldens re-recorded only if a jump golden exists.

## Done (mechanism modelled, height unvalidated)
The struck ball keeps `jumpKeep` = 0.6 of a free slate rebound (src/physics/params.js), because a playing cue is
still on it while the slate answers; landings bounce at the full eSlate. A 45° stroke at 4 m/s peaks at 65 mm (180
before). `jumpKeep` is tuned, not measured: no measured jump heights were found, so two acceptance boxes stay open.

A first version modelled the cue pushing the ball again during the bounce. The Fable review found it turned elevated
miscues into full hits (up to 11× the ball's energy), launched steep massés twice as fast with a frictionless tip, and
made a light cue jump lower than a heavy one above 40°. It was replaced by the single labelled number.
