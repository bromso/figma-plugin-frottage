# Mantine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name Mantine components with their variants, sizes, colours, radius and states, and read Mantine's palette.

**Architecture:**
- `@repo/ui-libraries` gains `mantine/`, an adapter built on `flat-classes.ts`, Chakra's pattern. It holds:
  - a class table keyed on `mantine-<Name>-root` or a named part, with variant, size and states read from `data-*` attributes through `attrValue`;
  - a `codeProps` that reads `color` and `radius` from the nearest `@mantine/core/<Name>` fiber;
  - a detector;
  - a theme reader for `<html>`.
- One generic probe change: `primitives` entries ending in `*` match a prefix.

**Tech Stack:** Bun 1.4 tests (happy-dom), Playwright e2e in `packages/capture-dom`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-11-tracer-mantine-design.md`

## Global Constraints

- **No library names in shared code.** The boundary pattern in `packages/ui-libraries/src/__tests__/boundary.test.ts` gains `Mantine|mantine-`.
- **Earlier libraries keep today's behaviour.** Their tests are not edited, except the registry order test.
- **Registration:** id `mantine`, label `Mantine`, order `ADAPTERS = [mui, bootstrap, antd, chakra, mantine, baseUi, radixThemes, radix]`. The theme element is `<html>` (no `themeElement`).
- **Detection:** `<html>` has `data-mantine-color-scheme` **and** at least 3 of the first 5000 elements carry a class matching `mantine-[A-Z][A-Za-z]*-root`.
- **Rows:** only rows the measured fixture confirms, named as the spec's table. A row matches only on its own base class. `UnstyledButton`, `InputWrapper` and `Input` are never rows.
- **`color`:**
  - only on rows the spec lists as coloured: Button, ActionIcon, Badge, Checkbox, Radio, Switch, Chip, SegmentedControl, Slider, RangeSlider, Progress, Avatar, NavLink, Pagination control, ThemeIcon, Alert, Notification, Loader, Indicator;
  - read from the own `@mantine/core/<Name>` fiber;
  - `"primary"` when unset;
  - no `color` key on other rows.
- **`radius`:** from the own fiber when it is a keepable string; no default.
- **`primitives`:** `["@mantine/*"]`.
- **Palette:**
  - semantic first: `color/<name>` for the measured semantic names, and `primary/0…9` plus `primary/<variant token>`;
  - then every `--mantine-color-<name>-0…9` scale as `<name>/0…9`, whole palettes only, stopping at the first that doesn't fit `MAX_LIBRARY_COLORS`;
  - it returns null unless `--mantine-color-blue-6` or `--mantine-primary-color-filled` is a colour.
- **Bundle:** the limit stays 49152. Mantine adds at most about 4.5 KB. If over, cut Rating, Kbd, Indicator, CloseButton and Pill first. Never raise the limit.
- **Report line:** "N components named by Mantine."
- **Commits:** conventional, ending with the implementer model's own Co-Authored-By trailer. Never use `--no-verify`. `.claude/launch.json` stays untracked.

## Review Focus

1. **Building blocks:**
   - an element with `mantine-InputWrapper-root mantine-TextInput-root` is `TextInput`;
   - an element with only `mantine-InputWrapper-root` or only `mantine-UnstyledButton-root` is null;
   - `mantine-CodeHighlightTabs-control … mantine-ActionIcon-root` is `ActionIcon`.

   Tested in Task 2.
2. **Parts:** `mantine-Button-label`, `mantine-Checkbox-input` and `mantine-Tabs-list` are null. Tested in Task 2.
3. **Colour:**
   - a Button whose own fiber sets no `color` gets `color: "primary"`;
   - `color: "teal"` on the fiber gives `"teal"`;
   - a TextInput or Card never has a `color` key.

   Tested in Task 2 (`mantineCodeProps`).
4. **A Mantine 6-like page** (root classes, no `data-mantine-color-scheme` on `<html>`) is not detected. Tested in Task 2.
5. **Prefix primitives:** on a Mantine page, an `@mantine/code-highlight/CodeHighlightControl` fiber on an element the table doesn't name produces no component, while a site's own `PricingCard` fiber does. Probe test in Task 3.

---

### Task 1: Prefix entries in `primitives`

**Files:**
- Modify: `packages/component-probe/src/index.ts` (`isPrimitive`)
- Modify: `packages/ui-libraries/src/types.ts` (the comment on `primitives`: say an entry ending in `*` matches a prefix)
- Test: `packages/component-probe/src/__tests__/probe.test.ts`

**Interfaces:**
- Produces: `isPrimitive(lib, name)` is true when `primitives` holds `name`, or holds an entry `p` ending in `*` with `name.startsWith(p.slice(0, -1))` and `name.length > p.length - 1`.

- [ ] **Step 1: Write the failing tests.** Use a test adapter registered the way existing probe tests register one.
  - `a prefix primitive keeps a matching code name a layer`: `primitives: ["@lib/*"]`, an `@lib/core/Group` fiber on a plain div → no component.
  - `a prefix primitive leaves other names`: a `PricingCard` fiber → component `PricingCard`.
  - `an exact primitive still matches exactly`: `primitives: ["Flex"]`, so `FlexItem` is a component and `Flex` is not.
- [ ] **Step 2:** Run `bun test packages/component-probe/src/__tests__/probe.test.ts`. Expected: the first test FAILS.
- [ ] **Step 3:** Implement the change in `isPrimitive`.
- [ ] **Step 4:** Run `bun run --filter @repo/component-probe test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: let a library's primitives name a prefix`.

