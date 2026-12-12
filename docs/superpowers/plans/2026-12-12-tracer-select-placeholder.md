# Select Placeholder State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A boolean `placeholder` prop passes the privacy rule.
**Architecture:** `keepProp(key, value)` in component-rules; used by `keepProps`, capture-dom `propsOf`, and the schema refine.
**Tech Stack:** TypeScript, bun test.
**Spec:** docs/superpowers/specs/2026-12-12-tracer-select-placeholder-design.md

## Global Constraints
- Probe bundle at most 51200 bytes.
- Every other key keeps today's rule.

## Review Focus
1. `placeholder: "Search"` (a one-word string that would pass `keepValue`) is still dropped everywhere.
2. `asChild: true` is still dropped.

### Task 1: keepProp
- [ ] Tests (RED):
  - **keepProps:** `{placeholder: true}` → kept; `{placeholder: false}` → kept; `{placeholder: "Search", asChild: true}` → `{}`.
  - **Schema:** `refused({placeholder: true})` is false; `refused({placeholder: "Search"})` is true.
  - **capture-dom `componentOf`:** reads `placeholder: true`, and ignores a value whose `placeholder` is `"Search"`.
  - **Probe:** on a Radix page, `<button role="combobox" aria-autocomplete="none" data-state="closed" data-placeholder>` gives Radix's Select with `props: {placeholder: true}`.
- [ ] Implement `keepProp(key: string, value: unknown): value is string | number | boolean` in component-rules.ts. Use it in props.ts `keepProps`, `capture-dom/src/component.ts` `propsOf`, and the schema refine.
- [ ] Changeset (patch, same packages as `.changeset/probe-mixed-headless.md`). Run the full local CI uncached.
- [ ] Commit `fix: keep a Select's placeholder state`.
