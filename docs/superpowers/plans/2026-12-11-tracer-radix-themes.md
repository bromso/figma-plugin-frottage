# Radix Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name Radix Themes components, with their variants, sizes, colours and states, and read the Themes palette on Radix Themes pages.

**Architecture:**
- `@repo/ui-libraries` gains `radix-themes/`, an adapter built on `flat-classes.ts`, the class-table helper Chakra and Ant Design use. It holds a class table, a detector, a theme reader from the `.radix-themes` element, and a fallback to `radixComponent`. It is registered before `radix`.
- It names elements through the probe's existing `fromLibraryCode` route, so Themes' readable internal code names never win.
- Three small generic changes:
  - a `flat-classes` prop kind that reads an attribute's value;
  - an optional `doc` argument to `themeFromCss`;
  - the marker `state` dropped in `fromLibraryCode`.

**Tech Stack:** Bun 1.4 tests (happy-dom), Playwright e2e in `packages/capture-dom`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-11-tracer-radix-themes-design.md`

## Global Constraints

- **No library names in shared code.** The boundary pattern in `packages/ui-libraries/src/__tests__/boundary.test.ts` gains `Radix Themes|radix-themes|rt-[A-Z]`.
- **Earlier libraries keep today's behaviour.** Tests for MUI, Bootstrap, Ant Design, Chakra, Base UI and Radix are not edited, with three exceptions:
  - the registry order test gains `radixThemes`;
  - tests that pin a marker `state` prop on an element a library names (Task 3) are updated, each listed in the report;
  - adapter tests that call `themeFromCss` with two arguments stay as they are, since the third argument is optional.
- **Registration:** id `radix-themes`, label `Radix Themes`, not headless, order `ADAPTERS = [mui, bootstrap, antd, chakra, baseUi, radixThemes, radix]`.
- **Detection:** the document has an element with class `radix-themes` **and** at least 3 of the first 5000 elements carry a class starting `rt-`.
- **Rows, base classes, prop names and values:** exactly the spec's tables ("Measured" and "Table"). Row names: Button, IconButton, Badge, Card, Callout, TextField, TextArea, Select, Checkbox, Radio, Switch, Slider, Progress, Tab, TabNavLink, SegmentedControlItem, CheckboxCard, RadioCard, Avatar, Spinner.
- **`color`:** the element's own `data-accent-color`; `"accent"` when the value is empty; no `color` prop when the attribute is absent. **`radius`:** the `data-radius` value when present.
- **Probe bundle limit:** 49152 bytes, with the spec's comment line (fill in the real KB and bundle size).
- **Report line:** "N components named by Radix Themes."
- **Commits:** conventional, ending with the implementer model's own Co-Authored-By trailer. Never use `--no-verify`. `.claude/launch.json` stays untracked.

## Review Focus

1. **An inherited colour:** `<button class="rt-Button rt-variant-solid rt-r-size-2" data-accent-color="">` gives `color: "accent"`. A Card (no `data-accent-color`) has no `color` key. Tested in Task 2.
2. **A bare Radix Accordion on a Themes page** (Primitives markup, no `rt-` class) is still `AccordionItem` / `AccordionTrigger` through the Themes adapter. Tested in Task 2.
3. **A Primitives-only page** (`__tests__/fixtures/radix.html`) is not Themes, and neither is a page with `rt-` classes but no `.radix-themes` element. Tested in Task 2.
4. **Responsive sizes:** `class="rt-Button rt-r-size-1 md:rt-r-size-3"` gives `size: "1"`; with only `md:rt-r-size-3`, there is no `size` key. Tested in Task 2.
5. **A readable layout name on a Themes page:** a `Flex` fiber on a `div.rt-Flex` is no component, and a `BaseButton` fiber on `button.rt-Button` is named `Button`. Probe test in Task 3.

---

### Task 1: `attrValue` prop kind in the flat class helper

**Files:**
- Modify: `packages/ui-libraries/src/flat-classes.ts` (`FlatProp`, `flatComponent`)
- Test: `packages/ui-libraries/src/__tests__/flat-classes.test.ts` (create it if absent; otherwise add a `describe("attrValue")`)

**Interfaces:**
- Produces: `FlatProp` variant `{ key: string; attrValue: string; empty?: string }`.
  - It sets `key` to the attribute's trimmed value.
  - When the value is empty, it uses `empty` if given; otherwise it sets nothing.
  - It is skipped when the attribute is absent or the value is longer than `MAX_LIBRARY_TEXT` (from `@repo/capture-schema/component-rules`).
  - Like the other kinds, the first entry that sets a key wins.

- [ ] **Step 1: Write the failing tests:**
  - `attrValue reads the value`: `data-accent-color="jade"` → `props.color === "jade"`.
  - `attrValue uses empty for an empty value`: `data-accent-color=""` with `empty: "accent"` → `"accent"`.
  - `attrValue without empty skips an empty value`: no key.
  - `attrValue skips an absent attribute`: no key.
  - `attrValue skips a value over MAX_LIBRARY_TEXT`: 61 characters → no key.
- [ ] **Step 2:** Run `bun test packages/ui-libraries/src/__tests__/flat-classes.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the kind in `flatComponent`.
- [ ] **Step 4:** Run `bun run --filter @repo/ui-libraries test`. Expected: all pass, with the other adapters' tests unchanged.
- [ ] **Step 5:** Commit `feat: read an attribute's value as a library prop`.

