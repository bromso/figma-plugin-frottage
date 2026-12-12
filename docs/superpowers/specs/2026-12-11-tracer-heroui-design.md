# Tracer UI libraries: HeroUI (v2)

- **Date:** 2026-12-11.
- **Status:** proposed, waiting for the owner's approval.
- **Builds on:** Mantine (#104: prefix `primitives`, `codeProps` with group fallback), Chakra (#100: per-row defaults and groups), Radix Themes (#103: whole-palette cap).
- **Branch:** `feat/ui-libraries-heroui` (worktree `~/Sites/figma-plugin-frottage-heroui`), stacked on `feat/ui-libraries-mantine`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries; HeroUI comes after Mantine, then DaisyUI. Today a HeroUI page's components come through only as raw code names (`HeroUI.Button`) with whatever props pass the generic filter, no library attribution, no states, and no palette.

## Decided by the owner (2026-12-11)

- **HeroUI v2 only** (formerly NextUI; what deployed sites run). v3 (`heroui.com`, BEM classes, unprefixed colour variables) is out of scope.
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-11, v2.heroui.com, 30 component pages, production build)

**No component classes.** HeroUI v2 elements carry only Tailwind utility classes and generic `data-slot` values (`base`, `trigger`, `tab`, `item`, `thumb`). Nothing in the DOM names the component.

**Code names survive production.** Every component sets a string `displayName` `HeroUI.<Name>` (older NextUI v2 sites: `NextUI.<Name>`). The fiber that hosts the component's root element holds the component's props:

| Code name | Host | Props measured on the fiber | State attributes on the host |
|---|---|---|---|
| `HeroUI.Button` | `button` | variant solid/bordered/light/flat/faded/shadow/ghost; size sm/md/lg; color default/primary/secondary/success/warning/danger; radius none/sm/md/lg/full; isDisabled; isLoading; isIconOnly; fullWidth | `data-disabled`, `data-loading` |
| `HeroUI.Chip` | `div` | variant (+ dot); size; color; radius; isDisabled | — |
| `HeroUI.Avatar` | `span` | size; color; radius; isBordered; isDisabled | — |
| `HeroUI.Checkbox` | `label` | size; color; radius; isSelected; isIndeterminate; isDisabled | `data-selected`, `data-indeterminate`, `data-disabled` |
| `HeroUI.Radio` | `label` | color (size from `HeroUI.RadioGroup`) | `data-selected`, `data-disabled`, `data-invalid` |
| `HeroUI.Switch` | `label` | size; color; isSelected; isDisabled | `data-selected`, `data-disabled` |
| `HeroUI.Input`, `HeroUI.Textarea`, `HeroUI.NumberInput`, `HeroUI.InputOtp` | `div` (`data-slot=base`) | variant flat/bordered/faded/underlined; size; color; radius; labelPlacement; isInvalid; isDisabled | `data-invalid`, `data-disabled`, `data-filled` |
| `HeroUI.Tab` | `button` | isDisabled only. Tabs' variant/size/color sit on an **unnamed** fiber (no displayName), so they can't be read | `data-selected`, `data-disabled` |
| `HeroUI.PaginationItem` | `li` | isActive (variant/size/color/radius on `HeroUI.Pagination`) | `data-active`, `data-disabled` |
| `HeroUI.Slider` | `div` | size; color; radius; orientation; isDisabled | `data-orientation` |
| `HeroUI.Progress` | `div` | size; color; radius; isIndeterminate; isStriped | `data-indeterminate` |
| `HeroUI.Spinner` | `div` | size; color; variant | — |
| `HeroUI.Alert` | `div` | color; variant solid/bordered/flat/faded; radius | — |
| `HeroUI.AccordionItem` | `div` | variant (from `HeroUI.Accordion`); isCompact | `data-open`, `data-disabled` |
| `HeroUI.Card` | `div`/`button` | radius; isPressable; isBlurred | — |
| `HeroUI.Badge` | `div` | color; size; variant; shape; placement | — |
| `HeroUI.Snippet` | `div` | size; color; variant | — |
| `HeroUI.Kbd` | `kbd` | — | — |
| `HeroUI.ListboxItem` | `li` | color; variant | `data-selected`, `data-disabled` |

