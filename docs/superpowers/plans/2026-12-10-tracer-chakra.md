# Chakra UI Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name Chakra UI v3 and v2 components (names from classes, states from attributes, recipe props from React) and colours (`--chakra-colors-*`) on captured pages.

**Architecture:** A fourth adapter in `@repo/ui-libraries`, plus two generic additions:
- an attribute form for the shared `flatComponent` table;
- an optional `codeProps` adapter hook that the component probe calls while walking up the element's React fibers.

For an adapter with `codeProps`, the library's name and props win over the code's on the elements it names. Colours use the existing root-variable route (`themeFromCss`), and Dark values use the existing dark pass.

**Tech Stack:** Bun 1.4 workspaces, TypeScript, bun test (happy-dom), Playwright e2e in `packages/capture-dom`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-10-tracer-chakra-design.md`

## Global Constraints

- **Workspace:** `/Users/jonasbroms/Sites/figma-plugin-frottage-chakra`, branch `feat/ui-libraries-chakra`.
- **Commits:**
  - Conventional commits, ending with your model's `Co-Authored-By` trailer.
  - Never `--no-verify`. Never push.
  - Never stage `.claude/launch.json`.
- **Adapter identity:** label `Chakra UI`, id `chakra`. `ADAPTERS = [mui, bootstrap, antd, chakra]`.
- **No library names in shared code:**
  - No Chakra names in the non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
  - The boundary test pattern gains `Chakra UI`, `chakra-button` and `--chakra-`.
  - The probe's pass-through prefix `chakra(` (Task 3) is the one allowed generic mention. It is a styled-factory wrapper, like the existing `Styled(`.
- **MUI, Bootstrap and Ant Design:** behaviour unchanged. Every existing test passes unedited, except the boundary pattern.
- **Prop values:** pass the existing `keepValue` rule (`^[A-Za-z0-9_-]{1,24}$`, booleans, bounded numbers). There is no new schema rule.
- **Colours:**
  - At most 300 colours (`MAX_LIBRARY_COLORS`), names and values at most 60 characters (`MAX_LIBRARY_TEXT`).
  - Names match `LIBRARY_COLOR_NAME`.
  - Semantics come before scales, so the cap keeps semantics.
- **Probe bundle:** limit 24576 bytes in `scripts/check-bundles.sh`. If it goes over, shrink the tables first. Only then raise the limit to 28672, with a dated reason comment in the style of the existing one.
- **Every task ends with these passing:** `bun run lint`, `bun run types`, `bun run test`.

## Review Focus

1. **A site's wrapper around a Chakra Button** (`PrimaryCTA` rendering `Button`). It is named `Button`, with the recipe props from Chakra's `Button` fiber, not from `PrimaryCTA`'s props. Pinned in Task 3.
2. **A Chakra element with no React fiber** (a static export, a capture before hydration). It still gets its name and states, gets no recipe props and no defaults, and nothing throws. Pinned in Task 3.
3. **A fiber whose props getter throws, or holds a Proxy.** That element keeps its name and states, and the rest of the page is unaffected. Pinned in Task 3.
4. **A custom palette (`--chakra-colors-brand-500` and `brand-solid`).** It is split into `brand/500` and `brand/solid`. A lone `--chakra-colors-accent` with no numbered sibling stays `accent`. Pinned in Task 5.
5. **A non-Chakra page with two stray `chakra-button` classes.** It is not detected. Pinned in Task 4.

---

### Task 1: Dark pass on Chakra-shaped themes (measure, fix if needed)

**Files:**
- Test: `packages/capture-dom/e2e/dark.spec.ts`, plus fixture pages beside the existing dark fixtures (find how `pair(page, path)` resolves `path`).
- Modify, only if a test fails: `packages/capture-dom/src/themes.ts`.

**Interfaces:** Consumes and produces nothing new.

- [ ] **Step 1: Add two fixture pages and two e2e tests.**

  **v3-shaped fixture:**
  - `<html class="light">`.
  - CSS: `@layer tokens { :root, .light { --chakra-colors-fg: #09090B; --chakra-colors-bg: #FFFFFF; } .dark, .dark .chakra-theme:not(.light) { --chakra-colors-fg: #FAFAFA; --chakra-colors-bg: #111111; } }`.
  - A `<p>` coloured with `var(--chakra-colors-fg)` on a `<div>` with background `var(--chakra-colors-bg)`.

  **v2-shaped fixture:**
  - `<html data-theme="light" style="color-scheme: light">` and `<body class="chakra-ui-light">`.
  - CSS: `:root, :host { --chakra-colors-chakra-body-text: #1A202C; --chakra-colors-chakra-body-bg: #FFFFFF; } .chakra-ui-dark :host:not([data-theme]), .chakra-ui-dark :root:not([data-theme]), :host[data-theme=dark], :root[data-theme=dark], [data-theme=dark] { --chakra-colors-chakra-body-text: rgba(255, 255, 255, 0.92); --chakra-colors-chakra-body-bg: #1A202C; }`.
  - The same two elements, using the v2 variables.

  **Tests:**
  - `test("a Chakra v3 page's layered .dark theme is its Dark mode", …)`
  - `test("a Chakra v2 page's [data-theme=dark] theme is its Dark mode", …)`

  Each test asserts:
  - the pair's other theme is `Dark`;
  - the Dark capture's `tokens.cssCustomProperties["--chakra-colors-fg"]` (v2: `--chakra-colors-chakra-body-text`) is the dark value;
  - `<html>` after equals `<html>` before.

- [ ] **Step 2: Run the tests and record what happens.**
  - Run: `cd packages/capture-dom && bunx playwright test e2e/dark.spec.ts`.
  - Expected: they pass, which means no code change. If either fails, use superpowers:systematic-debugging on `readThemes` and `darkContext`. Make the smallest generic fix in `themes.ts`, with no Chakra names, and add a unit test in `src/__tests__/themes.test.ts` that fails first.
- [ ] **Step 3: Run the full e2e suite.**
  - Run: `bunx playwright test`.
  - Expected: all pass.
- [ ] **Step 4: Commit.** `test: Chakra-shaped dark themes pair with their Dark mode`, plus `fix: …` if there was a fix.

### Task 2: Attribute states in `flatComponent`

**Files:**
- Modify: `packages/ui-libraries/src/flat-classes.ts`.
- Test: `packages/ui-libraries/src/__tests__/flat-classes.test.ts`.

**Interfaces:**
- Produces a new `FlatProp` form: `{ key: string; attr: string; equals?: string }`.
  - It sets `key` to `true` when the element has attribute `attr`, and, if `equals` is given, the attribute's value equals it.
  - Like the other forms, it is skipped once `key` is set, so an earlier entry for the same key wins.
- Produces: the existing `disabled` rule also counts `data-disabled` (present, any value).

- [ ] **Step 1: Write failing tests.**
  - **`attribute presence sets a state`:** row `{ base: ["x"], name: "X", props: [{ key: "selected", attr: "data-selected" }] }`. `<b class="x" data-selected>` gives `{ selected: true }`; `<b class="x">` gives `{}`.
  - **`attribute value must equal when given`:**
    - entries `[{ key: "checked", attr: "data-state", equals: "checked" }, { key: "checked", attr: "data-checked" }]`;
    - `data-state="checked"` gives `{ checked: true }`;
    - `data-state="unchecked"` gives `{}`;
    - `data-checked=""` gives `{ checked: true }`.
  - **`data-disabled counts as disabled`:** a row with a `{ key: "disabled", when: ["never"], value: true }` entry, and `<b class="x" data-disabled>`, gives `{ disabled: true }`.
- [ ] **Step 2: Run and see them fail.**
  - Run: `bun test packages/ui-libraries/src/__tests__/flat-classes.test.ts`.
  - Expected: FAIL.
- [ ] **Step 3: Implement the form in `flatComponent`.** Add `el.hasAttribute("data-disabled")` to the disabled check.
- [ ] **Step 4: Run all ui-libraries tests.**
  - Run: `bun run --filter @repo/ui-libraries test`.
  - Expected: PASS, with the MUI, Bootstrap and Ant tests unchanged.
- [ ] **Step 5: Commit.** `feat: flat class tables read states from attributes`.

### Task 3: The `codeProps` hook and the probe walk

**Files:**
- Modify:
  - `packages/ui-libraries/src/types.ts`;
  - `packages/component-probe/src/react.ts`;
  - `packages/component-probe/src/names.ts`;
  - `packages/component-probe/src/index.ts`.
- Test: `packages/component-probe/src/__tests__/probe.test.ts`. Follow its existing fake-fiber helpers.

**Interfaces:**
- Produces, in `LibraryAdapter`:
  ```ts
  // The props a library's own component fiber holds for an element it names `name`: an object
  // once the walk reaches that fiber (empty when it holds none), undefined to keep walking.
  codeProps?(name: string, fiberName: string, props: object): Record<string, string | boolean> | undefined;
  ```
- Produces, in `react.ts`:
  ```ts
  export function codePropsOf(
    el: Element,
    read: (fiberName: string, props: object) => Record<string, unknown> | undefined
  ): Record<string, unknown> | undefined
  ```
  - It walks from the element's fiber's `return`. It passes over fibers with no `componentName` (hosts, anonymous) and pass-through names (`isPassThrough`).
  - It calls `read` on at most 8 named fibers, in a walk bounded by `MAX_DEPTH`.
  - It returns the first object `read` gives, or `undefined`.
  - A throw anywhere (a getter, a Proxy, `read` itself) returns `undefined`.
- Produces, in `names.ts`: `"chakra("` added to `PASS_PREFIX`. It is Chakra's styled factory (`chakra(button)`), the same kind as `Styled(`.
- Produces, in `index.ts`: for an element the library names, when `lib.codeProps` exists:
  - **Name:** `fromLibrary.name`.
  - **Source:** `code?.source ?? "library"`.
  - **Props:** `keepProps({ ...codeProps, ...fromLibrary.props }, markerProps(el))`. So class and attribute props beat code props, and code props beat markers.
  - **`codeName`:** only when the code name is minified, as today.
  - **`library`:** `{ label, name }`.
  - The code component's own props and readable name are not used.
  - Adapters without `codeProps` go through `fromCode` exactly as today.

- [ ] **Step 1: Write failing tests** in `probe.test.ts`. Use a test adapter, registered the way the existing library tests inject one. Its `codeProps` accepts `fiberName === "Button"` and returns `{ variant: props.variant, color: props.colorPalette }`, filtered to strings.
  - **`a library's own fiber gives the props`:** element `<button class="lib-btn">`, fibers host → `chakra(button)` → `Button{variant:"ghost", colorPalette:"gray", px: 2}` → `PrimaryCTA{tone:"loud"}`. The component is `{ name: "Button", props: { variant: "ghost", color: "gray" }, library: { label, name: "Button" } }`, with no `tone` and no `px`.
  - **`class props beat code props`:** the adapter's `component()` returns `{ variant: "solid" }`, and the fiber says `ghost`. The result is `variant: "solid"`.
  - **`pass-through and context fibers are skipped`:** `CardClassNameContext` and `CardStylesContext` sit between the host and `CardRoot`. `codeProps` is called with `CardRoot` and never with the contexts.
  - **`the walk stops after 8 named fibers`:** the accepted fiber sits 9th. The result has no code props.
  - **`no fiber gives name and states only`:** a plain element with the library class gives `{ source: "library", name, props: <component() props> }`.
  - **`a throwing props getter leaves the element its name`:** `memoizedProps` is a getter that throws. The element is still found with its class props, and a sibling element is unaffected.
  - **`chakra( wrappers are pass-through`:** `isPassThrough("chakra(div)") === true`.
  - **`adapters without codeProps are unchanged`:** the existing MUI-style tests pass unedited, which is the check.
- [ ] **Step 2: Run and see them fail.**
  - Run: `bun run --filter @repo/component-probe test`.
  - Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.** Add the hook type, `codePropsOf`, the pass-through prefix and the branch in `probeComponents`. Wrap the read so that `read = (f, p) => lib.codeProps!(fromLibrary.name, f, p)`.
- [ ] **Step 4: Run the tests and the bundle check.**
  - Run: `bun run --filter @repo/component-probe test && bash scripts/check-bundles.sh`.
  - Expected: PASS, and the probe stays within 24576.
- [ ] **Step 5: Commit.** `feat: adapters can take a component's props from the library's own fiber`.

### Task 4: Chakra detection, class table and `codeProps`

**Files:**
- Create:
  - `packages/ui-libraries/src/chakra/classes.ts` (`CHAKRA_ROWS`, `chakraComponent`, `CHAKRA_CODE`);
  - `packages/ui-libraries/src/chakra/detect.ts` (`isChakra`);
  - `packages/ui-libraries/src/chakra/props.ts` (`chakraCodeProps`);
  - `packages/ui-libraries/src/chakra/index.ts`.
- Test:
  - `packages/ui-libraries/src/__tests__/chakra-classes.test.ts`;
  - `packages/ui-libraries/src/__tests__/chakra-props.test.ts`.
- Do not register the adapter yet (Task 6).

**Interfaces:**
- Consumes: Task 2's attribute form and Task 3's `codeProps` signature.
- Produces:
  - `chakraComponent(el: Element): LibraryComponent | null`;
  - `isChakra(doc: Document): boolean`;
  - `chakraCodeProps(name: string, fiberName: string, props: object): Record<string, string | boolean> | undefined`;
  - `export const chakra: LibraryAdapter` (id `chakra`, label `Chakra UI`). Its `themeFromCss` is added in Task 5.

**The table** (priority order; v3 / v2 base classes; states use Task 2's form; "Code" is the fiber names `chakraCodeProps` accepts for that name):

| Name | Base classes | States | Code | Defaults |
|---|---|---|---|---|
| Button | `chakra-button` | disabled; loading: `data-loading` | `Button` | variant `solid`, size `md`, color `gray` |
| Badge | `chakra-badge` | — | `Badge` | variant `subtle`, color `gray` |
| Tag | `chakra-tag__root`, `chakra-tag` | — | `TagRoot`, `Tag` | size `md`, color `gray` |
| Alert | `chakra-alert__root`, `chakra-alert` | — | `AlertRoot`, `Alert` | status `info`, variant `subtle` |
| Card | `chakra-card__root`, `chakra-card` | — | `CardRoot`, `Card` | size `md` |
| Avatar | `chakra-avatar__root`, `chakra-avatar` | — | `AvatarRoot`, `Avatar` | size `md` |
| Input | `chakra-input` | invalid: `data-invalid`, `aria-invalid=true`; disabled | `Input` | size `md`, variant `outline` |
| Textarea | `chakra-textarea` | invalid; disabled | `Textarea` | size `md`, variant `outline` |
| Select | `chakra-native-select__root`, `chakra-select` | invalid; disabled | `NativeSelectRoot`, `Select` | size `md`, variant `outline` |
| SelectTrigger | `chakra-select__trigger` | open: `data-state=open`; invalid; disabled | `SelectRoot` | size `md`, variant `outline` |
| Checkbox | `chakra-checkbox__root`, `chakra-checkbox` | checked: `data-state=checked`, `data-checked`; disabled; invalid | `CheckboxRoot`, `Checkbox` | size `md` |
| Radio | `chakra-radio-group__item`, `chakra-radio` | checked; disabled | `RadioGroupRoot`, `RadioGroup`, `Radio` | size `md` |
| Switch | `chakra-switch__root`, `chakra-switch` | checked; disabled | `SwitchRoot`, `Switch` | size `md` |
| Tab | `chakra-tabs__trigger`, `chakra-tabs__tab` | selected: `data-selected`, `aria-selected=true`; disabled | `TabsRoot`, `Tabs` | size `md`, variant `line` |
| SegmentItem | `chakra-segment-group__item` | checked; disabled | `SegmentGroupRoot` | size `md` |
| MenuItem | `chakra-menu__item`, `chakra-menu__menuitem` | disabled; highlighted: `data-highlighted` | — | — |
| AccordionItem | `chakra-accordion__item` | open: `data-state=open` | `AccordionRoot`, `Accordion` | — |
| Progress | `chakra-progress__root`, `chakra-progress` | — | `ProgressRoot`, `Progress` | size `md` |
| Spinner | `chakra-spinner` | — | `Spinner` | size `md` |
| BreadcrumbItem | `chakra-breadcrumb__item`, `chakra-breadcrumb__list-item` | — | — | — |
| Link | `chakra-link` | — | `Link` | — |

**Notes on the table:**
- "disabled" uses the existing rule, which Task 2 extended: a `{ key: "disabled", … }` entry must be present in the row.
- **Defaults:** each default is one where Chakra v3's recipe `defaultVariants` and v2's theme `defaultProps` agree (spec, "Defaults"). Before writing them:
  - check each against Chakra's sources: v3 `packages/react/src/theme/recipes/*.ts` and v2 `packages/theme/src/components/*.ts` on GitHub;
  - drop any key where the two disagree, or that you can't confirm;
  - list each change in the report.

**`chakraCodeProps(name, fiberName, props)`:**
- It returns `undefined` unless `fiberName` is in that row's code list.
- Otherwise it returns `{ ...defaults, ...picked }`, where `picked` holds only these keys whose value is a string passing `keepValue`:
  - `variant`, `size`, `status`, `shape`, `orientation`;
  - `color`, from `colorPalette`, else from `colorScheme`.
- A props object that throws on reading gives `undefined`.
- `CHAKRA_CODE` maps each name to its code list and defaults. It is built from the same table, so a row and its code entry can't drift.

**`isChakra(doc)`:**
- True when at least 3 elements carry a class in the table's base-class set.
- It scans at most 2000 elements, as the Ant detector does.

- [ ] **Step 1: Write failing tests.**
  - **In `chakra-classes.test.ts`:**
    - one case per row, for each base class (v3 and v2), with each state on and off;
    - `chakra-link chakra-button` is Button;
    - `chakra-button chakra-menu__trigger` is Button;
    - `chakra-stack` returns null;
    - `isChakra`: true with 3 Chakra elements, false with 2 (**Review Focus 5**), false on a page with none.
  - **In `chakra-props.test.ts`:**
    - `Button` with `{ variant: "ghost", size: "sm", colorPalette: "gray", px: 2, color: "fg.muted" }` gives `{ variant: "ghost", size: "sm", color: "gray" }`. Here `colorPalette` wins, and the style prop `color` is not read.
    - v2 `Button` with `{ colorScheme: "teal" }` gives `{ variant: "solid", size: "md", color: "teal" }` (defaults fill).
    - `colorScheme: "blackAlpha"` is kept.
    - `colorPalette: "fg.muted"` is dropped.
    - a 25-character value is dropped.
    - name `Card` with fiber `CardClassNameContext` gives `undefined`; with `CardRoot` and `{}` it gives `{ size: "md" }`.
    - MenuItem with any fiber gives `undefined`.
    - a Proxy whose `get` throws gives `undefined`.
- [ ] **Step 2: Run and see them fail.**
  - Run: `bun test packages/ui-libraries/src/__tests__/chakra-*.test.ts`.
  - Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the four files. Reuse `flatComponent`; keep the table compact, in the style of `antd/classes.ts`.
- [ ] **Step 4: Run the tests.**
  - Run: `bun run --filter @repo/ui-libraries test`.
  - Expected: PASS.
- [ ] **Step 5: Commit.** `feat: Chakra UI components from classes, states and the code's recipe props`.

### Task 5: Chakra colours (`themeFromCss`)

**Files:**
- Create: `packages/ui-libraries/src/chakra/theme.ts` (`chakraThemeFromCss`).
- Modify: `packages/ui-libraries/src/chakra/index.ts`, to add `themeFromCss`.
- Test: `packages/ui-libraries/src/__tests__/chakra-theme.test.ts`.

**Interfaces:**
- Produces: `chakraThemeFromCss(props: Record<string, string>, isColor: IsColor): LibraryTheme | null`, with `library: "chakra"` and `label: "Chakra UI"`.

**Rules (spec, "Colours from variables"):**
- **Theme present:** `--chakra-colors-gray-500` is a colour. Otherwise return `null`.
- **Pattern:** properties matching `^--chakra-colors-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)$`.
- **Palettes:** a palette is any first segment that has at least one name `<segment>-<number>` among the matched properties.
- **Naming, in this order:**
  1. A last segment that is a number gives `<rest>/<number>`.
  2. A first segment of `fg`, `bg`, `border` or a palette gives `<first>/<rest>`.
  3. Anything else stays whole.
- **Kinds:** `scale` for numbered names, `white` and `black`; `semantic` otherwise.
- **Left out:**
  - `color-palette-*`;
  - values that are not colours (`isColor` false, or `notAColor` from `@repo/capture-schema/component-rules` if ui-libraries already imports it; else `isColor` only);
  - names or values over 60 characters.
- **Order:** semantics first, then scales, each in property order. Cap the total at 300.
- No `dark` values.

- [ ] **Step 1: Write failing tests.**
  - **v3 sample** `{ "--chakra-colors-gray-500": "#71717a", "--chakra-colors-blue-500": "#3b82f6", "--chakra-colors-blue-solid": "#2563eb", "--chakra-colors-blue-focus-ring": "#3b82f6", "--chakra-colors-fg": "#09090B", "--chakra-colors-fg-muted": "#52525b", "--chakra-colors-bg-subtle": "#fafafa", "--chakra-colors-border-error": "#ef4444", "--chakra-colors-black-alpha-50": "rgba(0, 0, 0, 0.04)", "--chakra-colors-white": "#FFFFFF", "--chakra-colors-color-palette-500": "#71717a", "--chakra-spacing-4": "1rem" }` gives these names:
    - `blue/solid`, `blue/focus-ring`, `fg`, `fg/muted`, `bg/subtle`, `border/error` (semantic, in that order);
    - then `gray/500`, `blue/500`, `black-alpha/50`, `white` (scale).
    - No `color-palette` entry and no spacing entry.
  - **v2 sample** with `blackAlpha-700`, `chakra-body-text` and `accent` gives `blackAlpha/700` (scale), `chakra-body-text` (semantic, whole) and `accent` (semantic, whole).
  - **Custom palette (Review Focus 4):** `brand-500` and `brand-solid` give `brand/500` and `brand/solid`. A lone `accent-emphasis`, with no `accent-<n>`, stays `accent-emphasis`.
  - **No theme:** without `--chakra-colors-gray-500`, the result is `null`.
  - **Cap:** 250 semantics plus 130 scales give 300 colours, with all 250 semantics kept.
  - **Every produced name** matches `LIBRARY_COLOR_NAME`.
- [ ] **Step 2: Run and see them fail.**
  - Run: `bun test packages/ui-libraries/src/__tests__/chakra-theme.test.ts`.
  - Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.**
  - Run: `bun run --filter @repo/ui-libraries test`.
  - Expected: PASS.
- [ ] **Step 5: Commit.** `feat: Chakra UI colours from its CSS variables`.

### Task 6: Register, map end to end, boundary, changeset

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts` (`[mui, bootstrap, antd, chakra]`);
  - `packages/ui-libraries/src/index.ts` (export `chakra`, `chakraComponent`);
  - `packages/ui-libraries/src/__tests__/boundary.test.ts` (add `|Chakra UI|chakra-button|--chakra-` to the pattern).
- Test:
  - `packages/ui-libraries/src/__tests__/registry.test.ts`;
  - `packages/capture-dom/src/__tests__/library.test.ts`;
  - `packages/figma-mapper/src/__tests__/library.test.ts`;
  - `packages/figma-mapper/src/__tests__/variants.test.ts`.
- Create: `.changeset/ui-libraries-chakra.md`. Use the same packages and minor bumps as `.changeset/ui-libraries-antd.md`, with one sentence each on components and colours.

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Write failing tests.**
  - **registry:** `ADAPTERS.map(a => a.id)` equals `["mui", "bootstrap", "antd", "chakra"]`, and `detectLibrary` on a 3-element Chakra document gives `chakra`.
  - **capture-dom `readLibrary`:** a document with root `--chakra-colors-*` properties (the Task 5 v3 sample) gives `tokens.library` with `library: "chakra"` and `blue/solid` among the colours.
  - **figma-mapper, in the style of the existing Ant describe:**
    - **v3 page, Light and Dark.** Two Buttons `{ variant: "solid", color: "blue" }`, fill `#2563eb`, and a theme where `blue/solid` and `blue/600` are both `#2563eb`. The fill binds `blue/solid` (tie rule: the owner's `color` names `blue`, and `blue/solid` has the fewest words among the matches). Dark values come from the paired Dark capture.
    - **v2 page.** A Button `{ color: "teal" }` with fill `teal/500`'s value binds `teal/500`.
    - **Component set.** The Button set's variant props are `Variant`, `Size` and `Color`, and a Button with no props in code shows the defaults.
  - **variants.test:** the report line reads `N components named by Chakra UI's classes.`, matching the Ant line's test.
- [ ] **Step 2: Run and see them fail.**
  - Run: `bun run test`.
  - Expected: FAIL on the new tests.
- [ ] **Step 3: Implement the registration and exports.** If a mapper test fails for a reason the tie rule causes (for example `blue/solid` vs `blue/600` stays tied), make the smallest change in `figma-mapper/src/bind.ts`. Every MUI, Bootstrap and Ant mapper test must still pass unedited. Explain the change in the report.
- [ ] **Step 4: Run the full local CI.**
  - Run: `bun install --frozen-lockfile && bun run lint && bun run types && bun run test && (cd packages/capture-dom && bunx playwright test) && bun run --filter @repo/design-plugin build && bun run --filter @repo/chrome-extension build && bash scripts/check-bundles.sh && bun run build-storybook`.
  - Expected: every step passes.
- [ ] **Step 5: Commit.** `feat: register Chakra UI` (with the changeset).

### Task 7 (controller): Real-page check

- [ ] Capture chakra-ui.com's Button page (v3) and v2.chakra-ui.com's Button page, in Light and Dark, with the scratchpad scripts used for Ant (`ant-check/capture.mjs`, `map.ts`). Map them without Figma.
- [ ] Record:
  - the component sets and their variant counts;
  - how many Buttons bind a Chakra colour, and which;
  - how many readable custom code names the v3 page loses to Chakra's names.
- [ ] Fix anything that breaks a goal, through a task-sized follow-up with a test.
