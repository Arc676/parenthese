# Alignment, final state

The alignment of `frontend/src` on the tokens is finished. `node design-system/audit.mjs` counts no hard-coded value: colours 0, font sizes 0, radii 0, spacing 0, shadows 0 (December 4, 2026). `design-system/baseline.json` is at zero, so `audit.mjs --check`, run by `npm run lint`, fails on any new one.

## How the audit counts

- Colours, font sizes, radii, spacing and shadows in CSS; colours, `fontSize` and `borderRadius` in JS strings.
- Spacing: a raw length counts even next to a token (`padding: 8px var(--pz-space-16)` counts `8px`). A value inside `calc()` or `env()` stays out.
- A shadow or a ring is a token when the whole value is `none` or one `var()`, `!important` allowed.
- Tests and the generated `tokens.css` and `tokens.js` are not scanned.

## The one exception

The four colours of the Google logo in `ProviderButton.jsx` (`#ea4335`, `#4285f4`, `#fbbc05`, `#34a853`). Google's brand guidelines set them, not the art direction. They are listed with their reason in `design-system/exceptions.json`, left out of the counts, and `--check` fails if one leaves the code.

## Rules for new code

- Spacing takes a step of the scale (2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64); a negative one is `calc(-1 * var(--pz-space-N))`.
- Text people read is 14 px or more (`--pz-text-meta`); `--pz-text-badge` (12 px) only for a badge nobody needs to read.
- Radii follow nesting and concentric corners (decisions/0005): `calc(var(--pz-radius-card) - var(--pz-space-8))` when the inner radius is not a step.
- A translucent colour is a `color-mix()` of its token; a ring is its `--pz-ring-*` token (decisions/0004).
- Control sizes take their token: `--pz-button-height-small` (36), `--pz-control-height-compact` (40), `--pz-button-height` and `--pz-field-height` (46), `--pz-button-height-large` (54), `--pz-row-height` (58).

## Sizes left in pixels, on purpose

Heights and widths are not in the audit. Every control that matches a size token uses it. These stay in pixels because no token fits them:

| Kind | Values | Where |
|---|---|---|
| Dense icon buttons and swatches | 28, 30 px | `.pc-order-btn` (36 with a coarse pointer), `.apn-link-remove`, `.iap-zoom`, `.pz-lang-opt`, colour swatches of the annotation tools |
| Switch tracks | 36, 44 px wide | `.text-options__toggle-track`, `.lvd-switch` |
| Portraits, avatars, faces | 28 to 96 px | `.pz-portrait--*`, `*-avatar`, `.ask-face--*`, `.immich-face`, `.mp-marker`, `.fo-thumb`, `.psp-face-photo` |
| Thumbnails and previews | 40 to 64 px | `.mm-preview`, `.ms-file img`, `.proposal-thumb`, `.search-result-thumb`, `.lt-photo` |
| Marks and icon tiles | 32 to 64 px | `.ts-tree-mark`, `.gate-tree-mark`, `.pz-tree-mono`, `.navm-ic`, `.tw-photo-icon`, `.mm-drop-icon`, `.contrib-decision-icon`, `.ts-icon-pick-current`, `.pz-boot .pz-mark` |
| Content widths and list heights | 60 to 1100 px | label and panel widths, `max-height` of scrolling lists, skeletons, scroll fades in `defilement.css` |


## Reference captures

Storybook captures live in `frontend/tests/storybook/__screenshots__/linux/` and are made in the CI container (`mcr.microsoft.com/playwright:v1.65.2-noble`). A new or changed story fails the `Storybook` job once and leaves its images in the `storybook-captures` artefact, to commit.

Touch targets use `--pz-control-hit-target` (44 px): list rows, checks and icon buttons tapped on their own on a phone.
