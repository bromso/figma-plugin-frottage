# Tracer UI libraries: Radix Primitives

- **Date:** 2026-12-11.
- **Status:** proposed, waiting for the owner's approval (builder check done).
- **Builds on:** Base UI (#101) and its shared headless table (`packages/ui-libraries/src/headless.ts`).
- **Branch:** `feat/ui-libraries-radix`, stacked on `feat/ui-libraries-base-ui`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries. Radix is sixth on the list.

Radix Primitives is headless like Base UI:
- no styles and no colours;
- no class names;
- minified component names in production.

What Radix leaves is ARIA roles plus its own `data-state`, `data-orientation` and `data-radix-*` attributes. Base UI's PR built a shared table so that Radix only adds a **dialect** (how Radix writes each widget and state) and a **detector**.

shadcn/ui is mostly built on Radix. The rule from Base UI already covers it: on a `headless` library's page a `data-slot` name wins, and the library adds its states as lowest-priority props.

## Decided by the owner (2026-12-11)

- **Approach C:** headless Radix Primitives in this PR. **Radix Themes** (the styled layer: `rt-*` classes, `--accent-*`/`--gray-*` colours, `data-accent-color`) comes in a separate PR after this one.
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-11, radix-ui.com primitives docs, production build)

| Component | Element | Measured |
|---|---|---|
| Checkbox | `button` | `role=checkbox`, `aria-checked`, `data-state=checked\|unchecked` (Radix also writes `indeterminate`) |
| Switch | `button` | `role=switch`, `data-state=checked\|unchecked` |
| Radio | `button` | `role=radio`, `data-state=checked\|unchecked`, `data-radix-collection-item`, inside `role=radiogroup` |
| Tab | `button` | `role=tab`, `data-state=active\|inactive`, `data-orientation`, `data-radix-collection-item` |
| Select trigger | `button` | `role=combobox`, `aria-autocomplete=none`, `data-state=closed\|open`, `data-placeholder` when empty |
| Slider root | `span` | **no role**, `data-orientation`, `aria-disabled`; holds a thumb `span role=slider data-radix-collection-item` |
| Progress | `div` | `role=progressbar`, `data-state=loading\|complete\|indeterminate`, `data-value`, `data-max` |
| Accordion item | `div` | `data-state=open\|closed`, `data-orientation`, no role; holds `h3` header |
| Accordion trigger | `button` | inside `h3[data-orientation]`, `aria-expanded`, `data-state`, `data-orientation`, `data-radix-collection-item` |
| Toggle | `button` | `aria-pressed`, `data-state=on\|off` |
| Toggle group item | `button` | `data-state=on\|off`, `data-radix-collection-item`; `role=radio` with `aria-checked` (single) or `aria-pressed` (multiple) |

