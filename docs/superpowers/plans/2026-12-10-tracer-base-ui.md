# Base UI (shared headless table) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name Base UI's widgets (Checkbox, Switch, Radio, Tab, Select, Slider, Progress, AccordionItem, AccordionTrigger) and their states on Base UI pages, through a shared headless table that Radix can later plug a dialect into.

**Architecture:**
- `@repo/ui-libraries` gains `headless.ts`: a table of rows (name, roles, states) and a `HeadlessDialect` type (one CSS selector per row, plus how each state is written). Base UI is the first dialect and the fifth adapter.
- The probe gains one generic rule. For an adapter with `headless: true`, an element with a `data-slot` is not the library's, so shadcn names win.
- The mapper's report line becomes library-neutral.

**Tech Stack:** Bun 1.4, TypeScript, happy-dom (unit tests; it supports `:has()` and `:is()`), Playwright (capture-dom e2e), Biome.

**Spec:** `docs/superpowers/specs/2026-12-10-tracer-base-ui-design.md`

## Global Constraints

- **No library names in shared code.** The non-test code of `capture-dom`, `capture-schema`, `component-probe` and `figma-mapper` names no UI library. The boundary pattern in `packages/ui-libraries/src/__tests__/boundary.test.ts` gains `Base UI|data-activation-direction|data-base-ui`.
- **Earlier libraries:** MUI, Bootstrap, Ant Design and Chakra keep today's behaviour. Their tests are unedited, except the report-wording line (Task 4).
- **Registration:** adapter id `base-ui`, label `Base UI`, order `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi]`.
- **No colour hooks on Base UI.**
- **Detection:** at least 3 elements with a distinctive Base UI attribute (`data-unchecked`, `data-activation-direction`, `data-panel-open`, `data-popup-open`, `data-progressing`, or any `data-base-ui-*`), scanning at most 5000 elements. `data-checked` alone never counts.
- **A row ships only if measured on base-ui.com (Task 2).**
- **Probe bundle limit:** 28672 bytes. If it is exceeded, raise it to 32768 in `scripts/check-bundles.sh` with a dated reason comment.
- **Report line:** `${n} component(s) named by ${label}.` replaces `named by ${label}'s classes.`
- **Commits:** conventional, ending with the implementer model's own Co-Authored-By trailer. Never `--no-verify`. `.claude/launch.json` stays untracked.

## Review Focus

1. **A site's own `role="checkbox"` on a Base UI page,** with no Base UI attribute → not named. Test in Task 2.
2. **A Chakra v2 page,** which writes `data-checked` and `data-disabled` → detected as Chakra, never as Base UI. Detection tests in Task 2, registry order in Task 4.
3. **shadcn on Base UI:** `data-slot="tabs-trigger"` together with `data-activation-direction` → named `Tabs trigger` by its marker, not `Tab`. Test in Task 3.
4. **A selector that throws** (an old engine without `:has`) → that row doesn't match. Other rows still work and nothing throws out of `headlessComponent`. Test in Task 1.
5. **An AccordionTrigger nested in an AccordionItem** → each element gets its own row. The item is not named Trigger, and a plain `button` inside a Tab is not named AccordionTrigger. Test in Task 2.

---

### Task 1: The shared headless module

