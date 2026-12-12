# Radix Primitives Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name Radix Primitives widgets (with their states) on Radix pages by adding a Radix dialect and detector to the shared headless table.

**Architecture:** `@repo/ui-libraries` already has `headless.ts` (rows + `headlessComponent(el, rows, dialect)`) and a Base UI adapter built on it. This plan adds one shared row (Toggle), drops the Slider row's role so a role-less root can match, and adds `radix/` (dialect, detector, adapter with `headless: true`), registered last. The probe and mapper are generic and need no Radix code.

**Tech Stack:** Bun 1.4 tests (happy-dom), Playwright e2e in `packages/capture-dom`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-11-tracer-radix-design.md`

## Global Constraints

- **No library names in shared code.** The boundary pattern in `packages/ui-libraries/src/__tests__/boundary.test.ts` gains `Radix|data-radix`.
- **Earlier libraries keep today's behaviour.** MUI, Bootstrap, Ant Design, Chakra and Base UI tests are not edited, except `headless.test.ts`'s row-name list (gains `Toggle`) and the registry order test (gains `radix`).
- **Registration:** id `radix`, label `Radix`, `headless: true`, order `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi, radix]`.
- **No colour hooks** on Radix. Radix Themes (`rt-*`, `--accent-*`) is out of scope.
- **Detection:** at least 3 of the first 5000 elements carry any `data-radix-*` attribute, or an `id`, `aria-controls`, `aria-labelledby`, `aria-describedby` or `for` whose value starts with `radix-`. `data-state` never counts.
- **Marks and states:** exactly the spec's tables ("Radix dialect"). A builder may tighten a mark against measured markup, never loosen it; any change is reported.
- **Probe bundle limit stays 32768 bytes.** If exceeded, stop and report (status BLOCKED); do not raise it.
- **Commits:** conventional, ending with the implementer model's own Co-Authored-By trailer. Never `--no-verify`. `.claude/launch.json` stays untracked.

## Review Focus

1. **The docs site's own nav link** `<a data-state="active">` (no role) → not named. Test in Task 2.
2. **An Ark/Zag (Chakra v3-style) page** with `data-state="checked"`, `data-scope`, `data-part` and ids like `checkbox::r1:` → `isRadix` false. Test in Task 2.
3. **A single-mode toggle-group item** (`role="radio"`, `data-state="on"`, `data-radix-collection-item`) → `Toggle` with `pressed: true`, not `Radio`. Test in Task 2.
4. **shadcn on Radix:** `data-slot="switch"` with `role="switch" data-state="checked"` → named by its marker, carrying `checked: true`. Probe test in Task 3.
5. **A Chakra page that also carries a `data-radix-*` attribute** → detected as Chakra (earlier adapter wins). Registry test in Task 3.

---

### Task 1: Shared table: Toggle row and a role-less Slider row

**Files:**
- Modify: `packages/ui-libraries/src/headless.ts` (`HEADLESS_ROWS`)
- Modify: `packages/ui-libraries/src/base-ui/dialect.ts` (Slider mark)
- Test: `packages/ui-libraries/src/__tests__/headless.test.ts`

**Interfaces:**
- Produces: `HEADLESS_ROWS` now `Checkbox, Switch, Radio, Toggle, Tab, Select, Slider, Progress, AccordionItem, AccordionTrigger`. Toggle = `{ name: "Toggle", roles: [], states: ["pressed", "disabled"] }`. Slider = `{ name: "Slider", roles: [], states: ["disabled"], orientation: true }`.

- [ ] **Step 1: Write the failing tests** in `headless.test.ts`:
  - Update "the table" to expect the ten names above, in that order.
  - `test("a Toggle row names a pressed element when the dialect marks it")`: with a test dialect `{ marks: { Toggle: "[data-x=on],[data-x=off]" }, states: { pressed: [{ attr: "data-x", equals: "on" }] } }`, `<button data-x="on">` → `{ name: "Toggle", props: { pressed: true } }`; `<button data-x="off">` → `{ name: "Toggle", props: {} }`.
  - `test("a Slider root with no role matches when the dialect's mark does")`: test dialect `{ marks: { Slider: "span[data-orientation]" }, states: {} }`, `<span data-orientation="vertical">` → `{ name: "Slider", props: { orientation: "vertical" } }`.
- [ ] **Step 2: Run** `bun test packages/ui-libraries/src/__tests__/headless.test.ts`. Expected: the three tests FAIL.
- [ ] **Step 3: Implement.** Insert the Toggle row after Radio; set Slider's `roles` to `[]`. In `BASE_UI_DIALECT.marks.Slider`, prefix the existing selector with `[role=group]` (so it reads `[role=group][data-orientation]:has(...)`), keeping Base UI's results unchanged.
- [ ] **Step 4: Run** `bun run --filter @repo/ui-libraries test`. Expected: all PASS, with `base-ui.test.ts` untouched.
- [ ] **Step 5: Commit** `feat: a shared Toggle row, and a Slider row a role-less root can match`.

### Task 2: Radix fixture, dialect and detection

**Files:**
- Create: `packages/ui-libraries/src/__tests__/fixtures/radix.html`
- Create: `packages/ui-libraries/src/radix/dialect.ts`, `radix/detect.ts`, `radix/index.ts`
- Test: `packages/ui-libraries/src/__tests__/radix.test.ts`

**Interfaces:**
- Consumes: `HEADLESS_ROWS`, `headlessComponent`, `HeadlessDialect` from `../headless`; `LibraryAdapter` from `../types`.
- Produces: `RADIX_DIALECT: HeadlessDialect`, `radixComponent(el: Element): LibraryComponent | null`, `isRadix(doc: Document): boolean`, `radix: LibraryAdapter` (`{ id: "radix", label: "Radix", detect: isRadix, component: radixComponent, headless: true }`), all exported from `radix/index.ts`.

- [ ] **Step 1: Build the fixture** from radix-ui.com/primitives/docs/components/<name> (fetch the page HTML and copy each demo's markup, text and classes stripped, attributes kept): checkbox, switch, radio-group, tabs, select, slider, progress, accordion (one open item, one closed), toggle, toggle-group (one single-mode, one multiple-mode). Add the negatives: the docs site's nav link `<a data-state="active" href="/">`, a Collapsible (`div[data-state=closed] > button[aria-expanded][data-state=closed]`), a NavigationMenu trigger (`li > button[data-state=closed][aria-expanded][data-radix-collection-item]`), and a bare `<div role="checkbox" aria-checked="true">`. Each element under test gets a `data-test="<key>"` attribute.
- [ ] **Step 2: Write the failing tests** in `radix.test.ts` (load the fixture into `document.body`):
  - one test per row: checkbox `{Checkbox, {checked:true}}`, switch `{Switch, {}}` (unchecked), radio items `{Radio, {checked:true}}` / `{Radio, {}}`, tabs `{Tab, {selected:true, orientation:"horizontal"}}` / `{Tab, {orientation:"horizontal"}}`, select `{Select, {placeholder:true}}`, slider root `{Slider, {orientation:"horizontal"}}`, progress `{Progress, {progressing:true}}`, accordion open item `{AccordionItem, {open:true, orientation:"vertical"}}`, its trigger `{AccordionTrigger, {open:true, orientation:"vertical"}}`, closed item and trigger without `open`, toggle `{Toggle, {}}` (off), single-mode group item on `{Toggle, {pressed:true}}`, multiple-mode group item.
  - the slider's track, range and thumb → `null`; the accordion `h3` → `null`; the tab panel → `null`.
  - negatives → `null`: nav link, Collapsible root and trigger, NavigationMenu trigger, bare `role=checkbox`.
  - `disabled`: `<button role="checkbox" data-state="unchecked" data-disabled disabled>` → `{Checkbox, {disabled:true}}`.
  - `isRadix`: true for the fixture; true for a page with three `<button aria-controls="radix-:r1:">`; false for three `<div data-state="checked">`; false for the Ark/Zag page `<button data-scope="checkbox" data-part="root" data-state="checked" id="checkbox::r1:">` ×3; false for a page with only Checkbox/Switch/Progress markup that has no `data-radix-*` or `radix-` reference (the stated limit); true at exactly 3 and false at 2; elements past 5000 not counted.
  - `radix` adapter shape: id, label, `headless: true`, no `themeFromCss`/`themeFromCode`.
- [ ] **Step 3: Run** `bun test packages/ui-libraries/src/__tests__/radix.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 4: Implement** `RADIX_DIALECT` with the spec's marks and states verbatim (comment: measured on radix-ui.com 2026-12-11, see the fixture), `radixComponent` as `headlessComponent(el, HEADLESS_ROWS, RADIX_DIALECT)`, and `isRadix` with the same shape as `isBaseUi` (scan `getElementsByTagName("*")` up to 5000, stop at 3). Sharing a helper with `isBaseUi` is allowed only if `base-ui.test.ts` is untouched.
- [ ] **Step 5: Run** `bun run --filter @repo/ui-libraries test`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: Radix dialect and detection on the shared headless table`.

### Task 3: Register Radix, boundary, probe, capture, mapper, e2e, changeset

**Files:**
- Modify: `packages/ui-libraries/src/registry.ts`, `src/index.ts` (export `radix`, `radixComponent`, `isRadix`), `src/__tests__/registry.test.ts`, `src/__tests__/boundary.test.ts`
- Test: `packages/component-probe/src/__tests__/probe.test.ts` (mirror the Base UI tests near line 1260)
- Test: `packages/capture-dom/src/__tests__/component.test.ts`, `library.test.ts` (mirror the Base UI cases)
- Test: `packages/figma-mapper/src/__tests__/variants.test.ts` (mirror "Base UI's components are counted under Base UI's name", line 328)
- Create: `packages/capture-dom/fixtures/radix.html`; modify `packages/capture-dom/e2e/components.spec.ts` (mirror the Base UI case at line 163)
- Create: `.changeset/ui-libraries-radix.md`, mirroring `.changeset/ui-libraries-base-ui.md`'s packages and bump levels

**Interfaces:**
- Consumes: `radix`, `radixComponent`, `isRadix` from Task 2.

- [ ] **Step 1: Write the failing tests:**
  - registry: `ADAPTERS.map(a => a.id)` equals `["mui","bootstrap","antd","chakra","base-ui","radix"]`; a page with Chakra's markers plus three `data-radix-collection-item` elements is detected as `chakra`; a page with only the Radix fixture is detected as `radix`.
  - boundary: pattern gains `Radix|data-radix`.
  - probe: on a Radix page, `<button role="switch" data-state="checked" data-slot="switch">` is named by its marker with `checked: true`; the same element without `data-slot` is `Switch` from `Radix` with `checked: true`; end-to-end with the real `radix` adapter.
  - capture-dom component and library tests: a Radix Checkbox read with `checked`; a Radix page has no theme of its own.
  - mapper: two Radix components → warning `"2 components named by Radix."`; a Radix Toggle's pressed state becomes a `Pressed` property of the Toggle set.
  - e2e: `/radix.html` (the Task 2 fixture wrapped in a page) yields Checkbox, Switch, Radio, Tab, Select, Slider, Progress, AccordionItem, AccordionTrigger and Toggle with `library: "Radix"`.
- [ ] **Step 2: Run** each package's tests. Expected: new tests FAIL.
- [ ] **Step 3: Implement** registration, exports, boundary pattern, e2e fixture and changeset (summary: "Radix Primitives widgets are named with their states; Radix Themes comes later").
- [ ] **Step 4: Run** `bun run lint && bun run types && bun run test`, then `bun run --filter @repo/design-plugin build`, `bun run --filter @repo/chrome-extension build`, `bash scripts/check-bundles.sh`, and the capture-dom Playwright suite. Expected: all PASS; bundle under 32768 (report the byte count). If over, stop: BLOCKED.
- [ ] **Step 5: Commit** `feat: register Radix`.

### Task 4 (controller): Real-page check

Capture radix-ui.com's Checkbox, Tabs, Accordion, Toggle Group and Slider pages with the built probe (scratchpad scripts from Base UI's check, `scratchpad/baseui/capture.mjs` and `map.ts`), map them without Figma, and record the named sets and any wrong names. Then the full local CI (lint, types, test, Playwright, plugin and extension builds, bundle check, Storybook).