- Other `data-radix-*` attributes seen: `data-radix-scroll-area-viewport`. Ids are `radix-…` (React `useId` with Radix's prefix).
- The docs site's own nav links also carry `data-state=active|inactive` (no role). These must not be named.

## Approaches

- **A. Radix Primitives only.** Small, like Base UI; Themes pages get names and states but no Themes variants or colours.
- **B. Primitives plus Themes in one PR.** About Chakra's size.
- **C. Primitives now, Themes next (chosen).** Keeps this PR small; Themes gets its own design.

## Goals, non-goals, anti-goals

**Goals:**
1. On a Radix page these become named component sets with states as props: Checkbox, Switch, Radio (checked), Tab (selected, orientation), Select (open, placeholder), Slider (disabled, orientation), Progress (progressing, complete), AccordionItem and AccordionTrigger (open, orientation), and the new **Toggle** (pressed).
2. Radix adds only a dialect, a detector and one shared row (Toggle). No Radix-specific code in the probe or mapper.

**Non-goals:**
- Radix Themes classes, variants and colours (next PR).
- Popups closed at capture time (menus, select content, popovers, dialogs).
- Widgets with no Radix state attribute at rest (Label, Separator, Avatar, plain buttons).

**Anti-goals:**
- A site's own `data-state` element (like the docs nav links) named as a Radix component.
- A Chakra v3 / Ark UI page (Zag also writes `data-state="checked"`) detected as Radix.
- A Collapsible or NavigationMenu trigger named AccordionTrigger.
- Base UI's behaviour changing because of shared-row edits.
- Radix names replacing shadcn's `data-slot` names, or a readable code name.

## How it works

### Shared table changes (`headless.ts`)

- **New row `Toggle`:** `{ name: "Toggle", roles: [], states: ["pressed", "disabled"] }`, placed **after Radio** so a Radix radio (`data-state=checked`) is a Radio and a single-select toggle-group item (`role=radio`, `data-state=on`) falls through to Toggle. Base UI has no mark for it, so it is skipped there.
- **Slider row roles become `[]`.** Radix's slider root has no role. To keep Base UI unchanged, Base UI's Slider mark gains `[role=group]` (marks are CSS, so the role moves into the selector). Base UI's own tests (`base-ui.test.ts` and the Base UI probe, mapper and e2e tests) must pass unchanged. The shared table test in `headless.test.ts`, which lists the row names, is updated to include Toggle.

### Radix dialect (`packages/ui-libraries/src/radix/dialect.ts`)

**Marks** (author's call; the builder may tighten them against the fixture, but not loosen them):

| Row | Mark |
|---|---|
| Checkbox / Switch | `[data-state=checked],[data-state=unchecked],[data-state=indeterminate]` |
| Radio | `[data-state=checked],[data-state=unchecked]` |
| Tab | `[data-state=active],[data-state=inactive]` (the row already requires `role=tab`, which excludes the nav links) |
| Select | `[aria-autocomplete=none]:is([data-state=open],[data-state=closed])` |
| Slider | `[data-orientation]:not([role]):has([role=slider][data-radix-collection-item])` |
| Progress | `[data-state=loading],[data-state=complete],[data-state=indeterminate]` |
| AccordionItem | `[data-orientation]:is([data-state=open],[data-state=closed]):not([role]):has(> h3[data-orientation] > button[data-radix-collection-item])` |
| AccordionTrigger | `h3[data-orientation] > button[data-radix-collection-item]:is([data-state=open],[data-state=closed])` |
| Toggle | `:is([aria-pressed],[data-radix-collection-item]):is([data-state=on],[data-state=off])` |

The accordion marks rely on Radix's default `h3` header. A site that renders `Accordion.Header asChild` with another tag goes unnamed (a known limit).

**States** (`equals` form):

| State | Radix writes it as |
|---|---|
| `checked` | `data-state=checked` |
| `selected` | `data-state=active` |
| `open` | `data-state=open` |
| `placeholder` | `data-placeholder` |
| `progressing` | `data-state=loading` |
| `complete` | `data-state=complete` |
| `pressed` | `data-state=on` |
| `invalid` | `aria-invalid=true` (author's call: Radix has no data attribute for it) |

`disabled` and `orientation` come from the shared code as today.

### Detection (`radix/detect.ts`)

- True when at least 3 of the first 5000 elements carry any `data-radix-*` attribute, or an `id`, `aria-controls`, `aria-labelledby`, `aria-describedby` or `for` whose value starts with `radix-` (author's call after the builder check: a Select trigger points at its content through `aria-controls="radix-…"`, so counting references catches pages with a Select but no collection items). Zag/Ark ids look like `checkbox::r1:`, not `radix-`, so the Chakra v3 anti-goal still holds.
- **Known limit (stated, with a negative test):** a page whose only Radix widgets are Checkboxes, Switches, standalone Toggles or Progress bars carries no Radix attribute or `radix-` reference at rest, so it isn't detected and those widgets stay unnamed. Counting `data-state` to catch them would break the anti-goals.
- `data-state` never counts: Zag/Ark (Chakra v3), Headless UI-style code and sites' own code write it.
- Same shape as `isBaseUi`; the builder may share a small helper if it stays readable.

### Registration

- `radix = { id: "radix", label: "Radix", detect: isRadix, component: radixComponent, headless: true }`.
- `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi, radix]`. Earlier adapters win, so a Chakra page that also carries a `data-radix-*` attribute stays Chakra.
- Report line: "N components named by Radix." (wording already generic).
- Label "Radix", not "Radix UI" (author's call: the product is "Radix Primitives" and "Radix Themes"; Themes will get its own label).

### Boundaries and limits

- Boundary test: add `Radix` and `data-radix` to the pattern that must not appear in non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- Probe bundle: ~29.9 KB of a 32 KB limit. The Radix dialect is plain data, about 1 KB. If it goes over, stop and report rather than raise the limit again (author's call).
- Known limits: Radix pages with only Checkbox/Switch/Toggle/Progress widgets aren't detected (see Detection); closed popups; `asChild` headers; a site that strips Radix's attributes isn't detected; an indeterminate Progress has no state of its own (same as Base UI).

## Stages

1. **Fixture:** save measured Radix markup for every row (including a disabled control, a vertical Tabs if a demo has one, an open and a closed accordion item, both toggle-group modes) to `__tests__/fixtures/radix.html`, plus the docs-site nav link negative.
2. **Shared table:** Toggle row and the Slider role move, with Base UI's tests unchanged and green.
3. **Radix dialect and detection:** a test per row; negatives for the nav link, a Collapsible trigger, a NavigationMenu trigger, an Ark/Zag `data-state=checked` page (not detected), and a bare `role=checkbox`.
4. **Registration, boundary test, capture-dom e2e fixture, changeset, full local CI.**
5. **Real-page check:** capture radix-ui.com's Checkbox, Tabs, Accordion, Toggle Group and Slider pages; map them without Figma and record the sets.

## Left to the builder

- File layout inside `radix/`.
- Exact fixture markup (from the live site).
- Whether `isRadix` and `isBaseUi` share a helper.
