# Responsive Frame Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Containers and leaves of the responsive frame are shared across breakpoints where they differ only in size, spacing, or a layout guess that changes nothing visible, with what differs bound to Breakpoint variables.

**Architecture:** `unifyPages` stops asking "are these two layers the same" and asks a joiner for a layer's *shape* (what must match) and for the *merge* of a group's layers into one op plus the values that differ by mode. `variants.ts` gives the joiner: frames and non-text leaves leave size, sizing, padding, gaps and free alignment out of their shape; texts and instances keep the strict look. `devices.ts` turns the merged values into Breakpoint variables named `layout/…`. The plugin already binds `sizeKeys` and `spacingKeys`.

**Tech Stack:** TypeScript, Bun test.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-responsive-frame-design.md`, stage 4. Results so far: `…-responsive-frame-results.md`.

## Global Constraints

- **Sizes.** A layer that hugs or fills in every mode binds nothing. A fixed width or height that differs by mode binds to a variable. A layer that fills or hugs in one mode and is fixed in another becomes fixed with a bound size.
- **Padding and gaps** bind to a variable when they differ and no token already switches them.
- **Alignment and direction** are reconciled only where free: an alignment may differ in a mode whose children fill that axis, and a direction where the frame has at most one child in the flow. Anything else keeps the layer per layout.
- **Texts and component instances** stay as in stage 3: shared only when the same.
- Layout variables live in Breakpoint only, one value per mode, named `layout/<section>/<layer>/<width|height|gap|counter-gap|padding-top|…>`; layers with the same values in every mode share one variable.
- Without room under the 1,000-variable limit a layer is kept per layout, as in stage 3.
- A layer under a parent without auto layout whose x or y differs is kept per layout.
- The device frames stay exactly as they are.
- Goal 3: at least 40% of Mainline's layers outside component mains are shared by every mode. Goal 2 still holds: the plugin's check names what is more than 2 px off.

## Review Focus

1. A section that fills its parent in every mode but whose fixed-height child differs: one section, one child, the child's height bound. (Task 1)
2. A container centred on wide and left-aligned on narrow where its one child fills the width: one container. (Task 1)
3. The same container where the child does not fill on narrow: kept per layout. (Task 1)
4. A child that fills on wide and is fixed on narrow: fixed, with its width bound in every mode. (Task 1)
5. No room for variables: kept per layout, nothing bound. (Task 1)

---

### Task 1: Shape and merge

**Files:** `packages/figma-mapper/src/responsive.ts`, `variants.ts`; tests in `__tests__/responsive.test.ts`.

**Interfaces:**
- `responsive.ts`:
  ```ts
  export type Placed = { op: PlanOp; parent: PlanOp | null; kids: PlanOp[] };
  /** A value of a merged layer that differs by mode: one per member, in the members' order. */
  export type LayoutValue = { field: LayoutField; values: number[] };
  export type LayoutField = "w" | "h" | "itemSpacing" | "counterSpacing" | "paddingTop" | "paddingRight" | "paddingBottom" | "paddingLeft";
  export type Joiner = {
    shape: (layer: Placed) => string;
    /** The one op for these layers of one shape, widest first, and what differs; null when they cannot be one. */
    merge: (layers: Placed[]) => { op: PlanOp; values: LayoutValue[] } | null;
  };
  export function unifyPages(pages: ModePage[], joiner: Joiner, allModes: string[], room?: number): ResponsiveFrame | null;
  // ResponsiveFrame gains: layout: { key: string; name: string; field: LayoutField; values: number[] }[]  (values per page, widest first)
  ```
  A merged layer's op has `sizeKeys` and `layout.spacingKeys` naming `breakpoint:layout/<name>` keys. Values for the pages a layer is not in repeat its nearest page's. Two layers with the same field kind and values share a key.
- `variants.ts`: `export function layerJoiner(switches): Joiner`, replacing `layerSame`.

- [ ] Tests for Review Focus 1–5, plus: a gap that differs binds `itemSpacing`; a gap a switching token holds binds nothing new; a direction that differs with one child is one layer; with two children it is kept per layout; a text whose wrap differs is two texts under one shared parent; equal values on two layers share one variable; the stage 3 tests still hold with `layerJoiner`.
- [ ] Run, fail, implement, run the mapper tests.
- [ ] Commit `feat: share a responsive frame's layers that differ only in size, spacing or a free layout guess`.

### Task 2: Variables, report and Mainline

**Files:** `packages/figma-mapper/src/devices.ts`; tests in `__tests__/devices.test.ts`; results and docs.

- [ ] Tests: a Laptop and Phone page whose section height differs gives one section with `sizeKeys.h`, a `breakpoint:layout/…/height` FLOAT with a value per mode, and a report line `Responsive frame: <n> sizes and spacings follow the breakpoint.`; the device frames are unchanged.
- [ ] Implement: `draftResponsive` passes the joiner and the room, adds the layout variables with the width and show ones.
- [ ] Mainline debug merge on the six keyed captures: record layers, shared, variables. If under 40% shared, find the most common reason layers are kept per layout and report it.
- [ ] Docs paragraph, results section, changeset, full local CI, commit, independent review, push, PR.
