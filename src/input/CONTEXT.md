# src/input: working here

## Invariants

- Keep pointer focus on the table for shot keys. Capture Tab and Shift+Tab in [index.js](index.js) to mark keyboard navigation. Any pointer press clears it. Modifiers and shot keys can trigger `:focus-visible` during play, so they must never opt the player into the table marks.

- Input imports no other layer at runtime (`tests/boundaries.test.js`); it calls controller and view commands handed
  to it by `src/main.js`.
- `src/input/bindings.js` is the one table of keys. A new key goes there, and the keyboard, the help list and the legend follow;
  `tests/bindings.test.js` fails when two contexts claim one key or a key handled elsewhere is missing from it.
- Step sizes live in `src/input/gestures.js`, and the help prints them from the same constants the keys use.
- The held modifiers live once in `src/input/index.js`, so the table, the keys and the on-table mini controls agree on what a
  drag does now.

## Decisions

- Welcome and Resume wait for a stationary table before changing the saved lesson record. The controller rejects a new game while the balls move.
- A live game change in Settings ends the current lesson. Close its card and cancel any scheduled advance so the new game's score and controls are visible.
- Show me is available after three misses. Lesson examples have no share link. Copy link becomes available again when the player returns to a recorded shot.

- During Call, report the explicit picks after the board updates. Keyboard, touch and pointer changes must replace stale instructions and refusals together. The portrait Player mode gestures require Phone layout, independently of browser full screen.

- Use task headings in [bindings.js](bindings.js) to distinguish shooting from replay and aiming from calling. The first binding of a task starts a group. Keep modifier names platform-specific and cancellation beside release.
- Keep clipboard retries tied to the original recording or log snapshot. Skip clipboard access for an empty log. The log covers recent shots while a replay link always covers one shot.
- Sharing a table of the day result tries the share sheet on a touch screen only, then the clipboard, then a selected field
  to copy by hand: the Claude app's viewer can refuse the first two. Closing the sheet is a choice, so it falls back to nothing.
- Settings can stay open during a shot. Recheck eligibility in the change handler and confirm only the change the controller accepted. The game picker edits a draft until the player starts it.

- A press owns its drag until release. Escape, lost capture, cancellation or leaving the page restores the
  shot and clears the press. The first Escape belongs to the innermost control. Keep its repeats there so a
  menu over replay takes one press to dismiss and the recording takes another.
- The spin face has one tab stop and two native ranges. Give the first an explicit tabindex of 0 for WebKit.
  It takes all four arrows. Both ranges expose both values. Preserve the grab offset on the dot and constrain
  travel on the moving axis before applying the circular grip limit.
- The full-bleed spin button discloses the face. The standard layout button remembers panel visibility.
  They have different lifetimes, so read the active layout before announcing a state.
- While replay owns the table, block live commands at both the controls and the keyboard. Keep native Tab traversal and leave keyboard focus on a chosen speed. A pointer click releases focus so Space resumes replay. A seek holds the
  frame until release. After Escape the native range can keep emitting input until release, so ignore that
  pointer's remaining changes. Retry sends the previously selected link. See the revision in src/app/replay.js.

- Sound is on by default at full volume (the audio layer's master level is 0.6), and M turns it on or off (the sound
  plan, Kim 2026-12-19). Volume is a three-step select, not a slider: a range input would need new chrome CSS for a
  control the Settings rows have no other use for. Input reaches the audio only through the port `main.js` passes
  (`bindSound`), and wakes it on the first pointerdown or keydown anywhere, since browsers keep audio suspended until
  a gesture.
- Pool hall ambience is opt-in. Old sound records still set volume and mute. The welcome, setup and Settings
  switches edit the same preference. Watch the two cards’ hidden attributes so resume and game selection
  share one uninterrupted room and a lesson or match never picks up another table’s shots.

- A plain drag turns the aim by the pointer's turn around the cue ball and never points the cue at the pointer; a stroke
  drag loads power by its distance from the press, in any direction (Kim, 16 Dec 2026: the player drags whichever way
  suits the hand). On a touch screen a press on the drawn cue behind the cue ball pulls it back along the line
  (`onCueStick`, `pullDelta`; docs/mobile-full-bleed.md section 10). A modifier picks another tool for the drag (`toolOf` in `src/input/gestures.js`); Shift makes a step a tenth.
- Full bleed also has a Pull to shoot button (`pull.js`), because the screen cuts the table at the cushions: with the cue
  ball on one, the cue is off screen and a finger has nothing to press or no room to pull (Kim, 2026-12-27). It takes a
  drag in any direction, so it needs no room of its own, and loads nothing in the first `TAP_PX`, so coming back to the
  button cancels. The edge power bar stays dropped (section 10). Lessons hide it: they teach the pull on the cue.
