# AGENTS.md

Instructions for coding agents working on Parenthèse, a family tree app people build together. Humans start with [README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md); everything there applies to agents too.

## Repository

- `frontend/`: React 19 + Vite, plain JavaScript (JSX), Tailwind 4 and the `pz-*` classes of `frontend/src/styles/pz.css`.
- `backend/`: Node + TypeScript API, Prisma on PostgreSQL.
- `design-system/`: design tokens (DTCG JSON), their build into `frontend/src/styles/tokens.css`, and the audit of hard-coded values.
- `frontend/src/ui/`: the React components of the design system, with their stories.

## Checks before you push

```bash
npm --prefix frontend run lint && npm --prefix frontend test && npm --prefix frontend run build
npm --prefix frontend run build-storybook && npm --prefix frontend run test:stories
npm --prefix design-system run check && npm --prefix design-system test
```

`lint` also runs `design-system/audit.mjs --check`: it fails when a file gains a hard-coded colour, size, radius or shadow, and names the token to use instead.

## Code rules

- No comments in code, except a one-line why that nobody could guess.
- Every visible text goes through `t()` (`import { t } from '../i18n'` from `frontend/src/components/`), French text as the key, with its English entry in `frontend/src/i18n/en/`. Components take their labels as props; the screen passes `t('…')`.
- The French interface says "vous".
- Repository docs are written in English with a French version next to them (`README.fr.md`).

## Design system

Read [design-system/README.md](design-system/README.md) once; a new token or component needs a proposal first ([design-system/CONTRIBUTING.md](design-system/CONTRIBUTING.md)). The short version:

- **Tokens only.** Colours, font sizes, spacing, radii, rings and easings come from `var(--pz-*)`. Never write a hex value, a px font size or a px radius in a style. `node design-system/audit.mjs --replacements <path>` lists every hard-coded value under a path with the token that replaces it.
- **Colours by role.** Page `--pz-bg`, surfaces `--pz-surface`, recessed areas `--pz-sunken`. Text `--pz-ink`, `--pz-ink-2` (labels, subtitles), `--pz-muted` (hints, dates). Borders `--pz-line`, `--pz-line-soft`, `--pz-line-strong`. Accent `--pz-a50` to `--pz-a800` (`--pz-a700` for accent text and links, `--pz-a500` never for text). States `--pz-danger`, `--pz-danger-bg`, `--pz-success`, `--pz-success-bg`. The role of each one is its `$description` in `design-system/tokens/semantic.tokens.json`.
- **Scales.** Text: `--pz-text-badge|meta|label|body|button|name|heading|title-compact|title`; text people read is 14 px or more. Spacing: `--pz-space-2|4|8|12|16|20|24|32|40|48|64`. Radii by nesting: `--pz-radius-sheet` (22) > `card` (14) > `control` (10) > `inner` (4), plus `pill`, `round`, `portrait`.
- **Concentric corners.** An element in the corner of another takes the outer radius minus the padding between them: `calc(var(--pz-radius-card) - var(--pz-space-4))`.
- **No drop shadows.** A surface stands apart by its 1 px `--pz-line` border; a window by `--pz-scrim`. Focus and selection are rings: `--pz-ring-focus`, `--pz-ring-selected`.
- **Which component.** A window: `Dialog` (a bottom sheet on a phone); a window opened from another window: `Dialog` with `nested`. A text input: `Field`, which passes `value`, `onChange`, `type`, `name`, `required` to its input. One choice among a few: `RadioGroup` (`variant="cards"` when each option needs a description); more than five options: a `select` inside `.pz-field`. An action: `Button`, which passes `onClick`, `form`, `aria-label` to its button; the primary action comes last. A state in a list: `Badge` with `tone` `success` (done, accepted), `warning` (waiting, conflict), `danger` (refused, deleted). A person: `Portrait`. Sections of a panel: `Tabs`, with one `role="tabpanel"` per tab.
- **Layout.** Stack the fields of a form in a grid with `gap: var(--pz-space-16)`, and the sections of a window with `var(--pz-space-24)`. A secondary line under a title takes the `pz-sub` class; a small uppercase line above it, `pz-eyebrow`.
- **Components first.** Build screens from `frontend/src/ui/` (`import { Badge, Button, Card, Dialog, Field, Portrait, RadioGroup, Tabs } from '../ui'`). Reach for a `pz-*` class only when no component fits (`pz-sub` for a secondary line, `pz-eyebrow`, `pz-title`, `pz-hint`, `pz-divider`: see `frontend/src/styles/pz.css`), and for new CSS only when no class fits. Rings are `box-shadow: var(--pz-ring-focus)`. When a component is missing, write it in `frontend/src/ui/` with a story per state rather than inline in a screen.

## Querying the Storybook MCP server

The Storybook documents each component, its props and its stories, and serves them to agents over MCP.

1. Start it: `npm --prefix frontend run storybook` (port 6006).
2. Register it once: `npx mcp-add --type http --url "http://localhost:6006/mcp" --scope project`. Without an MCP client, send JSON-RPC over HTTP to the same URL (`tools/list`, then `tools/call`).
3. Useful tools:
   - `docs-list`: every component and docs page, with the id the other tools take.
   - `docs-show` with an id (`components-dialog`): the props (type, default, description) and the first stories of one component, with their code.
   - `docs-show-story`: the code of any other story.
   - `stories-find-by-component`: the stories that render a source file.
   - `stories-preview`: links to rendered stories, to check what you built.

Ask the server before writing UI: which component exists, what props it takes, which story shows the state you need. Copy the story's usage rather than guessing.

The published Storybook is built from `main` and served by GitHub Pages.

## Visual and accessibility tests

`frontend/tests/storybook/stories.spec.js` opens every story of the built Storybook, runs axe (a serious or critical violation fails) and compares a screenshot. Reference screenshots live in `frontend/tests/storybook/__screenshots__/linux/` and are made in the Playwright container of the CI: a new story makes the CI fail once and upload the `storybook-captures` artifact, whose new files are committed.
