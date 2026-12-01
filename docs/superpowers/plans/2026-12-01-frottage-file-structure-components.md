# File Structure Stage 2 (Components and Icons) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With the File structure placement, a device set's shared mains are built on `🧩 Components` and its icon mains on `⚛️ Icons`, each in a section named after the site. A one-device capture lands on its device's page.

**Architecture:**
- The mapper gets a pure `iconKeys(ops)`, which the UI runs over the set's ops and passes to the plugin as `ImportMeta.components.icons`.
- In the File structure placement, the applier makes the shared `ComponentSet` on `🧩 Components` and a second one, `shared.icons`, on `⚛️ Icons`. Every lookup that knew one shared set checks both.
- `ensurePage` puts `---` and `ELEMENTS` before any element page it creates.
- A lone capture with a device gets `ImportMeta.filePage`, and the applier builds it on that device's page.

**Tech Stack:** TypeScript, Bun test, the fake Figma API.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-file-structure-design.md`, stage 2, plus the one-device item deferred from stage 1 (its "Placement" section).

## Global Constraints

- **Icon:** a main whose key is:
  - the `default` of an `INSTANCE_SWAP` property of any definition;
  - or the `key` of a `kind: "swap"` override of any instance;
  - or one whose main frame's only descendant op is a single `svg` op.
- **Pages:**
  - Mains go on `🧩 Components` and icons on `⚛️ Icons`.
  - Creating either first ensures `---`, then `ELEMENTS`. They sit after the device pages in template order, as `ensurePage` already places them.
  - Neither page is created when it would hold nothing: a set with no icons makes no `⚛️ Icons`.
- **Sections:**
  - Each page gets one section per import, named `<site name> components` or `<site name> icons`.
  - The section goes at x = 0, in a row below the page's existing content (+ `VERSION_GAP`), or at y = 0 on an empty page.
- **Modes and lookups:**
  - The section's modes work as the shared section's do today (`sharedOptions`).
  - Instances on device pages find mains on either page through `mainOf`.
- **Placement:** "New page" and "Current page" are unchanged: one shared set, icons included, under the frames.
- **Lone capture:** with placement File structure (the default) and `capture.version.device.name` present, the capture's frame goes on `templateFor(name)`'s page, at x = 0 below that page's content. Without a device, or with a name that has no template page, it goes where it does today.
  - Cancel or a failed import removes the pages it created.
  - The user stays on their page.
- **Report:** no new lines.

## Review Focus

1. A set whose only mains are icons: `⚛️ Icons` and its labels are made, and no `🧩 Components`. (Task 2)
2. A file that already has `🧩 Components` holding the user's own components: the new section sits below them, and theirs are untouched. (Task 2)
3. A cancel after the first frame: the component and icon sections and every page this import made are gone. (Task 2)
4. A re-import onto the same file: sets made by an earlier import on `🧩 Components` are found again for joining (`taggedSet` reads its own page), not duplicated. (Task 2)
5. A lone capture whose device has no template page (`Kiosk`) imports onto the open page as before. (Task 3)

---

### Task 1: Which mains are icons

**Files:**
- Create: `packages/figma-mapper/src/icons.ts`, exported from `index.ts`
- Test: `packages/figma-mapper/src/__tests__/icons.test.ts`
- Modify: `packages/ui/src/import/import-flow.ts`. `SharedComponents` gets `icons: string[]`, computed with `iconKeys([...ops, ...every member plan's ops])`, and the carry (`components: { keys, device, icons }`) passes it on.
- Modify: the `importBegin` meta in `packages/common/src/networkSides.ts` and `ImportMeta.components` in `applier.ts`, which gain `icons?: string[]`.

**Interfaces:**
- Produces: `export function iconKeys(ops: PlanOp[]): Set<string>`.

- [ ] **Step 1: Tests**
  - A Button main with an `INSTANCE_SWAP` property whose default is `component:Icon/arrow` gives a set containing `component:Icon/arrow` and not the Button.
  - An instance with an override `{ kind: "swap", key: "component:Icon/x" }` adds it.
  - A main frame whose only descendant is one `svg` op is an icon.
  - A main with an svg and a text is not.
  - In the UI, a device set's `beginDeviceSet` meta carries nothing new, and the first `importBegin` carries `components.icons`.
- [ ] **Step 2:** Run the mapper and UI tests; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests; expect PASS.
- [ ] **Step 5:** Commit `feat: know which shared mains are icons`.

### Task 2: Mains on Components and Icons pages

**Files:**
- `apps/design-plugin/src/plugin/file-pages.ts`: `ensurePage` for names after `ELEMENTS` first ensures `---` and `ELEMENTS`.
- `apps/design-plugin/src/plugin/applier.ts`:
  - `HeldSet.shared.icons?: ComponentSet` and `iconKeys: Set<string>`;
  - in File structure, the shared sets are made on the ensured pages;
  - `holderOf`, `mainOf`, `buildMain`, `isBroken`, `markBroken`, the `again` check, `finishShared`, `reset`, `endSet` layout and the shared notes and counts all cover `icons`;
  - each shared section is laid out at its page's row.
- Test: `apps/design-plugin/src/plugin/__tests__/file-pages.test.ts`, `applier.test.ts` (the File structure describe; its `importDevices` gets a `sharedIcons` run option).

- [ ] **Step 1: Tests**
  - `ensurePage(api, "🧩 Components")` in `["Page 1"]` gives `["Page 1", "---", "ELEMENTS", "🧩 Components"]`.
  - With File structure and shared keys `[Tile, Icon/arrow]`, where `Icon/arrow` is an icon:
    - `🧩 Components` holds one section `<TITLE> components` with the Tile main;
    - `⚛️ Icons` holds `<TITLE> icons` with the Icon main;
    - each frame's instances on `💻 Laptop` point to those mains.
  - Review Focus 1, 2 and 3.
  - Review Focus 4: a second import with the same Tile on `🧩 Components` joins the existing set (no second set named Tile).
  - "current-page" keeps icons in the one shared section (the existing tests pass).
- [ ] **Step 2:** Run `bun test` in `apps/design-plugin`; expect the new tests to FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun run --filter @repo/design-plugin test` and `bun run types`; expect PASS.
- [ ] **Step 5:** Commit `feat: shared mains on the Components page, icons on the Icons page`.

### Task 3: A lone capture on its device's page

**Files:**
- `packages/ui/src/import/import-flow.ts`: the single-version path passes `filePage: version.capture.version?.device?.name` when the placement is `"file-structure"`.
- `packages/common/src/networkSides.ts` and `ImportMeta`: `filePage?: string`.
- `apps/design-plugin/src/plugin/applier.ts`: `begin` without a set resolves `templateFor(filePage)` with `ensurePage`. It builds there at x = 0 below the page's content, and on cancel or failure drops the pages it made.
- Tests: UI `import-flow.test.ts` (the meta carries `filePage`) and `applier.test.ts`.

- [ ] **Step 1: Tests**
  - A lone Laptop capture builds on `💻 Laptop` and leaves the open page empty.
  - A second one goes below the first.
  - Cancel removes `💻 Laptop` and `PROTOTYPE` when this import made them.
  - Review Focus 5.
  - Without `filePage`, the frame lands on the open page as before.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the UI and plugin tests; expect PASS.
- [ ] **Step 5:** Commit `feat: a lone capture goes on its device's page`.

### Task 4: Finish

- [ ] Changeset.
- [ ] Docs: the File structure section loses the line about where shared components sit until stage 2.
- [ ] Results.
- [ ] Full local CI.
- [ ] Whole-branch review.
- [ ] Push and PR.