- In full bleed a tap on bare cloth opens this shot's ring round the finger (`ringPlace`; Kim, 2026-12-27: "wherever we tap on the
  table, the controls should appear around it"), with the toolbar at the bottom for the match. The ring holds English, the aim arrows
  and speed, and its middle answers whichever was used (`ring.js`, `pull.js`; Kim, 2026-12-31: "everything can be done from" it;
  docs/mobile-full-bleed.md, section 11). The speed sign starts the same pull as the middle; a tap on it shows the gauge and the power
  steps, the way to shoot without a drag. The cue ball's own tap still opens the larger face, which has the cue angle.
- In full bleed the Menu, top left, holds what is about the game as a whole and the toolbar only this match: Undo, Redo, Replay,
  Ask a pro (Kim, 2026-12-31: "the toolbar is the match UI so should be very specific to that"; `menu.js`, `player.js`). There is no
  More there: speed is in Settings, Copy shot link is in the replay panel, restarting is New game, then Start. The other layouts keep
  the full toolbar with More, which Kim has not judged. The four buttons move in the document, so Tab order follows the eye, and
  comment markers put them back when the layout ends.
- The coach (`agent.js`) opens from the phone's top right corner, the Menu and the toolbar (More on a phone), because Kim may be in the
  middle of a game here or playing on a real table (31 December 2026). It is no dialog: the match stays in sight and is not touched, and the
  game's keys rest only while the chat has the focus. "Take a photo" comes first on a touch screen, and a picture chosen there is sent at once; one added beside the text box waits for the words. The camera is the phone's own
  (`capture`), so the page needs no camera permission; a live webcam would need one more capability on claude.ai.
- A button under a reply presses the control the page already has (`PRESS`), so an action is wired once and its own guards hold: a new game
  still opens Choose a game, and the match is given up only at Start. A picture goes on to the photo reader as the player chose it, not as
  the smaller copy Claude was sent, and the question goes with it to the chat about the plays.
- Settings opened from the Menu carries `data-from="menu"`: it leaves out the rows the Menu holds and shows the Full screen switch,
  the way out of player mode there. Opened any other way it is unchanged.
- The H key and the Controls button open the full-bleed toolbar with no tap to put a ring round, so the bar then also has spin
  and the nudges (`data-shotbar`). Without them a keyboard or switch user would have no shot controls.
- Take `touchstart` on a small drag surface such as the ring's face. After a flick Chromium still counts a scroll, and the next tap,
  on any button, gave no click.
  A tap on a ball, a pocket or the cue ball keeps its own meaning, and a drag only aims. The Controls button and H open
  the bar at the bottom, as do a replay, a choice, a result, a lesson and moving balls, whose cards are laid out round it. A second
  tap on the same spot lands on Pull to shoot, so an undragged press there closes the ring.
- A handled tap cancels its `touchend`, or the browser's own click lands on whatever the tap opened: a ring pushed in from an
  edge puts a sign under the finger, and the click pressed it (seen in CI, only on a slow machine).
- In full bleed no button or label stays on the table during play (Kim, 2026-12-27: "Hide the ui/controls while I play"). The
  first-run hint teaches the tap. A new on-table action belongs with the controls, and `ringAt` must leave room for its row.
- Two fingers dragged together are the finest aim (`pairTurn`), by the point midway between them and at one rate at every distance.
  Lifting either ends it, so the finger left cannot turn the aim at the coarse rate. A stroke already loading ignores a second finger.
