# DaisyUI (v4 and v5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name DaisyUI v4 and v5 components from their classes and read DaisyUI's 20 theme colours.

**Architecture:** A class-table adapter in `@repo/ui-libraries` built on the shared `flatComponent` helper, wrapped by a per-row tag check. Detection and colours are read from the root's computed custom properties, with v4's bare OKLCH components converted to `oklch(…)`. No shared package changes.

**Tech Stack:** Bun 1.4, TypeScript, bun test with happy-dom, Playwright e2e, Biome.

**Spec:** `docs/superpowers/specs/2026-12-12-tracer-daisyui-design.md`

## Global Constraints

- **Rows and bases**, in table order:
  - Button `btn`; Badge `badge`; Card `card`;
  - Input `input`; Textarea `textarea`; Select `select`; FileInput `file-input`;
  - Checkbox `checkbox`; Radio `radio`; Toggle `toggle`; Range `range`;
  - Tab `tab`; Alert `alert`; Progress `progress`; Loading `loading`;
  - Kbd `kbd`; Avatar `avatar`; Status `status`.

  `link`, `stat`, `collapse` and `table` are **not** rows.
- **Tags each row accepts:**
  - Button: `button a input label div summary`;
  - Badge and Kbd: `span div kbd`;
  - Card, Alert and Avatar: `div section article`;
  - Input: `input label`;
  - Textarea: `textarea`;
  - Select: `select label`;
  - FileInput, Checkbox, Radio, Toggle and Range: `input`;
  - Tab: `a button input div`;
  - Progress: `progress`;
  - Loading and Status: `span div`.
- **Families:**
  - colours `primary secondary accent neutral info success warning error`;
  - sizes `xs sm md lg xl`.
- **`variant`:**
  - Button, Badge and Alert: `outline dash soft ghost link` (only those the row has), fallback `"solid"`.
  - Card: `card-border` or `card-bordered` gives `"border"`, `card-dash` gives `"dash"`, fallback `"solid"`.
  - Input, Textarea, Select and FileInput: `-ghost` gives `"ghost"`, `-bordered` gives `"bordered"`, fallback `"default"`.
- **`size`:** fallback `"md"` on rows with sizes: Button, Badge, Card, the four fields, Checkbox, Radio, Toggle, Range, Loading, Kbd and Status.
- **`color`:** fallback `"default"` on rows with colours: Button, Badge, the four fields, Checkbox, Radio, Toggle, Range, Alert, Progress and Status.
- **Other keys:**
  - Button `shape` is `square circle wide block`.
  - Loading `kind` is `spinner dots ring ball bars infinity`, with fallback `"spinner"`.
  - The flags are:
    - Button `active` (`btn-active`); `disabled` (`<base>-disabled` plus the shared attribute check);
    - Card `side` (`card-side`), `compact` (`card-compact`);
    - Checkbox, Radio and Toggle `checked` (attribute `checked`);
    - Tab `active` (`tab-active`, `aria-selected="true"` or attribute `checked`);
    - Range `vertical` (`range-vertical`), Alert `vertical` (`alert-vertical`);
    - Avatar `online`, `offline`, `placeholder` (`avatar-online`, `avatar-offline`, `avatar-placeholder`).
- **Detection:**
  - v5: `--color-base-100`, `--color-primary-content` and `--radius-field` are all non-empty on the root's computed style.
  - v4: `--b1`, `--pc` and `--bc` are non-empty, and `--p` matches `^\d+(\.\d+)?% [\d.]+ [\d.]+$`.
- **Colours:**
  - **Order:** the fixed order is `base-100 base-200 base-300 base-content primary primary-content secondary secondary-content accent accent-content neutral neutral-content info info-content success success-content warning warning-content error error-content`.
  - **v4 short names:** `p pc s sc a ac n nc b1 b2 b3 bc in inc su suc wa wac er erc`.
  - **Values:** use v5 `--color-<name>` first. Otherwise use the v4 short name, wrapped as `oklch(<value>)`, only when it matches the v4 pattern above.
  - **Checks and kind:** every value must pass `isColor` and `MAX_LIBRARY_TEXT`, and all colours are kind `semantic`.
  - **Missing primary:** the palette is `null` when `primary` is missing.
  - **Where it's read:** `themeElement` returns `doc.documentElement`.
