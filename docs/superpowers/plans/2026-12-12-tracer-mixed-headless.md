# Mixed Headless Libraries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name both libraries' parts on a page that uses several headless libraries (shadcn docs: Radix plus Base UI). Also name a headless-recognised `data-slot` part even inside another component's root.

**Architecture:** The registry gains `detectHeadless`. The probe's `libraryAt` tries the primary library, then the extra headless ones, and remembers which library named or yielded each element. The headless rules use that library. The marker pass exempts yielded elements from the "inside a found root" rule.

**Tech Stack:** TypeScript, Bun test (happy-dom), Playwright e2e.

**Spec:** docs/superpowers/specs/2026-12-12-tracer-mixed-headless-design.md

## Global Constraints

- No library name in `packages/component-probe/src` (boundary test).
- Probe bundle at most 51200 bytes (`bash scripts/check-bundles.sh`). Update the limit comment's recorded figure.
- A page with one library or none: every existing test passes unchanged.
- Changeset (patch) for `@repo/ui-libraries` and `@repo/component-probe`, plus the packages that bundle them, following the previous changesets' pattern.
- Conventional commits; never `--no-verify`.

## Review Focus

1. A Radix tab with `data-slot="tabs-trigger"` and the code `RovingFocusGroupItem`, on a page where Base UI is primary and Radix also detects, gives marker "Tabs trigger" (as on a Radix-only page).
2. The same tab without `data-slot` gives Radix's `Tab` with `library: {label: "Radix"}`.
3. A Base UI switch with `data-slot="switch"` and no readable code, inside a found site root (`Preview`), gives marker "Switch" with `checked` from Base UI.
4. A plain `data-slot` (not one a headless library names) inside a found root stays a part: no component.
5. A page where only Base UI detects: Radix-looking `data-state` elements are not named by Radix.

---

### Task 1: Several headless libraries and yielded parts inside roots

**Files:**
- Modify: `packages/ui-libraries/src/registry.ts` (add `detectHeadless`)
- Modify: `packages/component-probe/src/index.ts` (`probeComponents`, `libraryAt`, marker pass)
- Test: `packages/ui-libraries/src/__tests__/registry.test.ts`, `packages/component-probe/src/__tests__/probe.test.ts`
- Modify: `scripts/check-bundles.sh` (recorded figure only), add `.changeset/probe-mixed-headless.md`
- Modify: the spec, adding a "Built" section

**Interfaces:**
- Produces: `detectHeadless(doc: Document, primary: LibraryAdapter | null): LibraryAdapter[]` returns the adapters with `headless === true`, other than `primary`, whose `detect` returns true (a throwing detector counts as false), in `ADAPTERS` order. It is exported from `@repo/ui-libraries` through `registry.ts`.

- [ ] **Step 1: Registry test.** In registry.test.ts, a document with three `data-radix-collection-item` spans and three `[data-unchecked]` elements:
  - `detectLibrary(doc)?.id` is `"base-ui"`;
  - `detectHeadless(doc, detectLibrary(doc)).map(a => a.id)` equals `["radix"]`;
  - with only the Base UI elements, `detectHeadless` gives `[]`.
- [ ] **Step 2: Probe tests (RED).** A `describe("a page with Base UI and Radix")` in probe.test.ts. Use the existing helpers (`page`, `found`, `fiber`, `forwardRef`, `named`), with Base UI made primary by three `[data-unchecked]` spans plus three `data-radix-collection-item` spans. Tests:
  - Review Focus 1: the tab is `<button role="tab" data-state="active" data-orientation="horizontal" data-radix-collection-item data-slot="tabs-trigger">` with the chain `RovingFocusGroupItem` then `TabsTrigger`. It gives `{source: "react", name: "Tabs trigger"}` and no `RovingFocusGroupItem`. The props include `selected: true`.
  - Review Focus 2: the same tab without `data-slot` gives `{source: "react", name: "Tab", library: {label: "Radix", name: "Tab"}}`.
  - Review Focus 3: a `<div id="p">` with the fiber `Preview` (props `{}`) wraps `<button role="switch" data-checked data-slot="switch" id="s">`, whose only fibers are anonymous. `#s` gives `{source: "marker", name: "Switch", props: {checked: true}}` and `#p` is still `Preview`.
  - Review Focus 4: the same `Preview` wrapping `<span data-slot="switch-thumb">` gives no component on the span.
  - Review Focus 5: a separate test where only Base UI detects (no Radix spans). A `<button role="switch" data-state="checked" id="r">` with no Base UI attributes gives no component.

  Run `bun test` in packages/component-probe. Focus 1–3 must fail; 4 and 5 may already pass.
- [ ] **Step 3: Implement.**
  - Add `detectHeadless` to registry.ts.
  - In `probeComponents`, compute `extras = detectHeadless(doc, lib)` inside a try (on a throw, `[]`).
  - `libraryAt` loops over `[lib, ...extras]` (skipping null). Each headless adapter's `data-slot` yield check runs as today, per adapter. The first non-null find is cached.
  - Record the adapter that named or yielded each element, so `fromHeadless` checks that adapter's `headless` flag instead of `lib?.headless`.
  - `fromLibraryCode`, the code hook, `isPrimitive`, `internals` and the theme stay on `lib`. A find made by an extra adapter never goes through `fromLibraryCode`: gate it on the naming adapter being `lib`.
  - Marker pass: replace `!inside(el, codeRoots)` with `(yielded.has(el) || !inside(el, codeRoots))`.
  - Keep comments accurate and library-agnostic.
- [ ] **Step 4: Run.** Run `bun test` in packages/component-probe and packages/ui-libraries: all pass, with the counts recorded.
- [ ] **Step 5: Size.** Run `bun run --filter @repo/chrome-extension build` (or the build the script needs) and `bash scripts/check-bundles.sh`. The probe must be at most 51200. Update the recorded figure in the limit comment.
- [ ] **Step 6: Docs and changeset.**
  - Add `.changeset/probe-mixed-headless.md` (patch, same package list as `.changeset/probe-walk-past-primitives.md`) with the text "On a page that uses more than one headless library, such as shadcn's docs with Radix and Base UI, each library names its own parts."
  - Add a "Built" section to the spec.
- [ ] **Step 7: Full local CI, uncached.**
  - `bun run lint --force`, `bun run types --force`, `bun run test --force` (0 cached);
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run build`, `bash scripts/check-bundles.sh`, `bunx turbo run build-storybook --force`.

  All green.
- [ ] **Step 8: Commit.** `feat: name each headless library's parts on a page that uses several`.
