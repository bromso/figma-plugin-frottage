# Tracer UI libraries: Radix Themes

- **Date:** 2026-12-11.
- **Status:** proposed, waiting for the owner's approval.
- **Builds on:** Radix Primitives (#102), Chakra UI (#100) and the shared class helper `packages/ui-libraries/src/flat-classes.ts`.
- **Branch:** `feat/ui-libraries-radix-themes` (worktree `~/Sites/figma-plugin-frottage-radix-themes`), stacked on `feat/ui-libraries-radix`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries. Radix Primitives landed in #102; the owner split off **Radix Themes**, the styled layer, as this follow-up (approach C, 2026-12-11).

Today a Themes page is detected as plain Radix. Its Checkbox, Switch, Tab and Select get names and states, but its Buttons, Badges, Cards and text fields don't, and its colours aren't read.

## Decided by the owner (2026-12-11)

- Radix Themes is its own PR, after Primitives.
- **Probe bundle limit: raise once to 48 KB (49152 bytes)**, sized for Themes plus the three libraries still to come (Mantine, HeroUI, DaisyUI), with the reason recorded beside the limit in `scripts/check-bundles.sh`.
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-11, radix-ui.com/themes/playground, production build)

**Root.** The theme sits on a `div.radix-themes` (14 on the playground; the root one has `data-is-root-theme="true"`), not on `<html>`. Root attributes: `data-accent-color=indigo`, `data-gray-color=slate`, `data-radius=medium`, `data-scaling=100%`, `data-has-background`, `data-panel-background`. Appearance is a class (`dark-theme` / `light-theme`, or `dark` / `light`) on `<html>` or the root.

**Colours.** 1134 custom properties on the root, including:
- `--accent-1…12`, `--accent-a1…a12`, `--accent-contrast`, `--accent-surface`, `--accent-indicator`, `--accent-track`;
- `--gray-1…12`, `--gray-a1…a12` and the same extras;
- about 30 named scales (`--indigo-*`, `--red-*`, `--jade-*`, …), each with solid and `a` steps;
- `--color-background`, `--color-panel-solid`, `--color-surface`, `--focus-*`.

Values can be `color(display-p3 …)`.

**Classes and attributes.** Every component has a `rt-<Name>` class, variants as `rt-variant-<v>`, sizes as `rt-r-size-<n>` (responsive sizes add `sm:rt-r-size-<n>` etc.), `rt-high-contrast`, `rt-loading`, and its colour as `data-accent-color` (empty string when it inherits the theme's accent). Controls are Radix Primitives underneath and keep `data-state`.

| Component | Base class | Variants seen | Sizes | Other |
|---|---|---|---|---|
| Button | `rt-Button` (+ `rt-BaseButton`) | solid, soft, surface, outline, ghost, classic | 1–4 | `rt-high-contrast`, `rt-loading`, `disabled`/`data-disabled` |
| IconButton | `rt-IconButton` (+ `rt-BaseButton`) | same as Button | 1–3 | same |
| Badge | `rt-Badge` | solid, soft, surface, outline | 1–2 | `data-radius` |
| Card | `rt-Card` (+ `rt-BaseCard`) | surface, classic, ghost | 1–4 | no colour |
| Callout | `rt-CalloutRoot` | soft, surface, outline | 2 | |
| TextField | `rt-TextFieldRoot` | surface, classic, soft | 2 | |
| TextArea | `rt-TextAreaRoot` | surface, classic, soft | 2 | |
| Select | `rt-SelectTrigger` | classic, surface, soft, ghost | 2 | `data-state=open\|closed`, `data-placeholder`, `disabled` |
| Checkbox | `rt-CheckboxRoot` | classic, surface, soft | 2 | `data-state=checked\|unchecked` |
| Radio | `rt-RadioRoot` | classic, surface, soft | 2 | `disabled` |
| Switch | `rt-SwitchRoot` | classic, surface, soft | 2 | `data-state=checked\|unchecked` |
| Slider | `rt-SliderRoot` | classic, surface, soft | 2 | `data-orientation`, `data-disabled` |
| Progress | `rt-ProgressRoot` | classic, surface, soft | 2 | `data-state=loading\|complete\|indeterminate` |
| Tab | `rt-TabsTrigger` | none | none | `data-state=active\|inactive` |
| TabNavLink | `rt-TabNavLink` | none | none | `data-active` |
| SegmentedControlItem | `rt-SegmentedControlItem` | none | none | `data-state=on\|off` |
| CheckboxCard | `rt-CheckboxCardsItem` | none | none | `data-state` |
| RadioCard | `rt-RadioCardsItem` | none | none | `data-state=checked\|unchecked` |
| Avatar | `rt-AvatarRoot` | solid, soft | 3–5 | |
| Spinner | `rt-Spinner` | none | 1–3 | |

Layout and text classes (`rt-Flex`, `rt-Box`, `rt-Grid`, `rt-Text`, `rt-Heading`, `rt-Link`, `rt-Code`, `rt-Kbd`, `rt-Blockquote`) are common: 304 Flex, 291 Text and 140 Link on one page.

**Code.** Themes keeps readable component names in production, and so do the Primitives under it. Measured fiber chains, nearest first:
- Button: `BaseButton < Button`.
- Tab: `Primitive.button < … < RovingFocusGroupItem < TabsTrigger < Tabs.Trigger`.
- SegmentedControl item: `Primitive.button < Toggle < … < ToggleGroupItem < SegmentedControl.Item`.
- Checkbox: `Primitive.button < CheckboxTrigger < … < Checkbox`.
- Badge: `Badge`. Card: `Card`. TextField: `TextField.Root`.
- Layout: `Flex`, `Box`.

Under today's rule that a readable code name wins, these would name a Button `BaseButton` and a segmented item `Toggle`.

## Approaches

- **A. A class-table adapter like Chakra's (chosen, author's call).** A `flat-classes` table of `rt-*` base classes with variant, size, colour and state props. It goes through the probe's existing `fromLibraryCode` route, where the library names the element and the code's readable name isn't used. It also gets a `themeFromCss` and `themeElement` for colours. No new probe logic.
- **B. Extend the Radix headless dialect with Themes classes.** Rejected: Themes has a full class vocabulary like Chakra's, and the headless route doesn't read variants or sizes.
- **C. Let readable code names win (`Button`, `Badge`) and add only colours.** Rejected: the measured chains show internal names (`BaseButton`, `Toggle`, `RovingFocusGroupItem`) would win.

