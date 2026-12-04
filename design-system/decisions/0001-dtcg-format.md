# 0001. Tokens in the DTCG format, built with Style Dictionary

[Version française](0001-dtcg-format.fr.md) · Accepted, December 2026

## Context

The art direction lived as 30 CSS variables at the top of `frontend/src/styles/pz.css`. Nothing else could read them: not Tailwind, not a documentation tool, not a design tool, not an agent that wants to know which values exist and what each is for.

## Decision

Tokens are JSON files in the [W3C Design Tokens format 2025.10](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/), the first stable version of the standard (October 2025). [Style Dictionary](https://styledictionary.com/) v5, its reference implementation, generates `frontend/src/styles/tokens.css`: the `--pz-*` variables in `:root` and a Tailwind v4 `@theme inline` block that points at them.

Style Dictionary is a development dependency of `design-system/` only. The app has no new runtime dependency, and the generated CSS is committed, so building the app doesn't need it.

## Consequences

- One source, several outputs: CSS today, documentation and Figma variables later, from the same files.
- Composite types (shadows, typography) are less well supported by tools than single values. The build formats them itself.
- A token change is a JSON change plus a rebuild. The CI checks that `tokens.css` matches the JSON.
