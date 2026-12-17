# 0007. Colours of maps, places and warnings

[Version française](0007-map-and-status-colours.fr.md) · Decided, December 2026 · Amended, December 2026: places and routes take the palette

## Context

The palette is terracotta on warm paper. A few parts of the interface need other hues on purpose:

- map previews and the map viewer, where a place is green and a route is blue;
- the dots that rate a search result;
- the badges and cards of the review screen (approved, rejected, conflict).

These colours were written by hand. Matching them to the nearest token would have turned blues and greens into greys or terracotta, so they waited for tokens of their own.

## Decision

New tokens carry the colours as they are on screen today. No hue changes.

| Token | Value | Use |
|---|---|---|
| `--pz-warning`, `--pz-warning-bg`, `--pz-warning-border` | #7a5600, #fff1d6, #ecd29a | a conflict to settle: text 5.95:1 on its background |
| `--pz-warning-mark`, `--pz-success-mark` | #e0b25a, #7fae74 | the dot next to a word that rates a result; never text |
| `--pz-success-border`, `--pz-success-border-soft` | #b9d8b2, #cfe3cb | an approved card, a badge on the success background |
| `--pz-danger-border` | #f1c9c4 | a rejected card, a delete badge, the danger zone of the settings |

Translucent variants are not tokens: they are written from the token, `color-mix(in srgb, var(--pz-warning) 24%, transparent)`, which gives the same colour as the former `rgba()`.

## Amendment: places and routes

The green of places and the blue of routes are gone, with their eleven tokens (`--pz-place-*`, `--pz-route-*`) and the `pine` and `blue` primitives. Next to the photos of a family, they made a place read as a map application rather than as a memory.

A place and a route are now a Lucide icon (`map-pin`, `route`, stroke 2 like every icon of the app) in terracotta, `--pz-a700`, in a round pastille of `--pz-a100` on a tile of `--pz-a50`: the same shape as the icons of the menu. The tree on the canvas, the preview in the profile and the window that opens a memory draw it the same way. In that window, the map has no grid: the route is drawn in `--pz-a700` on `--pz-a50`, with its start (an open dot) and its end (a full dot), and each place is the same pastille. A map link is `--pz-a700` like any link.

## Not covered

Replaced by [decision 0008](0008-canvas-annotations-and-exceptions.md).

- The colours a person picks to draw on a photo (`annotations/`) and the colours of a sign-in provider's logo are content and brands, not the interface: they stay as they are.

## Consequences

`audit.mjs` now says "the same colour" only for a token of the same hue and the same opacity. For a colour with no token of its hue, it says so instead of offering a terracotta.
