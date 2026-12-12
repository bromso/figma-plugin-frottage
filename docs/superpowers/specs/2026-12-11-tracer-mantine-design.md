# Tracer UI libraries: Mantine

- **Date:** 2026-12-11.
- **Status:** proposed, waiting for the owner's approval.
- **Builds on:** Chakra UI (#100, the class-table + code-props pattern) and Radix Themes (#103, `attrValue`, `themeFromCss(…, doc)`, whole-palette cap, the 48 KB bundle limit).
- **Branch:** `feat/ui-libraries-mantine` (worktree `~/Sites/figma-plugin-frottage-mantine`), stacked on `feat/ui-libraries-radix-themes`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries; Mantine is next after Radix Themes. On a Mantine page today nothing is named by a library: Mantine's readable code names (`@mantine/core/Button`) would win as raw code names, and no colours are read.

## Decided by the owner (2026-12-11)

- **Approach A** (below): a class table like Chakra's, colour and radius from Mantine's own code props, palette from `<html>`.
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-11, mantine.dev, 28 component pages, production build)

**Classes.** Every component part carries a static class `mantine-<Component>-<part>` (`mantine-Button-root`, `mantine-Tabs-tab`, `mantine-Checkbox-root`) beside hashed ones (`m_77c9d27d`). An element also carries the classes of the components it is built from: a Button is `mantine-Button-root … mantine-UnstyledButton-root`; a TextInput root is `mantine-InputWrapper-root mantine-TextInput-root`; a docs-site control can be `mantine-CodeHighlightTabs-control … mantine-ActionIcon-root`.

**Attributes.** Variant, size and state are `data-*` attributes on the part: `data-variant`, `data-size`, `data-disabled`, `data-checked`, `data-active`, `data-loading`, `data-orientation`, `data-expanded`.

| Component | Root/part class | Measured |
|---|---|---|
| Button | `mantine-Button-root` | variant filled/default/light/outline/gradient/subtle/transparent/white; size xs–xl, `compact-*`; `data-disabled`, `data-loading` |
| ActionIcon | `mantine-ActionIcon-root` | variants as Button; sizes xs–xl, `input-*`; disabled, loading |
| Badge | `mantine-Badge-root` | variant filled/light/outline/dot/gradient…; size xs–xl; `data-circle` |
| Checkbox | `mantine-Checkbox-root` | variant filled/outline/light; size; `data-checked` |
| Radio | `mantine-Radio-root` | variant filled/outline/light; size; `data-checked` |
| Switch | `mantine-Switch-root` | size; `data-checked=true\|false` |
| Chip | `mantine-Chip-root` | variant filled/outline/light; size |
| TextInput / Textarea / Select (and siblings) | `mantine-TextInput-root` etc. (with `mantine-InputWrapper-root`) | variant default/filled/unstyled; size |
| Tab | `mantine-Tabs-tab` | variant default/outline/pills; `data-active`, `data-orientation` |
| SegmentedControl | `mantine-SegmentedControl-root` | size; `data-disabled`, `data-orientation` |
| Slider / RangeSlider | `mantine-Slider-root`, `mantine-RangeSlider-root` | size; `data-orientation`, disabled |
| Progress | `mantine-Progress-root` | size; `data-orientation` |
| Avatar | `mantine-Avatar-root` | variant filled/light/outline…; size |
| NavLink | `mantine-NavLink-root` | variant filled/light/subtle; `data-active`, `data-expanded`, disabled |
| Pagination control | `mantine-Pagination-control` | `data-active`, size |
| ThemeIcon | `mantine-ThemeIcon-root` | variant; size |
| Alert | `mantine-Alert-root` | variant filled/light/outline/default/transparent/white |
| Notification | `mantine-Notification-root` | (no variant) |
| Accordion item / control | `mantine-Accordion-item`, `mantine-Accordion-control` | item `data-active`; root variant default/contained/filled/separated |
| Card | `mantine-Card-root` | `data-orientation` |
| Loader | `mantine-Loader-root` | size |
| Pill / Kbd / Indicator / CloseButton / Rating | `mantine-<Name>-root` | size / variant where present |

The builder confirms every row's exact classes and attribute values against the live site in stage 1, and drops any row that doesn't measure as described.