Measured but not components (layout, text, parts, wrappers): `Spacer`, `Link`, `Code`, `Divider`, `Image`, `Tooltip`, `Popover`, `PopoverTrigger`, `TabPanel`, `Navbar*`, `Table*`, `Breadcrumbs`, `PaginationCursor`, `SliderThumb`, `CardBody`, `RadioGroup`, `Accordion`, `Pagination`, `User`.

**Colours.** About 120 `--heroui-*` custom properties on `<html>` (`--nextui-*` on NextUI v2), stored as **bare HSL components** (`212.02 100% 46.67%`), not colour strings:
- scales `--heroui-<name>-50…900` for default, primary, secondary, success, warning, danger, foreground;
- semantic: `--heroui-<name>` and `--heroui-<name>-foreground` for those, plus background, foreground, content1–4 (+ foreground), divider, focus, overlay;
- non-colours share the prefix (radius-, font-size-, line-height-, box-shadow-, border-width-, disabled-opacity, hover-opacity, divider-weight).

The mode is a `light`/`dark` class on `<html>`.

## Approaches

- **A. Name components from their code names (chosen, the author's call).** A new generic adapter hook lets a library name an element from its own fibers instead of its classes; HeroUI maps `HeroUI.<Name>`/`NextUI.<Name>` to its rows, reads props from the fiber (Mantine's `codeProps` pattern, with groups) and states from the host's `data-*` attributes. This is the only route: v2 has nothing in the DOM to name from.
- **B. Leave naming to the generic code path and only add a palette.** Rejected: names stay `HeroUI.Button`, HeroUI's internal parts (`TableCell`, `Spacer`, `NavbarItem`) become components, props stay in HeroUI's vocabulary (`isSelected`), and nothing is attributed to HeroUI.
- **C. Guess components from Tailwind classes and `data-slot`.** Rejected: the classes are the site's Tailwind output, and `data-slot` values are generic.

## Goals, non-goals, anti-goals

**Goals:**
1. On a HeroUI v2 (or NextUI v2) page, the rows above become component sets named HeroUI's way, with `variant`, `size`, `color`, `radius` and their states as props.
2. HeroUI's palette becomes a library palette.
3. HeroUI's other code names never become components on their own.
4. HeroUI adds an adapter plus one generic hook (below); earlier libraries are unchanged.

**Non-goals:**
- HeroUI v3, NextUI v1 (Stitches).
- Closed popups (Select listbox, dropdowns, modals, tooltips, popovers). Select gets a row only if stage 1 finds a host fiber for it on the page.
- Table, Navbar, Breadcrumbs, User as components.
- Both colour schemes: the current one only.

**Anti-goals:**
- A `Link`, `Code`, `Spacer`, `Divider` or `Image` becoming a component set.
- A site's own wrapper around a HeroUI Button losing the HeroUI name (`BuyButton` around `HeroUI.Button` is a Button, as for Chakra and Mantine).
- A non-colour `--heroui-*` variable (radius, opacity, font size) in the palette.
- Earlier libraries' behaviour changing.

## How it works

### Generic hook (`packages/ui-libraries/src/types.ts`, `packages/component-probe/src/index.ts`)

- New optional adapter method `codeComponent?(fibers: readonly { name: string; props: object }[], el: Element): LibraryComponent | null` — for a library that names its components only in code. `fibers` are the same named fibers above the element, nearest first, that `codeProps` gets. It returns the component the library's own fiber names, with the states the element's attributes give, or null.
- In the probe, where an element has no DOM-based library name (`component(el)` returns null), and the adapter has `codeComponent`, the probe calls it with the element's fibers — **only for an element that is the root host of its nearest named component** (where `findReact` already tags the element with that fiber), so the inner wrappers of a Card or an Input are never named after it (author's call, after the builder check); a hit is used exactly like a DOM-based library name (library attribution, `fromLibraryCode` with `codeProps`, theme roots). The hook runs only for elements that host a fiber (React pages).
- Earlier adapters have no `codeComponent`, so their behaviour is unchanged. The hook is generic: no library names in the probe; it gets its own probe tests with a test adapter.

### Adapter (`packages/ui-libraries/src/heroui/`)

