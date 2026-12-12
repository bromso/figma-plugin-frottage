# Tracer UI libraries: Base UI (and a shared headless table)

- **Date:** 2026-12-10.
- **Status:** proposed, waiting for the owner's approval (builder check done).
- **Builds on:** MUI (#96), Bootstrap (#98), Ant Design (#99) and Chakra UI (#100).
- **Branch:** `feat/ui-libraries-base-ui`, stacked on `feat/ui-libraries-chakra`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries. Base UI is fifth on the list.

Base UI is headless, so it differs from the first four:
- It ships no styles, so it has no colours.
- It adds no class names of its own.
- Its production builds minify component names.

What it does leave is its own state attributes beside the standard ARIA roles. Radix, next on the list, is headless in the same way.

## Decided by the owner (2026-12-10)

- **Approach B:** a shared table of roles and states that headless libraries plug into. Base UI is the first to use it; Radix will add its own dialect later.
- **On a site that also carries `data-slot` markers (shadcn on Base UI or Radix), the marker's name wins over a headless library's name** (approach A, owner, after the builder check). `TabsTrigger` stays `TabsTrigger`, not `Tab`. The headless library names only elements with no `data-slot`. MUI, Bootstrap, Ant Design and Chakra keep today's order (library before marker).
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-10, base-ui.com, production build)

**Code:**
- Component names are minified to one letter (`S`, `Q`, `t`). The code route can't name anything.
- The probe already keeps a minified name only where a library or a `data-slot` renames the element.

**Classes:**
- Only the site's own classes appear (`css-modules_Checkbox___OcFK`, `DemoTab`).
- Base UI has no class vocabulary.

**Colours:**
- The root's 211 custom properties are all the site's own (`--color-neutral-600`, `--space-4`).
- Base UI defines none.