- **Registry:** `[mui, bootstrap, antd, chakra, mantine, heroui, daisyui, baseUi, radixThemes, radix]`. The adapter has id `"daisyui"` and label `"DaisyUI"`.
- **Report line:** "N components named by DaisyUI."
- **Shared code:** no shared code changes. Library names `DaisyUI|daisyui|daisyUI` appear only in `packages/ui-libraries` and tests. Earlier libraries' tests must pass unedited, except the registry order test.
- **Probe bundle:** the limit is 49152, unchanged. About 3.5 KB is left, measured against 45615. If the build is over the limit, cut in this order: Status, Avatar, Kbd, Loading.

## Review Focus

1. **Tailwind-only page:** a Tailwind v4 page has `--color-*` scale variables but no `--color-base-100` or `--radius-field`. It is not DaisyUI. Test: detect false on such a root (Task 1).
2. **Bootstrap page:** a page with `--bs-primary` and `btn btn-primary` stays Bootstrap in the registry. Test: registry detects bootstrap (Task 2).
3. **Wrong tag:** a site element `<div class="progress">`, `<span class="input">` or `<p class="select">` is not named. Test (Task 1).
4. **Non-colour variables never enter the palette:** `--radius-field: .25rem`, `--border: 1px`, `--depth: 1`, and a v4 `--p` that isn't OKLCH (for example `--p: 1rem`). Test (Task 1).
5. **Mixed versions:** a root with both v5 `--color-primary` and v4 `--p` takes v5's value. A root with only v4 values gives the v5 names. Test (Task 1).

---

### Task 1: DaisyUI adapter

**Files:**
- Create: `packages/ui-libraries/src/daisyui/classes.ts` (rows, tags, `daisyuiComponent`), `detect.ts` (`isDaisyUI`), `theme.ts` (`daisyuiThemeFromCss`, `daisyuiThemeElement`), `index.ts` (adapter `daisyui`, re-exports).
- Create: `packages/ui-libraries/src/__tests__/fixtures/daisyui.html`, with measured v5 and v4 markup from the spec's Measured table (at least one element per row and per prop value family), plus Review Focus 3's wrong-tag elements.
- Test: `packages/ui-libraries/src/__tests__/daisyui.test.ts`.

**Interfaces:**
- Consumes: `flatComponent`, `FlatRow` and `FlatProp` from `../flat-classes`; `LibraryAdapter`, `LibraryComponent`, `LibraryTheme` and `IsColor` from `../types`; `MAX_LIBRARY_TEXT` from `@repo/capture-schema/component-rules`.
- Produces:
  - `daisyuiComponent(el: Element): LibraryComponent | null`;
  - `isDaisyUI(doc: Document): boolean`;
  - `daisyuiThemeFromCss(props: Record<string,string>, isColor: IsColor): LibraryTheme | null`, which returns `{ library: "daisyui", label: "DaisyUI", colors }`;
  - `daisyuiThemeElement(doc: Document): Element | null`;
  - `DAISYUI_ROWS: FlatRow[]`;
  - `daisyui: LibraryAdapter`, with `component: daisyuiComponent`, `detect: isDaisyUI`, `themeFromCss` and `themeElement`.

- [ ] **Step 1: Write the failing tests** in `daisyui.test.ts`, one `describe` per area:
  - **Components.** Each row on its fixture element gives the exact `{ name, props }`. Key cases:
    - `<button class="btn">` gives `{ name: "Button", props: { variant: "solid", color: "default", size: "md" } }`;
    - `btn btn-outline btn-primary btn-sm btn-circle btn-active` gives `{ variant: "outline", color: "primary", size: "sm", shape: "circle", active: true }`;
    - `<button class="btn" disabled>` includes `disabled: true`;
    - `<input class="input input-bordered input-lg">` (v4) gives `{ variant: "bordered", color: "default", size: "lg" }`;
    - `<label class="input input-ghost">` gives `variant: "ghost"`;
    - `card card-bordered` and `card card-border` both give `variant: "border"`;
    - `<input type="checkbox" class="checkbox checkbox-success" checked>` gives `checked: true, color: "success", size: "md"`;
    - `<a class="tab tab-active">`, `<button class="tab" aria-selected="true">` and `<input type="radio" class="tab" checked>` each give `{ name: "Tab", props: { active: true } }`;
    - `<span class="loading loading-dots loading-lg">` gives `{ name: "Loading", props: { kind: "dots", size: "lg" } }`;
    - `<a class="link">` and `<div class="stat">` give null.
  - **Review Focus 3:** `<div class="progress">`, `<span class="input">` and `<p class="select">` give null.
  - **Detection.**
    - The v5 root vars give true.
    - The v4 root vars (`--p: 65.69% .196 275.75`, `--pc`, `--b1`, `--bc`) give true.
    - Review Focus 1: Tailwind `--color-red-500` plus `--color-primary` without `--color-base-100` gives false.
    - An empty root gives false.
  - **Theme.**
    - v5 props give 20 colours in the fixed order, with the exact values passed through, for example `primary: "oklch(45% .24 277.023)"`.
    - v4 props give the same names, with `primary: "oklch(65.69% .196 275.75)"`.
    - Review Focus 5: mixed v4 and v5 props take v5's value.
    - Review Focus 4: non-colour vars are absent; `--p: 1rem` with no v5 primary gives null.
    - Missing primary gives null.
    - A value over `MAX_LIBRARY_TEXT` is dropped.
    - `daisyuiThemeElement(document)` is `document.documentElement`.
