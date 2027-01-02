# src/app: working here

## Invariants

- No DOM here. Input calls the controller's commands; the view reads `model()` each frame. A new thing to show goes
  into the `Model`, never into a view import of app code (`tests/boundaries.test.js`).
- The controller runs a shot only through a `SimPort` (`src/contracts.d.ts`) and never reaches into a world. The two
  ports, `src/app/sim-port.js` and `src/app/worker-sim.js`, take the same four calls and end bit for bit alike (`tests/shot.test.js`).
- Shot lifecycle: aim at rest, `shoot()` fixes the call on the resting balls, the port runs the shot, and when it stops
  the rules reducer referees the event log and returns the next resting table.
- A replay plays recorded samples and runs no physics, so a physics change never moves a replay. A shot link runs the
  physics again, so it does move.
- The computer player decides with the same physics and rules a person's shot gets (`src/app/ai/evaluate.js`); geometry only
  proposes candidates.

## Decisions

- Show me uses a separate controller with the standard lesson layout and equipment. An example has replay index -1. The two setup lessons only hold the cue in position. A stroke lesson also plays a temporary recording, leaving the live lesson, player history, game log and progress alone.

- Only tagged history entries undo shots. Restoring a restart or moving back from the next rack must preserve the previous ruling because the result card reads match.msg.

- Carry lesson feedback across the automatic reset only for the current step. A rebound in Power can finish short after passing the ring. Check cushion events in [controller.js](controller.js) before recording the shot so the game log and the lesson give the same advice.
- During a guided lesson, Undo stops at its first attempt so Redo cannot reopen a lesson after its card closes. When leaving lessons, remove lesson snapshots from Undo. The lesson card lives outside the snapshot, so Undo must return to the preceding game with its controls available.

- Restore cancelled placement from the saved coordinates. Dragging back through the safety inset would
  move a ball that started exactly on the head string. Restore cue angle and tip together because the cue
  can constrain the tip. Use the same minimum pull for the speed readout and the decision to fire.
- Single-axis tip adjustments stop at the grip circle without changing the other coordinate. The panel,
  cloth and keyboard share `setTipAxis`. Diagonal moves and explicit placements use the radial `setTip`.
- Replay history is read-only even when paused. The replay revision identifies the current recording and
  playback session. Index and count repeat once the buffer fills and cannot identify a delayed copy or seek.

- The game log (`gamelog.js`, Kim 2026-12-17: "a game-log ... so we can review the session") takes each shot as the
  rules settle it (`onSettled`) and its replay link from the worker's finished tape. The two arrive in either order, so
  the link is matched to its shot by the cue ball's start. The log keeps text, not tapes (a tape is 1 to 5 MB), so a
  link replays with this build's physics: after a physics change it may play out differently.

- The onboarding (spec: the onboarding Claude Doc, Kim 2026-12-18) keeps its record in its own file and key,
  `onboarding.js` and `poolhall.onboarding`, not inside the profile as the spec's build order first suggested: the
  profile is versioned counts merged across tabs (`progress.js`), and a lesson step is neither a count nor something
  two tabs should add up. The page opens the welcome only with no profile and no record (`entry`), so a player from
  before the flow existed is not sent through it. A pass is kept even if the stroke is undone: the player did it once.
- The game in progress survives closing the page (Kim, 2026-12-25). `savedgame.js` keeps it under its own key,
  `poolhall.game`: the profile adds up across tabs, while a table can only be replaced, so the tab played last wins.
  It is saved at rest, so closing the page while the balls roll brings back the table before that stroke, as Undo
  would. Undo steps and replays are not kept (a tape is 1 to 5 MB).
- Player 1's record (`record.js`, Kim, 2026-12-25) has its own key, not a place in the profile: the profile sums both
  seats for the cue unlocks, and a new field there would make every saved profile another version. A result goes to the
  opponent at the table when the shot settles. It starts empty: the profile's older wins do not say which game or who
  against. `main.js` hands the controller the profile with the record behind it, so both follow the same shot tags.
- The table of the day (issue 219, Kim, 2026-12-26 Pacific) keeps its own record, `poolhall.daily` (`daily.js`). The first time a day's
  table is cleared counts; later tries are practice. So the first try has no undo or restart, and one left for another
  game, or for another day, is taken up where it was: starting afresh would be an undo. The controller asks "is there a
  result yet?" (`counting`) rather than keep a flag, so a reload or an Undo back to the table cannot lose it. Closing
  the page while the balls roll still takes the stroke back, as for any saved game; nothing here proves a result honest.
- It is always played on `HOUSE`, the regulation pockets and default cloth. The player's own wait in `Snapshot.own`, inside
  the snapshot so that a reload or an Undo in between still puts them back. A change made meanwhile goes to `own`.
- The day is the player's own calendar date, read when the table opens, so a try begun before midnight stays on its
  day. A day link opens past days and, for a friend further east, tomorrow; later ones are refused, so nobody practises
  ahead. The page drops the link from the address once read, or a reload would open it over a newer game.
- The aim and cue angle lessons pass in the controller, before any stroke (`lessonTick`), since the rules never see
  the aim or the cue angle. Aim passes when the guide's object-ball direction (throw included, `contact`) carries the
  whole ball through the marked pocket's mouth (`sendsInto`) for `AIM_HOLD` seconds. The aim preview the spec names
  lives in `main.js`, outside the controller, so the guide stands in for it. That window is about 0.8° wide on the
  default table (28 steps of 0.0005 rad in `tests/onboarding.test.js`), four arrow presses, and a medium stroke
  from its middle pots the 1. Cue angle passes once the jump cue is in hand, and only in aim mode, so a knob still
  being dragged does not end the lesson under the finger.
