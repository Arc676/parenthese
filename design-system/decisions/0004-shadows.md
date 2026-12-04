# 0004. Shadows: an open question

[Version française](0004-shadows.fr.md) · Open, December 2026

## Context

The art direction prefers flat surfaces separated by a hairline border (`--pz-line`) over drop shadows. Yet two shadows exist and are used:

- `--pz-shadow` (`shadow.raised`): cards (`.pz-card`).
- `--pz-shadow-lg` (`shadow.overlay`): windows, menus and popovers above the page.

The inventory also counts 76 hand-written shadows in the components (December 2026): about two thirds are rings drawn with a spread and no blur (`0 0 0 3px`, focus and selection outlines), the rest are drop shadows.

## Decision for now

Both tokens are kept exactly as they were, so that introducing the tokens changes nothing on screen. No new drop shadow is added to the system in the meantime.

## Open question

Should cards lose their shadow and rely on their border alone, and should windows keep a shadow (it separates them from the page under the backdrop) or switch to a stronger backdrop? To be decided on visual boards of the screens concerned, then recorded here.
