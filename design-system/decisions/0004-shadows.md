# 0004. No drop shadows

[Version française](0004-shadows.fr.md) · Decided, December 2026

## Context

The art direction prefers flat surfaces separated by a hairline border over drop shadows. Before this decision two shadow tokens existed, `--pz-shadow` (cards) and `--pz-shadow-lg` (windows, menus), and the inventory counted 76 hand-written shadows: about two thirds were rings drawn with a spread and no blur (focus and selection outlines), the rest drop shadows.

Three options were compared on a board: no shadow at all, one soft shadow kept for what floats, and today's shadows.

## Decision

No drop shadows.

- **Surfaces** (cards, menus, the person card, fields) are set apart by their hairline border, `--pz-line`, and their white surface on the paper.
- **Windows** are set apart by a darker scrim behind them, `--pz-scrim` (ink at 40 %), and by their own hairline, `--pz-modal-border` (1 px of `--pz-line`), never by a shadow. (Amended in December 2026: the hairline is kept.)
- **Rings** are outlines, not shadows, and stay: `--pz-ring-focus` around a focused field, `--pz-ring-selected` around a hovered or selected tile.
- `--pz-shadow` and `--pz-shadow-lg` are retired. They stay defined only for the screens not migrated yet; new code doesn't use them, and the ratchet counts every hand-written shadow.

`--pz-sheet-underlay` is not a shadow: it is a band of surface under a sheet docked at the bottom of a phone, so the tree doesn't show when the sheet is pulled up.