**Code.** Mantine sets string `displayName`s that survive minification: `@mantine/core/Button < … @mantine/core/UnstyledButton < @mantine/core/Box`. The component's own fiber (`@mantine/core/Button`) holds `color`, `radius`, `variant`, `size`; parts below it (`Box`, `UnstyledButton`) hold only variant and size. Extension packages name themselves the same way (`@mantine/code-highlight/CodeHighlightControl`).

**Colours.** About 400 `--mantine-color-*` custom properties on `<html>`:
- scales `--mantine-color-<name>-0…9` for blue, cyan, dark, grape, gray, green, indigo, lime, orange, pink, red, teal, violet, yellow, plus any custom colours the site defines;
- per palette, variant tokens `-filled`, `-filled-hover`, `-light`, `-light-hover`, `-light-color`, `-outline`, `-outline-hover`;
- semantic: `body`, `text`, `dimmed`, `error`, `placeholder`, `anchor`, `bright`, `default`, `default-hover`, `default-color`, `default-border`, `white`, `black`, and `--mantine-primary-color-0…9`, `-filled`, `-filled-hover`, `-light`, `-light-hover`, `-light-color`, `-contrast`.

The mode is `data-mantine-color-scheme="light|dark"` on `<html>`.

## Approaches

- **A. Class table + code props (chosen by the owner).** A `flat-classes` table keyed on `mantine-<Name>-root` (or the named part), variant/size/states from the `data-*` attributes (`attrValue` from #103), plus a `codeProps` that reads `color` and `radius` from the Mantine component's own fiber (Chakra's pattern). Palette from `<html>`.
- **B. Classes only, colour parsed from the inline style** (`--button-bg: var(--mantine-color-blue-filled)`). Rejected: every component writes its style variables differently.
- **C. Code names alone.** Would also cover sites that turn off Mantine's static classes, but needs a mapping per component's props. Deferred as a follow-up.

## Goals, non-goals, anti-goals

**Goals:**
1. On a Mantine page the measured components become component sets named Mantine's way, with `variant`, `size`, `color`, `radius` and their states as props.
2. Mantine's palette becomes a library palette.
3. Mantine's readable code names never become components on their own (`@mantine/core/Box`, `@mantine/core/Group`, `@mantine/code-highlight/…`).
4. Mantine adds an adapter plus at most one small generic change (prefix entries in `primitives`, below).

**Non-goals:**
- Layout and typography: Box, Text, Title, Group, Stack, Flex, Grid, SimpleGrid, Container, Center, Space, Divider, Paper, Anchor, Code, Blockquote, Highlight, Mark.
- Closed popups (Select dropdowns, menus, modals, tooltips, popovers).
- Sites that disable static classes (`withStaticClasses: false`) or rename the prefix (`classNamesPrefix`): not detected (approach C, later).
- Both colour schemes: the current one only, as for every library.
- `invalid` on inputs: the error state sits on the inner `<input>` (`data-error`), not the root.

**Anti-goals:**
- A part class (`mantine-Button-label`, `mantine-Checkbox-input`) named as its component.
- An element named after a building block that isn't a row (`UnstyledButton`, `InputWrapper`, `Input`). An element that carries a row's root class *is* an instance of that component, even when another component wraps it with its own classes: the docs site's `mantine-CodeHighlightTabs-control … mantine-ActionIcon-root` is an ActionIcon, and a FileButton's button is a Button (author's call, after the builder check). Class order can't decide this, because Mantine writes the wrapper first on some elements (`mantine-CodeHighlightTabs-control … mantine-ActionIcon-root`) and the building block first on others (`mantine-InputWrapper-root mantine-TextInput-root`).
- Every `Text`, `Group` or `Box` becoming a component set.
- Earlier libraries' behaviour changing.

## How it works

### Adapter (`packages/ui-libraries/src/mantine/`)

- `mantine = { id: "mantine", label: "Mantine", detect, component, codeProps, primitives, themeFromCss }`; theme element is `<html>` (no `themeElement`).
- Registered after Chakra: `ADAPTERS = [mui, bootstrap, antd, chakra, mantine, baseUi, radixThemes, radix]`.
- **Table (`mantine/classes.ts`).** One `FlatRow` per measured row, matched by its own class (the row's `base` is `mantine-<Name>-root` or the named part). Rows are tried in table order, and a row matches only on its own base class, so an element that also carries `mantine-UnstyledButton-root` or `mantine-InputWrapper-root` is named by its own row (author's call: `UnstyledButton`, `InputWrapper`, `Input` are not rows).
- **Props from attributes:** `variant` ← `data-variant`, `size` ← `data-size` (both `attrValue`), and states: `disabled` (the helper's usual), `loading` ← `data-loading`, `checked` ← `data-checked="true"` (Switch writes `false` too; for Checkbox/Radio presence) , `selected` ← `data-active` (Tab, Pagination control, NavLink, Accordion item, SegmentedControl control if measured), `expanded` ← `data-expanded` (NavLink), `orientation` ← `data-orientation` value, `circle` ← `data-circle` (Badge). The builder pins each row's states to what stage 1 measures.
- **Code props (`mantine/props.ts`, author's call).** `mantineCodeProps(name, fibers)` finds the nearest fiber named `@mantine/core/<Code>` from the row's `code` list (e.g. Button → `@mantine/core/Button`) and reads `color` and `radius` from it when they are strings Tracer can keep (`keepValue`). Only rows whose component takes a `color` prop read and default it (a `colored: true` flag per row in the code table, Chakra's per-row pattern): Button, ActionIcon, Badge, Checkbox, Radio, Switch, Chip, SegmentedControl, Slider, RangeSlider, Progress, Avatar, NavLink, Pagination control, ThemeIcon, Alert, Notification, Loader, Indicator (each confirmed in stage 1 against Mantine's docs). On those rows `color` defaults to `"primary"` when the own fiber sets none (Mantine then uses the theme's primary colour). Other rows (TextInput, Card, Tab, Kbd, Pill, Accordion…) get no `color` key. `radius` has no default (author's call, after the builder check). Attribute props beat code props (the probe's existing order).
- **Primitives (author's call, with one generic change).** `primitives` gains **prefix entries**: an entry ending in `*` matches every code name that starts with the text before it (the convention `flat-classes` already uses for classes). Mantine's list is `["@mantine/*"]`: on a Mantine page no `@mantine/…` code name becomes a component unless the table names the element. The change is in `isPrimitive` (`packages/component-probe/src/index.ts`), generic, with its own test; existing exact entries behave as before.

### Detection (`mantine/detect.ts`)

True when `<html>` carries `data-mantine-color-scheme` (written by `MantineProvider` in v7 and later) **and** at least 3 of the first 5000 elements carry a class matching `mantine-[A-Z][A-Za-z]*-root`. **Mantine 6 is out of scope** (author's call, after the builder check): it also writes `mantine-Button-root`-style classes but different attributes, and it doesn't write `data-mantine-color-scheme`, so the attribute keeps v6 pages undetected. A negative test pins this.

### Colours (`mantine/theme.ts`)

`themeFromCss(props, isColor)`, from `<html>`'s custom properties; null unless `--mantine-color-blue-6` or `--mantine-primary-color-filled` is a colour.
- **Semantic:** the measured semantic names as `color/<name>` (`color/body`, `color/text`, `color/dimmed`, `color/error`, …) and the primary colour's steps and variant tokens as `primary/0…9`, `primary/filled`, `primary/light`, ….
- **Scales:** every `--mantine-color-<name>-0…9` palette as `<name>/0…9`, standard and custom alike. Variant tokens of non-primary palettes are left out (they derive from the scale).
- Same checks and whole-palette cap as Radix Themes (`notAColor`, `isColor`, `MAX_LIBRARY_TEXT`; semantic first, then whole palettes while they fit `MAX_LIBRARY_COLORS`, stopping at the first that doesn't).

### Boundary, bundle, report

- Boundary test pattern gains `Mantine|mantine-` .
- Bundle stays under 49152 (owner's limit from #103); no change to the limit. **Budget (author's call, after the builder check): Mantine adds at most about 4.5 KB**, so HeroUI and DaisyUI keep room. If it goes over, cut the low-value rows first (Rating, Kbd, Indicator, CloseButton, Pill), then make the table more compact; never raise the limit. The PR states the new size.
- Report line: "N components named by Mantine."

## Known limits

- Sites without static classes or with a renamed prefix aren't detected.
- One colour scheme.
- Mantine 6 isn't detected.
- `invalid` isn't read.
- Responsive props (`size={{ base: 'sm', md: 'lg' }}`): Mantine writes no `data-size` for them; size is left out.
- A site's own component whose root element is a Mantine component (for example a `PricingCard` that renders a Mantine Paper, Group or Stack) isn't named by its site name: the nearest readable code name is a Mantine internal (`@mantine/core/Box`), which is a primitive, and the probe stops there. Chakra and Radix Themes pages have the same limit for their primitives. Follow-up for the owner: let the probe walk past a library's primitives to the site's own name (a generic change that would also affect Chakra and Radix Themes pages). (fixed by walking past primitives, 2026-12-12)
- An uncontrolled checked Checkbox, Radio or Switch whose root has no `data-checked` isn't read as checked; the instance stays a plain layer.
- A numeric `radius` (`radius={8}`) and a colour set through the theme's `defaultProps` aren't read; the latter shows as `primary`.

## Stages

1. **Measure and fixture:** confirm the table against mantine.dev, then save real markup for every row (a disabled, a loading, a checked and an active case; an element with both its own and a building-block root class) to `packages/ui-libraries/src/__tests__/fixtures/mantine.html`.
2. **Generic prefix entries in `primitives`** with a probe test.
3. **Adapter:** table, code props, detection, theme, each with tests; negatives for part classes, `UnstyledButton`/`InputWrapper`-only elements, `Text`/`Group`, and a non-Mantine page.
4. **Registration, probe/capture/mapper/e2e tests, boundary test, changeset, full local CI uncached.**
5. **Real-page check (controller, before the PR):** capture several mantine.dev pages, map without Figma, record sets and palette here, and add any internal name that slips through.

## Left to the builder

- File layout inside `mantine/`.
- Exact fixture markup.
- Which input siblings (PasswordInput, NumberInput, MultiSelect, Autocomplete, NativeSelect) get rows, by what stage 1 finds on the page.

## Real-page check (2026-12-11, branch build, mantine.dev, mapped without Figma)

| Page | Components named by Mantine | Sets (props) | Palette (captured → variables) |
|---|---|---|---|
| core/button | 6 | Button ×14 (Color, Radius, Variant, Size, Loading), Tab, ActionIcon, SegmentedControlItem | 239 → 167 |
| core/badge | 5 | Badge ×12 (Color, Radius, Variant, Size, Circle), Tab, ActionIcon | 165 |
| core/checkbox | 8 | Checkbox ×11 (Color, Variant, Checked, Size), Button, Tab, ActionIcon, SegmentedControlItem | 168 |
| core/tabs | 6 | Tab ×10 (Variant, Selected, Orientation), ActionIcon, SegmentedControlItem | 167 |
| core/text-input | 6 | TextInput (Radius), Tab, ActionIcon, SegmentedControlItem | 165 |
| core/accordion | 9 | ActionIcon (Color, Variant, Size), Tab, SegmentedControlItem; AccordionItem, AccordionControl, Avatar, Kbd as single components | 165 |
| core/pagination | 7 | PaginationControl ×6 (Color, Selected), Button, Switch, Tab, ActionIcon | 164 |

- No `@mantine/…` code name and no layout part (Box, Group, Stack, Text, Paper, UnstyledButton, InputWrapper) became a component.
- The palette holds the semantic colours, `primary/*`, every standard scale and the docs site's own custom scales (ocean-blue, oklch-blue, bright-pink, virtual, adaptive) — 239 colours on the button page, under the 300 cap.
- `Color=default` on some Button and Badge variants means the colour was a value Tracer doesn't keep (a `var(…)` or gradient); `Variant=danger|primary` are the docs site's custom variants, written as measured.
- One component is named `component`: the docs site's own demo wrapper (a site code name, not Mantine), the existing behaviour for any site name.
- Probe bundle: 37393 → 41391 bytes (+3998), limit 49152 unchanged.
