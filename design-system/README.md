# Parenthèse design system

[Version française](README.fr.md)

The art direction of Parenthèse (terracotta on warm paper, Newsreader and DM Sans) written down once, as design tokens, and generated into the CSS the app reads. People and coding agents read the same source.

```
design-system/
├── tokens/
│   ├── primitives.tokens.json   raw values: colour scales, sizes, font stacks, curves
│   ├── semantic.tokens.json     roles: page background, text, border, accent, danger…
│   └── components.tokens.json   a few component values: button, field, sheet
├── build.mjs                    tokens → frontend/src/styles/tokens.css and tokens.js (Style Dictionary)
├── audit.mjs                    counts the values still written by hand in frontend/src
├── exceptions.json              the values that cannot be tokens, each with its reason
├── inventaire/                  the inventory board (index.html) and its data (audit.json)
├── fondations/                  the boards the scales were chosen on (build.mjs writes them)
└── decisions/                   one page per decision, so it isn't argued twice
```

## Three tiers

- **Primitives** say what a value is (`color.terracotta.700`). They are never output as CSS: the app doesn't use them directly.
- **Semantic tokens** say what a value is for (`color.text.default`, `color.border.default`, `radius.large`). This is what styles use.
- **Component tokens** belong to one component (`button.height`). Few of them, only when a value is shared by every variant of a component.

The files follow the [W3C Design Tokens format 2025.10](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/) (`$value`, `$type`, `$description`).

## Using tokens

In CSS, through the variables: `color: var(--pz-ink); font-size: var(--pz-text-meta); padding: var(--pz-space-16); border-radius: var(--pz-radius-card);`. The full list, with each role, is in `tokens/semantic.tokens.json`; the generated values are in `frontend/src/styles/tokens.css`. Code that cannot read a CSS variable (the tree canvas, the favicon) imports the same values from `frontend/src/styles/tokens.js` (decisions/0008).

The same tokens are Tailwind theme values: the class is the Tailwind namespace followed by the variable name, `--pz-a700` gives `bg-pz-a700`, `text-pz-a700`, `border-pz-a700`. Text sizes, spacing, radii and easings drop their repeated prefix: `text-pz-meta`, `p-pz-16`, `rounded-pz-card`, `shadow-pz-ring-focus`, `ease-pz-drawer`. Fonts: `font-pz-serif`, `font-pz-sans`.

## The scales

- **Text**: Tailwind's scale, 12 to 36 px, used through roles: `--pz-text-meta`, `--pz-text-body`, `--pz-text-title`… Text people read is 14 px or more; 12 px (`--pz-text-badge`) only for a small badge nobody needs to read. See [decisions/0006](decisions/0006-type-and-spacing-scales.md).
- **Spacing**: base 4, `--pz-space-2` to `--pz-space-64`, the number being the size in pixels.
- **Radii**: named by nesting level, `--pz-radius-sheet` (22), `--pz-radius-card` (14), `--pz-radius-control` (10), `--pz-radius-inner` (4), plus `pill`, `round` and `portrait`. See [decisions/0005](decisions/0005-concentric-radii.md).
- **Shadows**: none. A hairline border sets a surface apart, `--pz-scrim` a window; `--pz-ring-focus` and `--pz-ring-selected` are outlines. See [decisions/0004](decisions/0004-shadows.md).
- **Other hues**: warnings and the marks that rate a result have their own tokens (`--pz-warning*`, `--pz-success-mark`), with the values already on screen. Places and routes are terracotta, like the rest of the palette. A translucent variant is written from its token with `color-mix()`. See [decisions/0007](decisions/0007-map-and-status-colours.md).

### Concentric corners

When an element sits in the corner of another, its radius is the outer radius minus the padding between them, so the two curves share a centre:

```css
.menu      { border-radius: var(--pz-radius-card); padding: var(--pz-space-4); }
.menu-item { border-radius: calc(var(--pz-radius-card) - var(--pz-space-4)); }
```

When the padding is larger than the outer radius, the inner element takes its own level. Round avatars and portraits aren't bound by the rule.

## Adding or changing a token

1. Check that an existing token doesn't already do the job. The [inventory](inventaire/index.html) shows the values in use and the closest token for each.
2. Add the raw value to `primitives.tokens.json` if it's new, then the role in `semantic.tokens.json` pointing to it (`"$value": "{color.terracotta.700}"`), with a `$description` that says when to use it.
3. A new semantic token is named after its path: `color.border.strong` becomes `--pz-color-border-strong`. The tokens that existed before this system keep their historic names through `$extensions["io.parenthese"].var` (see [decisions/0002](decisions/0002-keep-pz-names.md)).
4. Build, and commit the JSON together with the generated `tokens.css` and `tokens.js`:

```bash
npm --prefix design-system ci
npm --prefix design-system run build
```

The CI runs `npm --prefix design-system run check` and fails if `tokens.css` or `tokens.js` doesn't match the JSON. Never edit them by hand.

If the change touches what users see, explain why in the pull request, and record a lasting choice in `decisions/`.

## Hard-coded values: the ratchet

The front end still has values written by hand from before the tokens. They are not migrated all at once: the count may only go down.

<!-- counter:start -->
| Category | Hard-coded values left |
|---|---|
| Colours | 0 |
| Font sizes | 0 |
| Radii | 0 |
| Spacing | 0 |
| Shadows | 0 |
<!-- counter:end -->

`design-system/baseline.json` holds the count per file and per category (colours, font sizes, radii, spacing, shadows). `npm --prefix frontend run lint` runs ESLint and then `node design-system/audit.mjs --check`, which fails as soon as a file has more hard-coded values than its baseline, and gives each new value its replacement on the scales. A new file starts at zero. Nothing fails because of the values already there.

To migrate a file, list every value still written by hand with its replacement:

```bash
node design-system/audit.mjs --replacements src/components/PersonCard.css
```

When you remove hard-coded values, lock the progress in, in the same pull request:

```bash
npm --prefix design-system run baseline
```

This rewrites `baseline.json` and the counter above. Raising a count needs a reason in the pull request.

In the editor, [Stylelint](https://stylelint.io/) (`frontend/stylelint.config.mjs`) underlines hard-coded colours, font sizes, radii and shadows in CSS files as warnings; `npm --prefix frontend run lint:styles -- src/path/to/file.css` checks one file. `currentColor`, `transparent`, `inherit` and `0` are allowed. Colours and sizes in JavaScript (inline styles, canvas drawing) are counted by the ratchet only.

## Measuring

```bash
node design-system/audit.mjs            # summary of hard-coded values
node design-system/audit.mjs --json     # every occurrence, with file and line
node design-system/audit.mjs --write    # refreshes inventaire/index.html and audit.json
```

Colours are compared in OKLab: two colours less than 0.03 apart are grouped, and each group gets the closest `--pz-*` token. Translucent colours are compared as they look over the page background.

## Contributing

To propose a token, a component or a rule, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Decisions

- [0001, DTCG format and Style Dictionary](decisions/0001-dtcg-format.md)
- [0002, the `--pz-*` names stay](decisions/0002-keep-pz-names.md)
- [0003, the code is the source of truth](decisions/0003-code-is-source-of-truth.md)
- [0004, no drop shadows](decisions/0004-shadows.md)
- [0005, radii by nesting level, and concentric corners](decisions/0005-concentric-radii.md)
- [0006, type and spacing scales](decisions/0006-type-and-spacing-scales.md)
- [0007, colours of maps, places and warnings](decisions/0007-map-and-status-colours.md)
- [0008, tokens for the canvas, the annotations and the layout](decisions/0008-canvas-annotations-and-exceptions.md)
