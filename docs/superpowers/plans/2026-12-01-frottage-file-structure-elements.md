# File Structure Stage 3 (Element Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With the File structure placement, a device set's import also fills `🎨 Palette` (each colour in every Color Mode), `🔠 Typography`, `📏 Spacing`, `⬜ Border radius` and `📐 Device`. Each page shows the variables and text styles the import made, bound to them.

**Architecture:**
- The mapper plans each page as ordinary ops (`planElementPages`) from the merged `PlanLayers` and text styles.
- The UI adds them as extra set members, each with `elementPage` set. They carry the widest frame's Device/Breakpoint modes, so their bindings resolve.
- `routeFrame` puts a member with `elementPage` on that page, and flows skip those pages.
- A frame op gets a `modes` field, which the applier sets with `setExplicitVariableModeForCollection`. This is how a Palette column shows its Color Mode.

**Tech Stack:** TypeScript, Bun test, the fake Figma API.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-file-structure-design.md`, stage 3.

## Global Constraints

- **Pages and contents:**

| Page | Shows | Per item |
|---|---|---|
| `🎨 Palette` | COLOR variables, grouped by collection in `collections` order, a heading per collection | A row: name label, then one column per mode of the collection whose values it reads. A Color Mode or Theme variable gets a column per Color Mode mode, with the column frame's `modes: [{ collection: "colorMode", mode }]`. A Palette variable gets one column. A swatch is a 48×48 frame whose fill binds `colorKey` = the variable key. Under it is the hex value in that mode, resolved through aliases. |
| `🔠 Typography` | text styles, in plan order | A sample line "The quick brown fox jumps over the lazy dog" whose run has `styleKey` = the style key and the style's font, size and line height. Then a label `<name> · <family> <style> <size>/<lineHeight or auto>`. |
| `📏 Spacing` | FLOAT variables of collection `spacing` | A bar 16 px high whose width binds `sizeKeys.w` = the key (its plain width the value), filled grey, with a label `<name> · <value>`. |
| `⬜ Border radius` | FLOAT variables of collection `radius` | A 64×64 square with all four `radiusKeys` = the key, a grey fill and a 1 px stroke, with a label. |
| `📐 Device` | each Device mode | A frame sized by `sizeKeys` `{ w: "device:device/width", h: "device:device/height" }` (plain size its values), with `modes: [{ collection: "device", mode }]`, a 1 px stroke, no fill, and a label `<mode> · <width>×<height>`. |

- **Layout:** each page's plan is one root frame named `<site name>`, with a vertical auto layout, 32 padding and 24 gap. Rows are horizontal auto layouts with a 16 gap, and labels are Inter Regular 11 px. Only the root frame has `parent: null`.
- **What gets a page:** a page with no items isn't planned, so a site with no radius variables gets no `⬜ Border radius`.
- **Placement:** element members are added only with placement `"file-structure"` and tokens on (`options.tokens`).
- **Routing and modes:**
  - `ImportMeta.elementPage?: string` (one of the five names).
  - `routeFrame` uses it before the label.
  - `setPageFlows` and links skip members that have it.
  - `ensurePage` already adds `---` and `ELEMENTS`.
- **Frame `modes`:** `modes?: { collection: PlanCollectionKind; mode: string }[]`, set after the frame's own Device/Breakpoint modes. A mode the file lacks leaves the frame on its default and counts a token failure.
- **Report:** these members don't show as frames in the report's frame list.

## Review Focus

1. A site with Light and Dark: the Palette's Theme rows have two columns, and each column frame is on its own Color Mode. (Tasks 1, 3)
2. A variable whose value aliases another: its hex is the resolved colour, not "alias". (Task 1)
3. A site with no text styles: no Typography page is created. (Tasks 1, 2)
4. Placement "current-page": no element members, nothing new on the page. (Task 2)
5. A cancel after the element members began: their pages, `---` and `ELEMENTS` are taken back if this import made them. (Task 3)

---

### Task 1: Plan the element pages (mapper)

**Files:**
- Create: `packages/figma-mapper/src/elements.ts`, exported.
- Modify: `plan.ts` (frame op `modes`).
- Test: `packages/figma-mapper/src/__tests__/elements.test.ts`.

**Interfaces:**
- Produces: `export function planElementPages(layers: PlanLayers, textStyles: PlanTextStyle[], site: string): { page: string; ops: PlanOp[]; fonts: FontRef[] }[]`, in the order Palette, Typography, Spacing, Border radius, Device, with empty pages left out.

- [ ] **Step 1: Tests**
  - Layers with colorMode Light/Dark, a Theme `color/background` aliasing colorMode, and a palette `gray/100`. The Palette plan:
    - has one root;
    - has a swatch frame with `fills[0].colorKey === "theme:color/background"` in two column frames whose `modes` are `[{collection:"colorMode",mode:"Light"}]` and `…"Dark"`;
    - labels the background's hex for each mode through aliases.
  - `gray/100` has one column and no `modes`.
  - Typography: a text style with key `style:h1` gives a sample text whose run has `styleKey: "style:h1"`.
  - Spacing: `spacing/4` = 16 gives a bar with `sizeKeys.w === "spacing:spacing/4"` and `w === 16`.
  - Radius: a square with every `radiusKeys` entry the key.
  - Device: `device/width` [1512, 390] with Device modes Laptop/Phone gives two frames with `modes` `[{collection:"device",mode:"Laptop"}]` and `…"Phone"`.
  - No text styles and no radius: no Typography or Border radius page.
  - Every op has an existing parent, and each frame's `childCount` equals its direct children.
- [ ] **Step 2:** Run `bun test src/__tests__/elements.test.ts` in `packages/figma-mapper`; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the mapper tests; expect PASS.
- [ ] **Step 5:** Commit `feat: plan the element pages from the import's variables and styles`.

