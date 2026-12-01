# Accessibility Annotations in Figma Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The notes each device frame's plan carries (stage 2) become Figma annotations in seven plugin-made categories, behind an "Accessibility annotations" option that is on by default, with report lines for annotations, issues and contrast passes.

**Architecture:** A new sandbox module `annotations.ts` makes or reuses the seven categories (ids kept in the document's plugin data) and writes a layer's notes as `node.annotations`. The applier calls it for each op as the op is built, so annotations share their layers' time slices; inside an instance it finds the layer by path, as links do. The UI plans with `a11y` only when the option is on, sums annotations per frame kind and counts issues per page by element.

**Tech Stack:** TypeScript, Bun test, the fake Figma API in `apps/design-plugin/src/plugin/__tests__/fake-figma.ts`.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-accessibility-design.md`, stage 3.

## Global Constraints

- Option `a11yAnnotations` in `ImportOptions`, default `true`, row "Accessibility annotations" under Enhancements. Off: plans carry no notes and `rateContrast` isn't run, so an import is exactly as today.
- Categories, label and colour: `Role and name` blue, `Images` green, `Headings` violet, `Focus order` orange, `State` teal, `Contrast` yellow, `Issues` red. Made once per file; their ids are kept in `figma.root` plugin data `a11yCategories` (JSON `{ [category]: id }`) and reused while `getAnnotationCategoryByIdAsync` still finds them.
- Each note is one annotation `{ label, categoryId }`; a layer's notes are set together, in the order the plan gives them.
- Categories refused (the call throws): no annotation is attempted for the rest of the import, and the report says `Accessibility annotations couldn't be added in this file.` once. One layer refusing its annotations is counted, never fatal.
- Report lines:
  - per frame kind: `Accessibility: 148 annotations on Laptop.` (a single page: `Accessibility: 148 annotations.`), summed over a site's pages;
  - per page: `Accessibility issues: 30 texts below AA contrast, 2 controls without a name, no main landmark.`, each issue counted once per page element (`element`), kinds in the order missing-alt (`images without alt text`), no-name (`controls without a name`), contrast (`texts below AA contrast`), not-a-control (`clickable elements that aren't a control`), heading-skip (`skipped heading levels`), no-h1 (`no level 1 heading`), tabindex (`positive tabindexes`), no-main (`no main landmark`); a later page of a site prefixed by its path as other lines are;
  - per page: `Contrast: 63 texts pass AA in every mode.`, counted once per element;
  - `12 annotations couldn't be added in Figma.` when layers refused;
  - a capture with no `semantic.a11y` anywhere: `This capture has no accessibility facts. Capture the page again for annotations.`
- A single page reports these lines under its counts (`VersionResult.a11yLines`); a set in its notes.

## Review Focus

1. A file where the stored category ids point at categories the user deleted: new ones are made and stored. (Task 1)
2. Two device frames in one set: categories are fetched once, not per frame. (Task 1)
3. An instance's note at a path the instance doesn't have (a refused swap): counted as failed, the rest of the instance's notes still written. (Task 1)
4. A site whose shared header has one missing alt across 3 frames: one issue. (Task 2)
5. Option off on a single page with a dark theme: no notes, no contrast, no accessibility lines. (Task 2)

---

### Task 1: Annotations in the sandbox

**Files:** create `apps/design-plugin/src/plugin/annotations.ts`; modify `applier.ts` (call per op, counts in `EndResult`), `__tests__/fake-figma.ts` (`figma.annotations`, `figma.root` plugin data, `annotations` on nodes; options `categoriesThrow`, `annotationsThrow`); tests `__tests__/annotations.test.ts` and `applier.test.ts`.

**Interfaces:**
- `createAnnotator(api: PluginAPI): { write(node: SceneNode, op: PlanOp): Promise<void>; counts(): A11yCounts | undefined; reset(): void }`; `type A11yCounts = { annotations: number; failed: number; refused: boolean }`.
- `EndResult.a11y?: A11yCounts`, present when the version had any note.
- The categories promise is held for the life of the applier (reused across versions and imports) and dropped when it fails, so a later import tries again.

- [ ] Tests: categories made once with the fixed labels and colours, ids stored; reused when stored and found; remade when stored but gone; a frame op's notes become annotations with their category ids in order; an instance's `a11yAt` notes land on the layer at the path; a missing path counts as failed; categories throwing gives `refused: true`, no annotations, the layers built; a node refusing `annotations` counts as failed; no notes, no `a11y` in the result and no category call.
- [ ] Run, fail, implement, run `bun run --filter @repo/design-plugin test`; commit `feat: write a frame's accessibility notes as Figma annotations`.

### Task 2: Option and report

**Files:** `packages/figma-mapper/src/options.ts`; `packages/ui/src/import/options.tsx`; `packages/ui/src/import/import-flow.ts` (`alone` gives `a11y` from the option; `annotated` and `rateContrast` only with it; `a11yLines`; `ImportPort.end` and `SetResult` carry `a11y`); `apps/design-plugin/src/plugin/plugin.network.ts` if it shapes results; tests in `packages/ui/src/import/__tests__`.

**Interfaces:** in `packages/ui/src/import/a11y-report.ts`: `pageA11y(prefix)`, `hasA11yFacts(capture)`, `noteFrame(page, ops, passed)`, `frameLines(frames: { label; counts? }[])`, `pageLines(page)`; `rateContrast`'s `passes` per frame, and the elements it passed, kept for the page count (`rateContrast` gains `passed: Set<string>` in its result, of `contrast:${text}` element keys).

- [ ] Tests: defaults have `a11yAnnotations: true` and stored options without it read as true; option off leaves no `a11y` on any op of a single page or a device set; the lines for two frame kinds; issues counted once per element across frames; contrast passes deduped by element; a pre-stage capture's line; refused and failed lines.
- [ ] Run, fail, implement, run the UI and mapper tests; commit `feat: an Accessibility annotations option and its report lines`.

### Task 3: Real Figma and finish

- [ ] Build the plugin; import Mainline (Laptop, Tablet portrait, Phone portrait) in the owner's file through the bridge, locked to the file, and check goals 1–4 on samples: names on links, buttons and fields; Phone's focus numbers start with its menu button; five texts' contrast by hand per frame in Light and Dark; the Laptop issues reviewed. Remove what the check made.
- [ ] Changeset (`@repo/design-plugin`, `@repo/ui`, `@repo/figma-mapper` minor); docs page lines on the option; full local CI; push; PR.
