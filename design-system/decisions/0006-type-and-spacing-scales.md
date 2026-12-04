# 0006. Type and spacing scales

[Version française](0006-type-and-spacing-scales.fr.md) · Decided, December 2026

## Type

The inventory counted 26 text sizes. Parenthèse is read by genealogists who are often older, so the scale is Tailwind's, known to contributors and to coding agents, with running text at 16 px: 12 · 14 · 16 · 18 · 20 · 24 · 30 · 36 (`xs` to `4xl`), in rem so the text follows the size the reader set in their browser.

Styles use a role, never a step:

| Token | Size | For |
|---|---|---|
| `--pz-text-badge` | 12 px | small badges nobody needs to read: a count on a photo, a keyboard key |
| `--pz-text-meta` | 14 px | dates, places, hints, captions, secondary details |
| `--pz-text-label` | 14 px | field labels, tabs, tags, eyebrows, small buttons |
| `--pz-text-body` | 16 px | running text, fields, menu items |
| `--pz-text-button` | 16 px | buttons |
| `--pz-text-name` | 18 px | names of people and trees in a list |
| `--pz-text-heading` | 20 px | section headings, quotes, milestones |
| `--pz-text-title-compact` | 24 px | a title on a phone |
| `--pz-text-title` | 30 px | titles of windows and screens, the name on a person card |

**14 px is the minimum for anything people read.** 12 px is only for small badges that carry nothing essential.

## Spacing

Base 4: 2 · 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 px, as `--pz-space-2` to `--pz-space-64` (the number is the size in pixels). 2 px is kept for the gap of a hairline. Values outside the scale (negative offsets, percentages, layout widths beyond 64 px) are layout, not spacing.

`node design-system/audit.mjs --replacements <file>` gives, for each value still written by hand, its replacement on these scales.