### Task 2: Radix Themes fixture, adapter and theme

**Files:**
- Create: `packages/ui-libraries/src/__tests__/fixtures/radix-themes.html`, measured from radix-ui.com/themes/playground. The markup is in the spec's "Measured" table. It must include:
  - one element per row;
  - a disabled control, a loading Button, an `rt-high-contrast` Button;
  - explicit (`jade`) and inherited (`""`) `data-accent-color`;
  - a Badge with `data-radius="full"`;
  - a `div.radix-themes[data-is-root-theme=true][data-accent-color=indigo][data-gray-color=slate]` root;
  - `div.rt-Flex` and `span.rt-Text` negatives;
  - a bare Radix Accordion item copied from `fixtures/radix.html`.
- Create: `packages/ui-libraries/src/radix-themes/classes.ts`, `detect.ts`, `theme.ts`, `index.ts`
- Modify: `packages/ui-libraries/src/types.ts` (`themeFromCss?(props, isColor, doc?: Document)`)
- Test: `packages/ui-libraries/src/__tests__/radix-themes.test.ts`

**Interfaces:**
- Consumes: Task 1's `attrValue`; `radixComponent` from `../radix`; `flatComponent`, `FlatRow` from `../flat-classes`.
- Produces:
  - `radixThemesComponent(el: Element): LibraryComponent | null` (the Themes table first, then `radixComponent(el)`);
  - `isRadixThemes(doc: Document): boolean`;
  - `radixThemesThemeElement(doc: Document): Element | null`;
  - `radixThemesThemeFromCss(props: Record<string,string>, isColor: IsColor, doc?: Document): LibraryTheme | null`;
  - `RADIX_THEMES_PRIMITIVES: readonly string[]`, holding the spec's list: `Box, Flex, Grid, Container, Section, Text, Heading, Link, Code, Kbd, Em, Strong, Quote, Blockquote, Inset, Theme, ThemeImpl`;
  - `radixThemes: LibraryAdapter`, with `id: "radix-themes"`, `label: "Radix Themes"`, `detect`, `component`, `themeElement`, `themeFromCss`, `primitives`, and the `fromLibraryCode` opt-in.
  - **Ruling:** opt in with `codeProps: () => undefined`, plus a comment saying every Themes prop is on the element and the hook exists so that the library names the element over its own readable internal names. Check first that `fromLibraryCode` (in `packages/component-probe/src/index.ts`) handles an `undefined` return. If it doesn't, report DONE_WITH_CONCERNS rather than changing the probe here.
  - Export all of these from `radix-themes/index.ts`.