**What a Base UI element carries (role + Base UI's attributes):**

| Component | Element | Measured |
|---|---|---|
| Checkbox | `span` | `role=checkbox`, `aria-checked`, `data-checked` / `data-unchecked` |
| Switch | `span` | `role=switch`, `data-checked` / `data-unchecked` |
| Radio | `span` | `role=radio`, `data-checked` / `data-unchecked`, inside `role=radiogroup` |
| Tab | `button` / `a` | `role=tab`, `data-orientation`, `data-activation-direction`, `data-active` when selected |
| Tabs list | `div` | `role=tablist`, `data-orientation`, `data-activation-direction` |
| Select trigger | `button` | `role=combobox`, `data-placeholder` when empty |
| Slider | `div` | `role=group`, `data-orientation`; its parts carry `data-base-ui-slider-control` and `data-base-ui-slider-indicator` |
| Progress | `div` | `role=progressbar`, `data-progressing` |
| Accordion item | `div` | `data-orientation`, `data-index`, `data-closed` / `data-open` |
| Accordion trigger | `button` | `data-orientation`, `data-index`, `data-panel-open` when open |

- Every Base UI page also carries `data-base-ui-click-trigger` somewhere.
- A plain Button, Input, Toggle or Menu trigger renders a bare `button` or `input` with no Base UI attribute in its resting state. These **cannot be named**, and the design doesn't try.

## Approaches

- **A. A Base UI adapter only.** Rejected: Radix would repeat most of it.
- **B. A shared headless table, plus a per-library dialect (chosen by the owner).**
  - The table says what each widget is (role and name) and which states and props it has.
  - A dialect says how one library writes them (`data-checked` against `data-state="checked"`) and which of its attributes must be present for an element to count as that library's.
- **C. Name every ARIA widget on any site.** Rejected: a site's own hand-built `role=checkbox` would be named as a library component, which no other adapter does.

## Goals, non-goals, anti-goals

**Goals:**
1. On a Base UI page, these become named component sets with their states as props: Checkbox, Switch, Radio, Tab, Select (trigger), Slider, Progress, AccordionItem and AccordionTrigger. More rows are added only after measuring them (stage 1).
2. `@repo/ui-libraries` gains a generic headless module (a table plus a dialect type). Radix later adds a dialect and detection, not a table.

**Non-goals:**
- Colours. Base UI has none.
- Button, Input, Toggle and Menu trigger in their resting state.
- Popups that are closed at capture time: menus, select lists, popovers. They aren't rendered.
- The Radix dialect. It comes in the Radix PR.

**Anti-goals:**
- A site's own `role=checkbox` named Checkbox on a Base UI page without Base UI's attributes on it.
- A Chakra v2 page (which also writes `data-checked`) detected as Base UI.
- Base UI names replacing a site's readable code name. The existing rule stands: a readable code name beats the library's name.
- Base UI names replacing a site's `data-slot` names (shadcn).

## How it works

### The shared module (`packages/ui-libraries/src/headless.ts`)

```ts
export type HeadlessRow = {
  name: string;          // "Checkbox"
  roles: string[];       // ["checkbox"]; empty when the row is found by dialect attributes alone
  states: string[];      // "checked", "disabled", "open", "selected", "invalid", "placeholder", "progressing", …
  orientation?: boolean; // reads data-orientation as `orientation`
};

export type HeadlessDialect = {
  // Per row name: one CSS selector the element must match (or, for a row whose mark sits on a child,
  // that a child must match) for it to be this library's. Data, not code, so a dialect stays a table.
  marks: Record<string, string>;
  // Per state: how this library writes it (Task 2 of Chakra's `attr` form: { attr, equals? }).
  states: Record<string, { attr: string; equals?: string }[]>;
};

export function headlessComponent(el: Element, rows: readonly HeadlessRow[], dialect: HeadlessDialect): LibraryComponent | null;
```

- **Rows run in order.** A row matches when one of its `roles` equals the element's `role` (or the row has no roles) **and** the element matches the dialect's selector for that row (`el.matches`, guarded with try/catch).
- **Author's call (builder check):** marks are one CSS selector per row, not a list of attributes and not a function. A selector covers the rows a list can't (AccordionItem's AND, AccordionTrigger's context through `:is(…) button`, Slider through `:has(…)`) and keeps a dialect plain data for Radix.
- **Props:** the row's states that the dialect writes, each `true` when its attribute (and value) is present, plus `orientation` from `data-orientation` when it is `horizontal` or `vertical`.
- **Disabled:** counted from `disabled`, `aria-disabled="true"` or `data-disabled`, as in `flatComponent`.
- **Shared rows** (the author's names, chosen to match the earlier adapters where they overlap): Checkbox, Switch, Radio, Tab, Select, Slider, Progress, AccordionItem, AccordionTrigger.

### Base UI (`packages/ui-libraries/src/base-ui/`)

**Dialect `marks`:**

| Row | Marks |
|---|---|
| Checkbox / Switch / Radio | `data-checked`, `data-unchecked` |
| Tab | `data-activation-direction` |
| Select | `data-placeholder`, `data-popup-open`, plus `role=combobox` with an `aria-controls`/`aria-haspopup` pair *only if stage 1 shows Base UI always sets them* (author's call: the builder keeps a mark only if measured) |
| Slider | `data-base-ui-slider-control` on a child; the row matches the `role=group` element that holds that child |
| Progress | `data-progressing`, `data-complete`, `data-indeterminate` |
| AccordionItem | `data-index` together with `data-open` or `data-closed`, on an element that has no role |
| AccordionTrigger | `data-panel-open`, or `data-index` on a `button` inside an AccordionItem |

**Dialect states:**

| State | Base UI writes it as |
|---|---|
| `checked` | `data-checked` |
| `selected` (Tab) | `data-active`; also `data-selected`, if stage 1 shows the newer versions use it |
| `open` | `data-open`, `data-panel-open`, `data-popup-open` |
| `placeholder` | `data-placeholder` |
| `progressing` | `data-progressing` |
| `complete` | `data-complete` |
| `invalid` | `data-invalid` |
| `readonly` | `data-readonly` |

**Detection** (`isBaseUi(doc)`):
- True when at least 3 elements carry one of Base UI's **distinctive** attributes: `data-unchecked`, `data-activation-direction`, `data-panel-open`, `data-popup-open`, `data-progressing`, or any `data-base-ui-*`.
- `data-checked` alone doesn't count, because Chakra v2 writes it too. Chakra is also registered earlier.
- The scan is capped at 5000 elements.

**Registration:** `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi]`, with id `base-ui` and label `Base UI`.

**No colour hooks** (`themeFromCss` and the others are absent). `tokens.library` stays empty, and the site's own colours flow as today.

### Where it runs

The existing probe and capture routes, with one generic change:
- New optional adapter field `headless?: true`. For such an adapter, the probe asks the `data-slot` marker first: an element with a marker name keeps that name (and the marker's states), and the library's name and props apply only to elements with no marker. Other adapters are unchanged.
- The probe's library route names a marked element.
- A minified code name on that element is replaced by the library's name, as for MUI.
- Tests: a shadcn-on-Base-UI element (`data-slot="tabs-trigger"` plus `data-activation-direction`) stays `TabsTrigger`; the same element without `data-slot` becomes `Tab`; a Chakra/MUI element with a `data-slot` keeps today's order.

The report line reads "N components named by Base UI's classes." That line is generic and says "classes". **Author's call:** reword it generically to "named by Base UI." for every library, so the report is right for a library without classes. Every adapter's report test changes with it.

### Boundaries and limits

- **Boundary test:** extended so `Base UI`, `data-activation-direction` and `data-base-ui` don't appear in the non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- **Probe bundle:** about 27 KB against a 28 KB limit. The headless table plus Base UI is small, around 1–1.5 KB. **Author's call:** if it goes over, raise the limit to 32 KB with the reason recorded. The tables are already compact.
- **Known limits:**
  - Popups closed at capture aren't captured.
  - A site that builds on Base UI's hooks and drops its `data-*` attributes isn't detected.

## Stages

1. **Measure:** on base-ui.com, capture each row's element and attributes in its demo, including a selected Tab, an open Accordion item and a disabled Checkbox if a demo has one. Also check whether the newest version writes `data-selected` on Tab. Write the findings into the tests' fixtures. A row ships only if measured.
2. **Shared `headless.ts`:** table plus `headlessComponent`, with tests using a test dialect.
3. **Base UI dialect and detection:** tests per row, the Chakra v2 negative, and the anti-goal test (a bare `role=checkbox` without marks isn't named).
4. **Registration, report wording, boundary test, changeset, full local CI.**
5. **Real-page check:** capture base-ui.com's Checkbox, Tabs and Accordion pages. Map them without Figma and record the sets.

## Left to the builder

- File layout inside `base-ui/`.
- How the Slider row reaches its group element.
- The test fixtures.
