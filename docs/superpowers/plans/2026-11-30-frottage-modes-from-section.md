# Modes From the Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A device set's shared component mains read their Device and Breakpoint modes from their section, not from themselves, so an instance follows the frame it is in.

**Architecture:** The shared components' section gets the widest device's Device and Breakpoint modes when it is made. A shared main is still built on its own explicit modes, so it is measured right before it joins the section, and loses those two once it is in. Instances of shared mains then set no modes of their own. If the section refuses its modes, everything stays as today.

**Tech Stack:** TypeScript, Bun test, the plugin's fake Figma.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-responsive-frame-design.md`, stage 2 (on branch `feat/frottage-capture-keys` until merged).

## Global Constraints

- Measured in Figma: an instance follows the mode of the frame it is in only when its main has no explicit mode of its own; a main that gets its mode from its section leaves its instances free.
- The components Section carries the widest device's Device and Breakpoint modes. Device frames already set both on themselves and keep doing so.
- A device's own (per-frame) components keep their explicit modes.
- On a re-import, explicit Device and Breakpoint modes are cleared only on mains Frottage made itself.
- A Mainline import looks as before.

## Review Focus

1. The section refuses a mode: mains keep their explicit modes and instances set their own, as today. (Task 1 test)
2. A hover variant of a shared main: it reads the section too, with no modes of its own. (Task 1 test)
3. A re-import that reuses a set in an earlier import's section: that section gets the modes and the set's variants lose theirs. (Task 1 test)
4. A reused set that is not in a section: left as it is. (by reading)
5. A component with a size bound by breakpoint: its instance in each device frame still shows that frame's size. (existing test "a main's layer bound to a size by breakpoint…")

---

### Task 1: Section modes, cleared mains, free instances

**Files:**
- Modify: `apps/design-plugin/src/plugin/applier.ts` (`begin`, `buildMain`, `buildInstance`, the hover paint's `mode`), `apps/design-plugin/src/plugin/components.ts` (a hook for a reused set)
- Modify: `apps/design-plugin/src/plugin/__tests__/fake-figma.ts` (`clearExplicitVariableModeForCollection`)
- Test: `apps/design-plugin/src/plugin/__tests__/applier.test.ts`

**Interfaces:**
- `HeldSet.shared` gains `sectionModes: boolean`: whether the shared section took its Device and Breakpoint modes.
- `createComponentSet` options gain `reused?: (set: ComponentSetNode) => void`, called once when variants join a set already in the file.

- [ ] **Step 1: Write the failing tests** by changing "a page's shared components are built once…" to expect the holder section's explicit modes to hold Device `Desktop` and Breakpoint `lg`, every variant's explicit modes to hold neither, and every instance's to hold neither; and adding:

```ts
test("a section that refuses its modes leaves mains and instances on their own", ...)  // failExplicitMode on the section call → variants keep both modes, instances set theirs
test("a hover variant of a shared main takes no modes of its own", ...)
test("a reused set's section takes the modes and its variants lose theirs", ...)
```

- [ ] **Step 2: Run** `bun test apps/design-plugin/src/plugin/__tests__/applier.test.ts` — expected: the changed and new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `bun run --filter @repo/design-plugin test` — expected: pass.
- [ ] **Step 5: Run the full local CI**, add a patch changeset for `@repo/design-plugin`, commit `feat: let shared component mains read their modes from their section`, push, open the PR.
