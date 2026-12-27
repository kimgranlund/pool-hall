# Pool Hall · Brand and product

The first reference follows one decision from the artwork into play. The yellow disc in the mark comes from the 1 ball. The jump zone shows what that colour means during a shot. Open [Brand](index.html#brand), then [Product](index.html#product) and [Tokens](index.html#tokens) on the local server.

## What belongs together

| Section | Question it answers | Source of truth |
| --- | --- | --- |
| Brand | Where do the mark, colours, figures and voice belong? | [Rulebook](../docs/brand.md), [icon](../icon.svg), [link card](../social-preview.png), [card generator](../tools/social-preview.js), [ball sets](../src/view/scene.js) |
| Product | How does a player recognise and operate something in context? | [Game markup](../index.html), [game CSS](../styles/game.css), [view](../src/view/INDEX.md), [input](../src/input/INDEX.md), [Thumb](../docs/geometry.md), [phone layout](../docs/mobile-full-bleed.md) |
| Tokens | Which value controls it, and where is that checked? | [Manifest](../tokens.json), [shared token values](../styles/foundations/tokens.css) and [token audit](../tests/tokens.test.js) |

Give each example one link, a purpose, the actual rendering, its states, the decision behind it and a test or a named manual check. Keep **shipped**, **approved**, **provisional** and **superseded** distinct. A passing test establishes behaviour. Approval needs a recorded choice.

## Component inventory and reconciliation

Open [UI components](components.html#button) and expand the counts under a family. The sheet lists the initial states, related game examples, direct token references and shared CSS. Counts include only the examples on that sheet. A game example can demonstrate several controls, such as a Radio inside a Segmented control. Check [ownership](architecture.html#css-owners) before combining rules.

On desktop, search for a game label such as “Welcome action”, a variant such as “Disclosure” or a token such as `--ivory-hover`. On a phone, use the family picker. Compare the live result in [game states](patterns.html#components) and [dialog moments](patterns.html#dialogs). The phone width option checks wrapping. A real device is still needed for spoken feedback and touch ergonomics.

| Family group | Shared behaviour | What stays with the host |
| --- | --- | --- |
| [Actions](components.html#button) | Button face, focus, hit area and temporary press. Toolbar and Menu group actions. | Placement and wrapping. Guard activation while waiting and keep keyboard focus available. |
| [Selection](components.html#segmented-control) | Keep native radios, checkboxes and selects. Tabs manage panel focus. | Opponent uses radios, replay uses pressed buttons and settings display switches. A mixed checkbox stays in the guide. |
| [Fields](components.html#input) | Labels, value alignment, focus and error treatment. | The game exposes read-only copying. Keep the angle limit and jump zone tied to the game. |
| [Surfaces](components.html#dialog) | Group the heading, content and actions. Keep dialog focus inside until dismissal. | Position over the table, wrap actions at narrow widths and restore focus to the opener. |
| [Feedback](components.html#status-message) | Pair colour with a text equivalent. Keep feedback near its trigger. | The game supplies scores, timing and announcements. Check speech on physical devices in [#157](https://github.com/kimgranlund/pool-hall/issues/157). |
| [Spatial](components.html#play-area) | Keep target marks legible and both axis readings available. | The table owns projection, moving layers and edge placement. Profile a break on hardware in [#4](https://github.com/kimgranlund/pool-hall/issues/4). |

Use [Button](components.html#button) as the first comparison. Check the primary and secondary Welcome actions in [both finishes](playground.html#glass). Hover changes an available action. During a shot the waiting face stays steady through hover and press. Keep the same target and visible keyboard focus. Follow the [testing guide](TESTING.md) for the smallest relevant development check.

## What the history changes

Traced through [a7bab6d](https://github.com/kimgranlund/pool-hall/tree/a7bab6d). PR numbers below identify the changes on main.

| Evidence | Finding | Consequence for the reference |
| --- | --- | --- |
| [#18](https://github.com/kimgranlund/pool-hall/pull/18), #27, [#56](https://github.com/kimgranlund/pool-hall/pull/56), #65 | Chrome moved onto tokens. The Aramith cue ball and 1 ball supplied ivory and yellow. Calls and fine aim gained ink edges on cloth. | Show the accent against its actual grounds. The manifest at that revision separated 78 tokens in nine groups, 31 runtime properties and 47 material selectors. Only the first set belongs in the token list. |
| #65, #69, #128 → [#140](https://github.com/kimgranlund/pool-hall/pull/140), #141 | The Pocket icon and frozen break gave way to two discs, lock-up C and the speed-gram. Both the welcome screen and the write-up carry the lock-up. Active play leaves the table clear. | Show the actual tile, untiled lock-up and card separately. The full run of colours is a marketing exception. A square crop loses the name. [#142](https://github.com/kimgranlund/pool-hall/issues/142) records the GitHub image and unfurl checks. |
| [#68](https://github.com/kimgranlund/pool-hall/issues/68), #70, #73, [#93](https://github.com/kimgranlund/pool-hall/pull/93)–97, #130 | Thumb superseded the earlier corner recommendation. Toolbar, shot panel and Settings adopted it. The former 16 px group description is corrected to match the 17 px body token. The brand transition note and some corner role descriptions predate the migration. | Read actual values from tokens and check their use in CSS. Keep the remaining 16 px corner separate from the 36 px panel. The 8 × 4 diamond grid is guidance. Verify the narrow full-bleed toolbar and landscape replay exceptions before asserting a minimum width. |
| #57 → [#79](https://github.com/kimgranlund/pool-hall/issues/79), #82 | The blue jump zone was retired. The band is grey until the jump cue is in hand. A steep break still uses the break cue. | Show the cue angle with the cue actually selected. Check the visible label and accessible value in [cue-rack tests](../tests/browser/cue-rack.test.js). The brand table understates automated coverage here. |
| #29, #40, #53, #62, #66, #72, #76, #77, #81, #85, #86, #110, #111 | The early phone mockup evolved into a rotated table, tap for controls, pull-back stroke, spin face, aim nudges, score dots and referee pill. | Use the [view record](../src/view/CONTEXT.md) and [input record](../src/input/CONTEXT.md) for current behaviour. [#51](https://github.com/kimgranlund/pool-hall/issues/51) and [#52](https://github.com/kimgranlund/pool-hall/issues/52) cover choices and device checks. |
| #73, #112–118, #120, #124, #133 | A quiet status voice is in use. “Break and run.” is covered. “Bank!” and “Good shot.” remain unreviewed. Lessons, the game shelf and pending choices have different jobs. | Voice remains provisional. Pair each line with its triggering state. Use [vocabulary](../vocabulary.json), [foul wording](../src/rules/outcome.js), [match results](../src/rules/match.js) and [bindings](../src/input/bindings.js). |
| #28, #34, #99–107, #129, #131, #132, #135, #137, #138 | Materials, motion, explanation and sound each have their own implementation. The write-up distinguishes known, inferred and unverified claims. | Link [table](../src/view/table.js), [balls](../src/view/balls.js), [trays](../src/view/tray.js), [guides](../src/view/overlay.js), [motion rules](../.claude/rules/css-motion.md), [figures](../tools/figures.js), [charts](../tools/charts.js) and [sound](../src/audio/INDEX.md). Reserve chart colours for evidence. [#136](https://github.com/kimgranlund/pool-hall/issues/136) covers listening checks. |

### Sources referenced outside Git

The guides refer to the following source material. I found the decisions in Git, but did not find the original files in the history of the fetched branches.

| Original source | What survives in the repo |
| --- | --- |
| `brand-foundation/index.html` | [First application of the foundation](https://github.com/kimgranlund/pool-hall/commit/dfdad0a) and today's rulebook. The original strategy statements remain unverified. |
| `geometry-explore/round-1.html` | [Geometry](../docs/geometry.md) records the four alternatives and the choice of Thumb. |
| Two Pro Max mockups, `mobile-full-bleed/explore-round-1.html` and `feedback.round-1.json` | [Phone plan](../docs/mobile-full-bleed.md) records the crop, the 19 working mockups and the selected interactions in section 10. |
| `explore/preview-and-icon/` | [Marks](../docs/brand.md#marks) records the seven-round exploration, the adopted proportions and the square-crop limitation. |

If originals become available, record creator, date, round, source, what was selected and what superseded it. Keep exploratory work out of the live guide until its status is known.

## Live examples and remaining checks

The guide now has [a playable shot](index.html#product), [live UI components](index.html#components) and [material studies](index.html#materials). The shot uses a seeded rack and live controller commands. This lets the referee see the shot, whereas opening a replay code alone would skip that step.

The [light section of the write-up](../doc.html#light) distinguishes geometric and drawn shadows. [Ball lighting](../src/view/balls.js) uses a penumbra of 1.5 times the lamp diameter times centre height divided by lamp height. The [game CSS](../styles/game.css) sets the lamp core to 55% and the contact shadow to the share of ambient light the ball blocks, 35% at its edge. The study uses the shipped drawing. Other differences include the game log's mono face and the Sound and Pool hall ambience switches.

### Components and iconography

The [icon library](index.html#iconography) follows the [NOISE optical drawing method](https://github.com/kimgranlund/noise/blob/82d914ad/design-system/markings.mjs). Compare the 55 adopted drawings at game size, then inspect keylines, handles and stroke clearance. The [game renderer](../src/view/icons.js) supplies the 20 controls, six game tiles and two pocket settings. Each links to a live example. The other 27 cover table sizes, equipment and objects around the hall.

Open [States](index.html#moments) to set up a pair. The game owns the rendered state. The [directory](index.html#catalogue) names the recipes. Desktop and phone may use different controls for the same action. Use the inspection menu to compare their geometry and state. Each family is loaded on demand. After three missed attempts the game gives a [lesson-specific hint](index.html#try-lessons-ask-for-a-demonstration). A worked demonstration remains separate from this recovery step.

The [Thumb scale](index.html#geometry) keeps the ladder preset at 17 px. The native picker's 30 px trailing slot shares the 9 px inset with its text reserve. The active manifest adds two local geometry properties.

### Original sequence and exit checks

1. **Prove the path from brand to product.** Show the shipped artwork, a working Spin control, its dimensions and the full token inventory. Test keyboard activation, touch, reduced motion, direct section links, reset, no persisted changes and narrow widths. This is the first local slice.
2. **Complete one shot.** Follow aim → load power → impact → referee → replay. Use a reproducible shot from the existing [shot links](../src/app/shotcode.js) in a fresh frame. Pair contact events with the [synthesised voices](../src/audio/voices.js). Require a readable outcome with sound off, opt-in playback and repeatable reset. Capture only fleeting events with the shot, revision, time and viewport recorded.
3. **Cover the remaining surfaces.** In order, document score and trays, toolbar and More, replay, Settings and cue rack, welcome and lessons, choices, fouls and end card. Use the [browser suites](../tests/browser/INDEX.md) as state recipes. Verify keyboard focus, names, disabled and held states, narrow touch layouts and both orientations. Show the control beside its actual effect on the table.
4. **Finish the editorial and identity pass.** Resolve the voice and metadata discrepancies with their owners. Test icon size, card crops and the difference between a chart, a ball and an active control. Link the write-up's diagrams and confidence labels. Publish only after checking the deployed file set, subpath links, devices and artwork.

### Advice behind the plan

[NOISE](https://github.com/kimgranlund/noise/blob/5c21bdda/design-system/INDEX.md) advised separating established examples from studies and tracing one shot across disciplines. Element Capture advised proving one production control first, keeping transient captures distinct from live examples and isolating the player's settings. The first slice uses section IDs and nearby source links. Add a registry when another tool needs the same index, and a separate studies area when there are source materials to review.

## UI components

Browse [standalone components](components.html) for variants and starting states with neutral content. Use the linked game examples on the main page to inspect their implementation in context.

The [component gallery](index.html#components) shows each game control at native size. Use Guides to check the [current dimensions](index.html#geometry). The [original Thumb specification](../docs/geometry.md) predates the full-bleed toolbar in the [game stylesheet](../styles/game.css). Eight controls share the bar at 390 px. The two aim nudges move above it at 320 px. Open a component’s states for paired games with neighbouring controls. Equipment includes the [600 px portrait layout](index.html#state-cues/break-cue/tablet). Check [Push out during manual copying](index.html#state-replay-refused/push-out), [full bleed](index.html#state-ref-scratch/place-cue-ball/placing) and [standard placement](index.html#state-ref-scratch/place-cue-ball/standard), the [14.1 penalty](index.html#state-choice-straight/choice-card), [hidden choice](index.html#state-choice-hidden/show-choice/controls) and [reopened result](index.html#state-result-restored/undo-shot/controls) at both phone widths.
