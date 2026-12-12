# Tracer UI libraries: Chakra UI

Date: 2026-12-10. Status: proposed, waiting for the owner's approval. A builder check ran on 2026-12-10; its three questions are settled below as the author's calls (defaults, custom palettes, prop values). Builds on the MUI (`2026-12-04-tracer-ui-libraries-design.md`, PR #96), Bootstrap (`2026-12-07-tracer-bootstrap-design.md`, PR #98) and Ant Design (`2026-12-10-tracer-antd-design.md`, PR #99) designs. Branch `feat/ui-libraries-chakra`, stacked on `feat/ui-libraries-antd`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries, for components and colours. Each library is a small addition to `@repo/ui-libraries`. Chakra UI is fourth.

## Decided by the owner (2026-12-10)

- **Both Chakra v3 and v2.** v2 is still on more live sites. v1 is out.
- The rest is the author's call ("go with your pick").

## Measured (2026-12-10, chakra-ui.com = v3.38, v2.chakra-ui.com = v2)

**Classes:**
- Every component carries a fixed class:
  - v2: `chakra-button`, `chakra-badge`, `chakra-checkbox`, `chakra-tabs__tab`.
  - v3: `chakra-button`, `chakra-badge`, and BEM parts `chakra-<recipe>__<slot>` (`chakra-checkbox__root`, `chakra-tabs__trigger`, `chakra-card__root`, `chakra-alert__root`).
- **No variant, size or colour is in a class.** Those live only in hashed classes (`css-14zs2em`). The class gives the component's name and nothing else.

**React, in production:**
- Chakra keeps its components' names (`Button`, `Badge`, `IconButton`, `CheckboxRoot`, `TabsTrigger`, `Alert`, `Tag`), and each carries the props the site set:
  - v3 Button: `variant=ghost size=sm colorPalette=gray`.
  - v2 Button: `colorScheme=teal size=sm`.
  - v2 Alert: `status=warning variant=left-accent`.
  - Props left at their default are absent.
- **On v3 slot parts, the nearest named fiber is often an internal context** (`CardClassNameContext`, `AlertStylesContext`, `TagClassNameContext`, `MenuItemContext`). The recipe props sit on the `…Root` component a level or two up (`CardRoot`, `AlertRoot`, `TagRoot`).
- The same fibers carry dozens of style props (`px`, `mt`, `fontSize`, `color=fg.muted`, `hideBelow`), which are not variants.

**States** are attributes on the element:
- v3: `data-state=checked|unchecked|open|closed`, `data-selected`, `data-disabled`, `data-invalid`.
- v2: `data-checked`, `data-disabled`, `data-loading`, and `aria-selected` on tabs.

**Colours** are CSS variables on the root, named `--chakra-colors-<token>` with the dots turned into dashes:
- **v3:** 262 colour variables in `@layer tokens`.
  - Light is defined on `:root, .light`; Dark on `.dark, .dark .chakra-theme:not(.light)`, with 212 variables. The root gets the class `light` or `dark`.
  - Palette steps are `blue-50` to `blue-950` for gray, red, orange, yellow, green, teal, blue, cyan, purple and pink, plus `white`, `black`, `black-alpha-50…950` and `white-alpha-…`.
  - Semantic tokens include `fg`, `fg-muted`, `fg-subtle`, `fg-error`, `bg`, `bg-subtle`, `bg-panel`, `border`, `border-error`, and per palette `blue-solid`, `blue-fg`, `blue-muted`, `blue-subtle`, `blue-emphasized`, `blue-contrast` and `blue-focus-ring`.
  - Also present: `color-palette-*`, the virtual "current palette" a component points at.
- **v2:** 142 colour variables.
  - Palette steps `blue-50…900`, `blackAlpha-50…900` and `whiteAlpha-…`.
  - Semantic tokens: `chakra-body-text`, `chakra-body-bg`, `chakra-border-color`, `chakra-placeholder-color`, `chakra-subtle-bg`, `chakra-inverse-text`, plus whatever the site adds (`fg`, `accent` on Chakra's own site).
  - Dark is in `.chakra-ui-dark :root:not([data-theme])` and `[data-theme=dark]`, with 31 variables. The root carries `data-theme=light|dark`.

## Approaches

- **A. Name from the class; take recipe props from React through a new adapter hook; take states from attributes (chosen).**
  - The adapter's table names a component from its class and reads its state attributes.
  - A new optional hook, `codeProps`, lets the probe walk up from the element to the library's own component fiber (`Button`, `CardRoot`) and keep only its recipe props (`variant`, `size`, `colorPalette`/`colorScheme`, …).
  - For such an adapter, the library's name wins over any code name.
- **B. Use the probe's existing code route unchanged** (nearest named component, its props). Rejected:
  - v3 parts would be named `CardClassNameContext`.
  - Style props (`px`, `mt`) would flood the variants.
  - The existing rule that drops a code name's props when it equals the library's name would also drop Button's real props.
- **C. Infer variants from the hashed classes' CSS.** Rejected: the styles carry no names, so no `variant=ghost` can be recovered.

## Goals, non-goals, anti-goals

**Goals:**
1. On a Chakra v3 or v2 page, the components in the table below become named component sets.
   - Recipe props come from the site's code: `Button` with `Variant=Ghost`, `Size=Sm`, `Color=Gray`.
   - States come from attributes: `Checked`, `Selected`, `Disabled`, `Invalid`.
2. Page colours equal to Chakra's tokens take Chakra's names (`blue/500`, `fg/muted`, `bg/subtle`, `blue/solid`). On a page that switches dark mode on the root, Tracer's existing dark pass gives them Dark values, as for Bootstrap.
3. The new hook is generic. A later library whose classes name components but whose props are only in code (Mantine, HeroUI) adds a table and a hook, not shared code.

**Non-goals:**
- Chakra v1.
- Layout primitives as components (`chakra-stack`, `chakra-wrap`, `chakra-container`, `chakra-group`), and text primitives (`chakra-heading`, `chakra-text`, `chakra-code`, `chakra-kbd`, `chakra-icon`).
- Spacing, radius and typography tokens.
- Chakra's Figma kit.
- Props on a page without React fibers. Chakra is React-only, but a static export or a server-rendered page captured before hydration gives names and states only.

**Anti-goals:**
- Style props becoming variants (`Mt=4`, `Px=0`).
- v3 parts named after internal contexts.
- A non-Chakra site named as Chakra because of a stray `chakra-` class.

## How it works

### Detection (`chakra/index.ts`)

- **Chakra (either version):** at least 3 elements with a class from a closed list of the table's base classes (below). The scan is capped as for MUI and Ant.
- **Order:** Chakra is registered after Ant Design: `ADAPTERS = [mui, bootstrap, antd, chakra]`.
- **Limit:** a site that renamed Chakra's class prefix isn't detected.

### The new hook: `codeProps`

```ts
codeProps?(name: string, fiberName: string, props: object): Record<string, string | boolean> | undefined;
```

**In the probe:**
- For an element the library names `name`, the probe walks up from the element's fiber, over at most 8 fibers, past host fibers. It calls `codeProps(name, fiberName, props)` on each named one.
- The first call that returns an object gives the props; `undefined` means keep walking.
- Those props pass `keepProps` like the library's other props. A prop already set by the classes or attributes keeps its value.

**For an adapter with `codeProps`:**
- The library's name and props win over the code route's for that element.
- A readable code name is not used. The code's own props are dropped, as for a minified name today.
- **Author's call:** a site's own wrapper (`PrimaryCTA` rendering a Chakra Button) is therefore named `Button` on Chakra pages. Without that, v3's context fibers would name the parts.

**MUI, Bootstrap and Ant Design have no `codeProps`,** so their behaviour is unchanged.

**Chakra's `codeProps`:**
- It accepts a fiber whose name is in the component's code-name list (the table's last column).
- It keeps only these keys:
  - `variant`;
  - `size`;
  - `colorPalette` (v3) or `colorScheme` (v2), both as `color`;
  - `status` (Alert);
  - `shape` (Avatar);
  - `orientation` (Tabs).
- It keeps a value only when it passes the schema's existing prop rule (`keepValue` in `capture-schema/src/component-rules.ts`: `^[A-Za-z0-9_-]{1,24}$`). Dotted values such as `fg.muted` are dropped, and no file-format change is needed. **Author's call.** v2's camelCase schemes (`blackAlpha`) pass.
- **Defaults (author's call):** Chakra omits a prop left at its default, and the mapper would otherwise fill it with `Default`. Each table row therefore carries Chakra's documented defaults for `variant`, `size` and `color`, but only for keys where v3 and v2 agree (for Button both are `solid`, `md`, `gray`). A key whose default differs by version gets none and stays `Default`. Defaults come from the official v3 and v2 docs, and each is pinned by a test. A site whose theme changes a default gets Chakra's documented value; that is a known limit.
- It returns `{}` for an accepted fiber with none of these, so the walk stops there.

### States (`chakra/classes.ts`, read by the shared `flatComponent`)

- States are read from attributes, which `flatComponent` doesn't do today.
- `flatComponent` gains one generic option: a prop set when an attribute is present, or has a given value. For example `{ key: "checked", attr: "data-state", value: "checked" }`, `{ key: "selected", attr: "data-selected" }`, `{ key: "selected", attr: "aria-selected", value: "true" }`.
- The `disabled` attribute rule already exists. `data-disabled` joins it.
- The builder chooses the exact form, which stays free of library names.

### Components

The table runs in priority order. Keys are lowercase. "Code" lists the fiber names `codeProps` accepts.

| Base class (v3 / v2) | Component | States | Code |
|---|---|---|---|
| `chakra-button` | Button | disabled, loading (`data-loading`) | `Button` |
| `chakra-badge` | Badge | — | `Badge` |
| `chakra-tag__root` / `chakra-tag` | Tag | — | `TagRoot`, `Tag` |
| `chakra-alert__root` / `chakra-alert` | Alert | — | `AlertRoot`, `Alert` |
| `chakra-card__root` / `chakra-card` | Card | — | `CardRoot`, `Card` |
| `chakra-avatar__root` / `chakra-avatar` | Avatar | — | `AvatarRoot`, `Avatar` |
| `chakra-input` | Input | invalid (`data-invalid`, `aria-invalid=true`), disabled | `Input` |
| `chakra-textarea` | Textarea | invalid, disabled | `Textarea` |
| `chakra-native-select__root` / `chakra-select` | Select | invalid, disabled | `NativeSelectRoot`, `Select` |
| `chakra-select__trigger` | SelectTrigger | open (`data-state=open`), invalid, disabled | `SelectRoot` |
| `chakra-checkbox__root` / `chakra-checkbox` | Checkbox | checked (`data-state=checked`, `data-checked`), disabled, invalid | `CheckboxRoot`, `Checkbox` |
| `chakra-radio-group__item` / `chakra-radio` | Radio | checked, disabled | `RadioGroupRoot`, `RadioGroup`, `Radio` |
| `chakra-switch__root` / `chakra-switch` | Switch | checked, disabled | `SwitchRoot`, `Switch` |
| `chakra-tabs__trigger` / `chakra-tabs__tab` | Tab | selected (`data-selected`, `aria-selected=true`), disabled | `TabsRoot`, `Tabs` |
| `chakra-segment-group__item` | SegmentItem | checked, disabled | `SegmentGroupRoot` |
| `chakra-menu__item` / `chakra-menu__menuitem` | MenuItem | disabled, highlighted (`data-highlighted`) | — |
| `chakra-accordion__item` / `chakra-accordion__item` | AccordionItem | open (`data-state=open`) | `AccordionRoot`, `Accordion` |
| `chakra-progress__root` / `chakra-progress` | Progress | — | `ProgressRoot`, `Progress` |
| `chakra-spinner` | Spinner | — | `Spinner` |
| `chakra-breadcrumb__item` / `chakra-breadcrumb__list-item` | BreadcrumbItem | — | — |
| `chakra-link` | Link | — | `Link` |

- **Tab and Radio:** their recipe props live on the group root (`TabsRoot`, `RadioGroupRoot`). The walk reaches it within 8 fibers on the measured pages. If not, the part keeps only its states.
- **`chakra-link chakra-button`:** an element with both classes is a Button, by table order.

### Colours from variables (`chakra/theme.ts`, `themeFromCss`)

The root's variables are read through the existing route, as for Bootstrap. No new hook is needed.

- **Theme present:** `--chakra-colors-gray-500` (or v2's `--chakra-colors-gray-500`) is a colour. Otherwise `themeFromCss` returns null.
- **Property pattern:** `^--chakra-colors-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)$`.
- **Names: Chakra's dotted token path, written with `/`:**
  - A name whose last segment is a number is `<rest>/<number>`: `blue-500` → `blue/500`, `black-alpha-50` → `black-alpha/50`, `blackAlpha-700` → `blackAlpha/700`.
  - **A palette** is any prefix that has at least one numbered step in the same variable set (`blue-500`, and a site's own `brand-500`). **Author's call:** this covers the custom palettes real sites add (`colorPalette="brand"`), and it only looks at `--chakra-colors-*` names, so it can't fire on a non-Chakra page.
  - A name whose first segment is `fg`, `bg`, `border` or a palette is `<first>/<rest>`: `fg-muted` → `fg/muted`, `bg-subtle` → `bg/subtle`, `blue-focus-ring` → `blue/focus-ring`.
  - Any other name stays whole: `fg`, `bg`, `border`, `white`, `black`, `chakra-body-text`, `accent`.
- **Kinds:** `scale` for numbered steps, `white` and `black`; `semantic` for the rest.
- **Left out:**
  - `color-palette-*`, the virtual current palette.
  - Non-colours and values beyond the caps (300 colours, 60 characters).
- **Order:** semantics first, then scales, each in property order. The 300 cap keeps semantics.
- **Dark:**
  - No `dark` values from the adapter.
  - Tracer's dark pass reads the page's own `.dark` (v3) or `[data-theme=dark]` (v2) context on the root, as it does for Bootstrap's `[data-bs-theme=dark]`.
  - **To check in stage 1:** whether `readThemes` already finds the v3 rule. Its selector is `.dark, .dark .chakra-theme:not(.light)` inside `@layer tokens`. If not, the fix is generic (a selector list and a layer block), with a test.

### Where it runs

- **Unchanged from PRs #96, #98 and #99,** apart from the hook: the report lines read "N components named by Chakra UI's classes." and "N colours named from Chakra UI's theme."
- **The label is `Chakra UI`; the id is `chakra`.**

### Boundaries and limits

- **Boundary test:** extended so `Chakra UI`, `chakra-button` and `--chakra-` don't appear in the non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- **Probe bundle:** 20.8 KB against a 24 KB limit. Chakra's table and the hook should fit. **Author's call:** if it goes over, shrink the tables first, then raise the limit to 28 KB with the reason recorded.

## Stages

1. **Measure:** whether today's capture already reads v3's `@layer tokens` root variables and its `.dark` context, and v2's `[data-theme=dark]`. Fix anything generic that misses, with tests.
2. **The `codeProps` hook and the "library name wins" rule** in the probe, plus the attribute option in `flatComponent`. Every MUI, Bootstrap and Ant test passes unchanged.
3. **Chakra detection, the class table and `codeProps`:** tests per row, for v3 and v2.
4. **`themeFromCss`:** tests from the measured v3 and v2 lists.
5. **Mapper and wrap-up:** mapper tests for a v3 page in Light and Dark and a v2 page, the extended boundary test, and a changeset.
6. **Real-page check:** capture chakra-ui.com's Button page (v3) and v2.chakra-ui.com's (v2), in Light and Dark. Map them without Figma and record what they give.

## Risks to measure in stage 6

- **Equal values:**
  - v3 gives `blue/solid` the same value as `blue/600`, and `fg` the same as `black`.
  - The tie rule from PR #99 picks a role a component's `color` prop names: `color=blue` matches `blue/solid`, `blue/fg`, `blue/muted` and so on.
  - Several roles have 2 words, so the tie can stand. If buttons come out unnamed, a refinement is in scope, provided every MUI, Bootstrap and Ant test still passes.
- **Wrapper names lost:** a site's `PrimaryCTA` becomes `Button` (author's call above). Measure how many readable custom names the v3 docs page loses.
- **Pre-hydration captures:** names and states only.

## Left to the builder

- File layout inside `@repo/ui-libraries/src/chakra/`.
- The exact form of the attribute option.
- How the probe passes the fiber walk to the adapter.
- The test fixtures.
