# 0002. The `--pz-*` names stay

[Version française](0002-keep-pz-names.fr.md) · Accepted, December 2026

## Context

The 30 `--pz-*` variables were used more than 1,200 times across the front end when the tokens were introduced. Renaming them to match the new semantic paths (`--pz-ink` to `--pz-color-text-default`) would touch dozens of files for no visible gain, and break every open branch.

## Decision

Every existing variable keeps its exact name and value. Semantic tokens are named after their role in the JSON (`color.text.default`), and the historic CSS name is attached with `"$extensions": { "io.parenthese": { "var": "--pz-ink" } }`.

A token added from now on has no such extension: its CSS name is its path, `color.border.strong` gives `--pz-color-border-strong`.

The Tailwind theme name is the namespace followed by the variable name without its leading dashes (`--color-pz-ink`, class `text-pz-ink`); radii, shadows and easings drop the prefix they repeat (`--pz-r-s` gives `rounded-pz-s`, `--pz-shadow-lg` gives `shadow-pz-lg`). The `pz` part keeps the theme clear of Tailwind's own names, so no existing utility changes.

## Consequences

- Nothing breaks: the compiled CSS is the same, apart from where the `:root` block sits and the new component variables.
- Two naming schemes live side by side. The JSON is the place to read a token's role; the `$description` of each token says when to use it.