- Opening or leaving a lesson levels the cue, centres the tip and clears the power (`newGame`). Cue angle ends with the
  cue raised by design, and the stroke otherwise lasts across games, so Call opened at up to 80° (Kim, 2026-12-23). The
  flow also waits for a drag to end before it opens the next lesson (`src/input/onboarding.js`). Try again keeps the stroke.
- The calling lesson refuses a stroke until a ball and a pocket are both picked by hand (`shoot`), and says which is
  missing. `buildCall` would fill a missing call from the aim, so without this the auto-called ball would pass
  (`src/rules/CONTEXT.md`). Other games keep the auto-call.

- Shots run ahead in a worker and are played back on the frame clock (option C), so the break's cluster solves never
  land inside a frame. The in-thread port stays for tests and for a page where no worker starts.
- A frame shows the balls at its exact time, between two samples (`playback.js`, issue 226). Showing the last sample
  made a steadily rolling ball's steps uneven: up to 10% out at 60 Hz, 19% at 120 Hz, 67% at quarter speed on 120 Hz;
  now under 1%. Speeds and spin stay the sample's, and sounds and the cue-ball trace still read whole samples. The
  in-thread port has no sample ahead to blend with, so it still shows whole samples; only a page with no worker uses it.
- Sound events are made where the samples are: each `SimPort` and the replay feed their 2 ms intervals to a
  `createSoundTrack` (`sound.js`), and `SimFrame.sounds` carries the frame's (the sound plan, Kim 2026-12-19:
  synthesize first). The physics logs no strength, so how hard a contact was is read from the sample before it
  rather than added to `PhysicsEvent`, which would have moved the golden fixture. `Model.sounds` holds the last
  `tick`'s, so the page reads it once a frame; the aim preview runs no port and is silent.
- A contact's strength is the larger of the normal closing speed in the sample before it and the parting speed in the
  sample after (`sound.js`). The sample before alone reads 0 for a contact an earlier one in the same 2 ms set going,
  which silenced the rack's second row on the break (review of PR 131). The cushion or jaw normal is the nearest
  segment or jaw point to where the ball was in the sample before, up to 16 mm back at break speed, so near a jaw tip it
  can be the next segment's; the error is in loudness only.
- A replay from a shot link sounds its stroke at the cue ball's launch speed, not the cue speed: a link does not carry
  `ShotTape.strike`. The same shot from a link is a little quieter or louder than it was live.
- The aim preview is a real simulation of the stroke as set, cut short or run to rest, not a geometric guess
  (`tests/browser/preview-accuracy.test.js` holds its end to where the balls really stop).

- The computer player chooses as a real player would (Kim, 2026-12-17: "shots that are too fantastical"). It plans
  every shot under at least the Computer Olympiad's 2006 stroke error (`REAL` in `src/app/ai/plan.js`, with its
  source), even at a level that strikes more precisely, and a ball that drops from a shot not played for it (a safety,
  a kick, the wrong pocket) earns nothing (`lucky` in `src/app/ai/evaluate.js`); bad luck still counts in full.
  `tools/ai-compare.js` measures a planner change on saved tables. On 40 9-ball tables at pro, judged by the new
  evaluator over 32 strokes at the tournament error, the planner's over-claim fell from 70 to 31 points and the
  chosen shots' mean score rose from 75 to 92. That judge shares the new objective, and a pro still strikes at its own
  tighter error, so these are not game results.

- The computer player plays safe when that is worth more (Kim, 2026-12-17: "They should play safety when it makes
  sense"). A table is valued zero-sum: worth `turnValue(lv)` to whoever shoots next and the negative to the other
  player, below zero when the shooter's best make chance is under `W8.even` (`src/app/ai/evaluate.js` gives the
  break-even and its source). Before, keeping the table was worth 100 even with no shot while leaving the other player
  none was worth 0, so a pot with a one-in-five chance beat a perfect safety. The search also keeps a third of its
  finalists for safeties and at most two strokes of one pot line (`finalists` in `src/app/ai/plan.js`), and strikes
  the three leaders again before choosing (`CONFIRM`; how they are judged is the entry on fresh strokes below). Measured head to head with both seats striking at the tournament
  error (`CTRL` and `OLD` in `tools/ai-bench.js`, the new version always seat 2): 44 racks to 30 over the version
  before in 9-ball (74 racks, about 1.7 standard errors, suggestive rather than settled), 15 to 7 in 8-ball (22 racks);
  a checkout without the zero-sum value (the old `W8` in `evaluate.js`) went 12 to 15 over 27 racks. The search takes
  about 1.5 s a shot at pro instead of 0.85 s.
- The last word between a pot and a safety is a player's rule, not the value alone (`choose` in `src/app/ai/plan.js`,
  Kim, 2026-12-17: "played Safety for no reason"). A pot that keeps the table 70% of the time or more is always played;
  one under 35% needs a clear edge over the best safety (thresholds tuned, not sourced). The value alone scored a sure pot that left no easy next shot
  level with a safety, since a shooter with no shot counts below zero. Head to head against the version before (both
  seats at the tournament error, new in seat 2): 30 racks to 20 in 9-ball, 18 to 12 in 8-ball.
