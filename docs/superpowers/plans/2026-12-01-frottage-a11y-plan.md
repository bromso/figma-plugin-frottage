# Accessibility Annotations in the Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each device frame's plan carries its accessibility annotations: role and name, images, headings, focus order, states, contrast in every Color Mode, and issues, each on the layer it belongs to.

**Architecture:** A new mapper module `a11y.ts` works from the capture's facts (stage 1). Pass 1, in `mapCaptureParts` before components are made, puts notes on ops (`op.a11y`); an instance carries its occurrence's notes by child-index path (`a11yAt`), as it carries links; mains carry none. Pass 2, `rateContrast`, runs on a finished device frame's plan, with its mains and layers: it rates each text against its background in every Color Mode, through variable aliases, and adds Contrast notes and issues. The plugin UI calls it per device frame and strips notes from the Responsive frame. Nothing is written to Figma yet (stage 3).

**Tech Stack:** TypeScript, Bun test.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-accessibility-design.md`, stage 2.

## Global Constraints

- Only with `PlanOptions.a11y`; every other plan is unchanged.
- Categories: `role`, `image`, `heading`, `focus`, `state`, `contrast`, `issue`. A note: `{ category, label, issue?: IssueKind, element?: string }`, `element` being the capture node's key or id, for counting issues per page element.
- Labels: `Button: Get started`, `Link: Pricing → /pricing`, `Navigation: Main`, `Image: Team at work`, `Image: decorative`, `Heading 2`, `Focus 7`, `Expanded: no`, `Checked`, `Disabled`, `Current page`, `Contrast: Light 3.2:1 · Dark 7.1:1, fails AA in Light (needs 4.5:1)`, `Contrast: over an image, check by hand`.
- Issue kinds and wording:
  - `missing-alt`: `Image has no alt text. Add a description, or alt="" if it is decorative.`
  - `no-name`: `<Role> has no accessible name. Add one.`
  - `contrast`: `Text contrast fails AA in <modes>. Darken or lighten the text or its background.`
  - `not-a-control`: `This looks clickable but isn't a control. Use a button or a link.`
  - `heading-skip`: `Heading level skips from <a> to <b>. Use heading <a+1>.`; `no-h1`: `The page has no level 1 heading. Add one.`
  - `tabindex`: `A positive tabindex changes the focus order. Use 0 and order the markup instead.`
  - `no-main`: `The page has no main landmark. Wrap the main content in <main>.`
- Page-level issues (`no-h1`, `no-main`) go on the frame's root op.
- Hidden content (`visible: false`, or inside `aria-hidden`) gets no notes and no focus number.
- Contrast: AA is 4.5:1, or 3:1 for text at least 24 px, or at least 18.66 px and weight 700 or more. Passing texts get no note; `rateContrast` returns the count of texts that pass in every mode.

## Review Focus

1. An `<a>` or `<h2>` that the mapper folds into its text: the notes reach the text. (Task 1)
2. A nav link repeated as a component: each instance carries its own name and focus number, the main none. (Task 1)
3. A text bound to `color/foreground` that passes in Light and fails in Dark: one note naming Dark, and an issue. (Task 2)
4. A card with `cursor: pointer` that holds a link: not an issue. (Task 1)
5. A text over an image fill anywhere below it: "check by hand", not rated, not an issue. (Task 2)

---

### Task 1: Notes from the facts

**Files:** create `packages/figma-mapper/src/a11y.ts`; modify `plan.ts` (`A11yNote`, `op.a11y`, instance `a11yAt`), `options.ts` (`PlanOptions.a11y`), `map.ts` (call `addA11y` beside `addLinks`, drop notes in mains), `components.ts` (collect `a11yAt` with the same walk as links; `a11y`/`a11yAt` placement in looks); tests `__tests__/a11y.test.ts`.

**Interfaces:** `export function addA11y(root: CaptureNode, ops: PlanOp[]): void`; `export function roleOf(node): string | undefined`; `export function nameOf(node): string`.

- [ ] Tests: implicit roles (link, button, checkbox, textbox, navigation, main, banner, heading, img); names in order (labelledBy, aria-label, label, alt, content, title); focus numbers with a positive tabindex first and hidden ones skipped; states' labels; each issue kind and its non-issue twin; folded `<a>`/`<h2>` notes reach the text; a component's instances carry `a11yAt`, the main none; without the option no op has notes.
- [ ] Run, fail, implement, run `bun run --filter @repo/figma-mapper test`; commit `feat: work out a page's accessibility notes from its capture`.

### Task 2: Contrast in every Color Mode

**Files:** `packages/figma-mapper/src/contrast.ts`; tests `__tests__/contrast.test.ts`.

**Interfaces:** `export function rateContrast(ops: PlanOp[], mains: PlanOp[], layers: PlanLayers | undefined): { passes: number }`. A text's colour and each solid fill below it, page and main ancestors, composited over white; a colour bound by `colorKey` takes each Color Mode's value through aliases; without layers, one mode, `Light`.

- [ ] Tests: WCAG ratio for black on white (21) and #777 on white (4.48); large text threshold; a Dark failure; a text in an instance rated through its main; over an image; passes counted.
- [ ] Run, fail, implement, run tests; commit `feat: rate a text's contrast in every Color Mode`.

### Task 3: In the import

**Files:** `packages/ui/src/import/import-flow.ts` (plan with `a11y`; `rateContrast` per device frame with the set's mains and layers; notes stripped from the Responsive frame); tests.

- [ ] Tests: a device set's frames reach the sandbox with notes; the Responsive frame with none; a single-page import has notes too.
- [ ] Mainline debug merge: count notes per category and issues per kind for Laptop and Phone; record in the PR.
- [ ] Changeset; full local CI; push; PR.
