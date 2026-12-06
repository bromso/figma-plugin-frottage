# Tracer UI libraries (MUI first) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MUI sites import with named component sets (props from MUI's classes) and colour variables named from MUI's theme, through a reusable adapter package the next eight libraries plug into.

**Architecture:** A new JIT package `@repo/ui-libraries` holds every library-specific rule behind one `LibraryAdapter` interface. The component probe (page's MAIN world) asks the detected adapter to name components and reads the theme object through React. capture-dom (isolated world) validates what the probe wrote and falls back to the adapter's CSS-variable reader. The schema carries a generic `tokens.library`, and the mapper names colours from it. Nothing outside `packages/ui-libraries` mentions MUI.

**Tech Stack:** TypeScript (JIT workspace packages), Bun test with happy-dom, Zod 4 schema, Biome, Turborepo.

**Spec:** `docs/superpowers/specs/2026-12-04-tracer-ui-libraries-design.md`

## Global Constraints

- Nothing outside `packages/ui-libraries` mentions MUI: the probe, capture, schema and mapper see only `LibraryComponent` and `LibraryTheme` shapes. A test grep guards it (Task 9).
- `@repo/ui-libraries` has no dependency except `@repo/capture-schema` (types and `component-rules`). It is pure TypeScript and Zod-free, because the probe bundles it into the page.
- Probe bounds: at most 300 theme colours, names ≤ 60 chars, values ≤ 60 chars. Component names ≤ 40 chars, props filtered by the existing `keepKey`/`keepValue` rule.
- `apps/chrome-extension/dist/component-probe-entry.js` keeps under the limit in `scripts/check-bundles.sh` (8192 bytes today, about 4950 used). If MUI pushes it over, raise the limit to 12288 and record a ruling. Never pull Zod or the React walker's helpers into capture-dom.
- Precedence, as decided: a library name beats a minified code name (kept as `codeName`). A readable code name beats the library name (the library name is kept in `library`). Code props win, and library props fill the rest.
- A library class names a component on every element, with no `data-slot` gating. Parts (`MuiButton-startIcon`) are never components.
- Not components: Box, Stack, Grid, Grid2, Container, Typography, SvgIcon, TouchRipple, Collapse, Fade, Grow, Backdrop, and any name starting `Charts` or `DataGrid`.
- Colours: an exact 8-bit match takes the theme's name. Among equal theme colours the first in the adapter's order wins. Only colours the page uses become variables. Semantic names become Color Mode variables with a Theme alias. Scale steps, `grey` and `common` are Palette primitives. A semantic value equal to a scale step aliases that step's primitive. A dark capture beats the theme's Dark value.
- A library theme counts as a theme source, so `inferTheme` adds no guesses.
- Older captures (no `tokens.library`, no `library` on components) parse and import exactly as before.
- Repo rules: conventional commits ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, a changeset for each user-facing package, never `--no-verify`, and the full CI check run locally before any push (lint, types, test, capture-dom e2e, plugin and extension builds, `scripts/check-bundles.sh`, build-storybook).

## Review Focus

1. **A non-MUI site with a stray `Mui…-root` class** (an embedded widget, or a copied class name). Detection should need at least 3 elements with a `Mui<Name>-root` class. One stray element must not name anything or attach a library theme (anti-goal: "a site that isn't MUI named as if it were"). Test in Task 2.
2. **Two theme roles with the same colour** (`background/default` = `background/paper` = `common/white`). The first in order wins. The page's `#fff` binds to one named variable, not to nothing because of ambiguity. Test in Task 7.
3. **A theme object from the page that is hostile or odd.** That covers getters that throw, cycles, 10,000 keys, functions, and non-colour strings (`mode: "light"`, `contrastThreshold: 3`). The probe returns what it could read, within its bounds, and never throws. Test in Task 5.
4. **A capture of an MUI site that the owner imports with "Light only" or "Dark only" ticked.** Light only adds no Dark mode. Dark only gives the single mode `dark ?? light`. Test in Task 7.
5. **A paired dark capture beside a library theme.** Where the dark capture shows a different colour for a library variable, the variable's Dark value is the capture's. Test in Task 8.

---

## File Structure

```
packages/ui-libraries/                      NEW package (@repo/ui-libraries)
  package.json, tsconfig.json, biome.json   copied from component-probe's, deps: @repo/capture-schema
  src/types.ts                              LibraryAdapter, LibraryComponent, LibraryTheme, LibraryColor
  src/registry.ts                           ADAPTERS, detectLibrary(doc)
  src/palette.ts                            flattenPalette, boundTheme
  src/mui/classes.ts                        muiComponent(el)
  src/mui/theme.ts                          muiThemeFromCode(raw, isColor), muiThemeFromCss(props, isColor)
  src/mui/index.ts                          the `mui` adapter
  src/index.ts                              public exports
  src/__tests__/{registry,palette,mui-classes,mui-theme}.test.ts
packages/capture-schema/src/schema.ts       component.source "library", component.library, tokens.library
packages/capture-schema/src/parse.ts        bounded check of tokens.library
packages/component-probe/src/attribute.ts   FoundComponent.library, LIBRARY_ATTRIBUTE, clear both
packages/component-probe/src/names.ts       namesElement takes a `marked` predicate
packages/component-probe/src/react.ts       findReact(doc, marked), findTheme(doc)
packages/component-probe/src/vue.ts         findVue(doc, marked)
packages/component-probe/src/index.ts       library-aware probeComponents
packages/capture-dom/src/component.ts       accepts source "library" and `library`
packages/capture-dom/src/library.ts         NEW readLibrary(doc, cssCustomProperties, isColor)
packages/capture-dom/src/walk.ts            tokens.library
packages/figma-mapper/src/plan.ts           StagedVariable.library?
packages/figma-mapper/src/library.ts        NEW applyLibraryTheme, libraryLine
packages/figma-mapper/src/catalogue.ts      calls applyLibraryTheme
packages/figma-mapper/src/bind.ts           prune unused library theme vars; siteColours ignores them
packages/figma-mapper/src/layering.ts       library names keep their slashes
packages/figma-mapper/src/tokens.ts         library report line
packages/figma-mapper/src/variants.ts       fromLibrary counts and lines
apps/chrome-extension/build.ts              watch packages/ui-libraries/src
```

---

## Stage 1: package and MUI components

### Task 1: The `@repo/ui-libraries` package: types, palette helpers, registry

**Files:**
- Create: `packages/ui-libraries/{package.json,tsconfig.json,biome.json}`, `src/types.ts`, `src/palette.ts`, `src/registry.ts`, `src/index.ts`
- Create: `src/__tests__/palette.test.ts`, `src/__tests__/registry.test.ts`
- Modify: `.claude/CLAUDE.md` (Monorepo Structure: add `ui-libraries/ — UI library adapters (MUI…): component names and theme colours (@repo/ui-libraries)`), `bun.lock`

**Interfaces:**
- Produces:
  ```ts
  // types.ts
  export type LibraryComponent = { name: string; props: Record<string, string | boolean> };
  export type LibraryColor = { name: string; kind: "semantic" | "scale"; light: string; dark?: string };
  export type LibraryTheme = { library: string; label: string; colors: LibraryColor[] };
  export type IsColor = (value: string) => boolean;
  export type LibraryAdapter = {
    id: string; label: string;
    detect(doc: Document): boolean;
    component(el: Element): LibraryComponent | null;
    themeFromCode?(raw: unknown, isColor: IsColor): LibraryTheme | null;
    themeFromCss?(props: Record<string, string>, isColor: IsColor): LibraryTheme | null;
  };
  // palette.ts
  export const MAX_COLORS = 300, MAX_COLOR_NAME = 60, MAX_COLOR_VALUE = 60;
  export function flattenPalette(raw: unknown, isColor: IsColor, maxDepth?: number /* 3 */): Map<string, string>;
  export function boundTheme(theme: LibraryTheme): LibraryTheme;
  // registry.ts
  export const ADAPTERS: LibraryAdapter[];   // [] in this task; Task 2 adds mui
  export function detectLibrary(doc: Document): LibraryAdapter | null;
  export function adapterById(id: string): LibraryAdapter | null;
  ```

- [ ] **Step 1: Scaffold the package.** `package.json` mirrors `packages/component-probe/package.json`: name `@repo/ui-libraries`, `"exports": { ".": "./src/index.ts" }`, the same scripts, dependency `"@repo/capture-schema": "workspace:*"`, the same devDependencies. Copy `tsconfig.json` and `biome.json` from component-probe. Run `bun install` so `bun.lock` links it.

- [ ] **Step 2: Write failing tests** in `palette.test.ts`:
  ```ts
  const isColor = (v: string) => /^(#|rgb|hsl)/.test(v);
  test("flattenPalette walks nested objects into path/name keys, keeps only colours, in key order", () => {
    const raw = { mode: "light", primary: { main: "#1976d2", contrastText: "#fff", mainChannel: "25 118 210" },
      grey: { 50: "#fafafa" }, contrastThreshold: 3, getContrastText: () => "#000" };
    expect([...flattenPalette(raw, isColor)]).toEqual([
      ["primary/main", "#1976d2"], ["primary/contrastText", "#fff"], ["grey/50", "#fafafa"]]);
  });
  test("flattenPalette stops at maxDepth, survives a cycle and a throwing getter", () => {
    const raw: Record<string, unknown> = { a: { b: { c: { d: "#000" } } }, ok: "#111" };
    raw.self = raw;
    Object.defineProperty(raw, "bad", { enumerable: true, get() { throw new Error("x"); } });
    expect([...flattenPalette(raw, isColor)]).toEqual([["ok", "#111"]]);
  });
  test("boundTheme keeps the first 300 colours and drops names or values over 60 chars or with characters outside [A-Za-z0-9/]", () => {
    const colors = Array.from({ length: 310 }, (_, i) => ({ name: `c/${i}`, kind: "scale" as const, light: "#000" }));
    colors[0] = { name: "x".repeat(61), kind: "semantic", light: "#000" };
    colors[1] = { name: "a b", kind: "semantic", light: "#000" };
    const out = boundTheme({ library: "t", label: "T", colors });
    expect(out.colors.length).toBe(300);
    expect(out.colors[0]?.name).toBe("c/2");
  });
  ```
  In `registry.test.ts`: `detectLibrary(doc)` returns `null` for a page no adapter detects. Test it with a stub adapter pushed onto `ADAPTERS` in the test and removed after: the first adapter whose `detect` returns true wins, and an adapter whose `detect` throws is skipped.

- [ ] **Step 3: Run to see them fail.** Run `bun test packages/ui-libraries`. Expected: FAIL (modules missing).

- [ ] **Step 4: Implement `types.ts`, `palette.ts`, `registry.ts`, `index.ts`.** `flattenPalette` reads keys in `Object.keys` order and skips any key that throws. It keeps a string value only when `isColor(value)` and the name passes `/^[A-Za-z0-9]+(\/[A-Za-z0-9]+)*$/`. `boundTheme` drops invalid entries before applying the 300 cap. `index.ts` re-exports everything.

- [ ] **Step 5: Run the tests.** Expected: PASS. Then run `bun run --filter @repo/ui-libraries types` and `bun run --filter @repo/ui-libraries lint`. Expected: clean.

- [ ] **Step 6: Commit** `feat: add the ui-libraries package for UI library adapters`.

### Task 2: MUI components from classes

**Files:**
- Create: `packages/ui-libraries/src/mui/classes.ts`, `src/mui/index.ts`, `src/__tests__/mui-classes.test.ts`
- Modify: `src/registry.ts` (`ADAPTERS = [mui]`)

**Interfaces:**
- Consumes: `LibraryAdapter`, `LibraryComponent` (Task 1).
- Produces: `muiComponent(el: Element): LibraryComponent | null`, `mui: LibraryAdapter` with `id: "mui"`, `label: "MUI"`.

- [ ] **Step 1: Write failing tests** (happy-dom elements by `className`):
  ```ts
  test("the last Mui<Name>-root names it; modifiers give variant, size, color", () => {
    expect(muiComponent(el("MuiButtonBase-root MuiButton-root MuiButton-text MuiButton-sizeSmall MuiButton-colorPrimary css-1x")))
      .toEqual({ name: "Button", props: { variant: "text", size: "small", color: "primary" } });
    expect(muiComponent(el("MuiPaper-root MuiPaper-elevation MuiCard-root"))?.name).toBe("Card");
  });
  test("Mui-disabled, Mui-checked and Mui-selected are true props; compound classes are ignored", () => {
    expect(muiComponent(el("MuiButtonBase-root MuiCheckbox-root MuiCheckbox-colorPrimary Mui-checked Mui-disabled MuiCheckbox-containedPrimary")))
      .toEqual({ name: "Checkbox", props: { color: "primary", checked: true, disabled: true } });
  });
  test("parts and layout pieces are not components", () => {
    for (const c of ["MuiButton-startIcon", "MuiChip-label", "MuiBox-root", "MuiStack-root", "MuiTypography-root MuiTypography-body1",
      "MuiSvgIcon-root", "MuiTouchRipple-root", "MuiChartsAxis-root", "MuiDataGrid-root", "plain"])
      expect(muiComponent(el(c))).toBeNull();
  });
  test("mui.detect needs three elements with a Mui<Name>-root class", () => {
    expect(mui.detect(page('<div class="MuiButton-root"></div>'))).toBe(false);
    expect(mui.detect(page('<i class="MuiButton-root"></i><i class="MuiChip-root"></i><i class="MuiCard-root"></i>'))).toBe(true);
  });
  ```

- [ ] **Step 2: Run to see them fail.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Root class: `/^Mui([A-Z][A-Za-z0-9]*)-root$/`, last match wins.
  - The variant words `text`, `contained`, `outlined`, `filled`, `standard`, `elevation`, `rounded`, `square`, `circular` become `variant`. When several are present, `variant` takes the first in class order.
  - `size<Value>` becomes `size`, and `color<Value>` becomes `color`. The value's first letter is lower-cased.
  - Only classes with the chosen name's own prefix (`Mui<Name>-`) count, plus the state classes `Mui-disabled`, `Mui-checked` and `Mui-selected`.
  - The excluded names come from Global Constraints.
  - `detect` scans `doc.querySelectorAll('[class*="Mui"]')` and stops at the third root, or after 5,000 elements.
  - `mui` has `component: muiComponent`. Task 5 adds the theme readers.

- [ ] **Step 4: Run the tests.** Expected: PASS.

- [ ] **Step 5: Commit** `feat: name MUI components and their props from MUI's classes`.

### Task 3: Schema fields for library components and themes

**Files:**
- Modify: `packages/capture-schema/src/schema.ts` (`component`, `tokens`, `parts`), `src/parse.ts` (`checkTokens`)
- Test: `packages/capture-schema/src/__tests__/` (the existing schema/parse test files; add cases there)

**Interfaces:**
- Produces:
  - `CaptureComponent.source` gains `"library"`.
  - `CaptureComponent.library?: { label: string; name: string }`. `label` is 1–20 chars of `[A-Za-z0-9 ]`, and `name` is 1–40 chars.
  - `Capture["tokens"]["library"]?: { library: string; label: string; colors: { name; kind: "semantic"|"scale"; light; dark? }[] }`:
    - `library`: `/^[a-z0-9-]{1,20}$/`
    - `colors`: at most 300 entries
    - `name`: `/^[A-Za-z0-9]+(\/[A-Za-z0-9]+)*$/`, ≤ 60 chars
    - `light`, `dark`: strings ≤ 60 chars
  - `parts.library` for the bounded parse, and `MAX_LIBRARY_COLORS = 300` exported.

- [ ] **Step 1: Write failing tests:**
  - A capture with `tokens.library` (2 colours) parses through both `captureSchema` and `parseCapture`.
  - A capture with 301 colours is rejected by both, as is a colour named `a b`.
  - A component `{ source: "library", name: "Button", props: {}, library: { label: "MUI", name: "Button" } }` parses.
  - An older capture without either field parses unchanged.
  - The existing test that keeps `captureSchema` and `parseCapture` in step still passes.

- [ ] **Step 2: Run to see them fail.** Run `bun run --filter @repo/capture-schema test`. Expected: the new cases FAIL.

- [ ] **Step 3: Implement.** In `checkTokens`, check `input.library` with `check(parts.library, …)`. The list is at most 300, so a single Zod parse is bounded. Regenerate any checked-in JSON Schema if `json-schema.ts` has a snapshot (run its test and update the snapshot only for these fields).

- [ ] **Step 4: Run the package tests.** Expected: PASS. Then run `bun run types`. Expected: clean, except errors in capture-dom's `component.ts` SOURCES, which Task 4 fixes. If it errors, fold that one-line SOURCES change in here.

- [ ] **Step 5: Commit** `feat: let a capture carry its UI library's components and theme colours`.

### Task 4: The probe names components with the page's library

**Files:**
- Modify: `packages/component-probe/package.json` (dependency `@repo/ui-libraries`), `src/attribute.ts`, `src/names.ts`, `src/react.ts`, `src/vue.ts`, `src/index.ts`
- Modify: `packages/capture-dom/src/component.ts` (accept `"library"` and validate `library` by hand: `label` `/^[A-Za-z0-9 ]{1,20}$/`, `name` 1–40)
- Modify: `apps/chrome-extension/build.ts` (add `packages/ui-libraries/src` to `watched`)
- Test: `packages/component-probe/src/__tests__/probe.test.ts`, `packages/capture-dom/src/__tests__/component.test.ts`

**Interfaces:**
- Consumes: `detectLibrary`, `LibraryAdapter.component` (Tasks 1–2).
- Produces:
  - `FoundComponent` gains `source: … | "library"` and `library?: { label: string; name: string }`.
  - `namesElement(name, el, marked: (el: Element) => boolean)`, where a minified name counts when `marked(el)`.
  - `findReact(doc, marked)` and `findVue(doc, marked)`.

- [ ] **Step 1: Write failing tests** in `probe.test.ts`. Use a page with three MUI roots so `detect` is true, plus fibers made with the existing `fiber`/`named` helpers.
  - "a minified React MUI button is named Button from its classes and keeps the code's props":
    - code `o` has props `{ startIcon: "x" }` (filtered as usual), and the classes give `variant: "contained"`.
    - Expected result: `{ source: "react", name: "Button", props: {…code kept…, variant: "contained"}, codeName: "o", library: { label: "MUI", name: "Button" } }`.
  - "a readable code name wins over MUI's and keeps it as library":
    - `PrimaryButton` on an element with MUI Button classes gives `name: "PrimaryButton"`, `library: { label: "MUI", name: "Button" }`, and no `codeName`.
  - "an MUI element with no code becomes a library component":
    - Expected: `{ source: "library", name: "Chip", props: { variant: "filled" }, library: { label: "MUI", name: "Chip" } }`.
  - "a Button inside a Card is its own component; a startIcon span inside a Button is not": count = 2.
  - "a page with one stray MUI class names nothing from it": count = 0.
  - Existing shadcn tests still pass unchanged.
  
  In `component.test.ts`, add the round trip of `source: "library"` with `library`, and refusal of a `library.label` with `<`.

- [ ] **Step 2: Run to see them fail.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - In `probeComponents`, run `detectLibrary` safely (a throw counts as no library). Build `marked = (el) => el.hasAttribute("data-slot") || lib?.component(el) != null`, caching `component(el)` per element in a `Map`, and pass it to both walkers.
  - Per element:
    - **Code and library:** a minified code name takes the library name and keeps `codeName`. A readable code name stays. Either way the result carries `library`, and the props are `keepProps(code.props, {...markerProps(el), ...lib.props})`.
    - **Library only:** `{ source: "library", name, props: keepProps({}, lib.props), library }`.
    - **Neither:** the existing `data-slot` path.
  - Library-named elements are never pushed to `marked[]`, and `codeNames` includes library names, so a shadcn marker of the same name on a mixed page still joins.

- [ ] **Step 4: Run the probe, capture-dom and chrome-extension tests.** Expected: PASS. Then run `bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh` (after `bun run --filter @repo/design-plugin build`). Expected: under the probe limit, or apply the ruling in Global Constraints.

- [ ] **Step 5: Commit** `feat: name MUI components in the probe, readable code names first`.

### Task 4b: Stage 1 check on the MUI dashboard template

- [ ] **Step 1:** Build the extension, and in Chrome capture https://mui.com/material-ui/getting-started/templates/dashboard/ at one size. Use the Claude-in-Chrome flow from memory `measure-platform-limits`.
- [ ] **Step 2:** Count the `.tracer` capture's components by name with a short `bun` script reading the file through `@repo/capture-schema`'s container reader. Expected: Button, IconButton, Chip, Card, Checkbox, Select, Avatar, ListItemButton and Badge are present, with `variant`, `size` and `color` props. Expected absent: Box, Stack, Typography and SvgIcon.
- [ ] **Step 3:** Record the counts in the ledger. No commit unless a fix was needed (fix it TDD-first in the owning task's tests).

## Stage 2: theme into the capture

### Task 5: MUI theme readers, and the probe writes the theme

**Files:**
- Create: `packages/ui-libraries/src/mui/theme.ts`, `src/__tests__/mui-theme.test.ts`
- Modify: `src/mui/index.ts` (add `themeFromCode`, `themeFromCss`)
- Modify: `packages/component-probe/src/attribute.ts` (`LIBRARY_ATTRIBUTE = "data-tracer-library"`; `clearComponents` also removes it from `doc.documentElement`), `src/react.ts` (`findTheme`), `src/index.ts`
- Test: `packages/component-probe/src/__tests__/probe.test.ts`

**Interfaces:**
- Consumes: `flattenPalette`, `boundTheme`, `IsColor` (Task 1).
- Produces:
  - `muiThemeFromCode(raw: unknown, isColor: IsColor): LibraryTheme | null`
  - `muiThemeFromCss(props: Record<string,string>, isColor: IsColor): LibraryTheme | null`
  - `findTheme(doc: Document, has: (value: object) => boolean): unknown`, which returns the first fiber `memoizedProps.theme` object for which `has` is true, walking from `doc.body`'s descendants and checking at most 2,000 elements.
  - `<html data-tracer-library='<LibraryTheme JSON>'>`.

- [ ] **Step 1: Write failing tests** in `mui-theme.test.ts`:
  ```ts
  test("colorSchemes give light and dark; order is primary, secondary, error, warning, info, success, text, background, divider, action, grey, common", () => {
    const theme = { colorSchemes: {
      light: { palette: { common: { white: "#fff" }, primary: { main: "#1976d2", 400: "#1976d2" }, text: { primary: "rgba(0,0,0,0.87)" } } },
      dark:  { palette: { common: { white: "#fff" }, primary: { main: "#90caf9" }, text: { primary: "#fff" } } } } };
    expect(muiThemeFromCode(theme, isColor)?.colors).toEqual([
      { name: "primary/main", kind: "semantic", light: "#1976d2", dark: "#90caf9" },
      { name: "primary/400", kind: "scale", light: "#1976d2" },
      { name: "text/primary", kind: "semantic", light: "rgba(0,0,0,0.87)", dark: "#fff" },
      { name: "common/white", kind: "scale", light: "#fff", dark: "#fff" } ]);
  });
  test("without colorSchemes, palette gives light values only", …);
  test("a name with a numeric last part, and grey/* and common/*, is scale; the rest semantic", …);
  test("themeFromCss reads --<prefix>-palette-*, skips Channel values and Uppercase component groups", () => {
    const props = { "--mui-palette-primary-main": "#1976d2", "--mui-palette-primary-mainChannel": "25 118 210",
      "--muidocs-palette-grey-50": "#fafafa", "--mui-palette-Alert-errorColor": "#f00", "--other": "#000" };
    expect(muiThemeFromCss(props, isColor)?.colors.map((c) => c.name)).toEqual(["primary/main", "grey/50"]);
  });
  test("a theme with no colours is null", …);
  ```
  In `probe.test.ts`:
  - On an MUI page whose ancestor fiber props hold `{ theme: { palette: {...} } }`, `probeComponents` writes `LIBRARY_ATTRIBUTE` on `<html>` with `library: "mui"`, `label: "MUI"` and the colours.
  - A theme object with a throwing getter and a cycle (Review Focus 3) still writes the readable colours, and the probe returns normally.
  - `clearComponents` removes the attribute.
  - A non-MUI page writes none.

- [ ] **Step 2: Run to see them fail.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - The adapter emits colours in the order above. Both readers end with `boundTheme`.
  - The probe uses `isColor = (v) => CSS.supports("color", v)` when `globalThis.CSS?.supports` exists, else a regex for hex, rgb(a), hsl(a) and named colours.
  - `findTheme`'s `has` is `(t) => "palette" in t`.
  - Wrap the theme step in its own `try`, so a failure leaves the components.

- [ ] **Step 4: Run the tests and the bundle check.** Expected: PASS, and under the probe limit (or the ruling).

- [ ] **Step 5: Commit** `feat: read MUI's theme colours from React or its CSS variables`.

### Task 6: capture-dom puts the theme on `tokens.library`

**Files:**
- Modify: `packages/capture-dom/package.json` (dependency `@repo/ui-libraries`)
- Create: `packages/capture-dom/src/library.ts`, `src/__tests__/library.test.ts`
- Modify: `src/walk.ts` (tokens block)
- Test: `packages/capture-dom/e2e/components.spec.ts` (one case)

**Interfaces:**
- Consumes: `LIBRARY_ATTRIBUTE` (via `@repo/component-probe/attribute`), `detectLibrary`, `adapterById`, `LibraryTheme`.
- Produces: `readLibrary(doc: Document, cssCustomProperties: Record<string,string>, isColor: (v: string) => boolean): Capture["tokens"]["library"] | undefined`.

- [ ] **Step 1: Write failing tests:**
  - "the probe's attribute is used when valid":
    - A valid value is returned as is.
    - A value with 301 colours, a bad name, a `light` that isn't a colour, or invalid JSON is ignored whole.
  - "without the attribute, a detected library reads its CSS variables": three MUI roots plus `--mui-palette-primary-main` give `primary/main`.
  - "a page no adapter detects has none".
  - In `components.spec.ts`, one e2e case: an MUI-classed page captured with the probe entry has `tokens.library.library === "mui"`.

- [ ] **Step 2: Run to see them fail.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Validation is by hand (no Zod in the page script), matching the schema bounds from Task 3, with `isColor` checking each `light`/`dark`.
  - In `walk.ts`, add `...(library ? { library } : {})` to `tokens`, computed in its own `try` (best effort, as the other token reads).

- [ ] **Step 4: Run the capture-dom unit tests and e2e** (`bun run --filter @repo/capture-dom test` and `test:e2e`). Expected: PASS. Run `scripts/check-bundles.sh` after both builds. Expected: capture bundle still free of Zod.

- [ ] **Step 5: Stage 2 page check.** Capture the dashboard template, which has CSS variables, and one MUI site without `--mui-palette-*` (an MUI v5 site; record the URL in the ledger). Both captures carry `tokens.library` with `primary/main`, and the template's also has Dark values.

- [ ] **Step 6: Commit** `feat: carry the page's UI library theme in the capture`.

## Stage 3: colours in the mapper

### Task 7: Name colours from the library theme

**Files:**
- Modify: `packages/figma-mapper/src/plan.ts` (`StagedVariable.library?: string`, the label), `src/catalogue.ts` (call at the end of `buildCatalogue`), `src/bind.ts`, `src/layering.ts`
- Create: `packages/figma-mapper/src/library.ts`, `src/__tests__/library.test.ts`

**Interfaces:**
- Consumes: `Capture["tokens"]["library"]`, `parseCssColor` from `@repo/capture-schema/css-values`, `sameColour` from `infer.ts`, `COLOR_SCOPES`, `MAX_VARIABLES`.
- Produces: `applyLibraryTheme(catalogue: Catalogue, theme: Capture["tokens"]["library"], choice?: { light: boolean; dark: boolean }): void`.

- [ ] **Step 1: Write failing tests** in `library.test.ts`. Use `mapCapture`/`buildCatalogue` on the fixtures in `__tests__/fixtures.ts`, with `options.layers` on, and check `plan.layers` (collections and variable names):
  - "a page colour equal to primary/main binds to Color Mode `color/primary/main`, aliased by Theme `color/primary/main`".
  - "primary/main equal to primary/400 aliases the Palette primitive `primary/400`".
  - "a theme colour the page doesn't use makes no variable".
  - "first in order wins on equal values" (Review Focus 2):
    - `background/default`, `background/paper` and `common/white` are all `#fff`, and the page's `#fff` fill binds.
    - Exactly one Color Mode variable, `color/background/default`, aliases Palette `common/white`.
  - "a dark value adds a Dark mode; Light-only adds none; Dark-only uses dark values as its one mode" (Review Focus 4).
  - "a site CSS variable `--mui-palette-primary-main` is renamed `primary/main`, keeping its site Dark value".
  - "with a library theme, inferTheme adds nothing" (`themeSource` is `"site"`).
  - "colours the theme doesn't cover are still named by family and step" (`siteColours` ignores library variables).
  - "an older capture without tokens.library plans exactly as before": snapshot unchanged, checked by the existing snapshot tests.

- [ ] **Step 2: Run to see them fail.** Run `bun run --filter @repo/figma-mapper test`. Expected: the new cases FAIL.

- [ ] **Step 3: Implement `applyLibraryTheme`:**
  1. **Parse.** Parse each colour (skip unparsable). Values per catalogue mode: Light = `light`, `Dark` = `dark ?? light`, any other mode = `light`.
  2. **Rename.** A catalogue COLOR variable whose `cssVar` ends with `-` plus the colour's name with `/` replaced by `-` (case-insensitive), and whose Light value equals the colour's, is renamed to the library name and given `library: label`. Its values are kept.
  3. **Add the rest, in theme order.**
     - A `scale` colour becomes a `primitives` variable named as the colour (`primary/400`), unless an equal library primitive exists.
     - A `semantic` colour becomes a `theme` variable whose Light value aliases the first equal library primitive, else holds the colour. It is skipped when an earlier semantic has equal values in every mode.
     - All carry `library: label` and the description `From MUI: <name>`, with `MUI` being the label.
  4. **Modes.**
     - If any colour has `dark` and the catalogue has no `Dark` mode, append `Dark` when `!choice || (choice.light && choice.dark)`. Existing theme variables repeat their Light value there.
     - When choice is dark only, the single mode's value is `dark ?? light`.
  5. **Theme source.** If anything was added or renamed, set `catalogue.themeSource = "site"`.
  6. **Cap.** Respect `MAX_VARIABLES` by counting into `catalogue.dropped`.

  In `bind.ts`:
  - `siteColours` counts only COLOR variables without `library`.
  - The `kept` filter keeps a theme variable that has `library` only when it is bound.
  - The alias loop marks alias targets only for theme variables that are kept.

  In `layering.ts` `placeOf`:
  - A Color Mode variable with `library` is named `color/${v.name}`, keeping its slashes.
  - A palette one keeps `v.name`.

- [ ] **Step 4: Run the mapper tests.** Expected: PASS, with existing snapshots unchanged.

- [ ] **Step 5: Commit** `feat: name page colours from the UI library's theme`.

### Task 8: Dark capture precedence and the report lines

**Files:**
- Modify: `packages/figma-mapper/src/dark.ts` (only if the test fails), `src/tokens.ts`, `src/variants.ts`
- Test: `packages/figma-mapper/src/__tests__/dark.test.ts`, `src/__tests__/variants.test.ts`, `src/__tests__/library.test.ts`

**Interfaces:**
- Consumes: `StagedVariable.library` (Task 7), `CaptureComponent.library` (Task 3).
- Produces:
  - `SharedSets.fromLibrary: Map<string, number>`, label to count of sets named by a library.
  - Report lines:
    - `N component(s) named by MUI's classes.`
    - `A component named "PrimaryButton" in the code is MUI's Button.`
    - `N colour(s) named from MUI's theme.`

  The spec's single line is split in two, because components and colours are reported by different stages. Record that as a ruling.

- [ ] **Step 1: Write failing tests:**
  - **Review Focus 5:** a library colour with `dark: "#90caf9"`, paired with a dark capture where that layer shows `#a0d0ff`, ends with the variable's Dark value `#a0d0ff`.
  - **Count line:** `componentLines` with two sets whose found components have `library: {label:"MUI", name}` and `name === library.name` writes `2 components named by MUI's classes.`. Those sets don't count toward `named by shadcn markers`, and no `from its data-slot` rename line is written for them.
  - **Readable name line:** a readable `PrimaryButton` with `library.name: "Button"` writes the "is MUI's Button" line once.
  - **Colour line:** `extractTokens` on a library capture pushes `3 colours named from MUI's theme.` to `report.warnings`, counting kept variables with `library`.

- [ ] **Step 2: Run to see them fail.** Expected: FAIL (the dark one may already pass; if so, keep the test and note it).

- [ ] **Step 3: Implement.**
  - In `variants.ts`, a found component is library-named when `f.library && f.name === f.library.name`. Such components count into `fromLibrary` and are excluded from `fromMarkers` and from `renamed`.
  - In `tokens.ts`, write the colour line after `bindLayers`.
  - Fix `pairTheme` only if the dark test failed.

- [ ] **Step 4: Run all tests** (`bun run test`). Expected: PASS.

- [ ] **Step 5: Commit** `feat: report UI library components and colours, dark capture first`.

### Task 9: Guard, changesets, full local CI, real import

**Files:**
- Create: `packages/ui-libraries/src/__tests__/boundary.test.ts`
- Create: `.changeset/ui-libraries-mui.md` (minor for `@repo/component-probe`, `@repo/capture-dom`, `@repo/capture-schema`, `@repo/figma-mapper`, `@repo/chrome-extension`, `@repo/design-plugin`; patch for `@repo/ui-libraries`). Text: "Imports from MUI sites name components from MUI's classes and colours from MUI's theme."

- [ ] **Step 1: Write the boundary test.** It reads every `.ts` file under `packages/{component-probe,capture-dom,capture-schema,figma-mapper}/src` (not `__tests__`) and expects none to match `/\bMUI\b|Mui[A-Z]|mui\./`. Run it. Expected: PASS. If it fails, move the code into the adapter.

- [ ] **Step 2: Add the changeset** and commit `chore: add the changeset for MUI support`.

- [ ] **Step 3: Run the full CI check locally:**
  - `bun install --frozen-lockfile`, `bun run lint`, `bun run types`, `bun run test`
  - `bun run --filter @repo/capture-dom test:e2e`
  - The plugin and extension builds, then `bash scripts/check-bundles.sh`
  - `bunx turbo run build-storybook`
  
  Expected: all pass. Record the output tails in the ledger.

- [ ] **Step 4: Real import (goals 1–3).** Load the built extension, capture the dashboard template in light and dark, import into Figma, and check with figma-console:
  - The named sets have `Variant`, `Size` and `Color` properties.
  - Color Mode has `color/primary/main` etc. with Light and Dark values, and only for colours the page uses.
  - The report shows the three lines.
  
  Screenshot for the owner. Stop before any push and ask the owner, per the repo rules.
