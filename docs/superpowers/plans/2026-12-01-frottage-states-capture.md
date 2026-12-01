# Component States in the Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A capture records, for every recognised component and the elements in it, what hover, focus and disabled change, including focus rings and colours written through CSS variables, so stage 2 can make State variants.

**Architecture:** `packages/capture-dom/src/hover.ts` becomes a reader of three states. It still reads the style rules without touching the page, by rewriting a state's selector part to `:is(*)` and matching. It now gathers each element's state declarations in rule order and resolves them afterwards: the state's own custom properties come first (across all its rules), then the element's resting values. Values are normalised (`calc()` of px, empty `var()` fallbacks, missing spaces after `)`) before parsing. The walker stores `states` on elements; the mapper reads `states.hover`, falling back to the old `hover`.

**Tech Stack:** TypeScript, Zod, Bun test with happy-dom, Playwright (capture-dom e2e).

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-component-states-design.md`, stage 1.

## Global Constraints

- Nothing on the page changes: no attribute, element or style is written to it. No new extension permission.
- Schema: `ElementNode.states?: { hover?: StateLook; focus?: StateLook; disabled?: StateLook }`. `StateLook` is today's hover shape (`backgroundColor`, `color`, `restingColor`, `borderColor`, `opacity`, `decoration`, `boxShadows`) plus `outline?: { color: Rgba; width: number; style: string; offset: number }`. `hover` stays in the schema for older files; new captures write `states` only. No version change.
- Candidates: repeated custom elements (as today); elements with a valid component attribute (`componentOf` in `component.ts`); everything under each, within today's limits.
- State selectors:
  - hover: `:hover`;
  - focus: `:focus-visible`, and `:focus` used for an element only where no `:focus-visible` rule reached it;
  - disabled: `:disabled`, `[disabled]`, `[aria-disabled="true"]` (quoted or not), `[data-disabled]` (no value, `""` or `"true"`).
  - Under `:not()` a state part is a resting selector (skipped), as `:not(:hover)` is today.
- Focus and disabled targets: per component root, the root when it is natively interactive (`a[href]`, `button`, `input`, `select`, `textarea`, `summary`), has a `tabindex`, or has a `role` of button, link, tab, checkbox, radio, switch, menuitem or option; otherwise the first such element inside it in document order. A hit whose state part is in the selector's last compound must be a target. A hit whose state part is in an earlier compound must have a target as itself or an ancestor within its component.
- Time: the three states share one pass and one budget of 1000 ms (was 500). The rule limit applies to each state separately.
- Shadows fully transparent (`a === 0`) are dropped from `boxShadows`.
- Warnings keep their codes (`hover-unreadable`, `hover-partial`, `hover-stopped`); their text says "state rules (:hover, :focus-visible, :disabled)" instead of ":hover rules".

## Review Focus

1. Mainline's primary button, Tailwind 4 compiled: focus gives `borderColor` = `--ring` and a box shadow `0 0 0 3px` of `--ring` at 50 %; hover gives `--primary` at 90 %; disabled gives opacity 0.5. (Task 2, e2e Task 3)
2. A site-wide `:focus-visible { outline: 2px solid blue }`: only each component's focus target gets the outline, not its label or a card holding it. (Task 2)
3. `.btn:hover:not(:disabled)`: a hover, not a disabled state. `.x:not(:focus-visible)`: nothing. (Task 2)
4. An older file with `hover` on elements imports its Hover as before. (Task 1)
5. A page with no components: no state is read, and the budget isn't spent. (Task 2)

---

### Task 1: Schema and the mapper's read

**Files:** `packages/capture-schema/src/schema.ts` (`stateLook`, `states`, the element shape in the bounded-parts table beside `hover`), `src/__tests__/parse.test.ts`, regenerated `schema/capture-v1.json`; `packages/figma-mapper/src/hover.ts` and `layout.ts` (read `node.states?.hover ?? node.hover`); a mapper test.

- [ ] Tests: a capture with `states` (all three, with outline) parses; an outline width of -1 or a style over 20 characters is refused; an older capture with `hover` parses; the mapper makes the same hover patch from `states.hover` as from `hover`.
- [ ] Run, fail, implement, `bun run --filter @repo/capture-schema generate`, format the JSON, run the schema and mapper tests; commit `feat: record hover, focus and disabled states in the capture format`.

### Task 2: Reading three states

**Files:** `packages/capture-dom/src/hover.ts` (rename the exported reader to `readStates`, keep `analyse` exported with a `state` parameter); `src/__tests__/hover.test.ts`.

**Interfaces:**
- `export type State = "hover" | "focus" | "disabled"`
- `export function analyse(selector: string, state: State): Analysis` where `ok` also gives `subject: boolean` (the state part is in the last compound).
- `export function stateCandidates(doc, env, isComponent: (el: Element) => boolean): { candidates: Set<Element>; roots: Set<Root>; repeatedTags: Set<string>; targets: Set<Element> }`
- `export function readStates(roots, candidates, targets, deps): Map<Element, States>`, where `States = { hover?: StateLook; focus?: StateLook; disabled?: StateLook }`.
- `resolveVars` accepts an empty fallback (`var(--x,)` → `""`).
- `export function normalizeValue(text: string): string | null`: puts a space after `)` followed by a letter, digit, `#` or `.`, and works out `calc()` of px and plain numbers with `+ - * /`. Null for any other `calc()`.

- [ ] Tests (happy-dom, rules in a `<style>`):
  - each disabled form (`:disabled`, `[disabled]`, `[aria-disabled=true]`, `[aria-disabled="true"]`, `[data-disabled]`);
  - `:focus-visible` before `:focus`, and `:focus` alone;
  - the Review Focus cases 2, 3 and 5;
  - Tailwind-shaped rules (state rule setting `--tw-ring-color` only; a ring rule with `box-shadow: var(--tw-inset-shadow), …, var(--tw-ring-shadow), var(--tw-shadow)`; resting values for the other variables) giving a 3px ring of the ring colour;
  - `normalizeValue` on `calc(3px + 0px)color-mix(...)`;
  - outline shorthand and longhands;
  - transparent shadows dropped;
  - two rules setting one property: the later wins.
- [ ] Run, fail, implement, run `bun run --filter @repo/capture-dom test`; commit `feat: read hover, focus and disabled rules for every recognised component`.

### Task 3: In the walk

**Files:** `packages/capture-dom/src/walk.ts` (candidates with `components.of`, `readStates`, `element.states` with `restingColor` where a state sets `color`, lifted text hovers as today for hover only; a merged element's focus or disabled is counted partial); e2e fixture `e2e/fixtures/states.html` holding Mainline's button rules verbatim (from its compiled CSS) and three buttons marked as components (default, outline, one disabled); `e2e/states.spec.ts`; e2e snapshots updated (additions only).

- [ ] e2e: in real Chromium, Review Focus case 1 within 1/255 per channel, the disabled button's own `states.disabled.opacity` is 0.5, and no element outside the components has `states`.
- [ ] Run, fail, implement, run `test` and `test:e2e`; commit `feat: capture each component's states`.

### Task 4: Mainline, then finish

- [ ] Mainline capture (Playwright recipe: bundle `e2e/entry.ts` and `probe-entry.ts`, run against the live site): count components with each state, check the primary and outline buttons' focus ring and hover colour against Chrome's DevTools forced states, and measure the capture's time with states against master. Write `docs/superpowers/specs/2026-12-01-frottage-component-states-results.md`.
- [ ] Changeset (`@repo/capture-schema`, `@repo/capture-dom`, `@repo/figma-mapper` minor); full local CI; push; PR.
