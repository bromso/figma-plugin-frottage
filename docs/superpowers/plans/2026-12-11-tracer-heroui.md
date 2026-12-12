# HeroUI v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name HeroUI v2 (and NextUI v2) components from their `HeroUI.<Name>` code names, with variants, sizes, colours, radius and states, and read HeroUI's HSL palette.

**Architecture:**
- The probe gains a generic adapter hook, `codeComponent`. A library that names its components only in code uses it to name an element from its own fibers. The hook runs only for an element that hosts its nearest named component.
- `@repo/ui-libraries` gains `heroui/`, which holds:
  - a row table (code name, allowed host tags, groups, states, defaults);
  - `codeComponent`, which names the element and reads states from `data-*`;
  - `codeProps`, which reads variant, size, color and radius from the own fiber or its group, with defaults;
  - a detector;
  - an HSL theme reader.

**Tech Stack:** Bun 1.4 tests (happy-dom), Playwright e2e in `packages/capture-dom`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-11-tracer-heroui-design.md`

## Global Constraints

- **No library names in shared code.** The boundary pattern in `packages/ui-libraries/src/__tests__/boundary.test.ts` gains `HeroUI|heroui|NextUI|nextui`.
- **Earlier libraries keep today's behaviour.** Their tests are not edited, except the registry order test.
- **Registration:** id `heroui`, label `HeroUI`, order `ADAPTERS = [mui, bootstrap, antd, chakra, mantine, heroui, baseUi, radixThemes, radix]`. The theme element is `<html>`. `component: () => null`.
- **Hook:** `codeComponent?(fibers: readonly { name: string; props: object }[], el: Element): LibraryComponent | null`. `fibers` are the same list `codeProps` gets. It is called only where `component(el)` gave no name and the element is the root host of its nearest named component.
- **Code names:** `HeroUI.<Code>` or `NextUI.<Code>` for a row. It must be the nearest HeroUI/NextUI fiber, and the element's tag must be one the row allows.
- **Rows:** Button, Chip, Avatar, Badge, Checkbox, Radio, Switch, Input, Textarea, NumberInput, InputOtp, Tab, PaginationItem, Slider, Progress, Spinner, Alert, AccordionItem, Card, Snippet, Kbd, ListboxItem. A row the fixture doesn't confirm is dropped and reported.
- **States:**
  - `disabled` ← `data-disabled="true"`;
  - `loading` ← `data-loading="true"`;
  - `checked` ← `data-selected="true"` (Checkbox, Radio, Switch);
  - `indeterminate` ← `data-indeterminate="true"`;
  - `selected` ← `data-selected="true"` (Tab, ListboxItem) or `data-active="true"` (PaginationItem);
  - `open` ← `data-open="true"` (AccordionItem);
  - `invalid` ← `data-invalid="true"`;
  - `orientation` ← `data-orientation` (Slider);
  - `disabled` ← own fiber `isDisabled` where the row has no attribute (Chip, Avatar, Card).
- **`codeProps`:**
  - `variant`, `size`, `color` and `radius` come from the own fiber, else the nearest group fiber: PaginationItem → Pagination, Radio → RadioGroup, Checkbox → CheckboxGroup, AccordionItem → Accordion. The probe's fiber bound is unchanged. Tab has no group.
  - Values are kept only when `keepValue` keeps them.
  - Look booleans: `iconOnly` ← `isIconOnly` (Button), `bordered` ← `isBordered` (Avatar), `striped` ← `isStriped` (Progress).
  - Per-row defaults come from HeroUI v2's docs when no fiber sets the key. Button, Chip and Input family: variant `solid`/`solid`/`flat`, color `default`, size `md`. No radius default where it depends on size.
- **`primitives`:** `["HeroUI.*", "NextUI.*"]`.
- **Detection:** `<html>`'s `--heroui-primary` or `--nextui-primary` holds three HSL components, **and** at least 3 of the first 5000 elements carry the class `tap-highlight-transparent`.
- **Palette:**
  - Use one prefix per page: `heroui` if `--heroui-primary` is set, else `nextui`.
  - Convert each value from HSL components to `hsl(h s l)`, and keep it only if `isColor` accepts it. Skip non-colours.
  - Semantic first: `color/<name>` for background, foreground, content1–4, divider, focus, overlay, and default/primary/secondary/success/warning/danger with each one's `-foreground`.
  - Then scales `<name>/50…900` for default, primary, secondary, success, warning, danger and foreground, whole scales only, stopping at the first that doesn't fit `MAX_LIBRARY_COLORS`.
- **Bundle:**
  - The limit stays 49152, with 41391 used before this branch.
  - HeroUI plus the hook adds at most about 4 KB.
  - If it goes over, cut Snippet, Kbd, ListboxItem, Badge and Spinner first. Never raise the limit.
- **Report line:** "N components named by HeroUI."
- **Commits:** conventional, ending with the implementer model's own Co-Authored-By trailer. Never `--no-verify`. `.claude/launch.json` stays untracked. Never push.

## Review Focus

1. **Inner wrappers:** the inner `div`s of a Card or an Input (not the root host of `HeroUI.Card`/`HeroUI.Input`) are never named. Probe test, Task 1 (hook) and Task 3 (HeroUI).
2. **Site wrapper:** a site `BuyButton` fiber above `HeroUI.Button` on the same `button` still gives `Button`, attributed to HeroUI. Task 3 probe test.
3. **Wrong tag:** a `HeroUI.Tooltip` fiber, or a `HeroUI.Button` fiber hosting a `div` when the row allows only `button`/`a`, gives no HeroUI name. Task 2.
4. **Theme-only page:** `--heroui-primary` set, but fewer than 3 `tap-highlight-transparent` elements and Radix markers present, is not detected as HeroUI (it stays Radix). Task 2 detect test, Task 3 registry test.
5. **Non-colour variables:** `--heroui-radius-medium: 12px`, `--heroui-disabled-opacity: .5` and `--heroui-font-size-small` never enter the palette. Task 2.

---

### Task 1: The generic `codeComponent` hook

**Files:**
- Modify: `packages/ui-libraries/src/types.ts` (the `codeComponent` field, with a comment).
- Modify: `packages/component-probe/src/index.ts` (call site in `probeComponents`).
- Test: `packages/component-probe/src/__tests__/probe.test.ts`.

**Interfaces:**
- Produces: the hook described in Global Constraints. A hit is used exactly like a DOM-based library find:
  - `fromLibraryCode` with the adapter's `codeProps`;
  - library attribution;
  - `libraryRoots` for the theme;
  - `codeNames`.

- [ ] **Step 1: Write the failing tests.** Use a test adapter whose `detect` is true and whose `component` returns null. Its `codeComponent` returns `{ name: "Widget", props: {} }` when the nearest fiber is `Lib.Widget`, and its `codeProps` returns `{ size: "lg" }`. Tests:
  - `a library that names in code names the root host`: a `button` whose nearest fiber is `Lib.Widget` gives a component named `Widget`, with `library.name` `Widget` and `size: "lg"`.
  - `an inner element of that component is not named`: a `span` inside that button whose nearest named fiber is still `Lib.Widget` but which isn't its root host gives no component.
  - `a site wrapper above keeps the library name`: a `BuyWidget` fiber above `Lib.Widget` on the same host still gives `Widget`.
  - `an adapter without the hook is unchanged`: an existing adapter's case, re-run through a page where the hook exists on another adapter.
- [ ] **Step 2:** Run `bun test packages/component-probe/src/__tests__/probe.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the hook. Use the information `findReact` already has to tell the root host apart; no library names in probe code.
- [ ] **Step 4:** Run `bun run --filter @repo/component-probe test` and `bun run types`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: let a library name components from its code`.

### Task 2: HeroUI fixture, adapter, code props, detection and theme

**Files:**
- Create: `packages/ui-libraries/src/__tests__/fixtures/heroui.html`, from the controller's measured markup file given in the dispatch. Mark derived cases in the test header.
- Create: `packages/ui-libraries/src/heroui/rows.ts`, `component.ts` (codeComponent), `props.ts`, `detect.ts`, `theme.ts`, `index.ts`.
- Test: `packages/ui-libraries/src/__tests__/heroui.test.ts`.

**Interfaces:**
- Consumes: Task 1's `codeComponent` type; `keepValue`, `MAX_LIBRARY_TEXT` and `MAX_LIBRARY_COLORS` from `@repo/capture-schema/component-rules`.
- Produces, exported from `heroui/index.ts`:
  - `herouiCodeComponent(fibers, el): LibraryComponent | null`;
  - `herouiCodeProps(name, fibers): Record<string, string | boolean> | undefined`;
  - `isHeroUI(doc): boolean`;
  - `herouiThemeFromCss(props, isColor): LibraryTheme | null`;
  - `HEROUI_PRIMITIVES = ["HeroUI.*", "NextUI.*"] as const`;
  - `heroui: LibraryAdapter`.

- [ ] **Step 1: Write the failing tests.**
  - **One test per row:** build the element from the fixture plus its measured fiber chain, then check the name and states. Examples:
    - `HeroUI.Button` with `{variant:"bordered",size:"sm",color:"primary"}` on `button[data-loading=true]` gives `Button` with `loading: true`;
    - a selected Checkbox gives `checked: true`;
    - a PaginationItem with `data-active=true` gives `selected: true`;
    - an open AccordionItem gives `open: true`;
    - a Chip whose fiber has `isDisabled: true` gives `disabled: true`;
    - a Slider with `data-orientation=vertical` gives `orientation: "vertical"`.
  - **`NextUI.Button`** names a Button the same way.
  - **`herouiCodeProps`:**
    - Button with `{color:"danger",radius:"full",isIconOnly:true}` gives `{color:"danger", radius:"full", iconOnly:true, variant:"solid", size:"md"}`;
    - Radio with an empty own fiber and `HeroUI.RadioGroup {color:"warning"}` above it gives `color: "warning"`;
    - Tab gives no variant, color or size;
    - a `var(--x)` colour gives no color key;
    - an unknown name gives `undefined`.
  - **Review Focus 3 and 5**, as written above.
  - **Detection:**
    - vars plus 3 `tap-highlight-transparent` elements gives true;
    - vars plus 2 gives false;
    - 3 such elements with no vars gives false;
    - `--nextui-primary` gives true.
  - **Theme:**
    - `--heroui-primary: 212.02 100% 46.67%` gives `color/primary` = `hsl(212.02 100% 46.67%)`;
    - `primary/500` is present;
    - with enough scales to pass 300, every scale is whole and the total is at most `MAX_LIBRARY_COLORS`;
    - a NextUI page reads `--nextui-*`;
    - with neither prefix's primary, the result is null.
- [ ] **Step 2:** Run `bun test packages/ui-libraries/src/__tests__/heroui.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement, following `mantine/` for the table and props, and `radix-themes/theme.ts` for the whole-scale cap.
- [ ] **Step 4:** Run `bun run --filter @repo/ui-libraries test` and `bun run types`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: add a HeroUI adapter`.

### Task 3: Register HeroUI; probe, capture, mapper and e2e tests

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts`;
  - `src/index.ts` (export the Task 2 names);
  - `src/__tests__/registry.test.ts`;
  - `src/__tests__/boundary.test.ts`.