### Task 2: Element members in the import (UI)

**Files:**
- `packages/ui/src/import/import-flow.ts`. In `devicesSpec`, with `placement === "file-structure"` and `options.tokens`, after the members it appends one member per `planElementPages(layers, textStyles, siteName)` entry:
  - `label` is the page name, `elementPage` is the page name, and `device` is the widest frame's modes;
  - `plan` is `{ ops, fonts, images: [] }` in the shape of the other members' plans.

  `importVersion` passes `elementPage` to `begin`. The report's frame list and a11y leave these members out.
- `packages/common/src/networkSides.ts`: `elementPage?: string` on `importBegin`.
- Test: `import-flow.test.ts`.

- [ ] **Step 1: Tests**
  - A two-device file with "file-structure" ends with `begins` whose `elementPage` values are `["🎨 Palette", "🔠 Typography", "📐 Device"]`, or whichever pages its layers give.
  - With "current-page" there are none (Review Focus 4).
  - The import's done report lists only the device frames.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the UI tests and `bun run types`; expect PASS.
- [ ] **Step 5:** Commit `feat: the import adds the element pages as members`.

### Task 3: Element pages in the plugin

**Files:**
- `apps/design-plugin/src/plugin/applier.ts`:
  - `ImportMeta.elementPage`;
  - `routeFrame` uses it;
  - `setPageFlows` skips pages built only by element members;
  - `buildFrame` sets `op.modes` through `tokens.layerMode`.
- Test: `applier.test.ts`, in the File structure describe.

- [ ] **Step 1: Tests**
  - A member with `elementPage: "🎨 Palette"` builds on `🎨 Palette` (with `---` and `ELEMENTS` made), gets no flow, and its frame's `explicitModes` for Color Mode is the Dark mode's id when its op has `modes: [{ collection: "colorMode", mode: "Dark" }]`.
  - A cancel after it began removes `🎨 Palette`, `ELEMENTS` and `---` (Review Focus 5).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the plugin tests; expect PASS.
- [ ] **Step 5:** Commit `feat: build the element pages, a Palette column per Color Mode`.

### Task 4: Finish

- [ ] Changeset.
- [ ] Docs.
- [ ] Results.
- [ ] Full local CI.
- [ ] Whole-branch review.
- [ ] Push and PR.
