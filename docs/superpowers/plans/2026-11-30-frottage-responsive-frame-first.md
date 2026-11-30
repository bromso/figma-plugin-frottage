# Responsive Frame, First Version Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A device set imports one more frame, `<page title> — Responsive`, whose Breakpoint mode re-lays the page by showing each breakpoint's own layers; shared layers come only where every mode's layer is the same.

**Architecture:** The mapper carries each capture node's key onto its plan op. After the device merge, `responsive.ts` lays every Breakpoint mode's page over the widest by key into one tree: a layer the same in every mode is shared, one present in some modes gets `visibleKey`, and one that differs is kept once per group of modes. Every op names the mode it must be built in. The plugin builds the frame as one more member of the set, switching the frame's Breakpoint mode as ops ask, so each copy is built and verified inside its own mode, then switches through every mode and compares the top sections with the page.

**Tech Stack:** TypeScript, Bun test, Playwright (debug captures), the plugin's fake Figma.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-responsive-frame-design.md`, stage 3.

## Global Constraints

- The frame is added after the device frames; the device frames, their report numbers and a single-device import stay as they are.
- In this stage a layer is shared only when its plan op is the same in every mode, compared as component occurrences are across devices: a value a token already switches by Breakpoint counts as the same, and so does a size the layer hugs or fills. Any other difference keeps the smallest layer containing it per layout.
- Parent identity is the nearest layer above in the plan that has a key; order is compared among the layers both modes have.
- Modes are grouped from the widest down; a group need not be neighbours.
- Copies are named `<layer> · <modes>`; visibility booleans are `show/<modes>` in Breakpoint, one per distinct set of modes.
- The frame's width binds to `breakpoint/width`, the capture width of each mode. It sets a Breakpoint mode and no Device mode, and ends on the widest mode.
- The frame covers every Breakpoint mode whose capture shares the widest capture's document; a mode under half of whose layers have a key the widest also has is left out, and with fewer than two modes no frame is made.
- Captures without keys make no frame; the report says `This file was captured before responsive frames existed, so none was made. Capture the page again to get one.`
- The per-mode check names a top section more than 2 px off, and a mode it could not read is reported as `Responsive frame: not checked in <mode>.`
- A text binds to the Language variable of the device frame's text with the same key.
- Option `responsiveFrame`, on by default; off, the import is exactly today's.
- Keys are not in a finished plan.

## Review Focus

1. A layer hidden at one width (navigation against menu button): one layer each, visible in its modes only, in the page's order. (Task 2)
2. A layer whose look differs in one mode: two copies, the rest of its parent shared. (Task 2)
3. Sibling order that differs between modes: the parent is kept per layout. (Task 2)
4. A capture set from two documents, or without keys: no frame, with the report line. (Task 2)
5. A refused Breakpoint mode or boolean binding in Figma: the frame is reported, never silently wrong. (Task 3)

---

### Task 1: Keys on plan ops

**Files:** `packages/figma-mapper/src/plan.ts`, `map.ts`, `components.ts` (`PLACEMENT`, `instanceOp`), `devices.ts`; tests in `__tests__/map.test.ts`, `__tests__/devices.test.ts`.

**Interfaces:**
- `PlanOp` shared fields gain `key?: string` ("the capture node's key, while plans are merged; never in a finished plan").
- `mapCaptureParts` keeps keys on `plan.ops` and `components.ops`; `mapCapture` and `mergeDevices` return plans without them. `export function dropKeys(ops: PlanOp[]): void` in `devices.ts`.
- A look never compares `key`.

- [ ] Tests: `mapCaptureParts` ops carry their node's key; `mapCapture` ops carry none; two buttons with different keys still join one component; an instance op carries its occurrence's key before the merge ends; `mergeDevices` plans and components carry none.
- [ ] Run, see them fail; implement; run `bun run --filter @repo/figma-mapper test`.
- [ ] Commit `feat: carry capture keys onto plan layers while plans are merged`.

### Task 2: One tree from every mode

**Files:** create `packages/figma-mapper/src/responsive.ts`; modify `devices.ts`, `variants.ts` (export the cross-device layer look), `plan.ts`, `options.ts`, `index.ts`; tests in `__tests__/responsive.test.ts`.