**Files:**
- Create: `packages/ui-libraries/src/headless.ts`
- Modify: `packages/ui-libraries/src/index.ts` (export the module's types and function)
- Modify: `packages/ui-libraries/src/types.ts` (add `headless?: true` to `LibraryAdapter`)
- Test: `packages/ui-libraries/src/__tests__/headless.test.ts`

**Interfaces:**
- Produces:
```ts
export type HeadlessRow = { name: string; roles: readonly string[]; states: readonly string[]; orientation?: boolean };
export type HeadlessState = { attr: string; equals?: string };
export type HeadlessDialect = {
  marks: Readonly<Record<string, string>>;                      // row name → CSS selector
  states: Readonly<Record<string, readonly HeadlessState[]>>;   // state → how it is written
};
export const HEADLESS_ROWS: readonly HeadlessRow[];
export function headlessComponent(el: Element, rows: readonly HeadlessRow[], dialect: HeadlessDialect): LibraryComponent | null;
// in LibraryAdapter (types.ts), with this comment:
// The library is headless: an element with a `data-slot` marker belongs to the site's own components.
headless?: true;
```
- **`HEADLESS_ROWS`,** in this order:
  - `Checkbox` — roles `["checkbox"]`, states `checked`, `disabled`, `invalid`, `readonly`.
  - `Switch` — `["switch"]`, states `checked`, `disabled`, `invalid`, `readonly`.
  - `Radio` — `["radio"]`, states `checked`, `disabled`, `invalid`, `readonly`.
  - `Tab` — `["tab"]`, states `selected`, `disabled`, plus `orientation`.
  - `Select` — `["combobox"]`, states `open`, `placeholder`, `disabled`, `invalid`.
  - `Slider` — `["group"]`, states `disabled`, plus `orientation`.
  - `Progress` — `["progressbar"]`, states `progressing`, `complete`.
  - `AccordionItem` — `[]`, states `open`, `disabled`, plus `orientation`.
  - `AccordionTrigger` — `[]`, states `open`, `disabled`, plus `orientation`.
- **Matching rules:**
  - A row with roles matches only when the element's `role` attribute is one of them. A row without roles skips the role check.
  - A row with no entry in `dialect.marks` never matches.
  - `el.matches(selector)` runs inside try/catch; a throw means no match.
  - The first matching row wins.
- **Props:**
  - Each state in the row is set to `true` when any of its `dialect.states` entries is present on the element: the attribute exists and, if `equals` is given, has that value.
  - `disabled` is also true for the `disabled` attribute, `aria-disabled="true"` or `data-disabled`, whatever the dialect says.
  - `orientation` is `"horizontal"` or `"vertical"`, read from `data-orientation`, for rows with `orientation: true`. Any other value is left out.
  - States that are absent are left out (no `false`).

- [ ] **Step 1: Write the failing tests** in `headless.test.ts`, using happy-dom as in `chakra-classes.test.ts`, with a test dialect:
```ts
const TEST: HeadlessDialect = {
  marks: { Checkbox: "[data-x-check]", Tab: "[data-x-tab]", AccordionItem: "[data-x-item]:is([data-x-open],[data-x-closed])", Slider: ":has(> [data-x-thumb])" },
  states: { checked: [{ attr: "data-x-check", equals: "on" }], selected: [{ attr: "data-x-on" }], open: [{ attr: "data-x-open" }] },
};
```
  Tests and assertions:
  - "a row needs its role and its mark": `<span role="checkbox" data-x-check="on">` → `{ name: "Checkbox", props: { checked: true } }`. `<span role="checkbox">` → null. `<span data-x-check="on">` (no role) → null.
  - "a state's value must match when `equals` is given": `data-x-check="off"` → `{ name: "Checkbox", props: {} }`.
  - "disabled is read from the three standard forms": for each of `disabled`, `aria-disabled="true"` and `data-disabled` → `props.disabled === true`. `aria-disabled="false"` → no `disabled` key.
  - "orientation is horizontal or vertical only": a Tab with `data-orientation="vertical"` → `orientation: "vertical"`. With `data-orientation="diagonal"` → no key.
  - "a row without roles matches by its selector alone": `<div data-x-item data-x-open>` → `{ name: "AccordionItem", props: { open: true } }`. `<div data-x-item>` → null.
  - "a child mark through :has": `<div role="group"><span data-x-thumb></span></div>` → Slider.
  - "a selector that throws matches nothing and throws nothing": a dialect with `Checkbox: "[["` and `Tab: "[data-x-tab]"` → the checkbox element gives null, and `<button role="tab" data-x-tab data-x-on>` gives `{ name: "Tab", props: { selected: true } }`.
  - "a row the dialect doesn't mark never matches": `<div role="progressbar">` → null.
  - "the table": `HEADLESS_ROWS.map(r => r.name)` equals the nine names above, in order.
- [ ] **Step 2:** Run `bun test packages/ui-libraries/src/__tests__/headless.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `headless.ts`, add the `types.ts` field, and export from `index.ts`.
- [ ] **Step 4:** Run the same test file, then `bun run --filter @repo/ui-libraries test` and `bun run --filter @repo/ui-libraries types`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: a shared table for headless UI libraries`.

### Task 2: Measure base-ui.com, then the Base UI dialect and detection

**Files:**
- Create: `packages/ui-libraries/src/base-ui/dialect.ts`, `base-ui/detect.ts`, `base-ui/index.ts`
- Create: `packages/ui-libraries/src/__tests__/fixtures/base-ui.html` (measured markup, text stripped)
- Test: `packages/ui-libraries/src/__tests__/base-ui.test.ts`

**Interfaces:**
- Consumes: `HEADLESS_ROWS`, `headlessComponent` and `HeadlessDialect` from Task 1.
- Produces:
  - `BASE_UI_DIALECT: HeadlessDialect`;
  - `baseUiComponent(el: Element): LibraryComponent | null`;
  - `isBaseUi(doc: Document): boolean`;
  - `baseUi: LibraryAdapter = { id: "base-ui", label: "Base UI", detect: isBaseUi, component: baseUiComponent, headless: true }`. It is not registered yet (Task 4 does that).

- [ ] **Step 1: Measure.**
  - Write a throwaway Playwright script in `packages/capture-dom`, named `.measure-base-ui.mjs`. Delete it before committing; it is never committed.
  - Open each of these pages at 1440×900 and wait for network idle: `https://base-ui.com/react/components/{checkbox,switch,radio,tabs,select,slider,progress,accordion}`.
  - For each page's first demo (the first `main` element whose class starts `css-modules_` or `demos_`, outside `nav`, `pre` and `table`), record every element's tag, `role` and `data-*` / `aria-*` attributes.
  - Also do these interactions and record the attributes afterwards:
    - click the second Tab;
    - click the first Accordion trigger;
    - click the Select trigger;
    - press Escape.
  - Write the trimmed markup, with no text content and no `class`/`id`/`style`/`aria-controls`/`aria-labelledby`, into `fixtures/base-ui.html`. Use one `<section data-demo="checkbox">` per page, including the after-click states as separate sections (for example `data-demo="tabs-after-click"`).
  - Record in the report:
    - whether the selected Tab carries `data-active` or `data-selected`;
    - whether the open Accordion item carries `data-open`;
    - which attribute the open trigger carries;
    - whether the Select trigger carries `data-popup-open` when open.
- [ ] **Step 2: Write the failing tests** in `base-ui.test.ts`. Load the fixture into a happy-dom document and read each demo:
  - "each measured widget is named, with its states", one test per row. For example:
    - the checked checkbox span → `{ name: "Checkbox", props: { checked: true } }`;
    - the unchecked radio → `{ name: "Radio", props: {} }`;
    - the selected Tab → `selected: true, orientation: "horizontal"`, and an unselected Tab has no `selected`;
    - the Select trigger with `data-placeholder` → `{ name: "Select", props: { placeholder: true } }`;
    - the slider's `role="group"` root → Slider;
    - the progress root → `{ name: "Progress", props: { progressing: true } }`;
    - an Accordion item that is closed → `{ name: "AccordionItem", props: { orientation: "vertical" } }`, and after the click → `open: true`;
    - the trigger → AccordionTrigger, with `open: true` after the click.
    
    Use the exact attributes the fixture holds. A row with nothing measured is removed from `BASE_UI_DIALECT.marks` and from the test, with a ruling line in the report.
  - "a site's own role=checkbox is not Base UI's": `<span role="checkbox" aria-checked="true">` → null (Review Focus 1).
  - "an item is not its trigger, and a Tab's button is not an AccordionTrigger": the AccordionItem element is never named AccordionTrigger, and a `<button role="tab" data-activation-direction="none">` is named Tab (Review Focus 5).
  - "the fixture page is Base UI": `isBaseUi(fixtureDoc) === true`.
  - "two distinctive attributes are not enough": a document with 2 `data-unchecked` elements → false; with 3 → true.
  - "data-checked alone is not Base UI": 10 `<span data-checked data-disabled>` elements → false (Review Focus 2).
  - "a data-base-ui-* attribute counts": 3 elements with `data-base-ui-slider-control` → true.
  - "the scan stops at 5000 elements": 5000 plain divs, then 3 `data-unchecked` → false.
- [ ] **Step 3:** Run `bun test packages/ui-libraries/src/__tests__/base-ui.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement `dialect.ts`, `detect.ts` and `index.ts`.**
  - The starting marks below are adjusted to what Step 1 measured, and every change is recorded in the report:
    - Checkbox, Switch, Radio → `[data-checked],[data-unchecked]`;
    - Tab → `[data-activation-direction]`;
    - Select → `[data-placeholder],[data-popup-open]` (plus a measured always-present attribute, if Step 1 finds one);
    - Slider → `:has([data-base-ui-slider-control])`;
    - Progress → `[data-progressing],[data-complete],[data-indeterminate]`;
    - AccordionItem → `[data-index]:is([data-open],[data-closed]):not([role]):not(button)`;
    - AccordionTrigger → `button[data-panel-open], :is([data-index][data-open],[data-index][data-closed]) button[data-index]`.
  - States:
    - `checked` → `data-checked`;
    - `selected` → `data-active` and `data-selected` (whichever Step 1 measured, or both);
    - `open` → `data-open`, `data-panel-open`, `data-popup-open`;
    - `placeholder` → `data-placeholder`;
    - `progressing` → `data-progressing`;
    - `complete` → `data-complete`;
    - `invalid` → `data-invalid`;
    - `readonly` → `data-readonly`.
- [ ] **Step 5:** Run the test file, then `bun run --filter @repo/ui-libraries test` and `types`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: Base UI names its widgets by role and state attributes`. The commit includes the fixture; the measure script is deleted.

### Task 3: The probe lets `data-slot` win over a headless library

**Files:**
- Modify: `packages/component-probe/src/index.ts`, inside `libraryAt` in `probeComponents`
- Test: `packages/component-probe/src/__tests__/probe.test.ts`

**Interfaces:**
- Consumes: `LibraryAdapter.headless` from Task 1. Tests inject a test adapter by mutating `ADAPTERS`, as the Chakra tests already do in this file.
- Produces: no new exports.

- [ ] **Step 1: Write the failing tests,** with a test adapter `{ id: "test-headless", label: "Test", headless: true, detect: () => true, component: el => el.hasAttribute("data-x-tab") ? { name: "Tab", props: { selected: el.hasAttribute("data-x-on") } } : null }`:
  - "a data-slot names the element on a headless library's page": `<button data-slot="tabs-trigger" data-x-tab data-x-on>` → found `{ source: "marker", name: "Tabs trigger" }`, with no `library` key (Review Focus 3).
  - "a headless library names an element with no data-slot": `<button data-x-tab data-x-on>` → `{ source: "library", name: "Tab", props: { selected: true }, library: { label: "Test", name: "Tab" } }`.
  - "a library that isn't headless still names a data-slot element": the same adapter without `headless` on `<button data-slot="tabs-trigger" data-x-tab>` → `name: "Tab"`, with the `library` key (today's order, unchanged).
  - "a minified code component with a data-slot on a headless page takes the marker's name": a fake fiber named `t` on `<button data-slot="tabs-trigger" data-x-tab>` → `name: "Tabs trigger"`.
- [ ] **Step 2:** Run `bun run --filter @repo/component-probe test`. Expected: the first and fourth tests FAIL.
- [ ] **Step 3: Implement.** In `libraryAt`, return null without calling the adapter when `lib.headless === true` and `el.hasAttribute("data-slot")`.
- [ ] **Step 4:** Run `bun run --filter @repo/component-probe test` and `types`, then `bash scripts/check-bundles.sh` from the repo root. Expected: PASS, and the bundle stays under the limit.
- [ ] **Step 5:** Commit `feat: a page's data-slot names win over a headless library's`.

### Task 4: Register Base UI, reword the report, boundary, changeset, e2e

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts`;
  - `packages/ui-libraries/src/index.ts` (export `baseUi`, `baseUiComponent`, `isBaseUi`);
  - `packages/ui-libraries/src/__tests__/registry.test.ts`;
  - `packages/ui-libraries/src/__tests__/boundary.test.ts`.
- Modify: `packages/figma-mapper/src/variants.ts:1626`, and every test that asserts `named by …'s classes.` (`figma-mapper/src/__tests__/variants.test.ts` and any other the grep finds).
- Modify: `packages/figma-mapper/src/__tests__/library.test.ts` and `packages/capture-dom/src/__tests__/library.test.ts` (add a Base UI case, mirroring the Chakra case).
- Create: `packages/capture-dom/e2e/fixtures/base-ui.html` (copy of Task 2's fixture, wrapped in a page). Modify `packages/capture-dom/e2e/components.spec.ts` to add a Base UI case (probe the fixture page, as the file's other cases do).
- Create: `.changeset/ui-libraries-base-ui.md`, mirroring `.changeset/ui-libraries-chakra.md`'s packages and bump levels.
- Modify (only if over the limit): `scripts/check-bundles.sh`.

**Interfaces:**
- Consumes: `baseUi` from Task 2.

- [ ] **Step 1: Write the failing tests.**
  - registry.test.ts:
    - "Base UI is registered last": `ADAPTERS.map(a => a.id)` equals `["mui", "bootstrap", "antd", "chakra", "base-ui"]`.
    - `adapterById("base-ui")?.label === "Base UI"`.
    - "a Chakra v2 page is Chakra, not Base UI": a document with Chakra v2 checkbox markup (`chakra-checkbox` classes plus `data-checked`, 3 of them) → `detectLibrary(doc)?.id === "chakra"`.
    - Only `baseUi.headless === true`; the others are undefined.
  - variants.test.ts: change the expected lines to `"2 components named by MUI."`, `"… Bootstrap."`, `"… Ant Design."`, `"… Chakra UI."` and `"1 component named by MUI."`. Add a Base UI case: two captured components with `library: { label: "Base UI", name: "Checkbox" }` → `"2 components named by Base UI."`.
  - capture-dom and figma-mapper library tests: one Base UI component flows through capture and mapping as a library component named `Checkbox` with `checked: true`.
  - boundary.test.ts: extend the pattern with `|Base UI|data-activation-direction|data-base-ui`.
  - e2e: the fixture page probes to Checkbox, Tab, AccordionItem and Progress components.
- [ ] **Step 2:** Run `bun run test`. Expected: the new and reworded assertions FAIL.
- [ ] **Step 3: Implement.**
  - Register `baseUi` and add the exports.
  - Change the report line to `` `${n} component${n === 1 ? "" : "s"} named by ${label}.` ``.
  - Write the changeset: "Tracer names Base UI's widgets and their states (checkbox, switch, radio, tab, select, slider, progress, accordion) on Base UI pages; a shadcn page built on Base UI keeps its own names."
- [ ] **Step 4: Run the full local CI from the repo root.**
  ```
  bun install --frozen-lockfile && bun run lint && bun run types && bun run test && (cd packages/capture-dom && bunx playwright test) && bun run --filter @repo/design-plugin build && bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh && bun run build-storybook
  ```
  Expected: all pass. Report the probe bundle size.
- [ ] **Step 5:** Commit `feat: register Base UI and name libraries without "classes" in the report`.

### Task 5 (controller): Real-page check

Capture base-ui.com's Checkbox, Tabs and Accordion pages with the built walker and probe, map them without Figma, and record the component sets and the report lines in the ledger. If a row comes out wrong, run a fix task before the final review.