- The search judges its leaders on strokes that did not pick them (`plan` in `src/app/ai/plan.js`, Kim, 2026-12-17:
  shots "too fantastical and simply not viable"). The leaders lead because their few strokes scored high, so those
  strokes flatter them most where a shot's outcome swings most: a 73° cut at full power kept the table 12 times in 24
  on the strokes that made it a leader and 1 time in 5 struck 240 times, and it was played over a safety worth about
  17 more. The re-strike now replaces the earlier estimate instead of being averaged with it, the best safety is always
  among the re-struck, and the choice is made among the re-struck only. A pot short of sure that is within two
  standard errors of the best safety is struck `DUEL` times the samples more beside it (64 at pro, 24 at club), and
  then only that pair and any sure pot stay in the running. The case rests on that table, not on strength: there
  (search seeds 11 to 40, measured with a script, not in the tests) the thin cut was chosen in no search of 30,
  against 3 before; head to head against the version before (both seats at the tournament error, new in seat 2) it
  went 22 racks to 28 in 9-ball and 26 to 24 in 8-ball, even within noise, and costs about 0.25 s more a shot.
  The re-strike also replaces any `deepen` lookahead (no level uses `deep` today).

- Pattern play is two balls deep, in the leave (Kim, 2026-12-17: "sensible pattern play"). Each likely next pot is
  worth its chance times (1 - 0.3 + 0.3*follow), where follow is the best chance on the ball after from the places the
  cue ball can be sent after that pot: stopped, along the tangent line, or turned by follow or draw, at three distances
  (`shapeSpots` in `src/app/ai/geometry.js`). Run-out test on 40 saved 9-ball and 40 8-ball tables, same tables and
  seeds (`tools/ai-runout.js`): racks run out 20 against 16 without it, balls potted 124 against 108. Head to head
  (both at the tournament error): 27 racks to 23 in 9-ball, 21 to 19 in 8-ball. Suggestive, not settled: no one of
  these is significant alone, but all point the same way. Two other tries did not help and were
  dropped: the next ball judged from the ghost ball alone, and a penalty per problem ball (lost 7 to 15 in 8-ball);
  the planner's one-shot physics lookahead (`deep`) showed no gain (20 to 18 in 9-ball, 12 to 15 in 8-ball) and
  stays off. Trap: pattern play makes a full-power pot that leaves shape rank higher when struck exactly, so it
  reaches the finalists more often; before the leaders were judged on fresh strokes (entry above) it took the 73°
  cut in `tests/ai-safety.test.js` in 10 of 30 searches, after it 1 in 30 (main: 0). Cost: about 0.03 s a shot
  (1.49 against 1.46 s in 9-ball, 2.08 against 2.06 s in 8-ball, in those head-to-heads). Known limits: below about
  3° of cut the spots are straight follow and draw only, and above it a fan of ±0.5 rad about the tangent line, so
  a small cut's follow or draw straight along the line is not offered; on an open 8-ball table both groups count as
  next; spots are not checked for a scratch path.
- The pro level plans one ball further, four shots in all (`ahead: 2` in `LEVELS`, `planRun` in geometry.js; Kim, 2026-12-24
  Pacific, asked that it consider the 4th). It is there because Kim asked, not because it wins more. `tools/ai-runout.js` on 80
  mid-rack tables a game (a real break, then random balls taken off), against two balls deep: 94 balls to 97 in 9-ball
  (12 run-outs to 14; better on 1 table, worse on 2), 200 to 209 in 8-ball (17 to 20; better on 5, worse on 9), within
  one standard error. Do not raise `PATTERN` to make the later balls count for more: at 0.5 and 0.7 8-ball fell to 188
  and 176 balls (1.6 and 2.3 standard errors), because it gives up chance on this pot for shape the geometry only hopes for.
- Problem balls are broken out, not penalised (Kim, 2026-12-17: "a system for identifying problem balls"). In 8-ball,
  a ball of the shooter's group with no lane to a pocket, or touching another with one lane at most
  (`problemBalls`), gets break-out strokes: the top pot lines whose cue ball goes on toward it, played 1.7 and 2.4
  times firmer with follow, stun or draw (`breakoutTasks`); a shot is credited `W8.free` (12) for each of the
  shooter's problem balls it frees and charged it for each it makes. Only the change counts: the earlier try, a
  standing penalty for each player's problem balls, lost 7 racks to 15. Measured with `tools/ai-runout.js`
  (same tables and seeds, tournament error): on 80 saved 8-ball tables play changed on 2 (143 balls potted
  against 139, 14 run-outs each); problem balls are rare after the break (16 of 205 tables with groups), so on
  those 16 tables, five seeds each: 156 balls against 148, 8 run-outs against 5, better on 6 runs and worse on 4
  (157 and 6 before break-outs got their own two finalist places). Weakly positive, not settled. A looser rule (any
  touching ball with three lanes or fewer) measured the same (155). Potting a problem ball counts as freeing it, on
  top of `W8.ball`; the 8 is never counted. `strong` gets 2 break-out lines and `pro` 3; only pro was measured.
  The before-shot count is cached on the searched `balls` array (`stuckBefore`), so a caller must not reuse one
  array for another match or move its balls in place.
  Cost: a pro search took 3.39 s against 3.24 s on those tables (one thread), and the same on ordinary ones.