- Escape, interruption and releasing the stroke key before the pointer restore the power held at the start of the pull. A touch pull has no stroke key. Use armPx before loading from the bar, the cue or a modifier drag. On the cue, measure only backward travel so sideways drift cannot fire.
- Only an explicit call or an offered pocket choice takes priority over aiming at a marked pocket. Send table names to view.status because the view rotates them once for display.
- A compact toolbar becomes inline when the More button loses its size. Close the popover then and keep the focused action. The phone can also hide the bar without resizing it. Dismiss More then so an invisible popover cannot block shot keys. Keep Tab native and resolve enabled rows on each arrow press because replay and rotation change the available actions. Ignore repeats on playback toggles and keep them for seeking.
- The replay controls use the model from the input frame. During a shot, guard both Replay and its shortcut. Only an enabled scrubber takes over the shot panel. Disable the unavailable replay step using the exact elapsed time and duration because the scrubber rounds its position. A copy receipt also uses the replay area.
- The Settings header sits outside the scrolling .setbody so focused controls stay visible. Reset its scroll when tabs change. Refresh the cue rack when entering Equipment because Play can change the game under an open dialog.
- Use [the shared controls](index.js) to report history changes after the board redraw. This preserves the original ruling on Redo and gives buttons and keys the same feedback. When a decision prevents a shot, reopen the card through the shared choice handler.
- Use the same placement command for a lesson, break or scratch. While armed, accept a tap on the cloth or a drag starting on the cue ball. Explain other drags without firing a shot. End placement on either Call pick. Map the release before clearing the placement layout because it resizes the full-bleed table. Otherwise, tapping the cue ball on a full-bleed phone opens spin. Calling an object ball pins it independently of the aim line.
- Keep the placement zone on `data-placing` while armed. Only unrestricted placement needs Cancel to clear both ends of the table.
- Remember races and points separately until the shelf closes. The lesson records where the soft stroke stops before the retry replaces the balls.
- Show Settings feedback inside the open dialog since background content is inert. A new log copy or closing Settings invalidates earlier requests. Retry keeps the failed text and count. The ball set and cue ball dots are independent preferences.
- On a phone in the full-bleed layout a tap on the cue ball opens the spin control beside the ball, with the named spins
  (`quickTip`, `facePlace`; docs/mobile-full-bleed.md section 10, step 4b). So with ball in hand a press on the cue ball
  holds it and only a move past the tap distance places it: a tap must not jump the ball toward the finger.
- Fit the spin face on the longer side of the cue before placing it. A viewport clamp alone can cover a mid-table
  ball. Reuse the portrait grid if the stack overflows and put the referee message at the freer screen edge.
  Measure on open and table resize, so the controls follow the table even when a drag defers its resize.
- In the Spin and Cue angle lessons, leave room for the measured lesson card, its actions and the referee.
  Refit when the instructions wrap. A lesson change closes the previous face. On short landscape screens,
  bring the taught control into view on a cue-ball tap, even when the shot panel was closed.
- In both layouts a tap on an object ball aims at it full, and a tap on a pocket's mouth after that aims the cut
  (`fullAim`, `cutAim`: geometry only, no throw or squirt, so a cut aimed this way can still miss by the throw). A finger
  drag there is the lever (`leverTurn`): the drag's turn around the cue ball at 0.2° to 0.02° a point by its distance,
  so coarse aim came only from tapping a ball (step 4c). A quarter turn far from the ball then took about 4,500 points of
  dragging, so a quick swipe now turns up to 0.5° a point (`swipeSpeed`; Kim, 2026-12-27). A slow drag keeps the lever's rate
  exactly, and two fingers never speed up. A test that measures the lever has to send its moves slowly.
- Open Lessons from Play in a second native dialog. Back restores focus to Play, and the four tabs still fit on a phone. A chosen lesson continues from that step using the saved record. Pause lesson advancement while Settings is open so a pending pass cannot replace the chosen drill.
- Settings has four tabs by how often each is opened: Play (game, race, Player 2, the game log), Equipment (table,
  cues, balls, set once), Aim & view (aim aids, dotted cue ball, playback speed, the phone layout) and Controls (touch
  gestures on a touch screen, then the keys). The dotted cue ball is an aid to reading spin, so it sits with the aim
  aids, not the ball set. A caller that opens Settings for one setting shows its tab first (`showTab`), since
  a control in a hidden tab cannot take focus (Kim chose these four tabs, 17 Dec 2026).
- Letter keys are ignored while Cmd or Ctrl is held, and Alt or Cmd with an arrow is left alone, so browser shortcuts
  keep working.
- Every shot control is reachable without a modifier key: the toolbar's spin button shows the spin control, the
  cue-angle dial and the power bar (`tests/browser/toolbar.test.js`). In the full-bleed phone layout it opens the spin face
  instead (`controls.js` takes the click first), and power comes from the pull on the cue or the power steps beside Shoot.
- The first-run flow's hints name keys only through `bindings.js` (`lessons.js` looks each up by the action it does),
  so a rebinding changes the lessons; only the words for what a row does and the touch gestures are the lessons' own.
  `tests/lessons.test.js` checks every key named is bound to what it teaches and a touch screen is shown no key.
- The device the hints are for: the view starts from `(pointer: coarse)`; a mouse press makes it the desk, a finger the
  touch screen, and a shot key makes it the keyboard alone only while no mouse has been used this visit, since the desk's
  hints already list the keys and a desk player who presses an arrow should not lose the drag rows (spec, Device by evidence).
