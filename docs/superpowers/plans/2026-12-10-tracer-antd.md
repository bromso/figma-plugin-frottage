# Tracer Ant Design Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tracer names Ant Design 4, 5 and 6 components from Ant's classes, and names colours from Ant's theme: from its `--ant-*` variables on v6 and on v5 with `cssVar`, and from React's seed token on other v5 sites. It is the third adapter in `@repo/ui-libraries`.

**Architecture:** Ant's components are a table read by the shared `flatComponent`, which gains one generic option (a fallback value). Colours need three generic, optional adapter hooks:
- `themeElement` says which element holds the library's variables;
- `codeTheme` says where a fiber's props hold the library's theme (MUI moves onto it);
- `defaultCodeTheme` gives the theme a page has when no provider is found.

capture-dom prefers the variables over the probe's code theme for an adapter that has `themeElement`.

**Tech Stack:** Bun 1.4 (bun test, happy-dom), TypeScript, Biome, Turborepo, Playwright (capture-dom e2e).

**Spec:** `docs/superpowers/specs/2026-12-10-tracer-antd-design.md` (builds on the MUI and Bootstrap specs in the same folder).

## Global Constraints

- Branch `feat/ui-libraries-antd`, worktree `/Users/jonasbroms/Sites/figma-plugin-frottage-antd`, stacked on `feat/ui-libraries-bootstrap` (PR #98).
- Conventional commits, ending `Co-Authored-By: <your model> <noreply@anthropic.com>`. Never `--no-verify`.
- Adapter id `antd`, label `Ant Design`. Registered after `bootstrap`: `ADAPTERS = [mui, bootstrap, antd]`.
- Prop keys are lowercase. Only set props appear; a false flag is omitted.
- Preset colour names: `blue purple cyan green magenta pink red orange yellow volcano geekblue gold lime`.
- Colour names are Ant's JS token names: drop `--ant-`, then camel-case the kebab rest (`--ant-color-bg-container` → `colorBgContainer`, `--ant-blue-6` → `blue6`).
- Detection root classes (closed list; ≥3 elements; scan of `[class*="ant-"]` capped at 5000): `ant-btn ant-input ant-select ant-checkbox-wrapper ant-radio-wrapper ant-switch ant-tag ant-alert ant-card ant-menu-item ant-tabs-tab ant-pagination-item ant-avatar ant-badge ant-form-item ant-table ant-layout`.
- v5-or-later test: an Ant element also has a class matching `^css-[a-z0-9]+$`, or starting `css-dev-only-do-not-override-` or `css-var-`.
- Default seed (v5+ only): `colorPrimary #1677ff`, `colorSuccess #52c41a`, `colorWarning #faad14`, `colorError #ff4d4f`, `colorInfo #1677ff`.
- Bounds: at most `MAX_LIBRARY_COLORS` (300) colours; a value longer than `MAX_LIBRARY_TEXT` (60) is skipped before `isColor`. Both come from `@repo/capture-schema/component-rules`, as Bootstrap's theme imports them.
- No Ant-specific code in capture-dom, capture-schema, component-probe or figma-mapper. The boundary test enforces it.
- `tokens.cssCustomProperties` stays the root's. The `themeElement` variables go only to `themeFromCss`.
- The probe bundle limit may rise from 16384 to 20480 bytes only if the build exceeds 16384, with a comment giving the reason.
- Before any push: the full local CI (lint, types, test, capture-dom e2e, plugin build, extension build, `scripts/check-bundles.sh`, build-storybook). **Nothing in this plan pushes.**

## Review Focus

1. **A page with a few stray `ant-` classes** (two `ant-btn`, or `plant-card`, `important-note`): not Ant. Test in Task 2.
2. **An Ant 4 page with React fibers and no provider:** no default seed, so no Ant colour names. Test in Task 4.
3. **A v5 `cssVar` page where the probe also wrote its 5 seed colours:** the variables' theme is used. Test in Task 3.
4. **A theme element whose computed style lists thousands of custom properties or very long values:** reading stays bounded. Test in Task 3.
5. **A provider whose `value` getter throws, or whose token is a Proxy that throws:** no theme, and the components are still named. Test in Task 4.

---

### Task 1: The hooks, and MUI on `codeTheme`

**Files:**
- Modify: `packages/ui-libraries/src/types.ts` (`LibraryAdapter`)
- Modify: `packages/ui-libraries/src/mui/theme.ts`, `src/mui/index.ts` (`muiCodeTheme`)
- Modify: `packages/component-probe/src/react.ts` (`nearestTheme`, `findTheme`, new `hasFiber`)
- Modify: `packages/component-probe/src/index.ts` (`writeTheme`)
- Test: `packages/ui-libraries/src/__tests__/mui-theme.test.ts`, `packages/component-probe/src/__tests__/probe.test.ts`

**Interfaces:**
- Produces, on `LibraryAdapter` (all optional):
  ```ts
  themeElement?(doc: Document): Element | null;
  codeTheme?(props: object): object | undefined;
  defaultCodeTheme?(doc: Document): object | undefined;
  ```
- `findTheme(doc: Document, read: (props: object) => object | undefined, roots?: readonly Element[]): unknown`. `nearestTheme` calls `read(fiber.memoizedProps)` on each object-valued `memoizedProps` and returns the first object result.
- `hasFiber(el: Element): boolean` exported from `react.ts` (true when `fiberOf(el)` is non-null; false if reading throws).
- `muiCodeTheme(props)`: `props.theme` when it is an object holding `palette`, else undefined.
- `writeTheme`, in this order:
  1. Return unless `lib.themeFromCode` and `lib.codeTheme` both exist.
  2. `raw = findTheme(doc, lib.codeTheme, roots)`.
  3. If `raw` is undefined, `lib.defaultCodeTheme` exists, and one of the first 200 `roots` has a fiber, then `raw = lib.defaultCodeTheme(doc)`.
  4. Write the attribute as today.

- [ ] **Step 1: Write failing tests:**
  - `mui-theme.test.ts`, `"muiCodeTheme takes a theme prop with a palette and nothing else"`: `{ theme: { palette: {} } }` returns that theme; `{ theme: { spacing: 8 } }`, `{ theme: "x" }` and `{}` return undefined.
  - `probe.test.ts`, `"an adapter's default code theme is used when no provider is found, and only above fibers"`: use the file's existing fake-fiber helpers and a stub adapter passed the way the file's existing library tests do (if the file can only use the registry, export `writeTheme` for the test and say so in the report).
    - With `defaultCodeTheme` returning a theme and a root carrying a fiber, the attribute is written.
    - With the same roots and no fiber, no attribute is written.
  - Every existing MUI probe test passes unchanged.
- [ ] **Step 2: Run** `bun test packages/ui-libraries packages/component-probe`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/component-probe packages/capture-dom`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor: adapters say where their theme is, in the DOM and in React`.

### Task 2: Ant detection and the component table

**Files:**
- Modify: `packages/ui-libraries/src/flat-classes.ts` (one new `FlatProp` form)
- Create: `packages/ui-libraries/src/antd/classes.ts` (`ANTD_ROWS: FlatRow[]`, `antdComponent(el)`)
- Create: `packages/ui-libraries/src/antd/detect.ts` (`antdElements(doc)`, `isAntd(doc)`, `isModernAntd(doc)`)
- Create: `packages/ui-libraries/src/antd/index.ts` (`antd: LibraryAdapter`; theme hooks come in Tasks 3 and 4)
- Modify: `packages/ui-libraries/src/registry.ts`, `src/index.ts` (export `antd`, `antdComponent`)
- Modify (only if needed): `scripts/check-bundles.sh`
- Test: `packages/ui-libraries/src/__tests__/flat-classes.test.ts`, `src/__tests__/antd-classes.test.ts`, `src/__tests__/registry.test.ts`

**Interfaces:**
- `FlatProp` gains `{ key: string; fallback: string | true }`: it sets `key` when no earlier entry has. It goes last among a key's entries.
- `antdElements(doc): Element[]` returns, in document order, the elements among the first 5000 matches of `[class*="ant-"]` whose class list holds a detection root class (Global Constraints).
- `isAntd(doc)` is true when `antdElements(doc).length >= 3`.
- `isModernAntd(doc)` is true when one of `antdElements(doc)` has a v5 hashed class (Global Constraints).
- `antdComponent(el): LibraryComponent | null`.

**The table** is the spec's, in its order. Values are lowercase. Every `size`, `variant` and `status` is read from `ant-<block>-{}` templates over the listed values, except where noted.

- **Button (`ant-btn`)** reads each key's entries in this order:
  - **variant:**
    1. `ant-btn-variant-{}` over `solid outlined dashed filled text link`;
    2. `ant-btn-primary` → `solid`, `ant-btn-dashed` → `dashed`, `ant-btn-text` → `text`, `ant-btn-link` → `link`;
    3. fallback `outlined`.
  - **color:**
    1. `ant-btn-dangerous` or `ant-btn-color-dangerous` → `danger`;
    2. `ant-btn-color-{}` over `default primary link` and the presets;
    3. `ant-btn-primary` → `primary`, `ant-btn-link` → `link`;
    4. fallback `default`.
  - **size** `lg sm`; **shape** `circle round`.
  - **Flags:** `ghost` (`ant-btn-background-ghost`), `block`, `disabled` (attribute).
- **Tag:**
  - color: `ant-tag-has-color` → `custom`, then `ant-tag-{}` over `success processing error warning default` and the presets.
  - `borderless` flag from `ant-tag-borderless`.
- **Alert:** type `success info warning error`; `banner` flag; `noicon` flag from `ant-alert-no-icon`.
- **InputNumber, Input and Select:**
  - size `lg sm`, variant `outlined filled borderless underlined`, status from `ant-<block>-status-{}` over `error warning`;
  - `disabled` from `ant-<block>-disabled` or the attribute.
  - Select also has mode `single multiple`.
- **Checkbox, Radio and RadioButton:** `checked` and `disabled` flags from `<base>-checked` and `<base>-disabled`.
- **Switch:** `checked`, size `small`, `disabled`, `loading`.
- **Card:** size `small`; `bordered` flag.
- **Pickers:**
  - MenuItem: `selected` and `disabled`.
  - Tab: `active` and `disabled`.
  - PaginationItem: `active`.
  - SegmentedItem: `selected` and `disabled`.
- **Avatar:** shape `circle square`, size `lg sm`.
- **Spin:** size `lg sm`.
- **Progress:** type `line circle dashboard`; status from `ant-progress-status-{}` over `normal success exception active`.
- **BreadcrumbItem:** no props.
- **Badge:** `status` flag from `ant-badge-status`.

- [ ] **Step 1: Write failing tests:**
  - `flat-classes.test.ts`, `"a fallback sets a key no earlier entry set"`: a row with `when: ["w-red"], value: "red"` then `fallback: "plain"`. `w w-red` gives `red`; `w` gives `plain`.
  - `antd-classes.test.ts`:
    - **Detection:**
      - `"three Ant root elements make an Ant page; two do not"`.
      - `"stray ant- classes are not Ant"`: `plant-card`, `important-note`, and two `ant-btn` elements give `detectLibrary(doc) === null`.
      - `"MUI and Bootstrap come first"`: three `MuiButton-root` elements plus three `ant-btn` elements give `mui`.
      - `"v5 or later is told by a hashed class"`: `ant-btn css-1rwa7y7` gives true, `ant-btn css-var-_R_2a_` gives true, `ant-btn css-dev-only-do-not-override-abc` gives true, and three plain `ant-btn` give false.
    - **Buttons:**
      - `ant-btn css-1rwa7y7 ant-btn-primary ant-btn-color-primary ant-btn-variant-solid ant-btn-lg` gives `{ name: "Button", props: { variant: "solid", color: "primary", size: "lg" } }`.
      - `ant-btn ant-btn-text ant-btn-color-default ant-btn-variant-text` gives `variant: "text"` and `color: "default"`.
      - v4 `ant-btn ant-btn-primary` gives `variant: "solid"` and `color: "primary"`.
      - v4 `ant-btn` gives `variant: "outlined"` and `color: "default"`.
      - v4 `ant-btn ant-btn-link` gives `variant: "link"` and `color: "link"`.
      - `ant-btn ant-btn-dashed ant-btn-dangerous` gives `variant: "dashed"` and `color: "danger"`.
      - `ant-btn ant-btn-color-dangerous ant-btn-variant-solid` gives `color: "danger"`.
      - `ant-btn ant-btn-color-purple ant-btn-variant-filled` gives `color: "purple"` and `variant: "filled"`.
      - `ant-btn ant-btn-circle ant-btn-background-ghost ant-btn-block` gives `shape: "circle"`, `ghost: true` and `block: true`.
      - `<button class="ant-btn" disabled>` gives `disabled: true`.
    - **Other components:**
      - `ant-tag ant-tag-success ant-tag-borderless` gives `{ color: "success", borderless: true }`, and `ant-tag ant-tag-has-color` gives `color: "custom"`.
      - `ant-alert ant-alert-error ant-alert-banner ant-alert-no-icon` gives `{ type: "error", banner: true, noicon: true }`.
      - `ant-input ant-input-sm ant-input-filled ant-input-status-error ant-input-disabled` gives `{ size: "sm", variant: "filled", status: "error", disabled: true }`.
      - `ant-select ant-select-multiple ant-select-lg` gives `{ mode: "multiple", size: "lg" }`.
      - `ant-checkbox-wrapper ant-checkbox-wrapper-checked` gives `{ name: "Checkbox", props: { checked: true } }`.
      - `ant-switch ant-switch-checked ant-switch-small` gives `{ checked: true, size: "small" }`.
      - `ant-pagination-item ant-pagination-item-2 ant-pagination-item-active` gives `{ name: "PaginationItem", props: { active: true } }`.
      - `ant-progress ant-progress-line ant-progress-status-exception` gives `{ type: "line", status: "exception" }`.
      - `ant-row`, `ant-col`, `ant-flex`, `ant-space` and `ant-layout` each give null.
- [ ] **Step 2: Run** `bun test packages/ui-libraries`. Expected: FAIL.
- [ ] **Step 3: Implement** the option, the table, the detectors, the adapter (`detect: isAntd`, `component: antdComponent`) and the registry line. Split class lists on whitespace; build no regex from page input.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/component-probe`, then `bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh`. Expected:
  - The tests PASS.
  - The bundle check passes. If the probe bundle is over 16384 bytes, raise its limit to 20480 with the comment "Ant Design's class table and theme hooks, 2026-12-10", and give the size in the report.
- [ ] **Step 5: Commit** `feat: recognise Ant Design's components from its classes`.

### Task 3: Colours from Ant's variables, preferred by the capture

**Files:**
- Create: `packages/ui-libraries/src/antd/theme.ts` (`antdThemeFromCss`, `antdThemeElement`)
- Modify: `packages/ui-libraries/src/antd/index.ts` (`themeFromCss`, `themeElement`)
- Modify: `packages/capture-dom/src/library.ts` (`readLibrary`, new `customProperties`)
- Test: `packages/ui-libraries/src/__tests__/antd-theme.test.ts`, `packages/capture-dom/src/__tests__/library.test.ts`

**Interfaces:**
- **`antdThemeElement(doc): Element | null`.**
  - Counts each `css-var-*` class over `antdElements(doc)`.
  - Returns the first element carrying the most-used one; a tie goes to the class found first.
  - Returns null when there is none.
- **`antdThemeFromCss(props, isColor): LibraryTheme | null`.**
  - It returns null unless `--ant-color-primary` is a colour. That keeps v4's `--ant-primary-color` out.
  - Property pattern: `^--ant-([a-z0-9]+(?:-[a-z0-9]+)*)$`, then camel-cased.
  - **Kept as `scale`:** `<preset>1` to `<preset>10`.
  - **Kept as `semantic`:** names matching `^color[A-Z][A-Za-z0-9]*$`, plus `controlItemBgHover`, `controlItemBgActive`, `controlItemBgActiveHover`, `controlItemBgActiveDisabled`, `controlOutline`, `controlTmpOutline`, `controlErrorOutline` and `controlWarningOutline`.
  - **Dropped:** everything else, including bare presets (`blue`) and component tokens (`buttonPrimaryColor`).
  - **Order:** semantics first, then scales, each in input order, cut at 300.
  - Scanning stops after 5000 properties.
  - Returns `{ library: "antd", label: "Ant Design", colors }`, with no `dark`.
- **`customProperties(el: Element): Record<string, string>`**, in capture-dom:
  - Iterates `getComputedStyle(el)` by index, over at most 5000 entries.
  - Keeps names starting `--`, with trimmed values of at most `MAX_LIBRARY_TEXT` characters.
  - Returns `{}` if reading throws.
- **`readLibrary`:**
  - It catches a throwing detector or `themeElement`, treating it as none.
  - **When the detected adapter has `themeElement` and `themeFromCss`:**
    1. Run `validTheme(themeFromCss(customProperties(el)))` on the element it returns.
    2. If that has at least one colour, return it.
    3. Otherwise return `fromAttribute`.
  - **Every other adapter:** unchanged (`fromAttribute`, then the root's `themeFromCss`).

- [ ] **Step 1: Write failing tests:**
  - **`antd-theme.test.ts`.** The fixture holds the measured values:
    `--ant-color-primary: #1677ff`, `--ant-color-text: rgba(0,0,0,0.88)`, `--ant-color-bg-container: #ffffff`, `--ant-blue-6: #1677ff`, `--ant-blue: #1677FF`, `--ant-blue-10: #001d66`, `--ant-control-item-bg-hover: rgba(0,0,0,0.04)`, `--ant-button-primary-color: #fff`, `--ant-border-radius: 6px`, `--ant-font-size: 14px`.
    - `"v6 variables give Ant's token names, semantics before scales"`: the names are exactly `colorPrimary colorText colorBgContainer controlItemBgHover blue6 blue10`. `blue6` and `blue10` are `scale`.
    - `"v4's antd.variable.css gives null"`: `--ant-primary-color: #1890ff` alone.
    - `"a hostile list stays bounded"`:
      - 5000 `--ant-color-x<n>: #000` give at most 300 colours.
      - A 10000-character `--ant-color-primary` gives null, and a counting `isColor` spy shows it was not called with that value.
    - `"the cap keeps semantics first"`: 290 scale steps before 20 semantics give all 20 semantics.
    - `"the theme element is the most-used css-var scope"`: three `ant-btn css-var-a` and one `ant-btn css-var-b` give the first `css-var-a` element. Plain `ant-btn` elements give null.
  - **`library.test.ts`:**
    - `"an adapter's theme element wins over the probe's attribute"`:
      - A document with three `ant-btn css-var-a` buttons, the custom properties `--ant-color-primary` and `--ant-color-bg-container` on the theme element, and a valid probe attribute naming `colorPrimary` only.
      - `readLibrary` gives both names.
      - If happy-dom's computed style does not list custom properties, stub `doc.defaultView.getComputedStyle` for that element, and say which in the report.
    - `"with no variables, the probe's attribute is used"`: the same page without the properties gives the attribute's theme.
    - `"custom properties are read with bounds"`: a stubbed style of 10000 entries is read only up to 5000. A 61-character value is dropped.
    - `"root variables never reach a themeElement adapter's reader"`: an Ant page with `--ant-color-primary` only in `cssCustomProperties` and nothing on the element gives the attribute's theme, or undefined.
- [ ] **Step 2: Run** `bun test packages/ui-libraries packages/capture-dom`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/capture-dom packages/capture-schema`. Expected: PASS, every existing MUI and Bootstrap `readLibrary` test included.
- [ ] **Step 5: Commit** `feat: name colours from Ant Design's variables`.

### Task 4: Colours from Ant's seed in React

**Files:**
- Modify: `packages/ui-libraries/src/antd/theme.ts` (`antdCodeTheme`, `antdThemeFromCode`, `antdDefaultCodeTheme`, `ANTD_DEFAULT_SEED`)
- Modify: `packages/ui-libraries/src/antd/index.ts`
- Test: `packages/ui-libraries/src/__tests__/antd-theme.test.ts`, `packages/component-probe/src/__tests__/probe.test.ts`

**Interfaces:**
- `antdCodeTheme(props)`: `props.value.token` when `value` is an object and `token` is an object whose `colorPrimary` is a string; otherwise undefined.
- `antdThemeFromCode(raw, isColor): LibraryTheme | null`:
  - Reads, in this order, `colorPrimary colorSuccess colorWarning colorError colorInfo colorLink colorTextBase colorBgBase`. Each key is read in its own try/catch.
  - Keeps a non-empty string of at most `MAX_LIBRARY_TEXT` characters that is a colour, as a `semantic` colour.
  - Returns null when `colorPrimary` isn't kept.
- `antdDefaultCodeTheme(doc)`: a copy of `ANTD_DEFAULT_SEED` (Global Constraints) when `isModernAntd(doc)`; otherwise undefined.

- [ ] **Step 1: Write failing tests:**
  - **`antd-theme.test.ts`:**
    - `"the provider's seed gives its five colours"`: the measured token `{ colorPrimary: "#00b96b", colorSuccess: "#52c41a", colorWarning: "#faad14", colorError: "#ff4d4f", colorInfo: "#1677ff", colorLink: "", colorTextBase: "", colorBgBase: "" }` gives exactly those five names, all `semantic`.
    - `"antdCodeTheme finds value.token and nothing else"`: `{ value: { token: { colorPrimary: "#000" } } }` gives the token. `{ value: {} }`, `{ theme: { palette: {} } }` and `{ value: { token: { colorPrimary: 1 } } }` give undefined.
    - `"a throwing token gives no theme"`: a token whose `colorPrimary` getter throws gives null, and a Proxy that throws on every get gives null, without throwing.
    - `"the default seed only on v5 or later"`: three `ant-btn css-1rwa7y7` give the seed. Three plain `ant-btn` give undefined.
  - **`probe.test.ts`, with Ant elements and the file's fake fibers:**
    - `"an Ant provider's seed is written"`: a provider fiber above the buttons, with `memoizedProps.value.token` as above, writes `colorPrimary #00b96b`.
    - `"a v5 page with fibers and no provider gets the default seed"`.
    - `"a v4 page with fibers and no provider gets no theme"`.
    - `"a provider whose value getter throws leaves the components"`: the buttons are still named `Button`, and no theme is written.
- [ ] **Step 2: Run** `bun test packages/ui-libraries packages/component-probe`. Expected: FAIL.
- [ ] **Step 3: Implement**, and wire `codeTheme`, `themeFromCode` and `defaultCodeTheme` into `antd`.
- [ ] **Step 4: Run** `bun test packages/ui-libraries packages/component-probe packages/capture-dom`, then `bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh`. Expected: PASS, with the same bundle rule as Task 2.
- [ ] **Step 5: Commit** `feat: name colours from Ant Design's seed when it has no variables`.

### Task 5: Mapper tests, boundary, changeset

**Files:**
- Modify: `packages/ui-libraries/src/__tests__/boundary.test.ts`
- Create: `.changeset/ui-libraries-antd.md` (the same packages and bumps as `.changeset/ui-libraries-bootstrap.md`)
- Test: `packages/figma-mapper/src/__tests__/library.test.ts` (new `describe("Ant Design")`, in the style of `describe("Bootstrap")`)

- [ ] **Step 1: Write the tests:**
  - **`"v6: a container fill binds colorBgContainer"`:**
    - Library colours: `colorBgContainer #ffffff` (semantic), `colorText rgba(0,0,0,0.88)` (semantic) and `blue10 #001d66` (scale).
    - There are no `cssCustomProperties`.
    - A `#ffffff` fill gives `theme:color/colorBgContainer`.
  - **`"v5 seed: a primary fill binds colorPrimary, a success fill colorSuccess"`:** the five seed colours, with `#00b96b` as primary.
  - **`"Ant Design's report lines"`:** two library components `{ label: "Ant Design", name: "Button" }` and the seed theme give `2 components named by Ant Design's classes.` and a `colours named from Ant Design's theme.` line.
  - **Boundary:** append `|Ant Design|\bantd\b|ant-btn|["'\`]--ant-` to the pattern.
- [ ] **Step 2: Run** `bun test packages/figma-mapper packages/ui-libraries`. Expected:
  - The tests are new coverage and may pass at once; note which do.
  - If the boundary pattern flags an existing file, report the match and narrow only the arm that matched. Keep the code it matched.
- [ ] **Step 3: Write the changeset:** "Imports from Ant Design sites name components from Ant's classes, and colours from Ant's theme variables or, on Ant Design 5 without them, from its seed colours."
- [ ] **Step 4: Run** `bun run test` and `bun run lint` and `bun run types`. Expected: PASS.
- [ ] **Step 5: Commit** `test: map Ant Design themes; keep Ant out of the shared packages`, together with the changeset.

### Task 6: Real-page check (controller, not an implementer)

- [ ] **Step 1:** Capture ant.design's Button page (v6), and the scratchpad v5 spike page (`antd/spike`) with and without its `ConfigProvider`. Use the Bootstrap check's capture and map scripts, pointed at the new pages.
- [ ] **Step 2:** Map each without Figma and record:
  - the component sets and their props;
  - the two report lines;
  - the number of Ant colours;
  - what primary buttons and body text bind to.
- [ ] **Step 3:** Check primary buttons. If they come out as `blue6`, or unnamed, because `colorPrimary`, `colorInfo` and `blue6` tie (the spec's risk):
  - Fix the shared tie rule with a failing test first. All MUI and Bootstrap tests must still pass.
  - Ledger it as a ruling.
  - Otherwise record "no change needed".
- [ ] **Step 4:** Run the full local CI (Global Constraints), and commit any fixes. **Do not push.**
