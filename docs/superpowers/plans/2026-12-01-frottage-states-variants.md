# Component States as Variants Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every recognised component whose capture has states becomes a set with a `State` axis (Default, Hover, Focus, Disabled), disabled occurrences are instances set to `State=Disabled`, behind the renamed **Component states** option, with report lines.

**Architecture:**
- The mapper turns each element's `states` into patches per state, as it does for hover today. The `hovers` map carries a `StatePatches` per op id, and each definition carries `hover`, `focus` and `disabled` patch lists.
- Disabled folds into State before components are found. For a component whose occurrences have Disabled rules, the `disabled` prop is left out of its props, and a disabled occurrence's captured disabled opacity is taken off its op, so it joins the enabled ones. Its instance op carries `state: "Disabled"`.
- The plugin makes one copy per state, where it made the Hover copy, and sets an instance's State.

**Tech Stack:** TypeScript, Bun test, the fake Figma API.

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-component-states-design.md`, stage 2. Stage 1 results: `docs/superpowers/specs/2026-12-01-frottage-component-states-results.md`.

## Global Constraints

- The axis is `State`, or `Interaction` where the code already gives the set a `State` (as today). Values in order: Default, Hover, Focus, Disabled. Only states with patches get a variant.
- An outline becomes:
  - an outside stroke of its width and colour on a layer without a stroke;
  - otherwise a drop shadow with spread equal to its width, offset 0, blur 0.

  Its offset is left out and counted (`outlineOffsets`).
- A disabled occurrence is a component root (or its focus target) whose capture says disabled: the `disabled` prop is `true`, or `semantic.a11y.states.disabled`. The fold applies to a component name only when some of its occurrences have `states.disabled`. Otherwise `disabled` stays a variant property as today.
- Un-applying: on a disabled occurrence, a node whose `states.disabled.opacity` equals its captured opacity (within 0.001), with that opacity below 1, gets op opacity 1. Any other difference keeps it from joining, as today (`notJoined`).
- The option keeps its stored key, `hoverComponents`, so a domain's choice stays. Its label becomes "Component states", and its default becomes `true`. The import-time measurement that the design ties the default to is done by the owner in real Figma; until then, on.
- Report lines:
  - `States: 9 components with Hover, 6 with Focus, 4 with Disabled.`, counted over definitions in the mapper;
  - `No state rules were found for Tabs, Link; their states may be drawn by script.`, for named components whose root tag is `button`, `a`, `input`, `select`, `textarea` or `summary`, or whose role is in the interactive list, and whose occurrences have no `states`;
  - sandbox counts: `State variants` replaces the `Hover variants` row, and the failure line says "a state variant".
- Sets from earlier imports are untouched (the existing `join` naming rules apply per value).

## Review Focus

1. A Button set with Variant × Size, where one combination only appears disabled: that combination gets Default (opacity 1) and Disabled (0.5), and its instance is set to Disabled. (Tasks 1, 3)
2. A web component with Hover only (today's case): same set as before, named `State=Default` / `State=Hover`. (Task 3)
3. A disabled button whose disabled look also changes the background: it stays a plain frame and is counted, not joined with the wrong look. (Task 1)
4. A plain main (no code variants) with Hover and Focus: one set, `State=Default/Hover/Focus`, and a disabled instance of it set after the set is made. (Task 3)
5. The option off: no patches of any state, `disabled` stays a variant property, nothing changes from master. (Tasks 1, 2)

---

### Task 1: Patches per state, and the Disabled fold

**Files:**
- `packages/figma-mapper/src/hover.ts`: `statePatches`, `StatePatches`, outline in the patch, comparing against the op's opacity.
- `components.ts`: `definition` carries `focus`/`disabled`; `instanceOp` emits `state`; `hoverOf` takes a state.
- `variants.ts`: the `hovers` type.
- `plan.ts`: `PlanHoverPatch.outline`, `component.focus`/`disabled`, instance `state`, op `disabledState`.
- `map.ts`: the fold, the report lines.
- `layering.ts`: rekey every state's fills.
- `devices.ts`: type only.
- Tests: `__tests__/components.test.ts` and `map.test.ts`.

**Interfaces:**
- `export type StatePatches = { hover?: HoverPatch; focus?: HoverPatch; disabled?: HoverPatch }`
- `export function statePatches(root: CaptureNode, ops: PlanOp[], onLost?: () => void): Map<string, StatePatches>`
- `PlanHoverPatch.outline?: { color: PlanRgb & { a: number }; width: number; offset: number }`
- `component.focus?: PlanHoverPatch[]`, `component.disabled?: PlanHoverPatch[]`
- instance op `state?: "Disabled"`
- `ComponentInput.hovers: Map<string, StatePatches>`

- [ ] Tests:
  - focus and disabled patches made like hover;
  - an outline patch;
  - a disabled Button occurrence joins its combination and its instance has `state: "Disabled"`;
  - the main of an only-disabled combination has opacity 1 and a disabled patch of 0.5;
  - a disabled occurrence whose background also differs stays unjoined;
  - without Disabled rules, `Disabled` stays a variant property;
  - option off: no state patches;
  - the two report lines.
- [ ] Run, fail, implement, run `bun run --filter @repo/figma-mapper test`; commit `feat: make each component's state patches, and fold Disabled into State`.

### Task 2: Option and UI

**Files:** `packages/figma-mapper/src/options.ts` (default `true`), `packages/ui/src/import/options.tsx` (label), `packages/ui/src/app.tsx` (row label `State variants`, failure line), `packages/ui/src/import/import-flow.ts` (`hoverVariants` naming stays in the port), tests.

- [ ] Tests: the default is on; a stored `hoverComponents: false` stays off; the report row says "State variants".
- [ ] Run, fail, implement, run UI tests; commit `feat: Component states, on by default`.

### Task 3: States in Figma

**Files:** `apps/design-plugin/src/plugin/components.ts` (`stateCopy` per state, `membersOf` and the plain-main set with every state, the outline as stroke or ring, `setProperties` with a state, pending states for plain mains applied in `finishAll`), `applier.ts` (`buildInstance` passes `op.state`), fake Figma where it needs to, `__tests__/applier.test.ts` or `components.test.ts`.

- [ ] Tests:
  - a set from Variant × State: Default, Hover, Focus and Disabled per combination, named in order;
  - a focus outline on a strokeless frame is an outside stroke, and on a stroked one a spread shadow;
  - a disabled instance in a grouped set shows the Disabled variant;
  - one of a plain main shows it after `finish`;
  - today's hover-only set is unchanged;
  - a failed copy is counted.
- [ ] Run, fail, implement, run `bun run --filter @repo/design-plugin test`; commit `feat: make State variants for hover, focus and disabled`.

### Task 4: Mainline and finish

- [ ] A Mainline debug merge from the stage 1 capture recipe: Button's set values, how many instances are Disabled, and the States line.
- [ ] Changeset (`@repo/figma-mapper`, `@repo/design-plugin`, `@repo/ui` minor); docs page section; full local CI; review; push; PR. The owner checks goals 1–4 in real Figma and times an import with the option on and off.