## Goals, non-goals, anti-goals

**Goals:**
1. On a Themes page the components in the measured table become component sets named as in the table, with `variant`, `size`, `highContrast`, `color`, `radius` and their states as props.
2. The theme's colours become a library palette: accent and gray (solid and alpha) as semantic colours, and the named scales the page uses as scales.
3. Themes adds an adapter (table, detector, theme reader) plus three small generic changes: one `flat-classes` prop kind, an optional `doc` argument to `themeFromCss`, and dropping the marker `state` on library-named elements (see below). Nothing Themes-specific goes in the probe, capture-dom or mapper.
4. Radix Primitives that Themes doesn't style (Accordion, Collapsible, Toolbar on a Themes page) keep the names #102 gives them.

**Non-goals:**
- Typography and layout (`Text`, `Heading`, `Link`, `Code`, `Kbd`, `Blockquote`, `Flex`, `Box`, `Grid`, `Container`, `Section`). They stay plain layers.
- Tables, DataList, ScrollArea, Separator, Skeleton, Inset.
- Responsive sizes per breakpoint (`md:rt-r-size-3`): only the base size is read.
- Closed popups (menus, select content, dialogs).
- Both appearances: the capture reads the page's current appearance only, as for the other libraries.

**Anti-goals:**
- A page using only Radix Primitives detected as Themes.
- Themes' internal names (`BaseButton`, `Toggle`, `RovingFocusGroupItem`, `Primitive.button`) named as components.
- Every `Flex`, `Text` or `Link` becoming a component set.
- Radix Primitives' (#102) and Base UI's behaviour changing.

## How it works

### Adapter (`packages/ui-libraries/src/radix-themes/`)

