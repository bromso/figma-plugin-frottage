# Tracer UI libraries: Ant Design

Date: 2026-12-10. Status: proposed, waiting for the owner's approval. Builds on the MUI design (`2026-12-04-tracer-ui-libraries-design.md`, PR #96) and the Bootstrap design (`2026-12-07-tracer-bootstrap-design.md`, PR #98). Branch `feat/ui-libraries-antd`, stacked on `feat/ui-libraries-bootstrap`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries, covering both components and colours. Each library is added on its own, as a small addition to `@repo/ui-libraries`. MUI and Bootstrap are done. Ant Design is third.

## Decided by the owner (2026-12-10, "go with your pick")

- **Ant Design 6 and 5:** components are named from Ant's classes.
- **Colours from Ant's CSS variables** wherever the page has them. That is always true for v6, and true for v5 when the site turns on `cssVar`.
- **Colours from React for v5 without variables:** the base colours are read from Ant's theme inside React. If that can't be read on a production build, the route is dropped. It was measured and it can (see below).
- **Ant Design 4:** components only.
- The rest is the author's call.

## Measured (2026-12-10)

**Live sites** (ant.design v6, 5x.ant.design, pro.ant.design, 4x.ant.design):
- Every version writes the same flat component classes: `ant-btn ant-btn-primary ant-btn-lg`. v5 and v6 add hashed classes beside them (`css-1rwa7y7`, `css-var-_R_2a_`).
- **v6, and v5 with `cssVar`:** about 380 `--ant-*` variables sit on the elements that carry a `css-var-*` class, not on the root. The root has 0 or 1 of them.
  - Global tokens use Ant's token names in kebab case: `--ant-color-primary`, `--ant-color-bg-container`, `--ant-color-text`.
  - The preset palettes are `--ant-blue-1` to `--ant-blue-10`, plus `--ant-blue`, a copy of step 6. This holds for every preset colour.
- **4x.ant.design:** 41 root variables from Ant's optional `antd.variable.css` (`--ant-primary-color`). Most v4 sites build from Less and have none.

