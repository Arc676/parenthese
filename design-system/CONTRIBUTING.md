# Contributing to the design system

[Version française](CONTRIBUTING.fr.md)

The design system is the set of tokens in `tokens/`, the components in `frontend/src/ui/` and the rules in `decisions/`. Everyone can improve it. This page says how a change gets in, and who decides. For the project in general, see the [main contributing guide](../CONTRIBUTING.md).

## Two kinds of change

**Using the system better** needs no proposal. Replacing a hard-coded value with its token, using a component where a screen rebuilt it by hand, fixing a contrast: open a pull request directly. [MIGRATION.md](MIGRATION.md) says how the existing values were replaced; new code follows the same rules.

**Changing the system** starts with an issue, using the [Design system proposal](https://github.com/IliesAllali/parenthese/issues/new?template=design-system.md) template: a new token, a new component or variant, a change of value, a new rule. Discuss it there before writing code, so a careful pull request isn't declined for a reason that could have been said earlier.

## What a proposal needs

A proposal enters the system when:

1. **it serves at least two screens.** Something one screen needs stays local to that screen.
2. **it creates no value.** It uses existing tokens, or it explains in the proposal why a new one is needed. A new token gets a `$description` that says when to use it.
3. **it is accessible.** Text contrast of 4.5:1 or more, 3:1 for the outline of a control, a touch target of 44 px, a visible focus.
4. **it follows the art direction.** Terracotta on warm paper, Newsreader for names and titles, DM Sans for the interface, no new drop shadow, no animation on a frequent gesture.
5. **it has its story and its docs.** A component comes with a story per state (hover, focus, disabled, error, loading as they apply) and a JSDoc line per prop. Its texts go through `t()`.

## Who decides

- **The contributor** proposes, in an issue first for anything new.
- **The CI** judges what can be measured:
  - the ratchet on hard-coded values (`npm --prefix frontend run lint`);
  - `tokens.css` in step with the tokens;
  - a screenshot and an axe check on every story.
- **The maintainer** decides the rest, the art direction above all, in the issue.

## Where decisions are written

Every lasting choice gets a page in [`decisions/`](decisions/), in English and French: the context, the decision, what it leaves out. A decision that is written down is not argued again; changing it takes a new proposal that names the page it replaces.

## Checking your change

```bash
npm --prefix frontend run lint
npm --prefix frontend run build-storybook && npm --prefix frontend run test:stories
npm --prefix design-system run check
```

- **`audit.mjs --replacements`.** `node design-system/audit.mjs --replacements <file>` lists each value still written by hand, with the token that replaces it.
  - "the same colour" means nothing changes on screen.
  - "closest token" means you have to check on screen.
  - "no token of this hue yet" means the colour needs a proposal, not a replacement.
- **Updating the baseline.** When your change removes hard-coded values, run `npm --prefix design-system run baseline` and commit `design-system/baseline.json`.
- **New reference screenshots.** A new or changed story makes the `Storybook` job of the CI fail once and upload the `storybook-captures` artifact. Its new images go in `frontend/tests/storybook/__screenshots__/linux/`.