- [ ] **Step 2: Run** `bun test packages/ui-libraries/src/__tests__/daisyui.test.ts`. Expected: FAIL, because the module is not found.
- [ ] **Step 3: Implement the four files.**
  - Write the families once and generate rows from them, to keep the bundle small.
  - `daisyuiComponent` finds the first row whose base class is present. It returns null unless `el.tagName.toLowerCase()` is in that row's tags; otherwise it returns `flatComponent(el, [row])`.
  - Detection reads `getComputedStyle(doc.documentElement)`, as `bootstrap/index.ts` `reader` does.
- [ ] **Step 4: Run** the test, then `bun run --filter @repo/ui-libraries test`. Expected: PASS, with no other suite changed.
- [ ] **Step 5: Commit** `feat: add a DaisyUI adapter`.

### Task 2: Register DaisyUI; probe, capture, mapper and e2e tests; changeset; full CI

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts`;
  - `src/index.ts` (exports from Task 1);
  - `src/__tests__/registry.test.ts`;
  - `src/__tests__/boundary.test.ts` (pattern gains `DaisyUI|daisyui|daisyUI`).
- Test: `packages/component-probe/src/__tests__/probe.test.ts`. Add DaisyUI cases next to the HeroUI ones:
  - a `btn btn-primary` on a DaisyUI root is a Button attributed to DaisyUI;
  - a site `BuyButton` fiber on that element keeps its name `BuyButton`, attributed to DaisyUI's Button, with DaisyUI's props filling missing keys (as on Bootstrap pages);
  - `<div class="progress">` is not named.
- Test: `packages/capture-dom/src/__tests__/library.test.ts` and `component.test.ts`, mirroring the HeroUI cases. Include a v4 palette read from `<html>`.
- Test: `packages/figma-mapper/src/__tests__/variants.test.ts`, mirroring the HeroUI case and the "N components named by DaisyUI." line.
- Create: `packages/capture-dom/fixtures/daisyui.html`, with the v5 root vars and the Task 1 fixture markup.
- Modify: `packages/capture-dom/e2e/components.spec.ts`, adding a DaisyUI case: detection, at least three named components with props, and two palette colours.
- Create: `.changeset/ui-libraries-daisyui.md`, with the same packages and bump levels as `.changeset/ui-libraries-heroui.md` and the text "DaisyUI v4 and v5 components are named with their styles, colours, sizes and states, and its theme colours are read."

**Interfaces:**
- Consumes: Task 1's exports.

- [ ] **Step 1: Write the failing tests:**
  - registry order `[…, "heroui", "daisyui", "base-ui", "radix-themes", "radix"]`;
  - the DaisyUI fixture detects as `daisyui`;
  - Review Focus 2: Bootstrap vars plus `btn btn-primary` detects as `bootstrap`;
  - the boundary pattern;
  - the probe, capture, mapper and e2e cases above.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Make the changes.**
- [ ] **Step 4: Run the full local CI, uncached:**
  - `bun run lint --force`;
  - `bun run types --force`;
  - `bun run test --force` (0 cached);
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run --filter @repo/design-plugin build`;
  - `bun run --filter @repo/chrome-extension build`;
  - `bash scripts/check-bundles.sh`;
  - `bunx turbo run build-storybook --force`.

  Record the `apps/chrome-extension/dist/component-probe-entry.js` bytes at BASE and after. If `check-bundles.sh` fails on the probe size, apply the cut order with its tests and fixture cases, each cut as its own commit. Do not edit the limit or its comment.
- [ ] **Step 5: Commit** `feat: name DaisyUI components and read its theme`.

### Task 3 (controller): Real-page check

Capture and map daisyui.com (v5) and v4.daisyui.com. Use at least the button, input, tab and alert pages on each, plus checkbox and badge on v5. Record a table in the spec's "Real-page check" section, with components named by DaisyUI, sets with props, and the palette count. Also record any wrongly named site element. Commit `docs: record the DaisyUI real-page check`.
