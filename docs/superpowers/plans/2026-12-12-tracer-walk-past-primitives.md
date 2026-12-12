# Walk Past Primitives Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Name a site's own component when its outer element comes from a UI library's primitive (a layout or text component).

**Architecture:** `findReact` gains a `skip(name)` predicate. `componentOf` passes over a skipped name like a pass-through on elements the library doesn't name. The probe supplies `skip = isPrimitive(lib, ·)` and keeps HeroUI's code hook reachable.

**Tech Stack:** Bun 1.4, TypeScript, bun test with happy-dom, Playwright e2e, Biome.

**Spec:** `docs/superpowers/specs/2026-12-12-tracer-walk-past-primitives-design.md`

## Global Constraints

- **Bundle limit.** `scripts/check-bundles.sh` component-probe limit goes 49152 → **51200**. Add one dated comment line in the style of the existing ones: `# 49152 → 51200, 2026-12-12: walking past library primitives, with headroom for follow-ups; bundle <bytes>`.
- **Where the skip applies.** A primitive is skipped only on an element the library doesn't name itself (`!marked(el)`). Where a row names the element, the walk is unchanged.
- **What a skipped name counts as.** It is like a pass-through: not claimed, not `nearest`, and it doesn't stop the walk.
- **The site's own component** is named from code with no library attribution. A primitive with no site component above it on the same element stays a plain layer.
- **Library-agnostic.** No library names in shared packages.
- **Vue is unchanged.**
- **Earlier tests.** Earlier libraries' tests pass unedited, except the pinned Mantine known-limit test, which flips.
- **Changeset.** `.changeset/probe-walk-past-primitives.md`, a `patch` for the packages earlier probe changesets list, with the text: "A site's own component is named even when its outer element is a UI library's layout component."

## Review Focus

1. **Lone HeroUI component.** A lone `HeroUI.Button` fiber on a `<button>` (no site component above) is still a HeroUI Button. The skip must not remove the walk result the hook is gated on.
2. **Library row plus site component.** On a Mantine Button element that the class table names, with a site `BuyButton` above, the props still come from the Mantine fibers (`codeProps`), exactly as before.
3. **Site section inside a HeroUI Card.** `[MySection, HeroUI.Card]` on a div still gives no Card name, and MySection is named from code only if it is the nearest non-primitive whose root is the element.
4. **Nested primitives.** A site component above two stacked primitives on the same element (`Group` inside `Paper`, both rooted on the element) is still found.
5. **Site component that isn't on the element.** A site component whose first element is a *different* element (the primitive's root is not the site component's root) is not attached to the primitive's element. The root rule still stops the walk.

---

### Task 1: Skip primitives in the React walk

**Files:**
- Modify: `packages/component-probe/src/react.ts` (`componentOf`, `findReact`).
- Modify: `packages/component-probe/src/index.ts` (pass `skip`; keep the HeroUI hook gate working).
- Modify: `scripts/check-bundles.sh` (limit and comment).
- Test: `packages/component-probe/src/__tests__/probe.test.ts`. Add react-walk unit tests there or in the existing react walk test file, whichever already covers `findReact`.
- Modify: `docs/superpowers/specs/2026-12-11-tracer-mantine-design.md` and `docs/superpowers/specs/2026-12-11-tracer-heroui-design.md`. Add a note "(fixed by walking past primitives, 2026-12-12)" to the Known-limits lines about a site component on a library primitive. Leave the HeroUI unnamed-Tabs-root limit as it is.
- Create: `.changeset/probe-walk-past-primitives.md`.

**Interfaces:**
- `findReact(doc: Document, marked: (el: Element) => boolean, skip?: (name: string) => boolean): Map<Element, CodeComponent>`. `skip` defaults to skipping nothing, so other callers are unchanged.

- [ ] **Step 1: Write the failing tests** in `probe.test.ts`:
  - Flip "a site component whose root is a Mantine layout component stays unnamed (known limit)". Rename it to "a site component whose root is a Mantine layout component is named", expecting `{ source: "react", name: "PricingCard", props: { plan: "pro" } }` with no `library`.
  - Add the same case for Chakra, Radix Themes and HeroUI, using a primitive name from each adapter's list.
  - Review Focus 1: a lone `HeroUI.Button` on a button gives HeroUI's Button.
  - Review Focus 2: a Mantine-classed Button with `BuyButton` above keeps the same Mantine props as the existing Mantine Button test.
  - Review Focus 3: `[MySection, HeroUI.Card]` gives no Card.
  - Review Focus 4: two stacked primitives below `PricingCard` give `PricingCard`.
  - Review Focus 5: a site component rooted on a different element is not attached.
  - A primitive alone stays no component (existing test, unchanged).
- [ ] **Step 2: Run** `bun run --filter @repo/component-probe test`. Expected: the new and flipped tests FAIL, and the others pass.
- [ ] **Step 3: Implement.**
  - In `componentOf`, after the pass-through check, `if (skip(name) && !marked(el)) continue;`, placed before `claimed`, the root check and `nearest`.
  - In `index.ts`, pass `(name) => isPrimitive(lib, name)`.
  - Gate HeroUI's hook so it runs where the element is the root of its nearest named fiber, even when that fiber is a skipped primitive. Recording skipped hits from the walk is one way to do it.
- [ ] **Step 4: Run** the probe tests. Expected: PASS, with earlier tests unedited except the flipped one.
- [ ] **Step 5: Bundle, docs and changeset.**
  - Raise the limit with its comment.
  - Add the spec notes.
  - Create the changeset.
- [ ] **Step 6: Run the full local CI, uncached:**
  - `bun run lint --force`;
  - `bun run types --force`;
  - `bun run test --force` (0 cached);
  - `bun run --filter @repo/capture-dom test:e2e`;
  - `bun run --filter @repo/design-plugin build`;
  - `bun run --filter @repo/chrome-extension build`;
  - `bash scripts/check-bundles.sh`;
  - `bunx turbo run build-storybook --force`.

  Record the probe bytes, and put them in the limit comment.
- [ ] **Step 7: Commit** `feat: name a site's component on a library's layout component`.

### Task 2 (controller): Real-page check

Capture and map mantine.dev and v2.heroui.com pages with the base build (476d1ef) and with this branch. Compare the components named per page. Record any site names that newly appear, and any wrong ones, in the spec under "## Real-page check". Commit `docs: record the walk-past-primitives real-page check`.
