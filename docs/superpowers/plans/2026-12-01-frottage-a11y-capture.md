# Accessibility Facts in the Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each captured element records what its markup and the browser state about its accessibility, so the mapper can later work out names, roles, focus order, states and issues.

**Architecture:** A pure module `packages/capture-dom/src/a11y.ts` reads one element's facts (`a11yOf`), and the walker stores them as `semantic.a11y` when there are any. The schema gains the optional field; nothing else changes.

**Tech Stack:** TypeScript, Zod, Bun test with happy-dom, Playwright (capture-dom e2e).

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-accessibility-design.md`, stage 1.

## Global Constraints

- Optional and additive: no schema version change; older files parse unchanged.
- No new extension permission; facts come from the DOM and computed style only.
- Referenced texts (`aria-labelledby`, `aria-describedby`, a form field's `<label>`) are read with the walker's `publicText`, never a field's value, and cut to 500 characters; `title` likewise.
- `semantic.a11y` is absent on an element with nothing to record.

## Interfaces

```ts
// capture-schema: semantic.a11y
a11y?: {
  tabIndex?: number;        // the tabindex attribute as written, an integer
  focusable?: true;         // takes focus: natively focusable and not disabled, or an explicit tabindex >= 0
  labelledBy?: string;      // aria-labelledby resolved to the referenced elements' text
  describedBy?: string;     // aria-describedby likewise
  label?: string;           // a form field's <label> text
  title?: string;
  inputType?: string;       // an <input>'s type, lowercased
  altEmpty?: true;          // an <img> with alt="" (decorative)
  ariaHidden?: true;        // aria-hidden="true"
  pointer?: true;           // computed cursor: pointer, where no ancestor has it
  states?: {
    expanded?: boolean; selected?: boolean; disabled?: boolean; required?: boolean; invalid?: boolean;
    checked?: "true" | "false" | "mixed"; pressed?: "true" | "false" | "mixed";
    current?: string;       // aria-current's value, unless "false"
  };
};
// capture-dom
export function a11yOf(el: Element, deps: { text: (el: Element) => string; cursor: string; parentCursor: string }): A11y | undefined;
```

## Review Focus

1. `aria-labelledby` naming several ids, one missing: the found texts joined by a space. (Task 2)
2. A disabled `<button>` is not focusable; `<a>` without `href` is not; `tabindex="-1"` is not but is recorded. (Task 2)
3. A password field's `<label>` is read, its value never. (Task 2)
4. A link inside a `cursor: pointer` card: only the card records `pointer`. (Task 2)
5. `checked` on a checkbox reads the live `checked` property, not just the attribute. (Task 2)

---

### Task 1: Schema

**Files:** `packages/capture-schema/src/schema.ts`, `src/__tests__/parse.test.ts`, regenerated `schema/capture-v1.json`.

- [ ] Tests: a capture with `semantic.a11y` (every field) parses; a long `labelledBy` (over 500) and a `tabIndex` of 1.5 are refused; an older capture parses unchanged.
- [ ] Run, fail, implement, `bun run --filter @repo/capture-schema generate`, `bunx biome format --write packages/capture-schema/schema/capture-v1.json`, run the schema tests; commit `feat: record an element's accessibility facts in the capture format`.

### Task 2: Reading the facts

**Files:** create `packages/capture-dom/src/a11y.ts`, `src/__tests__/a11y.test.ts`; modify `walk.ts` (`semanticOf` gains `a11y` from `a11yOf` with the element's computed cursor and its parent's), `e2e/walk.spec.ts`.

- [ ] Unit tests (happy-dom) for each Review Focus case and: `aria-expanded`, `aria-pressed="mixed"`, `aria-current="page"`, `required`, `aria-invalid`, `<input type="email">`, `alt=""`, `aria-hidden`, a `<label for>` and a wrapping `<label>`, `title`; an element with nothing records `undefined`.
- [ ] e2e: a page with a button, a labelled input, a disclosure and a pointer card captures those facts in real Chromium.
- [ ] Run, fail, implement, run `bun run --filter @repo/capture-dom test` and `test:e2e`; commit `feat: read each element's accessibility facts while capturing`.

### Task 3: Check, docs, changeset

- [ ] Mainline capture (Playwright recipe): count elements with `focusable`, `states`, `labelledBy`, `pointer`; record in the PR.
- [ ] Changeset (`@repo/capture-schema`, `@repo/capture-dom` minor); full local CI; push; PR.