### Task 2: Mantine fixture, adapter, code props, detection and theme

**Files:**
- Create: `packages/ui-libraries/src/__tests__/fixtures/mantine.html`, from the controller's measured markup file (given in the dispatch). Mark any derived row in the test file's header.
- Create: `packages/ui-libraries/src/mantine/classes.ts`, `props.ts`, `detect.ts`, `theme.ts`, `index.ts`
- Test: `packages/ui-libraries/src/__tests__/mantine.test.ts`

**Interfaces:**
- Consumes: `flatComponent`, `FlatRow`, and the `attrValue` prop kind from `../flat-classes`; `keepValue`, `notAColor`, `MAX_LIBRARY_TEXT`, `MAX_LIBRARY_COLORS` from `@repo/capture-schema/component-rules`.
- Produces:
  - `mantineComponent(el: Element): LibraryComponent | null`;
  - `mantineCodeProps(name: string, fibers: readonly { name: string; props: object }[]): Record<string, string | boolean> | undefined`;
  - `isMantine(doc: Document): boolean`;
  - `mantineThemeFromCss(props: Record<string,string>, isColor: IsColor): LibraryTheme | null`;
  - `MANTINE_PRIMITIVES = ["@mantine/*"] as const`;
  - `mantine: LibraryAdapter`, with `id: "mantine"`, `label: "Mantine"`, `detect`, `component`, `codeProps`, `primitives`, `themeFromCss`.

  All of these are exported from `mantine/index.ts`.
- **Code table:** each row records the fiber names whose props are its own, e.g. Button → `["@mantine/core/Button"]` and Pagination control → `["@mantine/core/PaginationControl"]`, as measured. It also records `colored: boolean`.

- [ ] **Step 1: Write the failing tests:**
  - **One test per fixture row:** the name and the attribute props. For example:
    - a filled `sm` Button → `{ name: "Button", props: { variant: "filled", size: "sm" } }`;
    - a loading Button → `loading: true`;
    - a disabled Button → `disabled: true`;
    - a checked Checkbox → `checked: true`;
    - Switch `data-checked="false"` → no `checked` key;
    - an active Tab → `selected: true`;
    - a vertical Slider → `orientation: "vertical"`.
  - **Review Focus 1–4** as written above.
  - **`mantineCodeProps`:**
    - Button with fibers `[{ name: "@mantine/core/Box", props: {variant:"filled"} }, { name: "@mantine/core/UnstyledButton", props: {} }, { name: "@mantine/core/Button", props: { color: "teal", radius: "xl" } }]` → `{ color: "teal", radius: "xl" }`;
    - the same without `color` → `{ color: "primary", radius: "xl" }`;
    - `TextInput` with `{ color: "red" }` on its fiber → no `color` key;
    - a name not in the table → `undefined`;
    - a non-string `radius` (an object) → no `radius` key.
  - **Detection:**
    - the fixture with `<html data-mantine-color-scheme="light">` → true;
    - 2 root-class elements → false;
    - Review Focus 4.
  - **Theme**, with a props map built in the test:
    - `--mantine-color-blue-0…9`, `--mantine-color-teal-0…9`, `--mantine-color-body`, `--mantine-color-text`, `--mantine-primary-color-0…9`, `--mantine-primary-color-filled`, `--mantine-color-blue-filled`;
    - expect `color/body`, `color/text`, `primary/6`, `primary/filled`, `blue/6` and `teal/0`;
    - `blue/filled` is absent;
    - null without `--mantine-color-blue-6` and `--mantine-primary-color-filled`;
    - with enough palettes to pass 300, every included palette has all 10 steps and the total is at most `MAX_LIBRARY_COLORS`.
