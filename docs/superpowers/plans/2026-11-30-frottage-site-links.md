# Prototype Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In an imported site, a layer that links to another imported page navigates there in the prototype, to that page's frame of the same kind; each page's frames are flow starting points.

**Architecture:** In a site's import the mapper puts each recorded link on the layer it became (`link`), and an instance carries the links of the layers it stands for by child-index path (`links`). After the merge, the plugin UI resolves each link against the run's pages (requested and loaded address, origin and path, no trailing slash, query or fragment) and keeps only those to another imported page, as a page index. The sandbox records the Figma node of each such layer as it builds, and when the set ends adds an `ON_CLICK` → `NAVIGATE` reaction to the target page's frame with the same label, and the flow starting points.

**Tech Stack:** TypeScript, Bun test, the plugin's fake Figma.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-several-pages-design.md`, stage 3.

## Measured (2026-11-30, Desktop Bridge)

`setReactionsAsync` with `ON_CLICK` → `NODE` `NAVIGATE` is accepted on a layer inside an instance, on a layer inside a nested instance, on a text inside an instance and on a nested instance; the main is left unchanged. `page.flowStartingPoints` takes a frame inside a Section. So a link goes on the very layer it was recorded on, inside instances too.

## Global Constraints

- Only a site's import carries links (`PlanOptions.links`); every other import's plans are unchanged.
- A link to the page it is on, to a page of the run not imported, or to another site gets no interaction. Links to a run page not imported are counted.
- A layer inside a component's main gets no interaction; the instance's layer does.
- A text whose nearest linked ancestor links to the same address gets none of its own.
- Each page's first device frame and its Responsive frame become flow starting points named `<page>` and `<page> — Responsive`.
- Report: `Links: <n> became prototype interactions.`, `<n> links point to pages that were not imported.`, `<n> links couldn't be added in Figma.`

## Review Focus

1. A nav link inside a Button instance on every page: one interaction per page, on the instance's layer. (Tasks 1, 3)
2. A link to `/pricing/?ref=nav` matches the page captured as `/pricing`. (Task 2)
3. A target page whose Laptop frame failed: that link is counted as not added, not sent to another kind of frame. (Task 3)
4. A link inside a main: none on the main. (Task 2)
5. A non-site import: no link fields reach the sandbox. (Task 1)

---

### Task 1: Links on layers in the mapper

**Files:** `packages/figma-mapper/src/plan.ts`, `options.ts`, `map.ts`, `components.ts`; tests in `__tests__/map.test.ts`, `__tests__/components.test.ts`.

**Interfaces:** `PlanOptions.links?: boolean`; every op `link?: string`; instance op `links?: { path: number[]; url: string }[]`; resolved later as `linkPage?: number` on an op and `page?: number` on an instance link. `link` is placement for looks (`PLACEMENT`).

- [ ] Tests: with `links`, an anchor frame and a linked text carry `link`; a text under a frame with the same link carries none; without `links` no op has one; two occurrences of a component with different links still join, and each instance carries its occurrence's links by path (the first occurrence too).
- [ ] Run, fail, implement, run `bun run --filter @repo/figma-mapper test`; commit `feat: carry a site's links onto the layers they became`.

### Task 2: Resolve links against the run's pages

**Files:** `packages/ui/src/import/links.ts` (new), `import-flow.ts`; tests `__tests__/links.test.ts`, `import-flow.test.ts`.

**Interfaces:** `resolveLinks(ops: PlanOp[], pages: { requested: string; loaded: string }[], own: number): { linked: number; elsewhere: number }` — sets `linkPage` / `page`, deletes `link` / unresolved entries, strips links under a component main, and counts those to a run page not imported. Run pages come from the first capture's `site.pages` (requested) and each kept page's `source.url` (loaded).

- [ ] Tests: same page, other site and run-not-imported cases; query, slash and fragment ignored; links in a main stripped; the site import sends `linkPage` on Home's nav link to Pricing.
- [ ] Run, fail, implement, run `bun run --filter @repo/ui test`; commit `feat: point a site's links at its imported pages`.

### Task 3: Interactions and flows in the sandbox

**Files:** `apps/design-plugin/src/plugin/applier.ts`, `__tests__/fake-figma.ts`, `__tests__/applier.test.ts`; `packages/common/src/networkSides.ts` (`SetResult.links`); `import-flow.ts` report lines; docs; changeset.

**Interfaces:** `SetResult.links?: { made: number; failed: number }`. The sandbox keeps per frame `{ node, page }` for each op with `linkPage` and each instance link (node found by `childAt(instance, path)`), and per finished frame its page and label; `endSet` adds reactions, then flow starting points.

- [ ] Tests: a two-page site whose Home Laptop text links to page 1 gets one reaction to Pricing's Laptop frame; an instance link reaches the sublayer; a refused reaction counts as failed; flow starting points named per page.
- [ ] Run, fail, implement; full local CI; commit; push; PR.