- [ ] **Step 1: Write the failing tests:**
  - **One test per row,** checking the name and the measured props. For example:
    - the fixture's solid Button → `{ name: "Button", props: { variant: "solid", size: "2", color: "accent" } }`;
    - the loading, high-contrast Button → `loading: true, highContrast: true`;
    - Checkbox checked → `checked: true`;
    - Tab active → `selected: true`;
    - TabNavLink `data-active` → `selected: true`;
    - SegmentedControlItem `data-state=on` → `selected: true`;
    - Select open → `open: true`;
    - Progress `data-state=loading` → `progressing: true`;
    - Badge → `radius: "full"`;
    - jade Button → `color: "jade"`.
  - **Review Focus 1, 2 and 4** as written above.
  - **`rt-Flex` and `rt-Text` give null.**
  - **Detection:**
    - the Themes fixture → true;
    - `fixtures/radix.html` → false;
    - a document with `rt-` classes but no `.radix-themes` → false;
    - a `.radix-themes` element with only 2 `rt-` elements → false.
  - **`themeElement`:** the root one is preferred over an earlier nested `.radix-themes`.
  - **Theme:** a props map with `--accent-1…12`, `--accent-a1…a12`, `--gray-*`, `--jade-1…12`, `--ruby-9`, `--color-background`, plus the fixture document:
    - semantic names `accent/9`, `accent/a9`, `gray/9`, `color/background` are present;
    - scale `jade/9` is present (jade is used in the document);
    - `indigo/*` is present when its properties are in the map (the root's accent);
    - `ruby/9` is absent;
    - it returns null without `--accent-9`;
    - the total is at most `MAX_LIBRARY_COLORS`.
- [ ] **Step 2:** Run `bun test packages/ui-libraries/src/__tests__/radix-themes.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the files. The theme follows `chakra/theme.ts`'s checks (`notAColor`, `isColor`, `MAX_LIBRARY_TEXT`).
- [ ] **Step 4:** Run `bun run --filter @repo/ui-libraries test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: add a Radix Themes adapter`.

### Task 3: Register Themes, drop the marker `state`, probe and capture tests

**Files:**
- Modify:
  - `packages/ui-libraries/src/registry.ts`;
  - `src/index.ts` (export `radixThemes`, `radixThemesComponent`, `isRadixThemes`, `radixThemesThemeFromCss`);
  - `src/__tests__/registry.test.ts`;
  - `src/__tests__/boundary.test.ts`.
- Modify: `packages/component-probe/src/index.ts`. In `fromLibraryCode`, use `siteMarkerProps(el)` in place of `markerProps(el)`, and update the comment above it.
- Modify: `packages/capture-dom/src/library.ts`. Pass `doc` as the third argument at both `themeFromCss` calls.
- Test: `packages/component-probe/src/__tests__/probe.test.ts`
  - Add the Themes cases next to the Radix ones, mirroring how those build fibers.
  - Run the whole file and update every existing test that now fails only because a marker `state` key is gone from a library-named element. List each in the report.
- Test: `packages/capture-dom/src/__tests__/library.test.ts`. Mirror the Chakra theme case: a Themes page's palette is read from the `.radix-themes` element and includes the used scale.
- Test: `packages/capture-dom/src/__tests__/component.test.ts`. Mirror the Radix case.
- Test: `packages/figma-mapper/src/__tests__/variants.test.ts`. Mirror "Base UI's components are counted under Base UI's name" for Radix Themes.
- Create: `packages/capture-dom/fixtures/radix-themes.html`. Modify `packages/capture-dom/e2e/components.spec.ts`, mirroring the Radix case. In Chromium, check:
  - the solid Button is `Button` with variant and size;
  - the Checkbox is `Checkbox` with `checked`;
  - a `rt-Flex` is unnamed;
  - the palette has `accent/9`.
- Modify: `scripts/check-bundles.sh`. Set the limit to 49152 with the spec's comment line, using the measured size.
- Create: `.changeset/ui-libraries-radix-themes.md`, with the same packages and bump levels as `.changeset/ui-libraries-radix.md` and the text "Radix Themes components are named with their variants, sizes, colours and states, and its palette is read."

**Interfaces:**
- Consumes: Task 2's exports.

- [ ] **Step 1: Write the failing tests:**
  - registry: order `[…, "base-ui", "radix-themes", "radix"]`, and a Themes fixture page detects as `radix-themes`;
  - boundary: the pattern gains `Radix Themes|radix-themes|rt-[A-Z]`;
  - probe: Review Focus 5;
  - probe: a site wrapper `PrimaryCTA` above `BaseButton` on `button.rt-Button` → `Button`;
  - probe: a Themes Checkbox with `data-state="checked"` has `checked: true` and no `state` key;
  - the capture-dom, mapper and e2e cases above.
- [ ] **Step 2:** Run the new tests. Expected: FAIL.
- [ ] **Step 3:** Make the changes listed under Files.
- [ ] **Step 4: Run the full local CI, uncached:**
  - `bun run lint`;
  - `bun run types`;
  - `bun run test --force` (confirm "0 cached");
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run --filter @repo/design-plugin build`;
  - `bun run --filter @repo/chrome-extension build`;
  - `bash scripts/check-bundles.sh`;
  - `bunx turbo run build-storybook`.

  Expected: all pass. Put the components bundle size in the report.
- [ ] **Step 5:** Commit `feat: name Radix Themes components and read its palette`.

### Task 4 (controller): Real-page check

- Capture radix-ui.com/themes/playground and one Themes docs page with the scratchpad capture scripts used for #102, and map them without Figma.
- Record the component sets, their props and the palette size under a new "## Real-page check" section at the end of the spec.
- If an internal code name names a component, add it to `RADIX_THEMES_PRIMITIVES` with a test, re-run the full CI, and list it in that section.
