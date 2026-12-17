---
name: parenthese-ui
description: Build or change a screen of Parenthèse with its design system. Use when writing JSX or CSS in frontend/src, adding a window, a form, a panel or a card, or reviewing UI code for hard-coded values.
---

# Building a Parenthèse screen

1. **Ask the Storybook first.** With `npm --prefix frontend run storybook` running, call the MCP server at `http://localhost:6006/mcp`: `docs-list`, then `docs-show` for each component you need. Use the props and stories it returns; don't guess an API.
2. **Compose from `frontend/src/ui/`.** Dialog for a window (a sheet on a phone), Field for every input with its label and error, RadioGroup for one choice among a few, Button for actions (primary last, ghost to cancel), Card for surfaces, Badge for short labels and states (success, warning, danger tones), Tabs for sections, Portrait for a person.
3. **Lay out with tokens.** Gaps and padding take `--pz-space-*`, text `--pz-text-*`, corners `--pz-radius-*` following the concentric rule. No hex, px font size or px radius; no drop shadow.
4. **Texts through `t()`.** French key, English entry in `frontend/src/i18n/en/`. Labels such as `closeLabel` and `loadingLabel` are passed translated.
5. **Check.** `node design-system/audit.mjs --replacements <your files>` must print "No hard-coded values." Then `npm --prefix frontend run lint`. A new component gets a story per state (hover, focus, disabled, error, loading) and a JSDoc line per prop.
