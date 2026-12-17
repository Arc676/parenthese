# 0008. Tokens for the canvas, the annotations and the layout

[Version française](0008-canvas-annotations-and-exceptions.fr.md) · Decided, December 2026

## Context

Decision 0007 left three things out: the tree drawn on the canvas, the colours a person picks to draw on the tree, and the logo of a sign-in provider. The canvas cannot read a CSS variable, so its colours stayed written by hand. A few layout values (control heights, the space kept clear beside the person card or above the action bar, fluid titles) had no token either, and each screen repeated them.

## Decision

- **The build writes `frontend/src/styles/tokens.js`** next to `tokens.css`, from the same JSON. It maps every variable name to its value. Code that cannot read a CSS variable imports it: the tree canvas (through `components/galaxy/colors.js`, which adds `withAlpha(name, alpha)` for a translucent colour), the favicon, the annotation palettes. Nobody edits it by hand.
- **The canvas uses the interface tokens.** A colour takes the closest token of its hue (the node frame #f2efea becomes `--pz-line-soft`, a place or a route is the terracotta pastille of the 0007 amendment). The grey of an unknown person gets its own tokens, `--pz-tree-canvas-unknown-border` and `--pz-tree-canvas-unknown-mark`.
- **The annotation colours are tokens**, `--pz-annot-*`, with their two sizes (`--pz-annot-text-size`, `--pz-annot-sticker-size`). They are content colours: they keep their values, and the palette is read from `tokens.js`.
- **A value that cannot be a token is a listed exception**, in `design-system/exceptions.json`, with its reason. `audit.mjs` leaves it out of its counts and `--check` fails when an exception is no longer in the code. Today it holds the four colours of the Google logo.
- **Layout values get component tokens**: `--pz-control-height-compact` (40), `--pz-button-height-large` (54), `--pz-row-height` (58), `--pz-person-card-width` and `-clearance`, `--pz-navbar-clearance` and `-compact`, `--pz-topbar-clearance-compact`, `--pz-font-size-title-fluid` and `--pz-font-size-display-fluid`. A value within 2 px of one of them takes it.
- **A window opened from another window** uses `Dialog` with `nested`. It sits on `--pz-z-index-modal-nested`, above `--pz-z-index-modal`; Escape and its scrim close it alone, and the focus goes back to the window below.

## Consequences

This replaces the "Not covered" section of 0007. `inventaire/alignement.md` describes the finished alignment: no hard-coded value, the Google exception and the sizes left in pixels.
