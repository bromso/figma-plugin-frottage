# Tracer Bootstrap Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tracer recognises Bootstrap 5 pages (components and colours) and Bootstrap 4 pages (components only), as a second adapter in `@repo/ui-libraries`.

**Architecture:** A shared "flat classes" helper reads unprefixed class tables. Bootstrap's adapter is a table, a detector on root CSS variables, and a `themeFromCss` reader. Generic changes ride along:
- a wider colour-name schema;
- a library theme that is ignored, not fatal, when invalid;
- a probe merge rule for code names equal to the library's;
- a tie-group fix for names without a slash.

**Tech Stack:** Bun 1.4 (bun test, happy-dom), TypeScript, Zod 4, Biome, Turborepo.

**Spec:** `docs/superpowers/specs/2026-12-07-tracer-bootstrap-design.md` (builds on `docs/superpowers/specs/2026-12-04-tracer-ui-libraries-design.md`).

## Global Constraints

- Branch `feat/ui-libraries-bootstrap`, worktree `/Users/jonasbroms/Sites/figma-plugin-frottage-bootstrap`, stacked on `feat/ui-libraries` (PR #96).
- Conventional commits, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never `--no-verify`.
- Adapter id `bootstrap`, label `Bootstrap`. Registered after `mui` in `ADAPTERS`.
- Colour values for props: `primary secondary success info warning danger light dark`; buttons also `link`.
- Prop keys are lowercase (`variant`, `color`, `size`, `active`, `disabled`, …). Only set props appear; a false flag is omitted.
- Colour names are Bootstrap's variable names without `--bs-` (`primary`, `body-bg`, `primary-bg-subtle`, `gray-100`). Leave out `--bs-gray`, `--bs-gray-dark`, every `-rgb` property, and non-colours.
- Scale (`kind: "scale"`): `blue indigo purple pink red orange yellow green teal cyan white black gray-100 … gray-900`. Every other colour is `semantic`.
- `LIBRARY_COLOR_NAME` becomes `^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)*$`.
- Detection by root computed style only, never by class names:
  - **Bootstrap 5:** `--bs-primary`, `--bs-secondary` and `--bs-success` are all non-empty.
  - **Bootstrap 4:** `--primary`, `--breakpoint-md` and `--font-family-sans-serif` are all non-empty, and `--bs-primary` is empty.
- No Bootstrap-specific code in capture-dom, capture-schema, component-probe or figma-mapper. The boundary test enforces it.
- The probe bundle limit may rise from 12288 to 16384 bytes only if the build exceeds 12288, with a comment giving the reason.
- Before any push: the full local CI (lint, types, test, capture-dom e2e, plugin build, extension build, `scripts/check-bundles.sh`, build-storybook).

## Review Focus

1. **A page that isn't Bootstrap but has `btn btn-primary` classes** (DaisyUI, a custom site): it is not detected, and no component is named by Bootstrap. Test in Task 4.
2. **A capture whose library theme fails the schema** (a newer extension, a forged attribute): the capture still parses, and `tokens.library` is absent. Test in Task 1.
3. **A page with both MUI and Bootstrap 5:** MUI is detected, because it comes first. Test in Task 4.
4. **A hostile root with thousands of `--bs-*` properties or very long values:** the reader stays bounded, at most `MAX_LIBRARY_COLORS` colours, and a value over `MAX_LIBRARY_TEXT` is skipped before `isColor`. Test in Task 5.
5. **A Bootstrap 4 page:** components are named, and `themeFromCss` returns null, so no colours get Bootstrap names. Tests in Tasks 4 and 5.

---

### Task 1: Schema: hyphenated colour names, and a library theme that can't break a capture

**Files:**
- Modify: `packages/capture-schema/src/component-rules.ts` (`LIBRARY_COLOR_NAME`)
- Modify: `packages/capture-schema/src/schema.ts` (`tokens.library`, about line 508)
- Test: `packages/capture-schema/src/__tests__/parse.test.ts`

**Interfaces:**
- Produces: `LIBRARY_COLOR_NAME` with the regex in Global Constraints. `tokens.library` parses to `undefined` when its value is invalid, instead of failing the capture.

- [ ] **Step 1: Write failing tests** in the existing `describe("library tokens and components")`:
  - `"a library colour named body-bg or primary-bg-subtle parses"`: colours named `body-bg`, `primary-bg-subtle` and `gray/100` parse.
  - `"a library colour name with a leading, trailing or doubled hyphen is invalid"`: `-a`, `a-` and `a--b` each make `tokens.library` absent.
  - `"an invalid library theme leaves the rest of the capture"`: one colour named `bad name`. `parseCapture` is ok, `tokens.library` is `undefined`, and `tokens.cssCustomProperties` is kept.
- [ ] **Step 2: Run** `bun test packages/capture-schema`. Expected: FAIL. The hyphenated names are rejected, and the invalid theme fails the whole parse.
- [ ] **Step 3: Implement.** Use the new regex. Make `library: libraryTheme.optional().catch(undefined)`. Check that `json-schema.test.ts` still passes; Zod's JSON-schema output must accept `.catch`. If it doesn't, adjust that test's expectation and say so in the report.
- [ ] **Step 4: Run** `bun test packages/capture-schema packages/capture-dom`. Expected: PASS. `capture-dom/src/library.ts` reuses the regex through `validTheme`.
- [ ] **Step 5: Commit** `feat: library colour names may hold hyphens; an invalid library theme is ignored`.

### Task 2: Probe: a code name equal to the library's takes the classes' props

**Files:**
- Modify: `packages/component-probe/src/index.ts` (`fromCode`, about lines 62–76; update its comment)
- Test: `packages/component-probe/src/__tests__/probe.test.ts` (`describe("a UI library")`)

**Interfaces:**
- Produces: `fromCode` drops the code's props when `lib !== null && (isMinified(code.name) || code.name === lib.name)`. The found component keeps `name: code.name`, which equals `lib.name`, and adds no `codeName`.

- [ ] **Step 1: Write failing tests:**
  - `"a readable code name equal to the library's takes only the classes' props"`: an MUI button element (the existing `BUTTON` classes) with fiber `named("Button")` and `memoizedProps: { variant: "outline-primary", size: "sm", href: "/x" }`. Expect `props` to equal exactly what the classes give (`variant: "text"`, `size: "small"`, `color: "primary"`, as the existing minified test asserts), and `library: { label: "MUI", name: "Button" }`.
  - The existing test `"a readable code name on an MUI element keeps its code props"` (`StatCard`) stays unchanged and passing.
- [ ] **Step 2: Run** `bun test packages/component-probe`. Expected: the new test FAILS (the code's `variant` wins).
- [ ] **Step 3: Implement** the condition above.
- [ ] **Step 4: Run** `bun test packages/component-probe`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: a component named as its library names it takes the library's props`.

### Task 3: Shared flat-class helper

**Files:**
- Create: `packages/ui-libraries/src/flat-classes.ts`
- Modify: `packages/ui-libraries/src/index.ts` (export it)
- Test: `packages/ui-libraries/src/__tests__/flat-classes.test.ts`

**Interfaces:**
- Produces:

```ts
export type FlatProp =
  // The class matching a template (`{}` is the value) sets `key` to the captured value, if listed in `values`.
  | { key: string; from: string[]; values: readonly string[] }
  // Any listed class present (a trailing `*` matches any rest) sets `key` to `value`.
  | { key: string; when: string[]; value: string | true };
export type FlatRow = { base: string[]; name: string; props: FlatProp[] };
export function flatComponent(el: Element, rows: readonly FlatRow[]): LibraryComponent | null;
```

- **Semantics:**
  - The first row, in table order, whose `base` holds one of the element's classes wins.
  - Props are read in the row's order, and the first entry to set a key keeps it.
  - When the row has any prop keyed `disabled`, a `disabled` attribute or `aria-disabled="true"` also sets `disabled: true`.
  - With no row matched, it returns null.

- [ ] **Step 1: Write failing tests** on a made-up table, with rows `w` (name `Widget`) then `x` (name `Ex`):
  - `"the first row in table order names an element with two base classes"`: `class="x w"` gives `Widget`.
  - `"a template captures a listed value and ignores an unlisted one"`: `w-{}` with values `["red"]`. `w-red` gives `color: "red"`; `w-blue` gives no `color`.
  - `"a wildcard class sets a fixed value, and the first entry to set a key keeps it"`: `when: ["w-outline-*"], value: "outline"` before `when: ["w-red"], value: "solid"`. `w w-outline-red w-red` gives `variant: "outline"`.
  - `"disabled comes from the class, the attribute or aria-disabled"`: three elements each give `disabled: true`. An element without any of them has no `disabled` key.
  - `"an element no row names is null"`.
- [ ] **Step 2: Run** `bun test packages/ui-libraries`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `flatComponent`. Split the class list once on whitespace; use no regex built from page input.
- [ ] **Step 4: Run** `bun test packages/ui-libraries`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a shared reader for libraries named by flat classes`.

### Task 4: Bootstrap adapter: detection and the component table

**Files:**
- Create: `packages/ui-libraries/src/bootstrap/classes.ts` (`BOOTSTRAP_ROWS: FlatRow[]`, `bootstrapComponent(el)`)
- Create: `packages/ui-libraries/src/bootstrap/index.ts` (`bootstrap: LibraryAdapter`, with `themeFromCss` wired in Task 5)
- Modify: `packages/ui-libraries/src/registry.ts` (`ADAPTERS = [mui, bootstrap]`), `src/index.ts` (export)
- Modify (only if needed): `scripts/check-bundles.sh`
- Test: `packages/ui-libraries/src/__tests__/bootstrap-classes.test.ts`, `src/__tests__/registry.test.ts`

**Interfaces:**
- Consumes: `flatComponent`, `FlatRow` (Task 3).
- Produces: `bootstrap.detect(doc)` per Global Constraints, reading `doc.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue(name).trim()`. `bootstrapComponent(el): LibraryComponent | null`.

**The table:** it is the spec's table, in that order, and gives these prop values:
- **Button:**
  - variant: `outline` from `btn-outline-*`, `link` from `btn-link`, `solid` from `btn-<colour>`.
  - color: from `btn-{}` and `btn-outline-{}`, over the colour values plus `link`.
  - size: `btn-{}` over `sm`, `lg`.
  - `active` and `disabled` flags.
- **Badge:** color from `text-bg-{}`, `bg-{}` and `badge-{}`; `pill` from `rounded-pill` and `badge-pill`.
- **Alert:** color from `alert-{}`; `dismissible` from `alert-dismissible`.
- **ListGroupItem:** color from `list-group-item-{}`; `action` from `list-group-item-action`; `active`; `disabled`.
- **Spinner:** variant `border` or `grow` from its base class; size `spinner-border-{}` / `spinner-grow-{}` over `sm`; color `text-{}`.
- **Input** (`form-control`) and **Select** (`form-select`): size `form-control-{}` / `form-select-{}` over `sm`, `lg`; `valid` from `is-valid`; `invalid` from `is-invalid`.
- **Check** (`form-check`): `switch` from `form-switch`; `inline` from `form-check-inline`.
- **AccordionButton:** `collapsed`.
- Other rows have exactly the props the spec lists.

**Detection in tests:**
- Set the root's variables with a `<style>:root{--bs-primary:#0d6efd;…}</style>`.
- If happy-dom's `getComputedStyle` doesn't return custom properties from a stylesheet, set them as inline styles on `<html>`. Record which one in the report.

- [ ] **Step 1: Write failing tests:**
  - `"Bootstrap 5 is detected from its role variables"`: a root with the three `--bs-` roles is detected; a root with only `--bs-primary` is not.
  - `"a page with btn classes but no Bootstrap variables is not Bootstrap"`: 20 `<button class="btn btn-primary">` elements, with no variables. `detectLibrary(doc)` is null.
  - `"Bootstrap 4 is detected from its root variables"`: a root with `--primary`, `--breakpoint-md` and `--font-family-sans-serif`.
  - `"MUI comes first on a page with both"`: three `MuiButton-root` elements plus the Bootstrap 5 root. `detectLibrary(doc)?.id === "mui"`.
  - **Classes:**
    - `btn btn-outline-primary btn-sm` gives `{ name: "Button", props: { variant: "outline", color: "primary", size: "sm" } }`.
    - `btn btn-primary` gives `variant: "solid"`, `color: "primary"`.
    - `btn btn-link` gives `variant: "link"`, `color: "link"`.
    - `<button class="btn btn-secondary" disabled>` gives `disabled: true`.
    - `badge text-bg-warning rounded-pill` gives `{ color: "warning", pill: true }`; Bootstrap 4's `badge badge-danger badge-pill` gives `{ color: "danger", pill: true }`.
    - `alert alert-info alert-dismissible` gives `{ color: "info", dismissible: true }`.
    - `nav-link btn` gives `Button`.
    - `nav-link active` gives `{ name: "NavLink", props: { active: true } }`.
    - `form-control form-control-lg is-invalid` gives `{ name: "Input", props: { size: "lg", invalid: true } }`.
    - `spinner-grow spinner-grow-sm text-success` gives `{ name: "Spinner", props: { variant: "grow", size: "sm", color: "success" } }`.
    - `container`, `row`, `col-md-6` and `navbar` each give null.
- [ ] **Step 2: Run** `bun test packages/ui-libraries`. Expected: FAIL.
- [ ] **Step 3: Implement** the table, the adapter and the registry line.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/component-probe`, then `bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh`. Expected:
  - The tests PASS.
  - The bundle check passes. If the probe bundle is over 12288 bytes, raise its limit to 16384 with a one-line comment ("Bootstrap's class table, 2026-12-07"), and give the size in the report.
- [ ] **Step 5: Commit** `feat: recognise Bootstrap's components from its classes`.

### Task 5: Bootstrap theme from CSS variables

**Files:**
- Create: `packages/ui-libraries/src/bootstrap/theme.ts` (`bootstrapThemeFromCss`)
- Modify: `packages/ui-libraries/src/bootstrap/index.ts` (`themeFromCss: bootstrapThemeFromCss`)
- Test: `packages/ui-libraries/src/__tests__/bootstrap-theme.test.ts`, `packages/capture-dom/src/__tests__/library.test.ts`

**Interfaces:**
- Consumes: `LibraryTheme`, `IsColor` (types.ts). `MAX_LIBRARY_COLORS` and `MAX_LIBRARY_TEXT` are copied as local constants (300 and the schema's value), because ui-libraries doesn't depend on capture-schema. Check the dependency before copying; import the constants if the dependency already exists.
- Produces: `bootstrapThemeFromCss(props: Record<string,string>, isColor: IsColor): LibraryTheme | null`. It returns null when `--bs-primary` isn't a colour. Otherwise it returns `{ library: "bootstrap", label: "Bootstrap", colors }` in property order, with no `dark` values.

- [ ] **Step 1: Write failing tests.** The fixtures are the measured `:root` lists from the spec, typed as literal objects with Bootstrap 5.3.3's real values. At least the following: `--bs-blue: #0d6efd`, `--bs-primary: #0d6efd`, `--bs-primary-rgb: 13, 110, 253`, `--bs-gray: #6c757d`, `--bs-gray-dark: #343a40`, `--bs-gray-100: #f8f9fa`, `--bs-white: #fff`, `--bs-body-bg: #fff`, `--bs-body-color: #212529`, `--bs-primary-bg-subtle: #cfe2ff`, `--bs-heading-color: inherit`, `--bs-border-width: 1px`, `--bs-font-sans-serif: system-ui`.
  - `"5.3 roots give Bootstrap's names, scales and semantics"`: names are exactly `blue primary gray-100 white body-bg body-color primary-bg-subtle` (in input order).
    - Kinds: `blue`, `gray-100` and `white` are `scale`; the rest are `semantic`.
    - No `primary-rgb`, `gray`, `gray-dark`, `heading-color` or `border-width`.
  - `"a 5.0 root (roles and named colours only) gives a theme"`.
  - `"a Bootstrap 4 root gives null"`: `--primary` and friends, with no `--bs-` properties.
  - `"a hostile root stays bounded"`: 5000 `--bs-x<n>: #000` properties give at most 300 colours. A `--bs-primary` value 10000 characters long is skipped without calling `isColor` (use a counting `isColor` spy), so the result is null.
  - In `capture-dom/src/__tests__/library.test.ts`: `"readLibrary reads a Bootstrap 5 root's theme"`. A document whose root has the three roles, with `cssCustomProperties` holding `--bs-primary` and `--bs-body-bg`, gives `tokens.library` with `label: "Bootstrap"` and the names `primary` and `body-bg`.
- [ ] **Step 2: Run** `bun test packages/ui-libraries packages/capture-dom`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use a property regex `^--bs-([a-z0-9]+(?:-[a-z0-9]+)*)$`. Skip names ending in `-rgb`, and `gray` / `gray-dark`. Check the value length before `isColor`, and stop at 300 colours.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/capture-dom`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: name colours from Bootstrap's theme variables`.

### Task 6: Mapper: tie groups for flat names, Bootstrap mapping tests, boundary, changeset

**Files:**
- Modify: `packages/figma-mapper/src/library.ts` (`alikeInTheme`'s `group`, about line 205)
- Modify: `packages/ui-libraries/src/__tests__/boundary.test.ts`
- Create: `.changeset/ui-libraries-bootstrap.md` (minor bumps for the packages that `.changeset/ui-libraries-mui.md` bumps)
- Test: `packages/figma-mapper/src/__tests__/library.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4 and 5. The mapper tests use the file's existing helpers (`capture`, `plan`, `fillKey`, `vars`, `filled`, `text`).

- [ ] **Step 1: Write failing tests:**
  - `"alikeInTheme: names without a slash are each their own group"`: two semantic colours `ab1` and `ab2`, both `#f8f9fa`, with no dark values, are not alike. Today `group()` reads both as `ab`.
  - **`describe("Bootstrap")`:**
    - `"5.0, Light only: a primary fill binds primary"`: library colours `primary #0d6efd`, `blue #0d6efd` (scale) and `white #fff` (scale), with `cssCustomProperties` `--bs-primary` and `--bs-blue`. Fill `#0d6efd` binds `theme:color/primary`.
    - `"5.3, Light and Dark: body-bg switches with the site's dark theme"`:
      - Input: `cssCustomProperties` `{ "--bs-body-bg": "#fff", "--bs-white": "#fff", "--bs-primary": "#0d6efd" }`; `themes: [{ context: "[data-bs-theme=dark]", mode: "Dark", properties: { "--bs-body-bg": "#212529" } }]`; library colours from those names.
      - The plan is made with options `{ themes: { light: true, dark: true } }`.
      - A `#ffffff` fill binds `theme:color/body-bg`, and the Color Mode variable `color/body-bg` holds `#212529` in Dark.
    - `"Bootstrap's report lines"`: a capture with two library components `{ label: "Bootstrap", name: "Button" }`, and the theme above, gives `report.warnings` containing `2 components named by Bootstrap's classes.` and a `colours named from Bootstrap's theme.` line.
  - **Boundary:** the pattern becomes `/\bMUI\b|Mui[A-Z]|mui\.|\bbootstrap\b|["'`]--bs-/i`.
    - Check it against `figma-mapper/src/catalogue.ts:110`, whose comment holds `` `--bs-primary` ``. If it matches, narrow the `--bs-` arm to string literals (`["']--bs-`), and keep that comment.
    - The test stays green.
- [ ] **Step 2: Run** `bun test packages/figma-mapper packages/ui-libraries`. Expected: the `alikeInTheme` test FAILS. The Bootstrap tests may already pass; keep them and note it.
- [ ] **Step 3: Implement:** `group = (c) => { const i = c.name.lastIndexOf("/"); return i < 0 ? c.name : c.name.slice(0, i); }`.
- [ ] **Step 4: Run** `bun run test` (whole repo). Expected: PASS.
- [ ] **Step 5: Commit** `feat: map Bootstrap themes; names without a slash are their own tie group`, together with the changeset.

### Task 7: Real-page check (controller, not an implementer)

- [ ] **Step 1:** Capture a Bootstrap 5.3 page in Light and Dark, for example getbootstrap.com's cheatsheet example. Use the extension build of this branch, or the scratchpad `mui-check/capture.mjs` approach pointed at the new URL.
- [ ] **Step 2:** Map it without Figma (`mui-check/map.ts` adapted) and record:
  - the component sets and their props;
  - the two report lines;
  - the library variables with Light and Dark values;
  - what body text binds to.
- [ ] **Step 3:** If body text binds `gray-900` (the spec's risk):
  - Fix the shared tie rule with a failing test first: on an import with a dark capture, a role whose Dark value equals the layer's dark colour wins.
  - All MUI tests must still pass.
  - Ledger it as a ruling.
  - Otherwise record "no change needed".
- [ ] **Step 4:** Run the full local CI (Global Constraints), and commit any fixes. **Do not push.**
