# Shared styles

Link [shared.css](shared.css) before local rules in the game and each guide page. Declare the layer order first. Normal unlayered styles still win, so remove a migrated component’s old rules and check global element selectors for interference. The [architecture page](../design-system/architecture.html) covers ownership and conventions.

Keep one quoted import per line in shared.css, with layer names inside the imported files. The [source reader](../design-system/style-sources.js) uses the same list for game frames, shadow roots, source locations and tests. Use absolute URLs for external assets because isolated examples construct stylesheets from the source text. Pages publishes only CSS from this folder.

Load [game.css](game.css) after shared.css in the game only. Preserve the legacy cascade order during extraction. Keep reusable control states in components. Isolated table examples need both sheets in the same order.

On phones and short screens, Welcome and Resume stay out of the measured table column. Layout containment on the game anchors the fixed card to that screen of content so it scrolls away with the table when someone reads the write-up.

Keep the game's universal minimum width in the reset layer. An unlayered universal rule wins even against the component classes and lets a changing Stepper value move both buttons.