- `heroui = { id: "heroui", label: "HeroUI", detect, component: () => null, codeComponent, codeProps, primitives, themeFromCss }`; theme element `<html>`.
- Registered after Mantine: `ADAPTERS = [mui, bootstrap, antd, chakra, mantine, heroui, baseUi, radixThemes, radix]`.
- **Rows (`heroui/rows.ts`):** one entry per row in the measured table: the row's name (Button, Chip, Avatar, Checkbox, Radio, Switch, Input, Textarea, NumberInput, InputOtp, Tab, PaginationItem, Slider, Progress, Spinner, Alert, AccordionItem, Card, Badge, Snippet, Kbd, ListboxItem), its code name without prefix, the host tag(s) it may sit on (so a `Tooltip`-style wrapper fiber on a `div` never names an element), the group code names its props may come from (PaginationItem → Pagination, Radio → RadioGroup, Checkbox → CheckboxGroup, AccordionItem → Accordion; looked up within the probe's existing fiber bound, which stays unchanged — a group out of reach falls back to the defaults; Tab has no group, measured 2026-12-11), its states, and its defaults.
- **`codeComponent`:** the nearest fiber whose name is `HeroUI.<Code>` or `NextUI.<Code>` for a row, provided it is the element's own (the nearest HeroUI/NextUI fiber, and the element's tag is one the row allows). A site wrapper above it (`BuyButton`) doesn't stop it.
- **States from attributes:** `disabled` ← `data-disabled="true"`, `loading` ← `data-loading="true"`, `checked` ← `data-selected="true"` (Checkbox, Radio, Switch), `indeterminate` ← `data-indeterminate="true"`, `selected` ← `data-selected="true"` (Tab, ListboxItem) or `data-active="true"` (PaginationItem), `open` ← `data-open="true"` (AccordionItem), `invalid` ← `data-invalid="true"`, `orientation` ← `data-orientation` (Slider). Where a row has no state attribute (Chip, Avatar, Card), `disabled` comes from the own fiber's `isDisabled` (author's call, after the builder check).
- **`codeProps`:** `variant`, `size`, `color`, `radius` from the own fiber, else the nearest group fiber for the row; values kept only when `keepValue` keeps them. Booleans that are part of the look and not a state: `iconOnly` ← `isIconOnly` (Button), `bordered` ← `isBordered` (Avatar), `striped` ← `isStriped` (Progress). Per-row defaults from HeroUI v2's documented defaults when the fibers set nothing (Button: variant `solid`, color `default`, size `md`; Chip: variant `solid`, color `default`, size `md`; Input family: variant `flat`, color `default`, size `md`; …); a default that depends on another prop (radius by size) is left out. Attribute states beat code props (the probe's existing order).
- **Primitives:** `["HeroUI.*", "NextUI.*"]` (prefix entries from #104).

### Detection (`heroui/detect.ts`)

True when `<html>`'s computed style has `--heroui-primary` or `--nextui-primary` holding three HSL components (`<number> <number>% <number>%`) **and** at least 3 of the first 5000 elements carry the class `tap-highlight-transparent`, a utility HeroUI's plugin writes on its components (372 on the tabs page). So a Tailwind site with the HeroUI plugin installed but shadcn/Radix components stays a Radix page (author's call, after the builder check); a negative test pins it.

### Colours (`heroui/theme.ts`)

`themeFromCss(props, isColor)`, from `<html>`'s custom properties, one prefix per page (`heroui` if `--heroui-primary` is set, else `nextui`):
- each value is converted from HSL components to `hsl(<h> <s> <l>)` and kept only when `isColor` accepts it; values that aren't three HSL components (radius, opacity, sizes, shadows) are skipped;
- **semantic** first: `color/<name>` for background, foreground, content1–4, divider, focus, overlay and each of default, primary, secondary, success, warning, danger with its `-foreground`;
- **scales:** `<name>/50…900` for default, primary, secondary, success, warning, danger, foreground — whole scales only, stopping at the first that doesn't fit `MAX_LIBRARY_COLORS` (Radix Themes' rule).

### Boundary, bundle, report

- Boundary test pattern gains `HeroUI|heroui|NextUI|nextui`.
- Bundle limit stays 49152 (41391 used after #104). **Budget: HeroUI, including the generic hook, adds at most about 4 KB**, leaving about 3.7 KB for DaisyUI. Over budget: cut Snippet, Kbd, ListboxItem, Badge, Spinner first; never raise the limit.
- Report line: "N components named by HeroUI."

## Known limits

- HeroUI v3 and NextUI v1 aren't covered.
- Only React pages with readable fibers: a page whose fibers can't be read (no React DevTools hook data) gets the palette but no components.
- A site's own component rooted on a HeroUI component keeps the HeroUI name (the existing rule), and one rooted on a HeroUI primitive stays unnamed (Mantine's known limit). (fixed by walking past primitives, 2026-12-12)
- Tabs' variant, size and colour aren't read (unnamed fiber); a Tab set varies only by selected/disabled.
- HeroUI components with no readable code name (Tabs' root) write generic `data-slot` parts (`base`, `label`, `title`…). On a site that also has its own component with that name, those parts come through as marker components under it — v2.heroui.com's own `Base` component gives 14 stray `Base` markers on the tabs page. This predates HeroUI support (the same markers appeared before this branch); parts under a *named* HeroUI internal are kept as layers.
- One colour scheme.
- Responsive or theme-level default props aren't read.

## Stages

1. **Measure and fixture (controller, with a real browser on v2.heroui.com):** confirm each row's host tag, props and state attributes against v2.heroui.com; save real markup and the measured fiber chains for every row (a disabled, a loading, a selected/checked, an invalid case; a site wrapper above a Button; a Tab with its Tabs group) to `packages/ui-libraries/src/__tests__/fixtures/heroui.html` plus a fiber description the tests build from.
2. **Generic `codeComponent` hook** with probe tests on a test adapter.
3. **Adapter:** rows, `codeComponent`, `codeProps`, detection, theme, each with tests; negatives for Link/Code/Spacer/Tooltip fibers, a wrapper fiber on the wrong tag, a non-HeroUI page, non-colour variables.
4. **Registration, probe/capture/mapper/e2e tests, boundary test, changeset, full local CI uncached.**
5. **Real-page check (controller, before the PR):** capture several v2.heroui.com pages, map without Figma, record sets and palette here.

## Left to the builder

- File layout inside `heroui/`.
- Exact fixture markup and how the tests describe fibers.
- The full per-row defaults table, from HeroUI v2's docs.

## Built (2026-12-11)

- To keep HeroUI within its ~4 KB budget, the Snippet, Kbd and ListboxItem rows were cut (the planned cut order); probe bundle 41580 → 45487 bytes (45615 after the final review's data-slot fix: +4224 over the 41391 baseline), limit 49152 unchanged. Reverting commit f0a21e5 brings them back.
- The adapter reads its palette through `themeElement` (`<html>`), because the capture's root-variable filter keeps only colour and length values and HeroUI's are bare HSL components.

## Real-page check (2026-12-11, branch build, v2.heroui.com, dark scheme as served, mapped without Figma)

| Page | Components named by HeroUI | Sets (props) |
|---|---|---|
| button | 3 | Button ×28 (Variant, Size, Color, IconOnly, Disabled, Radius), Tab (Selected), Chip (Color) |
| checkbox | 4 | Checkbox ×17 (Size, Color, Checked, Disabled, Radius, Indeterminate), Chip, Button, Tab |
| input | 4 | Input ×19 (Variant, Size, Color, Disabled, Radius, Invalid), Button, Chip, Tab |
| tabs | 6 | Tab (Selected), Radio (Checked), Chip, Button, Card, Input |
| pagination | 4 | PaginationItem ×20 (Variant, Size, Color, Selected — from the Pagination group), Button, Chip, Tab |
| accordion | 5 | AccordionItem ×6 (Variant, Open, Disabled), Avatar (Color), Button, Chip, Tab |
| chip | 4 | Chip ×25 (Variant, Size, Color, Radius, Disabled), Avatar (Size), Button, Tab |

- The captured palette holds all 91 colours (21 semantic + 7 whole scales); the mapper keeps 26–34 variables per page.
- No `HeroUI.*` internal (Spacer, Link, Code, Tooltip, TabPanel, Navbar*, Table*) became a component.
- The other names on these pages (`App`, `Base`, `LoadableComponent`, `APITable`, `CodeBlock`, one shadcn marker) are the docs site's own code, not HeroUI's.