- `radixThemes = { id: "radix-themes", label: "Radix Themes", detect, component, themeElement, themeFromCss, primitives, … }`.
- Registered before `radix`: `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi, radixThemes, radix]`.
- **Routing (author's call).** The element goes through `fromLibraryCode`, the route Chakra and MUI use when the adapter has `codeProps`. The library's name wins over the code's readable name, and a site's `PrimaryCTA` around a Themes Button is a Button. Every Themes prop is on the element (classes and `data-*`), so `codeProps` reads nothing from the fibers. The builder may opt in with a `codeProps` that returns `undefined` (with a comment saying why), or with a small generic adapter flag if that reads better.
- **Fallback to the Radix dialect (author's call, after the builder check).** Only one adapter is detected per page, so the Themes adapter's `component` tries the Themes table first. For an element no row matches, it returns `radixComponent(el)`. Without this, a bare Radix Accordion on a Themes page would lose the name #102 gives it. The Primitives fixture's rows are tested through the Themes adapter too. The cost is a few bytes, since `radixComponent` is already in the bundle.
- **`primitives` (author's call).** The code names that are never components on a Themes page:
  - layout and text: `Box`, `Flex`, `Grid`, `Container`, `Section`, `Text`, `Heading`, `Link`, `Code`, `Kbd`, `Em`, `Strong`, `Quote`, `Blockquote`, `Inset`;
  - Themes' root: `Theme`, `ThemeImpl`;
  - any further internal name the real-page check finds naming a component it shouldn't (record each in the spec's ledger).

### Table (`radix-themes/classes.ts`)

One `FlatRow` per row of the measured table, in table order, using its base class. Props, per row as measured:

| Prop | Read from |
|---|---|
| `variant` | `rt-variant-{}`, values as measured for that row |
| `size` | `rt-r-size-{}`, values as measured |
| `highContrast` | `rt-high-contrast` → `true` |
| `loading` | `rt-loading` → `true` (Button, IconButton) |
| `color` | the element's own `data-accent-color` value; `"accent"` when empty (it inherits the theme's accent). Only rows that carry `data-accent-color` |
| `radius` | `data-radius` value, when present |
| `disabled` | the flat helper's usual `disabled` / `data-disabled` / `aria-disabled` |
| `checked` | `data-state=checked` (Checkbox, Switch, Radio, CheckboxCard, RadioCard); Radio also `aria-checked=true` |
| `selected` | `data-state=active` (Tab), `data-active` (TabNavLink), `data-state=on` (SegmentedControlItem) |
| `open` | `data-state=open` (Select) |
| `placeholder` | `data-placeholder` (Select; the existing privacy rule may drop it, as for Base UI and Radix) |
| `progressing` / `complete` | `data-state=loading` / `complete` (Progress) |

- **New generic prop kind (author's call).** `{ key, attrValue: string, empty?: string }` in `flat-classes.ts` sets `key` to the attribute's value, or to `empty` when the value is the empty string. It is skipped when the attribute is absent, and values longer than `MAX_LIBRARY_TEXT` are skipped. `color` and `radius` use it. It has tests of its own, and the other adapters' tests stay unchanged.

### Detection (`radix-themes/detect.ts`)

True when the document has an element with class `radix-themes` **and** at least 3 of the first 5000 elements carry a class starting `rt-`. A Primitives-only page has neither.

### Colours (`radix-themes/theme.ts`)

- `themeElement`: the first `.radix-themes[data-is-root-theme="true"]`, else the first `.radix-themes`.
- `themeFromCss`: null unless `--accent-9` and `--gray-9` are colours.
- **Semantic:** `accent/1…12`, `accent/a1…a12`, `gray/1…12`, `gray/a1…a12`, `accent/contrast`, `accent/surface`, `gray/contrast`, `gray/surface`, `color/background`, `color/panel-solid`, `color/surface`.
- **Scales (author's call):** only the named palettes the page uses, as `<name>/1…12` and `<name>/a1…a12`. These are the root's `data-accent-color` and `data-gray-color` values plus every non-empty `data-accent-color` value on the first 5000 elements. Reading all 30 defined palettes would pass the 300-colour cap (`MAX_LIBRARY_COLORS`).
- **Reaching the page (author's call, after the builder check):** `themeFromCss` gains an optional third argument `doc: Document`. `readLibrary` in `capture-dom/src/library.ts` passes it, and the other adapters ignore it. Themes reads the root's and the elements' `data-accent-color` / `data-gray-color` from it. This is a generic change of one argument; no module-level state is used.
- The usual `notAColor` / `isColor` / `MAX_LIBRARY_TEXT` checks, and `MAX_LIBRARY_COLORS` overall. `color(display-p3 …)` values go through as the other libraries' do. If the project's colour parser can't read them, the builder records it and the colours that fail are skipped, not converted.

### The marker `state` on library-named elements (author's call, after the builder check)

`fromLibraryCode` fills missing keys from `markerProps(el)`, which turns `data-state` into a `state` prop. On a Themes Checkbox that would add `state: "checked"` beside `checked: true`, a second variant axis saying the same thing. #102 already drops it for headless libraries (`siteMarkerProps`). `fromLibraryCode` uses `siteMarkerProps` too, so the marker `state` is dropped wherever a library names the element.

This also changes Chakra's and MUI's output where their elements carry `data-state`. Their tables read the states they know, and any test that pins a `state` prop on a library-named element is updated, with the change listed in the PR. If this is wrong, a `data-state` value that a library's table doesn't read is lost on that library's elements.

### Bundle, boundary, report

- `scripts/check-bundles.sh`: the components limit becomes 49152, with the comment line `# 32768 → 49152, 2026-12-11: Radix Themes' class table and theme (~N KB), sized for Mantine, HeroUI and DaisyUI too; bundle <size>`.
- Boundary test: add `Radix Themes`, `radix-themes` and `rt-[A-Z]` to the pattern that must not appear in non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- Report line: "N components named by Radix Themes." The wording is already generic.

## Known limits

- Responsive sizes: the base size only.
- One appearance (the page's current one).
- Nested `Theme` elements with a different accent: components carry their own `color` prop, but the palette is the root theme's.
- Typography and layout aren't named.
- A Themes site that strips `rt-*` classes isn't detected.
- A Themes page that also uses shadcn (`data-slot`) names those elements through the Radix fallback (Checkbox, Tab), not by their marker; the Themes adapter isn't headless.
- Under the 300-colour cap, a page using more than about ten accent colours keeps only the palettes that fit whole.

## Stages

1. **Fixture:** save measured Themes markup for every table row (with a disabled control, a loading Button, a high-contrast variant, an explicit and an inherited `data-accent-color`, and a `data-radius`), plus the theme root, to `packages/ui-libraries/src/__tests__/fixtures/radix-themes.html`. Add root custom properties for the theme test.
2. **Flat helper:** the `attrValue` prop kind, with tests.
3. **Adapter:** table, detector and theme, each with tests. Negatives:
   - the Radix Primitives fixture is not Themes;
   - `rt-Flex` and `rt-Text` aren't named;
   - an inherited colour reads `"accent"`.
4. **Registration and routing:**
   - probe tests: a Themes Button whose nearest fiber is `BaseButton` is `Button`; a site wrapper around it is still `Button`; `Flex` isn't a component;
   - capture-dom e2e fixture, boundary test, bundle limit, changeset, full local CI uncached.
5. **Real-page check (part of this PR, run by the controller before the PR opens, as for #102):** capture the Themes playground and one docs page, map them without Figma, and record the sets and palette under "Real-page check" at the end of this spec. Any internal code name found naming a component goes into `primitives` and is listed there too.

## Base and merge order

This branch is stacked on `feat/ui-libraries-radix` (#102), which sits on Base UI (#101), Chakra (#100) and the others. The PR's base is `feat/ui-libraries-radix`. The bundle edit applies to the 32768 line already on that branch. The stack merges bottom-up, and base changes are merged in, never rebased.

## Left to the builder

- File layout inside `radix-themes/`.
- Exact fixture markup (from the live site).
- How the `fromLibraryCode` route is opted into (see Routing).

## Real-page check (2026-12-11)

Captured radix-ui.com/themes/playground and the Badge and Button docs pages with the branch's probe and walker. Then mapped them without Figma.

**Component sets on the playground (16):**
- **Button** (29 variants): variant (solid, classic, soft, surface, outline, ghost), size 1–4, color (accent, gray), highContrast.
- **IconButton** (26 variants).
- **Badge** (10 variants): variant, size, color (accent, gray, jade), radius (full).
- **Checkbox, Radio and Switch:** variant, checked, disabled.
- **Tab, TabNavLink and SegmentedControlItem:** selected.
- **Select, TextField, TextArea, Progress, Callout, Slider and Card:** variant (Card also size, Slider also disabled).
- **Avatar, Spinner, CheckboxCard and RadioCard:** captured with their props, as single components.
- **The docs pages:** Badge shows colours orange, blue, green, indigo, cyan, crimson and gray, and radius none, large and full. Button shows colours accent, indigo, cyan, orange, crimson and gray.
- The inline Badge, TabNavLink and Slider reach the capture on the real page. The earlier e2e gap was the fixture, which had no Themes CSS.

**Palette:**
- The playground gives 127 colours: 55 semantic plus the indigo, slate and jade scales.
- The Badge page gives 223 and the Button page 175, with the scales those pages use.
- In the mapped plan, most of these merge with the site's own variables of the same value. 15–16 remain marked "Radix Themes", as the mapper does for the other libraries.

**Internal names added to `RADIX_THEMES_PRIMITIVES`** (found becoming components on the first run):
- Table.Root/Header/Body/Row/Cell/RowHeaderCell/ColumnHeaderCell;
- DataList.Root/Item/Label/Value;
- ScrollArea, ScrollAreaScrollbar, ScrollAreaThumb, VisuallyHidden, Popper;
- Tabs, TabsList, TabsContent, ToggleGroup, CheckboxGroup, RadioGroup;
- NavigationMenu, NavigationMenuList, NavigationMenuItem;
- SwitchThumb, AvatarFallback, SliderTrack, SliderRange, SliderThumb, Callout.Icon, ProgressIndicator;
- Separator, Skeleton, AspectRatio, ThemeRoot.

After the fix, the playground has 16 sets, all of them table rows.

**Known limit confirmed:** a Checkbox inside a CheckboxCard is named by the Radix fallback with no variant (`Variant=default`).
