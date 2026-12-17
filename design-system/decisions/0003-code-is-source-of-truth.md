# 0003. The code is the source of truth

[Version française](0003-code-is-source-of-truth.fr.md) · Accepted, December 2026

## Context

A design system can be led from a design tool (Figma variables exported to code) or from the repository (tokens in the code, exported to the design tool). Parenthèse is open source: its contributors work on GitHub, most of them without a Figma seat, and coding agents read files, not design files.

## Decision

The JSON files in `design-system/tokens/` are the only source. A value changes there, through a pull request, and everything else is generated from them. A Figma library, if there is one later, is a mirror generated from these files, never edited by hand to change a value.

## Consequences

- A change to the art direction is reviewed like code: a diff, a CI check, a decision written in `decisions/`.
- Anyone can propose a token without a design tool.
- Exploring new directions visually happens outside the system, and comes back as a token change.
