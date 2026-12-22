# Interaction design checks

[Explore the actions](index.html#interaction) or [search the directory](index.html#review-index). Each entry describes one intent, how to carry it out with the available inputs, what to look for and when to use it. Desktop and phone each run the game with a temporary profile. Use 1∶1 to measure targets. A mouse stays a mouse in the phone layout.

## System review

The 139 actions span 17 groups. Each of the 17 previously reported failures passed its original check. The remaining risks appear when one action changes the meaning of another. A finger moving back can still load power, a held key can cross from replay into a live shot, and the lesson screen can fall out of step with the game.

| Area | Actions | Retested | Result in the original scenarios |
| --- | ---: | ---: | --- |
| Aim, Spin, Power | 30 | 3 | A small wobble preserves power. Corner names match the rotated table. Side spin preserves follow at the grip limit. |
| Toolbar, Replay | 25 | 5 | Widening closes More. Spin opens after copying. Replay waits for a shot to settle. A held key toggles once during playback. P works from the inline clock. |
| Welcome, Lessons, Game shelf | 22 | 3 | Welcome blocks aim keys. The first lesson clears the balls at small sizes. Selecting the marked pocket advances Aim. |
| Settings, Match settings, Equipment, Aim & view, Sound | 28 | 3 | Each tab opens at the top with focus visible. Equipment follows the selected game. Controls explains two-tap aim in both layouts. |
| Score, Referee, Choices, Results | 34 | 3 | The visible result receives focus immediately. Its return button clears the score. Closing Change game restores focus even in WebKit. |

## Open issues

[Try these cases in the guide](index.html#review-limits). The order reflects risk to a live match. A shot fired on release or a stuck lesson takes precedence over a label or focus problem. The following are observations and acceptance criteria for future game changes.

| Priority | Reproduce | Observed | Acceptance check |
| --- | --- | --- | --- |
| High | [Power bar](index.html#try-power-drag-the-power-bar) · From mid-bar, drag up 15 px and release. | The bar takes the absolute distance as intent and shoots. Reproduced with a mouse and Chromium touch. | Upward travel alone never arms a stroke. A downward pull followed by a return to zero still clears it. |
| High | [Change precision](index.html#try-power-call-off-a-stroke) · Pull 42 px, press Shift, return exactly to the start and release. Repeat on the bar, returning above its top. | Both desktop engines fired. The return delta was scaled down even though the pointer reached the cancellation point. | Returning to the origin prevents the shot regardless of precision changes. Escape restores the original load. |
| High | [Replay to live play](index.html#try-replay-stop-or-finish/replay-stopped) · Press R to load 2%, P to replay, then pause. Seek to the end. Hold Space to resume through completion. | Repeated Space input fires a new live shot on desktop and on a phone with a keyboard. | The key must be released and pressed again before it can act on the live table. Check recording count and power. |
| High | [Welcome](index.html#try-welcome-start-the-lessons) · Cmd or Ctrl drag on exposed cloth, then choose Show me during the shot. On a phone, tap the 1 behind Welcome. | The table takes pointer input. A shot can leave a blank Aim card over 9-ball even after the balls stop. | Block underlying table input for the entire welcome screen. Show me must always start the named lesson. |
| High | [Leave a lesson](index.html#try-lessons-leave-a-lesson) · Change to 8-ball in Settings and choose Done during a lesson. | The lesson instructions and hidden score survive the game change. | Starting the match clears the old instructions and restores the score. |
| High | [Undo after a lesson](index.html#try-lessons-line-up-the-first-shot) · Skip to a game, start 8-ball and immediately Undo. | The drill returns without instructions. The Game selector is blank. | Restore a coherent lesson or keep lesson drills out of match history. |
| Medium | [Fine](index.html#try-power-drag-the-power-bar/power-medium) · Compare the same 50 px bar movement from the same location with Fine off and on. | The readout indicates ×0.1. The bar loads the same power both times on desktop and in the standard phone layout. | Either apply Fine to the bar or identify the cue pull as its only target. The displayed scale must match the gesture. |
| Medium | [More](index.html#try-toolbar-open-more) · In the upright phone layout, focus Live speed inside More, then press H. | The invisible popover blocks table shortcuts until Escape. | Hiding the toolbar should close its menu and release the shortcut keys. |
| Low | [Clipboard retry](index.html#try-replay-recover-a-refused-copy) · Focus Retry and activate it after the refused copy. | Success hides Retry and leaves focus on the page body in Chromium. | Move focus to Dismiss when the focused control disappears. Keep the address unchanged. |

## Walk through a turn

1. [Place the cue ball](index.html#try-aim-place-the-cue-ball). Try an occupied spot and a clear spot behind the head string. Then select a ball and pocket to set the cut.
2. [Adjust the stroke](index.html#try-power-change-precision-during-a-stroke). Load some power first. Cancel a second pull to check that the original value returns.
3. [Inspect a ruling](index.html#try-referee-recover-a-jumped-ball). Match the ball number in the ruling to the outline on the table. Moving the cue clears the outline.
4. [Step through a replay](index.html#try-replay-step-by-a-quarter-second). One step advances the recording by a quarter second or stops at its end. Exit replay before changing the live position.
5. [Choose an opponent](index.html#try-game-shelf-choose-an-opponent). Move with the arrow keys and press Tab to leave the group. Change a race and a points target separately.

## Criteria

The following checks apply the ui-interaction-dev rules to the game. Names in a row share its result. The source paths refer to the repository root. A partial result names the scope that still needs work.

| Area and rules | Result | Evidence |
| --- | --- | --- |
| drag · touch-scroll | Met on the dedicated table | Inspect the table’s touch-action before the press in index.html. The touch drag test turns the cue without scrolling the guide. |
| drag · architecture, touchmove-at-mount | Met for the fixed surface | Pointer Events and touch-action handle gestures. No scrolling list needs a touchmove listener. |
| drag · activation, commit | Partial · the bar arms in both directions | controls.test.js and bleed.test.js check that 3 px by mouse and 7 px by touch preserve loaded power. The dedicated surface uses 10 px of backward travel on the cue instead of a timed hold so a quick pull works. Sideways drift does not count. The modifier accepts 4 px in any direction. |
| drag · capture, cancel, lost-capture | Met for Escape and interrupted drags. Returning with Shift can still shoot. | In tests/browser, bleed.test.js checks precise aim and placement restoration. spin-control.test.js covers the face and dial. replay.test.js checks frame and play state, including movement after Escape. The document listens for lost capture. |
| drag · text-selection | Met on the table | src/input/table.js suppresses default selection and focuses the table without scrolling it. The next keyboard adjustment reaches the game. |
| drag · press-reset | Met for the chevrons | Interrupt a hold, then press Enter. The first keyboard step lands once in controls.test.js. |
| drag · grab-part, untouched-axis | Met | spin-control.test.js checks a grab below centre and the grip limit. A horizontal cloth drag and repeated D presses keep strong follow at 0.45 R. |
| alternative · plane-sliders | Met | Tab reaches the first named range. The four arrows move the same dot. The second range is separately addressable. |
| alternative · single-pointer | Met for the shot controls | Use Place cue ball, two taps to aim, the tip and angle steps, the power steps and Shoot. See bleed.test.js and spin-control.test.js. |
| announce · axis-value-text | Met | Both native ranges describe direction and distance on both axes, including a fine step. Inspect the attributes in spin-control.test.js. |
| announce · no-grabbed | Met | The game uses ordinary buttons, sliders and status regions. A markup and view-source search finds neither obsolete drag attribute. |
| announce · whole-name | Met for the toolbar | Check icon button names in the States inspector and hover labels in the toolbar. Keep the full accessible name when a label is visually shortened. |
| hover · face-only, media | Met | spin-control.test.js checks desktop preview, swipe and a touch release. interaction-check.js checks a selected zoom button and its return to Fit. Before the fix Chromium kept the touch preview fully visible. Both desktop engines changed the selected fill. Hover now depends on device capability. The toolbar name remains available on focus. |
| drag · refused-target, swallow-click, swallow-click-cancel | Met for tested placement and interruption | bleed.test.js and controls.test.js check a refused position and the next press. A table drag has no item drop or destination click. |
| announce · on-change, stages | Met for visible and live status text | bleed.test.js checks corner names. The game maps a table pocket to its screen name once. Compare Status with the selected corner. Spoken output remains a manual check. |
| focus · one-stop, ring-target, not-obscured, scroll-nearest | Met on tested controls | The named tip axes share a keyboard stop. settings-tabs.test.js checks reverse Tab and first-control visibility. Only the body scrolls below the header. Controls accepts keyboard scrolling. |
| overlay · top-layer, initial-focus, scroll-lock-gutter | Met for menu and initial focus | toolbar.test.js widens an open More menu and checks the actions under the pointer. Settings resets scroll on tab changes. Fixed scrollbar gutters remain unmeasured. |
| motion · reduced | Met for result decisions | end-of-rack.test.js checks opacity at first focus and immediate placement with reduced motion. Other phone panels still fade. Essential ball motion stays. |
| target · minimum, hit-area | Met for folded choices and results | onboarding.test.js checks ball hit targets in the ordinary and player layouts. toolbar.test.js checks button centres after widening. end-of-rack.test.js checks both return buttons against the score and hit-tests Undo shot after reopening the result. These checks do not measure every target on hardware. |
| Keyboard after focus transfer | Partial · Retry loses focus | end-of-rack.test.js checks focus on Change game after Escape or Done. The explicit return works even when WebKit leaves pointer focus on the page body. |
| overlay · inert-outside, scroll-lock | Met for the game shelf. Welcome allows input behind the card. | The native dialog makes the page inert and locks page scroll. onboarding.test.js wraps Tab in both directions and verifies focus returns from More options. |
| overlay · escape-innermost | Met | Hold Escape with More over a paused replay. Only the menu closes. A second press ends the replay. See replay-keys.test.js. |
| drag · projected-distance | Partial | Touch pulls on the cue count only backward travel. The bar still measures absolute travel. |
| overlay · inline-resize | Met for widening | toolbar.test.js and interaction-check.js widen the same running game. Hiding Controls with H has a separate failure above. |
| mode · repeat-toggle | Met within playback | replay-keys.test.js confirms one toggle during replay. |
| mode · held-key-transfer | Unmet | In both engines, the first repeated Space after playback changed live play from aiming at 2% power to a moving shot. Suppressing repeated Space in an isolated browser probe kept the 2% load. The game still accepts that repeat. |
| mode · focus-return | Met for Change game | end-of-rack.test.js checks Escape and Done with the same initiating button present. |
| support · detect-api | Met for full screen | src/input/player.js checks for requestFullscreen. The example frame removes that capability and player mode still fills the window. |
| support · say-fallback | Met for player mode and copying | Player mode identifies when it fills just the window. A refused copy keeps the selection and offers Retry. |
| async · operation-identity, owner-commits, invalidate, feedback-lifetime | Met for links and logs | Pending writes belong to the current attempt and recording. Starting or stopping a replay invalidates the confirmation. settings-tabs.test.js settles overlapping log copies out of order and verifies that closing invalidates the receipt. |
| async · prepared-result | Met for shot links | replay.test.js checks that Retry delivers the same address and that the failed copy remains selectable. The guide refuses the first write and keeps the second inside the example. |

Tested in Chromium and WebKit at 1280 × 800, 390 × 844 and 320 × 640, with additional checks at 375 × 667 and landscape. The ordinary first visit and player mode differ. The Show me check starts outside player mode. The lesson ring check starts in player mode. Repeat on the [ordinary start page](../) to include the surrounding page.

Use two clicks or two keyboard activations for Push out. Mixing a pointer click with Enter can send the second action to the table and shoot. To dismiss Spin without changing a call, tap empty cloth.

### Outside this game

- No sortable collection, item drop, tree, virtual list, Move menu or reorder animation. The remaining drag rules for insertion, autoscroll, table rows, drop clicks, drag feedback, failed saves and transition scope do not apply. The game has no logarithmic control or channel editor.
- No event calendar, chart explorer, spill list, selectable feed or roving tree. The specialised announcement and focus rules for those structures do not apply. The shelf and settings use ordinary buttons, tabs and native fields. The scope of the spin axis checks is recorded above.
- No custom hover menu with movable highlight, hover-only secondary actions, slotted content, shadow root, nested popover, portalled menu, live draft preview or unsent text edit. The remaining hover, slotted target, shadow and specialised overlay rules do not apply. More is a popover of ordinary buttons, with no menu role or moving highlight.
- No date entry, custom submitted form, range of paired fields, Review/Edit workspace or intercepted system Copy shortcut. Date, custom form and edit mode rules do not apply.

- No selected list moved across containers, live numeric fitting, date grid, focusable count of hidden items or inline edit scope. The remaining focus, mode and specialised form requirements do not apply. There is no scripted drag to scroll a list. Native menus and operating system permission prompts stay outside the examples.

## Verification

Check ancestor visibility as well as the hit target. A transparent full-bleed panel can accept taps. The spin check waits for the panel to reach full opacity before testing the controls. The pull check ensures the desktop shortcut legend stays hidden on the phone.


| Check | Result and limit |
| --- | --- |
| testing · real-input, real-click, engines, hit-test, coarse-pointer | Met for representative paths. Run reviewCheck in interaction-check.js in Chromium and WebKit. It checks the pointer media query, hit-tests Change and uses actual mouse or touch activation. Mobile contexts use isMobile and hasTouch. |
| testing · picker-content | Met for the group picker | interaction-check.js measures the options after the fonts load. At 320 px, five labels exceeded the previous 65 px text space. Moving the counter made 112 px available and every group label fit. |
| testing · two-moves | Met. The desktop mouse takes four steps. Chromium touch sends three CDP moves. WebKit touch coverage uses taps and a keyboard step. |
| testing · live-observer, announcer-queue | Met for the tested message. The guide installs a MutationObserver before input. Press B on a straight 9-ball break and wait for the no-call message. The trace keeps the most recent nonempty status. It does not establish spoken order or screen reader support. |
| testing · negative-control | Met for the tested paths. On the previous game, a 7 px pull could shoot, a held key toggled repeatedly, the lesson ring intercepted aim, Settings hid the first control, and the result accepted Enter while transparent. Widening with More open put Restart over Undo in WebKit. The updated browser tests exercise these paths in the game. |
| testing · time-zones, cdp-buttons, react-same-value, inject-now | Not applicable. No calendar, raw CDP mouse moves, React value shim or wall-clock fixture. |

Run `node design-system/interaction-audit.js` for all action links and all 327 action and starting state combinations at both native frame sizes. The 654 frame loads include 168 distinct states. Run `node design-system/check.js` for the guide, including the input tests and practice rack. State setup can use a controller checkpoint or a scripted click. Loading an example establishes that the starting position is available. Only the input checks and hands-on trials exercise the path from it. Physical devices, assistive technology speech and system permission dialogs remain manual checks.
