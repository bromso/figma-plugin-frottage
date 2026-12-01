# Dark Pass in the Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With Light and Dark ticked, each size is captured a second time in the site's other theme, by switching the site's own dark context on `<html>` for a moment. The pair is stored in the file, and the page is put back exactly as it was.

**Architecture:**
- `packages/capture-dom/src/themes.ts` finds the dark context (`darkContext`) and runs a capture inside the other theme (`inOtherTheme`), restoring in a `finally`.
- The viewport run asks for one more capture per size, flagged as the pair. The page script switches, captures and restores, and marks the capture `pairOf`.
- The import ignores pair captures until stage 2.

**Tech Stack:** TypeScript, Zod, Bun test with happy-dom, Playwright (capture-dom e2e).

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-dark-pass-design.md`, stage 1.

## Global Constraints

- **When the pass runs:** only when `themeChoice` has both `light` and `dark` true. A run without `themeChoice` (an older popup) runs no pass.
- **The context:**
  - a class or an attribute on `document.documentElement`;
  - found from theme blocks (`readThemes`'s Dark context whose selector is `.x`, `html.x`, `:root.x`, `[attr=value]`, `html[attr=value]` or `:root[attr=value]`);
  - else from rules whose selector uses it as an ancestor (`.dark *`, `.dark .y`, `:is(.dark *)`, `:where(.dark, .dark *)`, `[data-theme=dark] .y`).
  - Only the names `dark` (class) or a value `dark` (attribute) count.
  - None found: no pass, and the run records `darkPass: "none"`.
- **Switching:**
  - the context is added if `<html>` lacks it (`pairOf.theme = "Dark"`), removed if it has it (`"Light"`);
  - a `<style data-frottage-pass>` with `*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important}` is added;
  - two animation frames pass, then the walk runs;
  - the context and the style are restored in a `finally`, before image fetching.
- **Format:** `pairOf: { theme: "Light" | "Dark" }` on the second capture, beside the same `version` and `site` as its twin. Schema version unchanged.
- **The run:**
  - the pair capture follows its twin at the same width, before the next resize;
  - a failed pair doesn't stop the run; it is counted (`pairsFailed`) and the twin stays;
  - a page with no context runs no more pair attempts after the first says so.
- **The import (stage 1):** pair captures are left out of grouping and counting. Nothing in Figma changes.

## Review Focus

1. A page captured while dark: the pass removes `.dark`, captures Light, and puts `.dark` back. (Task 1, e2e)
2. The walk throws mid-pass: `<html>` and the style element are restored anyway. (Task 1)
3. `next-themes` with `class="dark"` on `<html>` plus `style="color-scheme: dark"`: only the class is switched, and the style attribute stays as it was. (Task 1)
4. A site with only `dark:` utilities: found by its rules, and the pass runs. (Task 1)
5. A dropped file with pair captures imports exactly as the same file without them. (Task 3)

---

### Task 1: Finding and switching the dark context

**Files:** `packages/capture-dom/src/themes.ts` (`darkContext`, `inOtherTheme`), `src/index.ts` exports, `src/__tests__/themes.test.ts`; e2e `fixtures/dark.html`, `fixtures/dark-utilities.html`, `e2e/dark.spec.ts`.

**Interfaces:**
- `export type DarkContext = { kind: "class"; name: string } | { kind: "attribute"; name: string; value: string }`
- `export function darkContext(doc: Document): DarkContext | null`
- `export async function inOtherTheme<T>(doc: Document, context: DarkContext, run: () => T): Promise<{ theme: "Light" | "Dark"; value: T }>`

- [ ] **Unit tests (happy-dom):**
  - a `.dark { --x }` block gives the class;
  - a `[data-theme="dark"]` block gives the attribute;
  - `.dark .y {}` alone gives the class;
  - `[data-mode=dark] *` gives the attribute;
  - a `.darkness` class and `[data-theme=dim]` give nothing;
  - a page with no dark rules gives null.
- [ ] **e2e (Chromium):**
  - Light page: the pair's text colour is the dark one; the twin's keys equal the pair's; `<html>` class and the style elements are as before.
  - Page loaded dark: the pair is Light.
  - A walk that throws restores `<html>`.
  - The utilities-only fixture switches.
- [ ] Run, fail, implement, run `test` and `test:e2e`; commit `feat: find a site's dark context and capture inside the other theme`.

### Task 2: The pair in the run and the file

**Files:**
- `packages/capture-schema/src/schema.ts` (`pairOf`), its tests, the regenerated JSON;
- `apps/chrome-extension/src/page-capture.ts` (a `__frottagePair` flag: run the walk through `inOtherTheme`, mark `pairOf`, or send an error `NO_DARK_CONTEXT`);
- `service-worker.ts` and `messages.ts` (`pair` on the start message);
- `offscreen.ts` (`capture(item, language, site, pair)`);
- `viewport-run.ts` (after a twin, one pair capture when both themes are ticked; `pairsFailed`; stop asking after `NO_DARK_CONTEXT`);
- tests in `apps/chrome-extension/src/__tests__`.

- [ ] **Tests:**
  - the schema accepts `pairOf` and refuses another theme;
  - the run asks one pair per width only with both themes, in order twin then pair;
  - a failed pair is counted and the run goes on;
  - after `NO_DARK_CONTEXT` no more pairs are asked;
  - the page script with the flag marks `pairOf` and passes the walk through `inOtherTheme`.
- [ ] Run, fail, implement, run the extension and schema tests; commit `feat: capture each size again in the site's other theme`.

### Task 3: The import leaves pairs out (for now)

**Files:** `packages/ui/src/import/versions.ts` (`groupVersions` skips captures with `pairOf`), `import-flow.ts` counting, tests.

- [ ] Tests: a file of three device captures plus three pairs imports as three device frames, with the same report as without the pairs.
- [ ] Run, fail, implement, run UI tests; commit `feat: an import leaves a capture's dark pair for later`.

### Task 4: Mainline and finish

- [ ] Mainline with the real extension flow simulated in Playwright (walker, probe, `inOtherTheme` with the found context):
  - the pair of the privacy page has light body text;
  - the outline button's Dark background is `input` at 30 %;
  - `<html>` is unchanged after;
  - time per pair.

  Record in a results file.
- [ ] Changeset; full local CI; review; push; PR.