**A production v5 build** (antd 5, React 18, minified, scratch spike):
- **With a `ConfigProvider`:** 7 fibers above a button, a provider's `memoizedProps.value` has `{ token, theme, hashed, cssVar, override, components }`.
  - `value.token` holds the merged seed: `colorPrimary` (the site's `#00b96b`), `colorSuccess #52c41a`, `colorWarning #faad14`, `colorError #ff4d4f` and `colorInfo #1677ff`.
  - `colorLink`, `colorTextBase` and `colorBgBase` are empty strings, meaning "derived".
  - So this route gives **5 colours**, not the 8 named to the owner.
- **Without a `ConfigProvider`:** no provider is found. The page uses Ant's default seed.
- No `--ant-` variables either way.

**v6 buttons (ant.design):** the same `-color-*` and `-variant-*` classes as v5.21, for example `ant-btn ant-btn-text ant-btn-color-default ant-btn-variant-text`.

**v5 classes from that build:**
- **Button:** `ant-btn ant-btn-primary ant-btn-color-primary ant-btn-variant-solid`. The `-color-*` and `-variant-*` classes exist from 5.21 on. `danger` gives `ant-btn-dangerous ant-btn-color-dangerous`, and `color="purple" variant="filled"` gives `ant-btn-color-purple ant-btn-variant-filled`.
- **Sizes and shapes:** `-lg`, `-sm`, `-round`, `-circle`, `-background-ghost` and `-block`.
- **Tag:** `ant-tag-success`, `ant-tag-blue`, `ant-tag-borderless`, and `ant-tag-has-color` for a custom colour.
- **Alert:** `ant-alert-error`, `-banner` and `-no-icon`.
- **Input:** `-lg`, `-sm`, `-outlined`, `-filled`, `-status-error`, `-status-warning` and `-disabled`.
- **Select:** the same as Input, plus `-single` and `-multiple`.
- **Checkbox:** `ant-checkbox-wrapper-checked` and `-disabled`. Radio follows the same pattern.
- **Switch:** `-checked` and `-small`.
- **Card:** `-bordered` and `-small`.
- **Menu item:** `ant-menu-item-selected` and `-disabled`.
- **Tabs:** `ant-tabs-tab-active` and `-disabled`.
- **Pagination:** `ant-pagination-item-active`, next to number classes (`ant-pagination-item-2`).
- **Avatar:** `-circle`, `-square` and `-lg`.
- **Spin:** `-lg`.
- **Progress:** `-line`, `-circle` and `-status-exception`.
- **Segmented item:** `ant-segmented-item-selected`.

## Approaches

- **A. Reuse the shared flat-class table for components, and add two small shared hooks for colours (chosen).**
  - Components come from an Ant table read by `flatComponent`, as Bootstrap's do.
  - **Colours** have two sources, and neither fits today's interface, which reads only the root's variables and only a `props.theme` holding `palette`. Two optional adapter hooks fix that:
    - one says which element holds the library's variables;
    - one says how to find the library's theme in a React fiber's props.
  - MUI moves onto the second hook with no change in behaviour.
- **B. Read Ant's variables wherever they are defined in the stylesheets.** Rejected: the variables are scoped to hashed classes that can nest. The computed style of an element that uses them is the true value.
- **C. Compute Ant's full colour set from the seed, by running Ant's algorithm in Tracer.** Rejected: it would ship Ant's theme code in the probe, and the probe has a bundle limit.

## Goals, non-goals, anti-goals

**Goals:**
1. On an Ant Design 4, 5 or 6 page, the components in the table below become named component sets, with props from their classes. For example `Button` gets `Variant=Solid`, `Color=Primary` and `Size=Lg`.
2. **On v6, or v5 with `cssVar`:** page colours that equal Ant's tokens take Ant's token names (`colorPrimary`, `colorBgContainer`, `blue6`).
3. **On v5 without variables:** colours equal to the 5 seed colours take their names (`colorPrimary`, `colorSuccess`, `colorWarning`, `colorError`, `colorInfo`).
4. The two new hooks are generic, so a later library whose theme sits off the root, or in a differently shaped React context (Chakra, Mantine), adds a hook and not shared code.

**Non-goals:**
- Ant Design 3 and older.
- Colours on v4, including `antd.variable.css`.
- Dark values for Ant's colours. Ant's dark mode is a JavaScript algorithm, with no standard attribute or class that Tracer's dark pass could switch. A site's own dark switch still works as it does today.
- Spacing, radius, typography and component-level tokens (`--ant-button-*`).
- Layout pieces (`ant-row`, `ant-col`, `ant-flex`, `ant-space`, `ant-layout`) and tables as components.
- Ant's Figma kit.

**Anti-goals:**
- A non-Ant site named as Ant because of one stray `ant-` class.
- The React route putting 5 colours over the 380 the variables give. The variables always win.
- v5 default colours put on a v4 page. v4's default primary is `#1890ff`, not `#1677ff`.

## How it works

### Detection (`antd/index.ts`)

- **Ant (any version):** at least 3 elements with an Ant component root class from a closed list: `ant-btn`, `ant-input`, `ant-select`, `ant-checkbox-wrapper`, `ant-radio-wrapper`, `ant-switch`, `ant-tag`, `ant-alert`, `ant-card`, `ant-menu-item`, `ant-tabs-tab`, `ant-pagination-item`, `ant-avatar`, `ant-badge`, `ant-form-item`, `ant-table` and `ant-layout`. The scan is capped like MUI's.
- **Order:** Ant is registered after MUI and Bootstrap in `ADAPTERS`. A page that matches more than one gets the first, by the existing rule.
- **Limit:** a site with a custom `prefixCls` (`my-btn`) isn't detected.
- **v5 or later:** at least one Ant element also carries a hashed class matching `css-[a-z0-9]+`, `css-dev-only-do-not-override-…` or `css-var-…`. v4 has none, because its CSS is static. This test only gates the React colour route (see below).

### Colours from variables (`antd/theme.ts`, `themeFromCss`, and the new hook `themeElement`)

- **The new optional hook,** `themeElement(doc): Element | null`:
  - Ant's version returns an element whose class list has the `css-var-*` class used by the most Ant elements, counted on a sample as MUI's theme finder does.
  - When the hook returns an element, capture-dom collects the element's custom properties by iterating its computed style, and passes them to `themeFromCss` instead of the root's. Iterating a computed style lists custom properties in Chrome, which is how the recon counted the roughly 380 variables. The adapter's reader keeps only its own `--ant-` names. Without the hook, the root's properties are passed, as today.
  - **Root only (author's call):** these variables go only to `themeFromCss`. `tokens.cssCustomProperties` stays the root's, so the mapper never sees `--ant-*` as site variables to adopt or duplicate against the library's colours.
  - **The cap:** when the 300-colour cap is reached, `semantic` colours are kept first and `scale` steps fill what is left. About 100 semantic colours and 130 steps were measured, so the cap isn't expected to bite.
- **Names:** Ant's own JS token names, made by dropping `--ant-` and camel-casing the rest.
  - `--ant-color-bg-container` becomes `colorBgContainer`.
  - `--ant-blue-6` becomes `blue6`.
  - These are the names developers write in `theme.token`, and the React route gives the same ones. The schema's name pattern already allows them.
- **Kinds:**
  - The preset palette steps are `scale`. These are `<preset>1` to `<preset>10` for blue, purple, cyan, green, magenta, pink, red, orange, yellow, volcano, geekblue, gold and lime.
  - Every other colour-valued global token is `semantic`: `color*` and the few others such as `controlItemBgHover`.
- **Left out:**
  - The bare preset names (`--ant-blue`), which are copies of step 6.
  - Non-colour values.
  - Anything beyond the existing caps (300 colours).
- **No `dark` values.**

### Colours from React (v5 without variables; `antd/theme.ts`, `themeFromCode`, and the new hook `codeTheme`)

- **The new optional hook,** `codeTheme(props: object): object | undefined`:
  - The probe's theme finder (`component-probe/src/react.ts`) today reads `props.theme` when it holds a `palette`. It now calls the adapter's `codeTheme` on each fiber's props.
  - `findTheme` and `nearestTheme` may change their signatures, because the probe's `index.ts` is their only caller.
  - MUI's version holds today's rule: `props.theme` when it has `palette`.
  - Ant's version returns `props.value.token` when it is an object with a string `colorPrimary`.
- **Colours:** `themeFromCode` turns the token's non-empty `colorPrimary`, `colorSuccess`, `colorWarning`, `colorError`, `colorInfo`, `colorLink`, `colorTextBase` and `colorBgBase` into `semantic` colours under those names.
- **Variables win, decided in capture-dom (author's call, after the builder check):**
  - `readLibrary` changes its order only for an adapter that has `themeElement`. It tries the variables route first, and falls back to the probe's code theme only when that route gives no theme.
  - The probe writes its code theme as it does today and checks nothing. Late-injected styles can't make 5 colours replace 380, because the decision is made at capture time from the same computed styles the capture reads.
  - MUI and Bootstrap have no `themeElement`, so their order is unchanged.
- **Which provider counts:**
  - Ant's provider value always holds the merged seed, including Ant's defaults, so it has a string `colorPrimary`. That includes a provider that sets only `algorithm` or `components`, and the spike showed defaults such as `colorSuccess` filled in. Such a provider therefore counts.
  - Nested providers follow `findTheme`'s existing rule: the one governing the most Ant elements wins.
- **No provider found (author's call):** on a page that is v5 or later and has React fibers on its Ant elements, Ant's default seed is used. Without a `ConfigProvider` a v5 site can't change its colours, so the defaults are the page's colours. The defaults are `colorPrimary #1677ff`, `colorSuccess #52c41a`, `colorWarning #faad14`, `colorError #ff4d4f` and `colorInfo #1677ff`. A v4 page never gets them.

### Components (`antd/classes.ts`, read by the shared `flatComponent`)

The table runs in priority order. Prop keys are lowercase, as for MUI and Bootstrap.

| Base class | Component | Props |
|---|---|---|
| `ant-btn` | Button | Variant (`solid`, `outlined`, `dashed`, `filled`, `text`, `link`), Color (`default`, `primary`, `danger`, `link`, the preset names), Size (`lg`, `sm`), Shape (`circle`, `round`), Ghost, Block, Disabled |
| `ant-tag` | Tag | Color (`success`, `processing`, `error`, `warning`, `default`, the presets, `custom` from `ant-tag-has-color`), Bordered (false on `ant-tag-borderless`) |
| `ant-alert` | Alert | Type (`success`, `info`, `warning`, `error`), Banner, Icon (false on `ant-alert-no-icon`) |
| `ant-input-number` | InputNumber | Size, Variant (`outlined`, `filled`, `borderless`, `underlined`), Status (`error`, `warning`), Disabled |
| `ant-input` | Input | Size, Variant, Status, Disabled |
| `ant-select` | Select | Size, Variant, Status, Mode (`single`, `multiple`), Disabled |
| `ant-checkbox-wrapper` | Checkbox | Checked, Disabled |
| `ant-radio-button-wrapper` | RadioButton | Checked, Disabled |
| `ant-radio-wrapper` | Radio | Checked, Disabled |
| `ant-switch` | Switch | Checked, Size (`small`), Disabled, Loading |
| `ant-card` | Card | Size (`small`), Bordered |
| `ant-menu-item` | MenuItem | Selected, Disabled |
| `ant-tabs-tab` | Tab | Active, Disabled |
| `ant-pagination-item` | PaginationItem | Active |
| `ant-segmented-item` | SegmentedItem | Selected, Disabled |
| `ant-avatar` | Avatar | Shape (`circle`, `square`), Size (`lg`, `sm`) |
| `ant-spin` | Spin | Size (`lg`, `sm`) |
| `ant-progress` | Progress | Type (`line`, `circle`, `dashboard`), Status (`normal`, `success`, `exception`, `active`) |
| `ant-breadcrumb-item` | BreadcrumbItem | — |
| `ant-badge` | Badge | Status (on `ant-badge-status`) |

**Button across versions (author's call):**
- One Figma set whatever the version. So Variant and Color come from `ant-btn-variant-*` and `ant-btn-color-*` when present (5.21 and later).
- Before 5.21, and on v4, they come from the type class by a fixed map:

  | Type class | Variant | Color |
  |---|---|---|
  | `primary` | `solid` | `primary` |
  | `default` (or none) | `outlined` | `default` |
  | `dashed` | `dashed` | `default` |
  | `text` | `text` | `default` |
  | `link` | `link` | `link` |

- `ant-btn-dangerous` sets Color to `danger`.
- `ant-btn-color-dangerous` reads as `danger`.
- If the shared helper can't express this map, it gains one generic option (a value map, or a fallback list). That is the builder's call, and it stays free of library names.

### Where it runs

- **Unchanged from PRs #96 and #98,** apart from the two hooks: the probe calls `component(el)`, and the report lines are generic already. They read "N components named by Ant Design's classes." and "N colours named from Ant Design's theme."
- **The label is `Ant Design`.**

### Boundaries and limits

- **Boundary test:** extended so `Ant Design`, `antd`, `ant-btn` and `--ant-` don't appear in the non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- **Probe bundle:** 14.3 KB against a 16 KB limit. Ant's table, the hook and the defaults add about 2 KB. **Author's call:** if it goes over, the limit rises to 20 KB, recorded in `scripts/check-bundles.sh` with the reason.

## Stages

1. **The two hooks:** `themeElement` in capture-dom's `readLibrary`, and `codeTheme` in the probe's theme finder. MUI moves onto `codeTheme`, and every MUI test passes unchanged.
2. **Ant detection and the class table:** tests per row, the Button map for v4 and v5 before 5.21, and the v5-or-later test.
3. **`themeFromCss` and `themeElement` for Ant:** tests from the measured v6 variable list.
4. **`themeFromCode` and `codeTheme` for Ant:** tests for the seed token, the empty-string colours, the "variables win" rule, the default seed when no provider is found, and none on v4.
5. **Mapper and wrap-up:** mapper tests for a v6 page and a v5 seed-only page, the extended boundary test, and a changeset.
6. **Real-page check:** capture ant.design's Button page (v6) and the scratch v5 spike page, map them without Figma, and record what they give, as for MUI and Bootstrap.

## Risks to measure in stage 6

- **Ties:**
  - `colorPrimary` and `colorInfo` are both `#1677ff` by default, and so is `blue6`.
  - Two semantic roles with one value and no Dark value don't name a colour by PR #96's tie rule. The equal scale step (`blue6`) does, or nothing does on the React route.
  - If the real page shows primary buttons coming out as `blue6`, or unnamed, **author's call:** a fix in the shared tie rule is in scope, provided every MUI and Bootstrap test still passes. One option is that a role named by more of the library's own component classes wins. It would be reported to the owner as a ruling.
- **Many semantic tokens with equal values:** for example `colorText` and the text colours share `rgba(0,0,0,0.88)`. Pruning by PR #96 keeps only the used ones.
- **Mixed scopes:** nested `ConfigProvider`s give more than one `css-var-*` class. The most-used one wins, and the others' different colours stay unnamed.

## Left to the builder

- File layout inside `@repo/ui-libraries/src/antd/`.
- The exact form of the table rows, and of the helper's new option if one is needed.
- How the probe knows the variables exist.
- The test fixtures.
