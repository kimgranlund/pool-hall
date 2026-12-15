# Slow banks off a soft rail, and english off the rail

status: in progress (PR open, needs Kim's review)
labels: physics

Issue 011 left two gaps against OpenBilliards' measured angled-rail matrix: slow oblique rebounds seemed to come off
8-10° narrower than measured, and english changed the rail rebound less than measured.

## Acceptance
- [x] Compare like with like: the engine read the way the footage was read (`tools/rail-matrix.js`: the quadratic fit
  to 0.05-0.7 s of track after the rail, with the protocol's run-up and 0.4 R english).
- [x] Better rms fit over all 12 cells in angle and speed, with TP B.27 and the 2-to-1 bank system still in band.
- [x] Tests with negative controls for each change; golden fixture re-recorded.
- [ ] Kim reviews the trade-off below and merges.

## Done
Read the way the footage was, the slow cells are the rolling path after the rail. The engine's slow balls were not
narrow there: they came off wide and lost far too much speed after the rail (rms miss 2.4 sd in angle, 5.5 in speed).
Three changes bring it to 1.3 and 2.3:
- The slow-rail loss (`cushionE`) applies to the normal rebound only; the speed along the rail is kept as a fast hit
  keeps it (the slow cells keep 0.64-0.68 of it).
- `cushRoll` = 0.6: a slow ball leaves the rail nearer a roll away from it, so less is lost sliding afterwards (a slow
  rolling ball straight in keeps 0.56 of its speed once rolling, was 0.42; measured 0.645-0.67, "essentially rolling").
- `muCushSlip0` 2 -> 1.4: the extra rail grip under reverse english starts earlier, so reverse english at 30° comes
  off 4-6° narrower than none (measured 8-10°, was 0-1°).

Open: the footage wants `cushRoll` = 1, which sends Alciatore's 2-to-1 bank short (1.03 against 1.26 +- 0.1); 0.6
keeps it in band (1.18). Jewett's 14° between rolling and sliding banks is 7° here (8° before), and slow sliding banks
still drift about 5° long with speed. Replays and shot links recorded before this change play differently after it.