- After a miss, [onboarding.js](onboarding.js) takes Try again automatically. After a pass, show the result
  for a second before opening the next lesson. Advance only if the passed lesson is still active.
  A second Esc focuses Choose a game. The player must activate the button to leave the lesson.
  Closing game selection discards the draft. If a lesson remains on the table, the exit must name
  the fallback game because the player cannot return to a completed or skipped lesson.
- The flow never opens by itself under automation (`navigator.webdriver`, in `src/main.js`): every browser test and tool
  opens a fresh page, and a welcome holding focus would take their keys. `tests/browser/onboarding.test.js` turns the
  flag off to see the first visit.
- Welcome and Resume use natural Tab order so keyboard users can reach the page below the game. Keep waiting actions focusable while the view makes the surrounding game inert. The Player mode and controls shortcuts respect their inert controls too, so they cannot hide the write-up or reveal the toolbar behind the card.
- The Welcome and Resume cards carry their own Full screen button because the toolbar's is inert behind them (Kim, 2026-12-24). The backslash key stays off there. Its note names the key or the toolbar for later, and explains the remaining bars when the browser refuses full screen, as an iPhone does.
- Change hints overrides automatic device detection for the lessons. Otherwise the tap that selects a hint style
  could immediately undo it. The shelf is a modal dialog. More options edits its pending game, length and
  opponent. Done keeps those edits on the shelf, Escape restores the previous pick and only Start match or Start drill commits it.
  Keep the running match out of this draft so its values cannot replace a pending pick on the next frame.

- The page below the game (`page.js`) never starts over a match with shots played: a tile opens Choose a game with that
  game picked and the opponent and length in play kept, and only Start there gives the match up. The computer plays on
  behind the shelf, so Start checks again that the balls are still. Today's table starts at once when nothing would be lost
  (Kim, 2026-12-27). Its tiles are copies of the shelf's, so a game's name and line have one home, `#obsetup` in `index.html`.
  The opponent in play is read from the computer player (`window.__pool.ai`), not from Settings' `#p2`: after a reload
  that picker says Person until Settings opens or Choose a game closes.

## Traps

- The lesson's end is read by polling the model (every 100 ms), as the computer's thinking light is: input has no frame
  hook. A test that passes a lesson waits for the next lesson's drill, not for the next frame.

- The stroke key is Cmd on a Mac and Ctrl elsewhere (`isMac` in `src/input/gestures.js`); the browser tests run on Linux, so they
  drag with Ctrl.
- Browser tests cover this folder (`npm run test:browser`); `tests/input.test.js` covers only the pure rules.
- A touch screen may retarget a finger on a side pocket's cut mark to the cushion under it, so find pocket marks with
  `markAt` in `src/input/controls.js` by position. Slide its minimum target onto the visible table independently of the
  drawn ring and keep the extra reach off nearby balls. A drag follows one pointer id, except the two-finger fine aim; elsewhere a
  second finger neither moves it nor ends it.
- Which of the two takes a photo is decided when it is opened, by `PHONE` in `photopage.js`; turning the phone does not swap one for the other half way.
  Every button on the page carries what it does as `data-do="act:value"`, so the same action works from the panel, the chat and the balls. Escape closes
  what is open over the table before it closes the page. Trying a shot puts the page aside, not away, so Other plays comes back to the same plans.
- A photo is sent from a dialog over the game (`photosend.js`, 2026-12-30). The page asks Claude through claude.ai's own `sample`, on
  the viewer's account and with no key, or on the public page through the coach's server (`server/coach/`), so the button is hidden wherever `claudeOn` gives null. Nothing is
  asked before the player presses a button, and a failure is never retried by itself: each try uses the player's own allowance (on the public page, the coach server's limits).
- A photo whose table is not plainly 9 ft asks its size, 7, 8 or 9 ft, and solves the same marks again on that bed without asking Claude again.
  It never refuses a size (Kim, 2026-12-31: go on rather than refuse; and 7 and 8 ft tables).
- `photopicture.js` cuts every picture under claude.ai's own size limit (about 1.2 MP), so the platform never rescales one and
  the pixels in the answer are the pixels that were sent. Pieces come from up to 3200 px of the photo; the marks stay in a
  frame of at most 1920 px, the size the solver's limits were set at.
- Guided practice binds before every other control (`practice.js`), so a tap that sets a judged shot up again, and a press on a sign that is still set, stop there.
  In practice a tap opens the ring alone, a tap on the cue ball too: the spin face beside the ball would hide the plan's tip, which is on the ring.
- The talk opened from practice closes back onto the same step (`tried` in `src/app/photoflow.js`), unless the player chose another plan in it.