- [ ] **Step 2:** Run `bun test packages/ui-libraries/src/__tests__/mantine.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement, following `chakra/` for the table and code props and `radix-themes/theme.ts` for the whole-palette cap.
- [ ] **Step 4:** Run `bun run --filter @repo/ui-libraries test` and `bun run types`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: add a Mantine adapter`.

### Task 3: Register Mantine; probe, capture, mapper and e2e tests

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts`;
  - `src/index.ts` (export `mantine`, `mantineComponent`, `isMantine`, `mantineThemeFromCss`, `mantineCodeProps`);
  - `src/__tests__/registry.test.ts`;
  - `src/__tests__/boundary.test.ts`.
- Test: `packages/component-probe/src/__tests__/probe.test.ts` (Mantine cases next to the Radix Themes ones):
  - Review Focus 5;
  - a `@mantine/core/Button` fiber with `color: "grape"` on `button.mantine-Button-root[data-variant=light]` → `Button` with `variant: "light"`, `color: "grape"`;
  - a site wrapper `BuyButton` above it → still `Button`.
- Test: `packages/capture-dom/src/__tests__/library.test.ts` and `component.test.ts`, mirroring the Chakra cases. The palette is read from `<html>`.
- Test: `packages/figma-mapper/src/__tests__/variants.test.ts`, mirroring the Radix Themes case.
- Create: `packages/capture-dom/fixtures/mantine.html`, with `<html data-mantine-color-scheme="light">`, a `<style>` defining a few `--mantine-color-*` on `:root`, and display CSS for inline parts. Modify `packages/capture-dom/e2e/components.spec.ts`, adding a Mantine case:
  - a Button with variant and size;
  - a checked Checkbox;
  - an unnamed `mantine-Group-root`;
  - the palette has `blue/6`.
- Create: `.changeset/ui-libraries-mantine.md`, with the same packages and bump levels as `.changeset/ui-libraries-radix-themes.md` and the text "Mantine components are named with their variants, sizes, colours, radius and states, and its palette is read."

**Interfaces:**
- Consumes: Task 1's prefix primitives and Task 2's exports.

- [ ] **Step 1: Write the failing tests:**
  - registry order `[…, "chakra", "mantine", "base-ui", "radix-themes", "radix"]`, and the Mantine fixture page detects as `mantine`;
  - the boundary pattern gains `Mantine|mantine-`;
  - the probe, capture, mapper and e2e cases above.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Make the changes.
- [ ] **Step 4: Run the full local CI, uncached:**
  - `bun run lint`;
  - `bun run types`;
  - `bun run test --force` (0 cached);
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run --filter @repo/design-plugin build`;
  - `bun run --filter @repo/chrome-extension build`;
  - `bash scripts/check-bundles.sh`;
  - `bunx turbo run build-storybook`.

  Measure `wc -c apps/chrome-extension/dist/component-probe-entry.js` before (on the Task 2 commit, after a build) and after. If Mantine adds more than about 4.5 KB, apply the cut order in Global Constraints and report it. Do not edit the limit or its comment.
- [ ] **Step 5:** Commit `feat: name Mantine components and read its palette`.

### Task 4 (controller): Real-page check

- Capture several mantine.dev component pages (button, badge, checkbox, tabs, text-input, accordion) and map them without Figma.
- Record the sets, props and palette size under "## Real-page check" at the end of the spec.
- Any `@mantine/…`-independent internal name that slips through gets fixed with a test, the full CI is re-run, and the fix is listed there.
