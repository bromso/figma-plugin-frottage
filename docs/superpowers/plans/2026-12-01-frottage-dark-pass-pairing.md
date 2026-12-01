# Dark Pass Pairing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An import with a dark pair gives each layer whose colours, opacity or visibility differ in Dark a Dark value, so the file's Dark mode looks like the site in dark mode.

**Architecture:**
- The UI passes each capture's pair to `mapCaptureParts` (`PlanOptions.darkPair`).
- In `mapCapture`, after the layered tokens are made and before components are found, `pairTheme` in a new `dark.ts`:
  1. maps the pair to plain ops;
  2. matches them to this capture's ops by element key;
  3. binds each difference to an existing token whose Light and Dark values match, or to a new Theme token aliasing a new Color Mode variable, shared by every layer with the same pair.

  Opacity and visibility bind to number and boolean variables the same way.
- Components are found afterwards, so occurrences that differ alike still join.
- The plugin binds the new `opacityKey`.

**Tech Stack:** TypeScript, Bun test, Playwright (capture-dom e2e), the fake Figma API.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-dark-pass-design.md`, stage 2. Stage 1 results: `docs/superpowers/specs/2026-12-01-frottage-dark-pass-results.md`.

## Global Constraints

- **When pairing runs:** only on the layered path (`PlanOptions.layers`) and only with a pair. The pair's theme is the one Color Mode lacks from the capture: a `pairOf.theme` of "Dark" pairs with the capture as Light. The Light capture is always the base: a pair whose theme is "Light" swaps the roles, and its own capture is the Dark side.
- **Color Mode:** pairing makes sure Color Mode has the modes Light and Dark. A site without theme variables gets the collection (`colorMode`, named "Color Mode", modes Light and Dark) before Theme, with `layers.modes = ["Light", "Dark"]`.
- **Compared, per op matched by key:**
  - a frame's or image's SOLID fills, by index, when both have the same number and types;
  - a frame's stroke colour;
  - a text's run colours, by index, when the text and run count match;
  - opacity;
  - visibility. A layer the pair lacks, or shows as not visible, is hidden in Dark.

  Values within 1.5/255 per channel (alpha included), or 0.01 for opacity, are equal.
- **Binding a colour difference:**
  1. Keep the paint's own token when it resolves to the Dark value in Dark.
  2. Else a Theme token whose Light and Dark values match both, with a fill or text scope fitting the property.
  3. Else a new pair: a Color Mode variable `pair/<n>` with Light and Dark values, each an alias to a Palette variable of that exact value where one exists, else the value. A Theme variable `color/<slug of layer name>/<fill|stroke|text>` aliases it, and `-2`… is added when the name is taken.

  Layers with the same pair (same values, same property kind) share it.
- **Opacity:** a Color Mode number variable and a Theme alias `opacity/<slug>`, on the op's new `opacityKey`.
- **Visibility:**
  - a Color Mode boolean and a Theme alias `show/<slug>`, on `visibleKey`;
  - an op with a `visibleKey` already keeps it, and the report counts it;
  - a layer only in Dark is not added, and is counted.
- **Capture:** an element whose computed `scale` is 0 on any axis is not visible. Tailwind 4's `scale-0` uses `scale`, not `transform`.
- **The cap:** at most 400 new variables per pass. Beyond that, differences keep their Light look, counted.
- **Report lines** (map warnings):
  - `Dark mode: 140 layers follow it, 31 on new variables.`
  - `3 layers only in Dark weren't added.`
  - `12 dark-mode differences couldn't get a variable and keep their Light look.`
  - `10 images are inverted in dark mode, which Figma can't switch by mode; they keep their Light look.` This counts the pair's `filter-on-leaf` warnings with "invert" beyond the base capture's.
- **Out of this stage:**
  - component state patches in Dark;
  - images that differ in Dark.

  Named in the results.

## Review Focus

1. Mainline's privacy text: bound to one shared new Theme token whose Dark value is the inverted grey. (Task 2)
2. A text already on `theme:color/foreground` whose Dark is right keeps its token. (Task 2)
3. Two cards with the same dark background: one variable, and they still join as one component. (Task 2)
4. A page captured in dark (pair theme Light): Light is built from the pair, and Dark values come from the page's own capture. (Task 2)
5. A device set whose frames each have pairs: the merged layers hold the new variables once, by name and value. (Task 3)

---

### Task 1: Scale 0 hides

**Files:** `packages/capture-dom/src/walk.ts` (`visible` also false when the computed `scale` is 0 on an axis); `fixtures/dark.html` (the sun uses `scale: 0` under `.dark`); `e2e/dark.spec.ts` (the sun not visible in the pair).

- [ ] Run, fail, implement, run `test:e2e`; commit `feat: an element scaled to nothing is not visible`.

### Task 2: Pairing in the mapper

**Files:**
- create `packages/figma-mapper/src/dark.ts`;
- modify `options.ts` (`darkPair?: Capture`), `plan.ts` (`opacityKey`), `map.ts` (call after layers, before components; warnings), `index.ts`;
- tests `__tests__/dark.test.ts`.

**Interfaces:**
- `export function pairTheme(ops: PlanOp[], base: Capture, pair: Capture, layers: PlanLayers, available: FontRef[], warn: (line: string) => void): void`

- [ ] **Tests:**
  - the Review Focus cases 1–4;
  - a site without Color Mode gets one;
  - opacity and visibility (`show/…`);
  - an op with a breakpoint `visibleKey` keeps it, counted;
  - a layer only in Dark is counted;
  - the inverted images line;
  - the cap;
  - without a pair, the plan is unchanged.
- [ ] Run, fail, implement, run mapper tests; commit `feat: pair a capture with its dark twin into Color Mode values`.

### Task 3: The import and the plugin

**Files:**
- `packages/ui/src/import/import-flow.ts`: keep pair captures by their twin's identity (URL, version label, device, breakpoint, language code, site index); pass `darkPair` when planning a capture; read their assets never.
- `apps/design-plugin/src/plugin/applier.ts`: bind `opacityKey`, as `bindVisible` does, counted in `visibleFailures`' sibling `opacityFailures`.
- tests in both.

- [ ] **Tests:**
  - a device set with pairs plans each frame with its own pair;
  - the merged layers hold one shared pair variable;
  - an op's `opacityKey` binds in the fake;
  - a file whose pair has no twin imports as today.
- [ ] Run, fail, implement, run the tests; commit `feat: an import pairs each capture with its dark twin`.

### Task 4: Mainline and finish

- [ ] Debug merge of the stage 1 Mainline home and privacy captures with their pairs:
  - count layers that follow Dark, new variables, inverted images;
  - check the privacy text's token and the outline button's Dark fill.

  Record in the results file.
- [ ] Changeset; docs section; full local CI; review; push; PR. The owner checks Dark mode in real Figma.
