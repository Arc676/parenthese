# 0005. Radii by nesting level, and concentric corners

[Version française](0005-concentric-radii.fr.md) · Decided, December 2026

## Context

The inventory counted 24 different radii. The values kept are the ones the interface was already built on (4, 10, 14, 22 px, 26 px for a docked sheet), but a name like "small" or "large" says nothing about where a radius goes, so the same element ended up with different radii from one screen to the next.

## Decision

A radius is named by how deeply its element is nested:

| Token | Value | Level |
|---|---|---|
| `--pz-radius-sheet` | 22 px | the outermost surface: windows, panels, the person card, screen cards |
| `--pz-radius-card` | 14 px | a block inside a sheet: list rows, menus, notes, messages, empty states |
| `--pz-radius-control` | 10 px | a control or a thumbnail: fields, tiles, menu items |
| `--pz-radius-inner` | 4 px | a mark inside a control: keyboard keys, the outline of an inline link |
| `--pz-radius-pill` | 999 px | buttons, tags, tabs, chips |
| `--pz-radius-round` | 50 % | avatars and dots |
| `--pz-radius-portrait` | 24 % | the square portrait of a person |

A sheet docked at the bottom of a phone takes `--pz-sheet-radius-docked` (26 px) on its top corners.

## Concentric corners

When an element sits in the corner of another, its radius is the outer radius minus the padding between them:

```
inner radius = outer radius − padding
```

so the two curves share a centre and the gap between them stays even. Write it as such when it isn't a level of the scale exactly, `calc(var(--pz-radius-card) - var(--pz-space-4))`, rather than a number.

- A menu (`card`, 14 px) with 4 px of padding holds items of 10 px (`control`).
- A list row with a thumbnail (`card`, 14 px) has 4 px of padding, so the thumbnail gets 10 px.
- A pill inside a pill (tabs in their track, the play button of a voice note) is concentric by construction.
- When the padding is larger than the outer radius, the two corners don't read together and the inner element takes its own level.
- Round avatars and portraits are shapes, not corners: they aren't bound by the rule.
