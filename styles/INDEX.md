# Shared styles

- `layers.css` — Cascade order for new stylesheets. Load before any named layer.
- `shared.css` — Entry point linked by the game and guide. Imports the ordered sheets.
- `game.css` — Game layout, table materials, responsive behavior and write-up. Loaded after shared.css in the game only.
- `foundations/` — Reset, token declarations, base typography and identity.
- `components/` — Controls shared between the reference and game.