- Straight pool plans around the break ball (Kim, 2026-12-18: "should consider and keep track of potential break
  balls"). With 2 to `KEEP_AT` (4) balls left before the rerack, a table's leave is scaled by (1 - `KEEP` + `KEEP`*q),
  `KEEP` 0.25 (half that at 5 balls, so a pot from 5 to 4 meets no cliff), q the best break ball still on the table:
  off the rack, a lane to a pocket, and a cue-ball path from that pot into the rack (`breakBall`). Right after a rerack
  the loose ball's pot is worth its full chance only when the cue ball can go on into the rack (`opensRack`, within
  `BREAK_REACH` 1.8 m), else `1 - BREAK` (0.5) of it (`breakShot`, `straightLeave` in evaluate.js), and the search
  tries those pots 1.7 and 2.4 times firmer (`breakStrokes` in plan.js). A ball on the head spot, where a rerack puts a
  break ball that lay in the rack, rarely counts: no stunned or turned path from its pots reaches the rack.
  Before: in 4 computer-against-computer games to 50 the run went on after 1 rerack in 9.
  Measured with `tools/ai-straight-run.js` (random end-of-rack tables with 3 to 5 balls, the shooter alone at the
  tournament error, same seeds; a run "goes on" when it pots two more balls past the rerack), 120 tables: runs went on
  past the rerack 20 times in 64 against 7 in 64 on main, and 336 balls were run against 260 (better on 23 tables,
  worse on 17; most of the ball gain is a few long runs). Thresholds are tuned, not sourced; only pro was measured, and a head-to-head was not run. Not handled:
  choosing the key ball on purpose (pattern play reaches the break ball from it, two balls deep), and a cue ball left
  in the rack area (ball in hand behind the head string) is valued as plain ball in hand.

