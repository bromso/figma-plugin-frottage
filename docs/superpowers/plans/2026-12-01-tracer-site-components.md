# Site Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In a site import, a part that repeats across pages (header, footer, a shared band) becomes one shared component with an instance on every page and device frame. It gets a `Device` variant per device only when its structure differs between devices.

**Architecture:**
- A new pure pass, `findSiteParts` in `packages/figma-mapper/src/site.ts`, reads every entry's component input after `mergeSite` has renamed its keys, and finds the parts that repeat across pages.
- It names each part as a named component would be named (`CaptureComponent`, source `marker`, props `{}` or `{ device: <name> }`), and adds that to the entry's `named` map.
- `shareComponents` → `shareVariantSets` then makes one shared set per name, with the existing machinery: Breakpoint-bound sizes, instances, overrides and Dark looks. A `siteNames` set lets these names qualify with occurrences on two pages, where code-named ones need two on one frame.

**Tech Stack:** TypeScript, Bun test.

**Spec:** `docs/superpowers/specs/2026-12-01-tracer-site-components-design.md`, stage 1.

## Global Constraints

- **A site part is a frame subtree:**
  - with at least 5 layers, counting a nested instance as one;
  - whose signature (structure and look, from `components.ts`'s signing) appears on at least 2 different pages of the same device;
  - that appears at most once per entry. A part that repeats within one entry is left to today's structural pass.
- **Never a site part:**
  - a page root, or its direct child named `Main`;
  - an op already in the entry's `named` map (a named component's root);
  - anything inside a named component's root.
- **Largest wins:** a candidate is dropped when an ancestor is a candidate covering at least the same pages.
- **Across devices:** the same part on each device is found by `nodeKey` (the Laptop part's key on the Tablet entry of the same page).
  - It's one main, with props `{}`, when every device's occurrence has the same **shape** (the same tree of op kinds and child counts, sizes ignored).
  - Otherwise each occurrence gets props `{ device: <the entry's device mode name> }`, giving the set a `Device` property.
- **Names:**
  - From the entry's `tags` for the root: `header` → `Header`, `footer` → `Footer`, `nav` → `Navigation`, `aside` → `Aside`.
  - Else the root op's `name`.
  - A name a named component already uses, or used twice, gets ` 2`, ` 3`.
- **When it runs:** only in `mergeSite`, with component inputs present (Components option on).
- **Report lines, in this order, after the shared lines:**
  - `Site components: Navigation (6 pages), Footer (6 pages).`, by first appearance;
  - `Navigation: a variant per device (its layout changes between them).`, per part with Device props.

## Review Focus

1. A part whose occurrences match on Laptop but not on Phone (a different shape) gets Device variants, and each frame's instance uses its device's variant. (Tasks 1, 2)
2. A header holding a Button: the Button stays an instance of the Button set inside the Header main. (Task 2)
3. A site whose pages share nothing: nothing changes, no lines. (Tasks 1, 2)
4. A single-page import: the pass never runs. (Task 2)
5. A part on only one page, even if it repeats inside that page: no site component. Today's structural pass handles it. (Task 1)

---

### Task 1: Find the site parts

**Files:**
- Modify: `packages/figma-mapper/src/components.ts`. Export `signTrees(ops: PlanOp[]): Map<string, { signature: string; shape: string; height: number; layers: number }>`, by op id, using the same signing as the structural pass (refactor that loop to call it). `shape` is the subtree's tree of op kinds and child counts; `layers` counts ops in the subtree, a nested instance as one.
- Create: `packages/figma-mapper/src/site.ts`.
- Test: `packages/figma-mapper/src/__tests__/site.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  export type SiteEntry = {
    ops: PlanOp[];
    named: Map<string, CaptureComponent>;
    tags: Map<string, string>;
    page: number;
    device: string;
  };
  export type SitePart = { name: string; pages: number; byDevice: boolean };
  export function findSiteParts(entries: SiteEntry[]): {
    parts: SitePart[];
    named: Map<number, Map<string, CaptureComponent>>; // by entry index, op id → the part
  };
  ```

- [ ] **Step 1: Tests.** Use helper ops for: a page root; a 6-layer `header` (tagged `header`) under it; a body that differs per page. Two pages × two devices (Laptop, Phone):
  - The same header on both pages and both devices gives one part `{ name: "Header", pages: 2, byDevice: false }`, and all 4 entries name the header root with props `{}`.
  - A Phone header with an extra child gives `byDevice: true`, with props `{ device: "Laptop" }` and `{ device: "Phone" }`.
  - A 4-layer repeated part isn't found.
  - A part on one page only isn't found.
  - A header holding a repeated 6-layer block: only the header is a part (largest wins).
  - A block on 3 pages inside a header on 2: the block is a part, the header too, and the block isn't dropped, since its ancestor covers fewer pages.
  - An op already in `named` isn't a part root.
  - No shared parts gives `parts: []`.
- [ ] **Step 2:** Run `bun test src/__tests__/site.test.ts` in `packages/figma-mapper`; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the mapper tests; expect PASS.
- [ ] **Step 5:** Commit `feat: find the parts a site's pages repeat`.

### Task 2: Site parts become shared components

**Files:**
- `packages/figma-mapper/src/devices.ts`:
  - In `mergeSite`, before `shareComponents`, build `SiteEntry`s from `inputs` (`page` from `pageOf`, `device` from the entry's Device mode name), call `findSiteParts`, and merge each entry's result into a copy of its input's `named`.
  - Pass `siteNames` to `shareComponents`, then to `shareVariantSets`.
  - Push the report lines.
- `packages/figma-mapper/src/variants.ts`: `shareVariantSets(..., siteNames?: Set<string>)`. A name in it qualifies when its occurrences across all entries are 2 or more.
- Test: `packages/figma-mapper/src/__tests__/devices.test.ts`, with the existing site merge helpers.

- [ ] **Step 1: Tests**, with a 2-page × 2-device site whose pages share a 6-layer `header` holding a named Button:
  - `merge.components` holds one main named `Header`, and every frame plan holds an instance of it in place of the header.
  - The Button inside the main is an instance of the Button set.
  - The report contains `Site components: Header (2 pages).`.
  - With a different Phone shape there are two variants named `Device=Laptop` and `Device=Phone`, each frame's instance is of its own device's variant, and the report contains `Header: a variant per device (its layout changes between them).`.
  - Pages sharing nothing: no new lines and no new mains (Review Focus 3).
  - A single-page `mergeDevices`: no site lines (Review Focus 4).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun run --filter @repo/figma-mapper test` and `bun run types`; expect PASS.
- [ ] **Step 5:** Commit `feat: a site's repeated parts become shared components`.

### Task 3: Finish

- [ ] Changeset (`@repo/figma-mapper` minor).
- [ ] Docs: a "Site components" paragraph in the Several pages section.
- [ ] Results file.
- [ ] Full local CI.
- [ ] Whole-branch review.
- [ ] Push and PR. The owner re-imports Mainline (goals 1–4).