- Test: `packages/component-probe/src/__tests__/probe.test.ts`, with HeroUI cases next to the Mantine ones:
  - Review Focus 1, 2 and 4;
  - a Tooltip/Link/Spacer fiber produces no component;
  - a site `PricingCard` fiber without a HeroUI fiber below it is still `PricingCard`.
- Test: `packages/capture-dom/src/__tests__/library.test.ts` and `component.test.ts`, mirroring the Mantine cases. The palette is read from `<html>`'s HSL vars.
- Test: `packages/figma-mapper/src/__tests__/variants.test.ts`, mirroring the Mantine case and its report line.
- Create: `packages/capture-dom/fixtures/heroui.html`, with `--heroui-*` vars on `:root`, ≥3 `tap-highlight-transparent` elements, and fixture markup. e2e fibers come from the probe-entry setup the Mantine e2e uses. If fibers can't be attached in e2e, assert the palette and detection only, and say so.
- Modify: `packages/capture-dom/e2e/components.spec.ts`, adding a HeroUI case.
- Create: `.changeset/ui-libraries-heroui.md`, with the same packages and bump levels as `.changeset/ui-libraries-mantine.md` and the text "HeroUI v2 components are named with their variants, sizes, colours, radius and states, and its palette is read."

**Interfaces:**
- Consumes: Task 1's hook and Task 2's exports.

- [ ] **Step 1: Write the failing tests:**
  - registry order `[…, "mantine", "heroui", "base-ui", "radix-themes", "radix"]`;
  - the HeroUI fixture page detects as `heroui`;
  - the boundary pattern;
  - the probe, capture, mapper and e2e cases above.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Make the changes.
- [ ] **Step 4: Run the full local CI, uncached:**
  - `bun run lint --force`;
  - `bun run types --force`;
  - `bun run test --force` (0 cached);
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run --filter @repo/design-plugin build`;
  - `bun run --filter @repo/chrome-extension build`;
  - `bash scripts/check-bundles.sh`;
  - `bunx turbo run build-storybook --force`.

  Record `component-probe-entry.js` bytes against 41391. If HeroUI adds more than about 4 KB, apply the cut order. Do not edit the limit or its comment.
- [ ] **Step 5:** Commit `feat: name HeroUI components and read its palette`.

### Task 4 (controller): Real-page check

- Capture several v2.heroui.com pages (button, checkbox, input, tabs, pagination, accordion, chip) and map them without Figma.
- Record the sets, props and palette size under "## Real-page check" in the spec.
- Fix any slip-through with a test, re-run the full CI, and list the fix there.