**Interfaces:**
- `plan.ts`: ops gain `visibleKey?: string` and `buildMode?: string` (the Breakpoint mode the layer is built in); `PlanVariable.type` and `PlanVarValue` gain `"BOOLEAN"` / `boolean`.
- `options.ts`: `ImportOptions.responsiveFrame: boolean`, default `true`.
- `responsive.ts`:
  ```ts
  export type ModePage = { mode: string; width: number; ops: PlanOp[] };            // widest first
  export type ResponsiveCheck = { mode: string; sections: { id: string; name: string; x: number; y: number; w: number; h: number }[] };
  export type ResponsiveFrame = {
    ops: PlanOp[];
    /** Mode names per boolean the ops' `visibleKey`s need, by key. */
    shows: Map<string, string[]>;
    checks: ResponsiveCheck[];
    shared: number; total: number; kept: string[]; textsDiffer: number;
  };
  export function unifyPages(pages: ModePage[], same: (a: Tree, b: Tree) => boolean, allModes: string[]): ResponsiveFrame;
  ```
  Ids are `r<i>/<id>` with `i` the index of the mode the layer is taken from. The root is always shared and gets `sizeKeys: { w: "breakpoint:breakpoint/width" }`. `visibleKey` is `breakpoint:show/<modes>`. Check sections are the layers one and two levels below the root, with their box in each mode relative to the root.
- `variants.ts`: `export function layerSame(switches): (a: Tree, b: Tree) => boolean` — placement in the parent and own look, as `childLook`/`innerOwn` compare them across devices; instances by key, properties, overrides without `source`, and slot paths.
- `devices.ts`: `MergeOptions.responsive?: boolean`; `DeviceMerge.responsive?: { plan: LayerPlan; checks: ResponsiveCheck[]; breakpoint: string }` and the report lines. Extras whose capture shares the widest's document take part in component sharing as entries that do not decide, so their pages hold instances too. `mergeSet` exposes each mode's owner entry and a way to add Breakpoint variables.
- Report: `Responsive frame: <shared> of <total> layers shared across <n> breakpoints.`, `Kept per breakpoint: <up to 10 names>[, and <k> more].`, `<n> texts differ between breakpoints and show the widest's.`

- [ ] Tests in `responsive.test.ts` with hand-made ops (`frame`, `text` helpers, keys set): the five Review Focus cases 1–3 plus: the same page in two modes is fully shared with no `visibleKey`; a copy's children are shared across the modes of its group; every op has a `buildMode` and a copy built outside the widest names its own; checks hold each mode's own boxes. In `devices.test.ts`: `mergeDevices(entries, { responsive: true })` on a Laptop and Phone capture with keys gives `responsive`, a `breakpoint/width` and a `show/…` variable; without keys or with two documents gives none and the report line; without the option the merge equals today's.
- [ ] Run, fail, implement, run the mapper tests and `bun run types`.
- [ ] Mainline debug merge (one page resized to 1512, 834, 390, 700, 1100, 1300 px without reload): record shared/total, the copies' names, the number of ops and variables.
- [ ] Commit `feat: lay every breakpoint's page into one responsive plan`.

### Task 3: Build and check in Figma

**Files:** `apps/design-plugin/src/plugin/applier.ts`, `layers.ts` (boolean values), `__tests__/fake-figma.ts`, `__tests__/fake-tokens.ts`; tests in `__tests__/applier.test.ts`.

**Interfaces:**
- `ImportMeta.responsive?: { checks: ResponsiveCheck[] }`: this member is the responsive frame.
- `EndResult.responsive?: { off: { mode: string; name: string; dx: number; dy: number; dw: number; dh: number }[]; unchecked: string[]; bindFailures: number }`.
- Before an op with `buildMode` other than the frame's current one, the applier drains the layout tracker, then sets the frame's Breakpoint mode. `visibleKey` binds `visible` after the layer joins its parent. At `end` it runs the check and leaves the frame on the widest mode.
- Fake Figma: `visible` binds to a boolean; `sizeIn`-style resolution for `visible` and the frame's width by mode.

- [ ] Tests: a two-mode plan builds one frame whose `show` layers resolve visible in their modes; the build switches mode before a copy and back; a section 10 px taller in one mode is reported with its name and mode; a refused mode reports that mode unchecked; a refused boolean binding counts.
- [ ] Run, fail, implement, run `bun run --filter @repo/design-plugin test`.
- [ ] Measure in Figma through the Desktop Bridge whether sizes read right after a mode switch are current, and whether a yield is needed; record it in the results.
- [ ] Commit `feat: build the responsive frame and check it in every breakpoint`.

### Task 4: Option, member and report

**Files:** `packages/ui/src/import/import-flow.ts`, `options.tsx`, their tests; `apps/docs/content/docs/index.mdx`; `docs/superpowers/specs/2026-11-30-frottage-responsive-frame-results.md`; `.changeset/responsive-frame.md`.

- [ ] Tests: with the option on, a device set has one more member labelled `Responsive` on the widest breakpoint with no Device mode; its check results become report lines (`Responsive frame: in md, Pricing is 14 px taller than on the page.`); with the option off there is none.
- [ ] Implement; write the docs paragraph and the results file; full local CI; commit `feat: add the responsive frame to a device import`; push; open the PR.