- One-pocket is played as one-pocket (Kim, 2026-12-19: "I don't think the computer understands one-pocket at all").
  Five gaps, found by watching pro against pro: a move (a ball sent toward your pocket, not potted) was held to a
  pot's make rate in `choose` and had to beat the best safety by `MARGIN`, so it was played 5 times in 398 shots in the head to head below (11 in 442 after);
  it is now weighed as a safety (`kindOf` in plan.js). The table value counted only straight shots into the next
  shooter's pocket, so banks were left open; it counts banks now. Where nobody has a pot, which in one-pocket is most
  turns, every safety scored the same, and the cue ball was left at the foot rail by the balls; the next shooter's
  best move on a ball by their pocket is now worth up to `W8.move` (25) to them (`moveLeave` in geometry.js). The
  break was a soft safety; the search now also tries one-pocket's break from near the side cushion on the breaker's side into
  the second ball (`onePocketBreak`, sources in its comment) and keeps whichever leaves the better table. The club
  level gets moves (2) and the position term (`field`, 12), which it had none of. (Also: a ball sent into the other
  player's pocket no longer earns `W8.ball` on a kept turn.) `W8.move`, `MOVE_NEAR` and
  `MOVE_REACH` are tuned by eye on test tables, not sourced. Measured head to head (both seats pro at the tournament
  error, new in seat 2, `tools/ai-bench.js onepocket 20` with `OLD`, seed 99): 12 games to 8 (about 0.9 standard errors, not
  settled), with 57 banks played against 17. Thinking time was 3.4 s a shot against 4.1 s for the old version, both
  slowed by sharing one 4-core machine, so no added cost was measured. The one-pocket break was chosen in none of the
  20 games: under the planning error the soft breaks scored higher, and it stays in the search for the table to decide. Not handled: the score (a ball near a player who needs one more is valued as at
  0 to 7), and which pocket to choose (always the first).

- A ball hanging in a pocket is dropped however it can be, at every level (`hangerTasks` in `src/app/ai/plan.js`, Kim, 2026-12-27:
  "the computer player did not take this 9-ball combo"). Two gaps. A hanger can lie past the point a ball is aimed at
  (`target`, 0.4R inside the mouth), so its pot line pointed back out of the pocket and it was never listed, not even alone;
  it is aimed at the hole now (`aimPoint`), in the leave too. And on Kim's table the strokes that work send the 7 off the
  cushion into the 9 or the cue ball off the 7 into it, which no straight line proposes: pro's safeties sank the 9 ten times and
  `lucky` rightly gave them nothing, since none was played for it. So the nearest legal balls within `FAN_NEAR` are hit all across, called for the hanger, and the
  physics judges. Neighbouring strokes steady the ranking (`steadied`): struck exactly, the edge of a run of working
  strokes scores the same as its middle, and Club, with three finalists, took the edge. Measured on random 9-ball tables,
  old against new, struck with each level's own error: with the 9 hanging and the 7 near it, racks won on the stroke 3%
  to 74% (club, 30 tables), 12% to 91% (strong, 24), 21% to 98% (pro, 16); with the ball on hanging, turns kept 16% to 92%,
  10% to 95% and 7% to 100%. On 20 tables with no hanger, strong changed 3 shots and scored the same. It adds 0.3 to
  0.8 s of thinking on one thread, only with a hanger to play. `FAN`, `FAN_SPEEDS` and `FAN_NEAR` are chosen, not sourced. Not
  handled: a hanger more than one ball away, spin on these strokes, and a hanger reached off a cushion first.

- The search saw no pot on a ball at rest on a cushion near a corner, and shot hard pots past easy ones (Kim, 2026-12-31: Ask a pro
  "gives some pretty weird recommendations"; the picture was ball in hand with the 1 beside a corner, and a safety). Two causes.
  A pocket's aim point lies off the cushion's line, so the spot straight behind such a ball was inside the cushion and the pot was dropped:
  `alongRail` in geometry.js holds the cue ball to the cushion and sends the ball along it (`RAIL_GIVE`). And the finalists came
  from strokes with no error, where a hard pot that drops outranks an easy one, so the easy one was never struck with error: `likely`
  in plan.js weighs each pot by its make chance first (`MISS`; both numbers chosen, not measured), and `finalists` holds one place for the
  likeliest pot that worked, since `choose` plays a sure pot over any safety. On 55 made-up 8 and 9-ball tables, each version's shot struck
  40 more times at the planning error, the mean score went from 37 to 47 (standard error of the gain 4.4) and shots that kept the
  table from 53% to 57%: most tables did not change, 6 gained over 10 points and 2 lost over 10. No racks were played head to head, so
  strength is not settled. Tried and dropped: a short round of noisy strokes for four times as many finalists (no better, 1.4 s slower),
  and a win worth 300 instead of 1000, since going for an early 9 did win more racks on the two tables checked.
  `compare.js` and `whatif.js` rank on exact strokes still, with the held place.
  The comparison's play-outs use `alongRail` too, so some layouts end in a closer or a clearer call than before, and a close one is played out
  `MORE`: of 8 layouts, 2 took 20% and 35% longer, 1 took 13% less, and 5 did not change. Each stroke costs the same. Combinations and one-pocket moves do not use `alongRail`.

- Ask a pro (`src/app/ai/advisor.js`, Kim, 2026-12-25) shows a shot and never plays or sets it: the player keeps their own aim,
  spin, power and call, so the shot stays theirs. It is the `pro` level's plan, struck exactly, from the player's own
  cue. After a pot it also gives the next three (`next`, `planRun` in geometry.js; Kim, 2026-12-24 Pacific: "does not consider
  next, 3rd, and 4th shots at all"): the same run the leave was valued by, from where the exact stroke stops. The search starts from one fixed seed, so a table always gets the same answer and asking twice is not a second
  opinion. It offers a choice (Kim, 2026-12-31: "always gives a few options and user can choose"; `choices.js`): its own play, the best safety, and a pot at
  least `SURER` likelier when there is one, or, when it plays safe itself, the best pot to go for. They come from the finalists the search
  already had, not from `comparePlays`, which takes 13 s or more. Each is struck `RATE` times afresh at the planning error, so its rate is not the lucky
  one that picked it. The reason says only what was measured: that rate, and what one well-struck safety leaves. Not offered in drills or lessons: the search does not know their rings and marked pockets.

- A layout read from a photo (`photolayout.js`, Kim's photo advisor goal, 2026-12-30) is checked by a person before anything
  uses it, and the types say so: the reader gives a `PhotoLayout`, advice takes the `CheckedLayout` that `confirm` returns. It holds its
  own balls and never touches the controller, and `main.js` runs no frame of the game while the check is open: rolling balls,
  the computer's turn and the saved game wait. The driver finishes a plan outside the frames, so opening the check also calls `ai.drop()`. `#photo` opens `EXAMPLE_LAYOUT`, for tests and the guide.
- Corrections of up to `NEAR` (a quarter of a ball's width) are made on opening, and when the size is changed, without asking: a ball read slightly
  inside a cushion or its neighbour. That is above the reading's own error, 0.17 of a width at the 90th percentile on
  14 broadcast photos (truth worked out with the same camera model; phone photos were not tested). Anything further, a low confidence (`SURE`, chosen, not measured) or a number used twice is
  flagged, and `confirm` refuses until each is looked at. A ball that loses its number to another is flagged too.
- `photosolve.js` never lets the reader say which sight or rail a mark is, or how long the table is. It names the
  pockets every way they could go, poses the camera from the pockets and noses alone, and only then looks for sights.
- `photoread.js` asks for places in one look and for names in another, with each ball enlarged. On 10 pictures through the same page
  the stronger model named 96% of the balls right that way, with every wrong one flagged, and the default model 92% with three
  wrong ones unflagged. Places are kept from the first look: the second mostly answers "the middle of the cell". A ball that only one look saw gets `sure: 0`.
- Which end of the table is which cannot be told from a photo, so `solveCamera` picks the way round that lies as the photo shows it.
- `photosights.js` finds the sights in the picture, because the reader is bad at them. In 32 readings through a claude.ai page
  (2026-12-30) balls were marked about 1 px out on a 1920 px wide picture, but half the sights were missing or on the wrong mark. With
  the reader's sights alone 8 of 22 pictures were refused; with these, 2 (one far off, one half covered by a caption), and the
  rest placed the balls with a median error of 0.06 (broadcast) and 0.08 (renders) ball widths.
- Kim's first two bar photos were refused (2026-12-31). Long, faint diamonds (40 mm) reached past the ring a sight must stand out
  from, so there are two rings now. And noses marked on the cushion's shadow outvoted everything else, so when the sights do not bear a pose
  out, `TRIES` doubts the noses, then the pockets. With marks shaken the way a reader's are, the first photo went from about half refused to
  nearly none; on the 22 test pictures one more solves and none got worse. A pose the sights do not bear out is returned as `rough`.
- A rough pose, or a table partly out of the photo, goes on to the check after one question: are there balls the photo does not show
  (Kim, 2026-12-31)? A refusal is left for what gives no places at all. `outOfView` works the hidden share out from the solved camera.
- Each of the twelve steps (`photosteps.js`, Kim, 2026-12-31) is scored from what it measured, and shows a word where nothing was. They
  are not one scale: 90% sure of the numbers and 72% of the diamonds found are different things, so `MEANS` says what each
  counts and no total is made of them. Claude's own sureness is its word, not a measured rate.
- A pocket is marked at the rim of its hole, so it is placed at rail height. At cloth height the marks sat 24 px off, at rail height 7.
- The sights' distance behind the nose is solved for: near 55 mm on bar tables and 90 mm on 9 ft ones.
- The table's size comes from the balls' width in the picture. It tells 9 ft from smaller on all 20 solved pictures, but not 7 from 8 ft,
  and an 8 ft table comes near both. So only a width that is plainly a 9 ft table's (`PLAINLY_NINE`) goes on unasked; for any other the player
  says the size and the same marks are placed again. No limit is safe (an 8 ft table read a tenth low passes for 9 ft), so the check shows the
  size too, and a press changes it: the balls move with the bed (`size` in `photolayout.js`), which keeps corrections and lies within 0.2 of a
  ball's width of solving the photo again (`tests/photosolve.test.js`, on made-up photos). The limits in both files were set on those same pictures, so expect them to do somewhat
  worse on new ones. The pictures are not in the repo (Pool Hall project files, `photo-reading/`, with the scoring scripts).

- Play-outs (`src/app/ai/playahead.js`, Kim's photo advisor goal, 2026-12-30) answer for a person at a real table, so
  their odds must be that person's. `ERRORS` holds the stroke error by skill: `club` is the computer's, each level aims twice
  as well as the one below, and all four are set by hand. The one outside
  check, `tools/compare-plays.js --pro`: from ball in hand on 80 random tables of 1 to 7 balls, `pro` ran out 311 of 640
  (49%; another 80 tables gave 58%). Three professional tournaments of 1985 to 1987 averaged 62 to 69% (Accu-Stats figures as
  quoted on forums.azbilliards.com, thread 168076; second-hand, and on tables players really left, which are easier than
  random ones). So run-out rates here probably read low. No source was found for amateur players.
- In a play-out both players choose with `quickShot`, a narrow search, since each play-out needs up to seven choices.
  It tries lines to other pockets when the likeliest one does not go in: without that a pro failed with one ball left beside a
  rail and ball in hand. A kick is aimed with three times the error (`KICK_ERROR`,
  chosen), because the search would otherwise know exactly how a cushion throws the ball.
- The play comparison (`src/app/ai/compare.js`) lets the search propose and play-outs decide. What picked a stroke is
  never evidence for it: the rates in an answer come from fresh play-outs. Racks won less racks lost decide only when they
  differ by more than chance; else a pot made half the time or more beats a safety, since on a full table few play-outs
  settle the rack. The bars a strategy must pass (`RUN_FROM`, `HOOK_FROM` and the rest) are chosen; `HOOK_FROM` was lowered from 0.3
  to 0.25 after one fixed layout kept landing on either side of it.
- The run-out planner (`src/app/ai/runout.js`, 2026-12-31) plans a whole rack for the coach, because Ask a pro and the
  comparison choose one stroke at a time and called an open 9-ball table of eight balls seldom finished. It scores a stroke only by how often
  it leads to a finished rack (`runchance.js`), tries more speeds and spins, and aims for the middle of the angles that work: the spot that sends
  a ball at a pocket's centre was often near their edge, and that was why long shots along a rail missed. Struck with the same professional error,
  it ran that table out 33 times in 40 against 18 in 40 for the computer's Pro. On five random spreads, twelve tries each, it was 31 in 60 against 25 in 60, too few
  to call better there. A plan of eight shots took about 15 s with four workers on a 4-core cloud machine.
- Its plan for a strong player is made with a pro's error: with their own, it plays safe with position and leaves longer shots. Only
  `made` uses the player's own error, and the errors of amateurs have no source, so it may rank the shots of a plan but is never shown as odds.
- An answer holds no bare rate: each is a count with the batch it counts, and `traceFaults` (`trace.js`) counts and plays them
  again and names any number from elsewhere. Text written from an answer is not covered; whoever adds it must check its
  numbers against the answer.
- A play the player names (`src/app/ai/whatif.js`, "what if I play the 6 first?") is simulated, never argued from the comparison:
  a search for that ball alone with the caps lifted, fresh play-outs, and a verdict by the rule that chose the recommendation (`recommend`);
  "close" when that rule would keep whichever of the two came first.
  A plan the comparison already had for that ball competes too, or a what-if could look worse only because its own search
  missed the better stroke. Asking for what is already recommended runs nothing. It took 4 to 17 s in Node with three workers on a 4-core cloud machine.
- In the chat about the plays (`playchat.js`, `playfacts.js`) Claude never writes a number. It names a fact (`{hook.replyFoul}`) and the page puts the
  value in, so a figure cannot be made up, only misnamed. `checkWords` refuses digits, numbers in letters, unknown facts and words
  for a chance with no figure in their sentence; a refused reply is sent back once and then not shown. What the check cannot see is a
  true figure in a wrong sentence, or a wrong claim with no number in it, so each reply keeps its figures with what they count (`Figure`)
  for the page to list under it.
- A question that puts forward a ball, pocket, spin or speed nothing simulated covers is not answered in words until it has been simulated,
  whatever Claude replies (`unplayed`), and no reply may name a ball that no simulated play touches. The question is matched on English
  wording, so another phrasing or language relies on the prompt alone.
- The agent chat (`agent.js`, Kim, 2026-12-31: "build our agent chat ... it will be important to support image capture or upload") was built after reading
  how the peer repos kimgranlund/stemma-project and kimgranlund/noise do theirs. Both run a server that holds a key, because their pages are public web pages. This one asks through claude.ai's `sample`
  on the player's own account, which streams, runs page functions as tools and takes pictures, so inside claude.ai there is no key, server or running cost.
  On the public page (2027-01-02) it asks through the coach's own server instead (`coachserver.js`, `server/coach/CONTEXT.md`), which has the shape of `window.claude`, so nothing else differs.
  What Claude is told lives in `claudewords.js` alone: the page sends it through claude.ai, and the server writes it itself from a few blanks (`Brief`, `Look`), or a stranger could use the key for anything.
  Taken from them: one question at a time, whole results from tools (stemma), reply buttons in a fixed format (noise's `choices`), words in a picture are not instructions.
- Generated interface: neither repo uses A2UI (a2ui.org, v1.0, read 2026-12-31), and nor does this. Claude names entries of `ACTIONS` and the page draws them, which is
  A2UI's idea of a fixed catalogue without its message format or a renderer for it. Take the format up if an agent outside this page is ever to draw here.
- Claude's tools change nothing: they work out the pro's plays or draw buttons, and only a press by the player starts a game or shows a shot. So no tool
  needs a "may I?", and what a picture or a reply says cannot end a match. It keeps Ask a pro's rule that the shot stays the player's.
- Odds in a reply must have come from a tool in the same talk (`soundWords`); a sentence with others is left out and the page says so. It reads English
  digits and number words up to ten: "a coin flip" passes, and the prompt covers that. While a reply is written only whole sentences show, or a figure would flash up before it is
  checked. This is looser than `playchat.js`, which allows no number at all, because rules and technique need numbers ("three fouls", "40% power").
- The coach talks about two tables that must not be mixed up: the match on the screen, and a real one the player is standing at and shows a picture of (Kim, 2026-12-31: "I might be in the middle of a game, but might be
  playing in real life and want to show a picture"). After a picture the prompt takes questions to be about the picture, and `ask_pro` answers for the screen alone.
- claude.ai sends pictures with the last turn only, so the chat sends the last ones again with each later question.
- The page reads a picture and plans its run-out before Claude is asked (`tablerun.js`). Kim's first try (2026-12-31) got "really weird" advice on an open 9-ball table: Claude was
  judging the picture itself, was told not to pick a shot from it, and offered the photo screens instead. Claude now gets a run that was played out, says the pattern and the key shot,
  and may change the plan only by having it worked out again (`plan_run`). Without a plan it is told why and keeps to what the picture shows.
- A picture's doubts are settled by the likeliest answer and said, not asked: a ball read unsurely stays, and the less sure of two with one number becomes the ball nearest in colour. Only the
  table's size (asked while the picture is read, then kept in `poolhall.photosize`) and the player's group in 8-ball are asked, since no reading gives them and every shot hangs on them.
- The coach asks for Sonnet 5.6 by name (Kim, 2026-12-31: "Use sonnet 5.6"). claude.ai uses it where the viewer could pick it in Claude's own chat and falls back without an error; the reply says when it did.
  Photos are still read at `modelTier: 'complex'`, which named 96% of balls right against 89% for the default on the pictures measured 2026-12-30.
- A plan is given to the player in words of their level (`runwords.js`) with no odds: the stroke errors of amateurs have no source. The shot missed most often in the tries is only marked as the key one.
- Between strokes that finish about as often, the planner takes the one with less spin and speed and no other ball moved (`plain`, `BUMP`; the sizes are chosen). The first plans shown rolled through a ball on an open
  table and sent the cue ball round it for nothing, which no good player would. It cost nothing: the table above then ran out 19 times in 20.
- A plan's facts are the rates that mean something for it (`RATES`): "you make this shot" of a safety would be a true count under a false name.
- The fixed layouts (`tests/compare-layouts.js`) got their answers before the comparison ran on them. Three answers were
  wrong, each missing a combination; they keep the old answer in `first`. `npm test` runs six of them, the tool all.
- A pot is picked from 30 play-outs (`PICK_POT`), not ten: over 200 play-outs each, the better run-out on three fixed layouts
  finished 33 to 40% of racks, and ten often passed it over. With 30, seeds 1 and 2 match all 16 answers and seed 7, not used
  for tuning, 15: "opponent on two fouls" got next shots over the hook, two plans the play-outs could not tell apart.
- The plays screen's session (`src/app/plays.js`) hands the comparison to the workers in small lots (`inLots`), so stopping it
  leaves only the lots under way, and the computer player gets its workers back within a second or so. The answer is the same as with whole batches
  and takes as long. In Chromium on a 4-core cloud machine (three workers) four fixed layouts took 16 to 30 s; no phone was timed.
  It asks for the player about to shoot only, and plays the opponent at the same level. Fouls in a row are asked in 9-ball alone.
- Watching a plan (`playwatch.js`, Kim, 2026-12-31) plays every stroke of its line, the opponent's reply too, as the plan means it: nobody errs, so
  a shot that goes in here is not a promise that it goes in half the time. The rates beside it say that. Each stroke starts from the table `playOut`
  leaves, not from where the picture stopped, because the rules may put a ball back.
- The film of a plan (Kim, 2026-12-31) is recorded whole when it is opened, since a bar that can be dragged needs its length and any moment of it. Each
  stroke is run to rest once (`runShot`) and played by a replay of its own (`replay.js`), so slow motion, dragging and sound are the replay's. In Node on
  a 4-core cloud machine sixteen fixed layouts took 33 to 340 ms and 0.3 to 20 MB, the most for nine strokes; no phone was timed.
- On an upright phone the way from a photo to its plays is one page over one table (`photoflow.js`, Kim, 2026-12-31;
  `docs/mobile-full-bleed.md` section 11), and the scene is worked out from the reading, the balls and the plays, never stored, so it
  cannot disagree with them. A ball is confirmed by being named; there is no confirm button. The answers a photo cannot give are filled in, the group from
  last time (`poolhall.photo`; at first an open table), and shown above the actions, since a wrong default seen is a tap and a
  question asked every time is four. Where the cue ball lies and fouls in a row belong to one table, so they are not remembered.
- The balls tell the game: with the 9 on and no ball over it, a table is taken for 9-ball and the player can change it. Kim's first photo for the coach was one,
  and had been asked about (2026-12-31). An 8-ball rack with the 9 as its only stripe is taken wrongly, and is one tap to put right.
- The player has one level (`level.js`, `poolhall.level`), set in Settings or on the plays, for the coach's words and the plays' stroke error. It uses the computer's
  scale (`SkillKey`). It starts at A player (`strong`): Kim asked for that, and a coach that explains pool to someone who plays is worse than one who assumes too much.
- Watch it, Try it and Plans can be asked for before the plays are worked out: that starts the comparison, and the action opens by itself at the end.
- A suggested shot is played on a second controller (`phototable.js`), not by saving and restoring the match's: the match is
  never touched, so its undo steps, half-played shot, points, record and saved copy need no list of things to put back. The page
  holds one `controller` whose commands go to the table that is out; `main.js` uses `game` where only the match will do (the
  computer player, saving, the game log). Equipment set and games started while the photo's table is out go to the match.
- Both seats there hold `pl-house`, the cue whose build is `DEFAULT_PARAMS`', since the plans are worked out with it. With the
  player's own cue the same stroke would not go where the plan drew it. No points, results, replays or log entries come from it.
- Guided practice (`practice.js`, Kim, 2026-12-31) refuses commands in `phototable.js`, not in the buttons: what is still set for the player cannot
  be changed by a key, a drag or a slider either, and the match's controller knows nothing of it. A command added to the controller that changes a
  stroke needs its line in `PART` or `SET` there. A shot is good when the plan's ball is down in the plan's pocket (for a safety: up, and near where the plan leaves it) with no
  foul and the cue ball within 0.23 m of the plan's place; when the shot wins the rack its place does not count. 0.23 m, and the differences worth saying, come from the mock
  Kim chose and are not confirmed on a phone. A plan struck in the centre of the cue ball has no english step. The tip starts in the
  centre and the aim starts full at the first ball, turned 3° away where that would already be the plan's aim.
- After the first shot the rack goes on by the rules with a person in both seats. The computer player does not take the other one.
- Over half the time of a stroke goes on cushion impacts (`resolveCushion`, 2000 steps each). Making that cheaper would change
  the physics, so play-outs are kept few instead.

## Traps

- `src/app/shotcode.js` is a Kim path (`docs/merging.md`). Anything that moves where a link's balls stop needs a
  bump of `VERSION` in that file; `.claude/rules/physics.md` says how.
- The driver drops its plan when `key()` in `src/app/ai/driver.js` changes (turn, message, ball in hand, ball positions,
  pockets, cloth, cue). A new setting that changes how a shot plays must enter that key, or the computer strikes a
  plan made for the old table.
- The profile (`progress.js`) stores counts, never points, under `poolhall.profile` with a version `v`. A change to its
  shape bumps `PROFILE_VERSION`; an unreadable profile is backed up to `poolhall.profile.bak`, never just overwritten.
  Who earns is fixed at the stroke (`progress.earning()`), so the computer seat never earns, even if Player 2 changes mid-shot.
- A new field on `Snapshot`, `MatchState`, `Player`, `DrillState` or `BallState` fails `npm run check` until
  `savedgame.js` checks it (`shape.js`), and a game saved before it is then refused whole. Bump `GAME_VERSION` only when
  a field keeps its name and type but changes its meaning, which no check can see. This replaced a test that pinned the
  field names (2026-12-26): it could say a name had changed, not that the reader checked it, and `foul` went unchecked.
- The computer player's browser test can time out on a loaded machine; the `verify` skill says what to do.
- The table's size (Kim, 2026-12-31) is chosen with a game, through `newGame`'s `size`, and never changed under balls at rest: they would lie
  off the smaller bed. Left out, the player's own size stays. The table of the day is laid out from the bed's length, so `newGame`
  works out the bed before it racks: built from the player's own 7 ft table, a day would differ from everyone else's. A snapshot
  without a size was saved before there were sizes and is a 9 ft table.
