# Migrating hard-coded values

[Version française](MIGRATION.fr.md)

In December 2026 the CSS and the canvas of Parenthèse moved from values written by hand to the tokens of the design system. This page says how each value was replaced, what is left and why.

## How a value was replaced

- A value equal to a token takes that token: `#2a2622` becomes `var(--pz-ink)`.
- A value with no exact token takes the closest step of the scale: text from 12 to 30 px, and never under 14 px for text people read; spacing on a 4 px grid; radii by nesting (`sheet` > `card` > `control` > `inner`); colours of the palette, within ΔE 0.05 (Oklab) and the same hue. The screen moves by the rounding, at most 2 px.
- A translucent colour is written from its token with `color-mix(in srgb, var(--pz-ink) 55%, transparent)`, which gives the same colour as the `rgba()` it replaces.
- A drop shadow gave way to a 1 px border; a contour to `--pz-ring-*` or an outline of the same width.
- Positions (an offset under a bar, 50 % to centre) are not sizes and stay as they are.

## Pull requests

| Pull request | What moved |
|---|---|
| #335 | Tree and toolbar: values within reach of a token |
| #336 | Media windows |
| #337 | Settings and the error screen |
| #338 | Canvas and favicon, through the generated `tokens.js` |
| #339 | Places and routes become a terracotta pastille, see [decisions/0007](decisions/0007-map-and-status-colours.md) |
| #340 | The remaining colours, transparencies and lengths of the design board; `withAlpha` for the canvas |
| #341 | The sixteen small files that were left for newcomers |
| #342 | The other style sheets: settings, media windows, search, menus, annotations |
| #343 | Rings and contours written as box-shadow become outlines or --pz-ring-focus; the last drop shadows give way to a line |

The counter of `node design-system/audit.mjs` went from 349 colours, 216 font sizes, 154 radii and 62 shadows to 30, 3, 0 and 0.

## What stays written by hand

- The four colours of the Google logo on the sign-in button (`ProviderButton.jsx`): they belong to the brand. They are listed in `exceptions.json`.

The colours people draw and write with on a photo, and the size of a sticker or a text placed on it, are content tokens, `--pz-annot-*`: they keep their values, see [decisions/0008](decisions/0008-canvas-annotations-and-exceptions.md).

A value from this list moves to a token only after a [Design system proposal](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md).

## The canvas

The tree drawn on a canvas cannot read CSS variables. It reads the values of `frontend/src/styles/tokens.js`, generated with `tokens.css`, through `components/galaxy/colors.js`: `ctx.fillStyle = token('ink')`. A colour with transparency is written from its token with `withAlpha`, from the same file: `withAlpha('ink', 0.08)`.

## New code

`npm --prefix frontend run lint` runs `audit.mjs --check`: a file that gains a hard-coded colour, size, radius or shadow fails, with the token to use instead. A value no token gives needs a proposal first, see [CONTRIBUTING.md](CONTRIBUTING.md).
