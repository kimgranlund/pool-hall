# Shared styles

Link [shared.css](shared.css) before local rules in the game and each guide page. Declare the layer order first. Normal unlayered styles still win, so remove a migrated component’s old rules and check global element selectors for interference. The [architecture page](../design-system/architecture.html) covers ownership and conventions.

Keep one quoted import per line in shared.css, with layer names inside the imported files. The [source reader](../design-system/style-sources.js) uses the same list for game frames, shadow roots, source locations and tests. Use absolute URLs for external assets because isolated examples construct stylesheets from the source text. Pages publishes only CSS from this folder.

Load [game.css](game.css) after shared.css in the game only. Preserve the legacy cascade order during extraction. Keep reusable control states in components. Isolated table examples need both sheets in the same order.

On phones and short screens, Welcome and Resume stay out of the measured table column. Layout containment on the game anchors the fixed card to that screen of content so it scrolls away with the table when someone reads the page below.

Keep the game's universal minimum width in the reset layer. An unlayered universal rule wins even against the component classes and lets a changing Stepper value move both buttons.

Keep underlined Button actions transparent when pressed or expanded. Use underline thickness for feedback so a link never changes into a filled action. Align the text at a card edge by offsetting the link box by its inset. Keep the shared padding on filled actions except when Call or Spin shares a compact header with the actions. There, Show me takes the counter’s space to keep the lesson name clear.
