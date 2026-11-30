# Capture Keys Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every captured node carries a key that is the same for the same DOM element in every capture taken in one document, and each capture names that document.

**Architecture:** The walker keeps a registry per `Document` on `globalThis` (a `WeakMap` from element to key, a counter and a random document id). It survives between the captures of a run because the extension injects every capture into the same content-script world of the same document. The schema carries the two new optional fields; nothing reads them yet.

**Tech Stack:** TypeScript, Zod, Bun test (happy-dom), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-responsive-frame-design.md`, stage 1.

## Global Constraints

- A key is the same value for the same DOM element in every capture of one document; text nodes and pseudo-elements take their parent's key plus their place.
- Each capture names its document, so the importer knows which captures share keys.
- Keys are for matching only: optional in the schema, so files captured before this still validate.
- The page is not changed: no attribute or property is written on its elements.
- The plugin makes no network requests and the extension gains no permission.

## Review Focus

1. The page is captured twice at different widths without a reload: the same element has the same key in both, and an element hidden in the second is simply absent there. (Task 2 e2e)
2. The page is reloaded between captures: the document id differs, so the captures are not taken to share keys. (Task 2 e2e)
3. An element added between captures gets a key no earlier element had. (Task 1 unit)
4. A capture file without keys still validates. (Task 1 unit)
5. Two text blocks under one parent get different keys. (Task 1 unit)

---

### Task 1: Keys in the schema and the walker

**Files:**
- Modify: `packages/capture-schema/src/schema.ts` (node `common`, the capture object)
- Create: `packages/capture-dom/src/keys.ts`
- Modify: `packages/capture-dom/src/walk.ts`, `packages/capture-dom/src/pseudo.ts`
- Test: `packages/capture-dom/src/__tests__/keys.test.ts` (new), `packages/capture-schema/src/__tests__/` (the schema's existing test file)

**Interfaces:**
- Schema: every node gets `key: z.string().min(1).max(80).optional()`; the capture gets `keys: z.object({ document: z.string().min(1).max(40) }).optional()`.
- `keys.ts`:
  ```ts
  /** The keys of one document: the same element gets the same key in every capture of it. */
  export type KeyRegistry = { document: string; keyOf: (el: Element) => string };
  /** The registry of `doc`, made on first use and kept on `globalThis` for the document's life. */
  export function keysOf(doc: Document): KeyRegistry;
  ```
  Element keys are `k<n>` in the order first seen. The document id is 10 random base-36 characters.
- Walker: an element node's `key` is `keyOf(el)`; a text block's is `<parent key>/t<i>`, `i` counting the text blocks of that parent in this walk from 0; a form control's value text is `<key>/v`; a pseudo-element's is `<key>::before`, `::after` or `::marker` as its kind. The capture's `keys.document` is the registry's.

- [ ] **Step 1: Write the failing tests**

```ts
test("the same element has the same key in a second capture of the document", ...)   // capture twice, compare key by element id attribute
test("an element added between captures gets a new key", ...)
test("two text blocks of one parent get different keys, under their parent's", ...)   // "k3/t0", "k3/t1"
test("another document has another id", ...)
test("a capture without keys is still valid", ...)                                      // schema: parse a fixture with no key fields
```

- [ ] **Step 2: Run** `bun test packages/capture-dom/src/__tests__/keys.test.ts` — expected: FAIL (`key` undefined).
- [ ] **Step 3: Implement** as in Interfaces.
- [ ] **Step 4: Run** `bun run --filter @repo/capture-dom test` and `bun run --filter @repo/capture-schema test` and `bun run types` — expected: pass.
- [ ] **Step 5: Commit** `feat: give every captured node a key that lasts across a run's captures`

### Task 2: Prove it across widths in a real browser

**Files:**
- Test: `packages/capture-dom/e2e/keys.spec.ts` (new), a fixture page `packages/capture-dom/fixtures/keys.html` with a navigation shown from 768 px and a menu button shown below it
- Modify: e2e snapshots if they hold whole captures

- [ ] **Step 1: Write the failing e2e tests**

```ts
test("captures at 1200 and 390 px in one page share keys, and what is hidden is absent", ...)
// inject the walker twice (as the extension does), resize between; nav has the same key in both? no: nav is absent at 390, the button absent at 1200,
// the heading has the same key in both, keys.document is equal.
test("after a reload the document id is another", ...)
```

- [ ] **Step 2: Run** `bun run --filter @repo/capture-dom test:e2e` — expected: the new tests pass once Task 1 is in; existing snapshot tests fail only on the new fields.
- [ ] **Step 3: Update snapshots** where the only difference is `key` and `keys`; if a snapshot holds the random document id, replace it with a fixed word in the test's serializer.
- [ ] **Step 4: Run the full local CI** (lint, types, test, e2e, both builds, check-bundles, Storybook, docs) — expected: all pass.
- [ ] **Step 5: Commit** `test: check capture keys across widths in a browser`, add a patch changeset for `@repo/capture-dom`, `@repo/capture-schema` and `@repo/chrome-extension`, push, open the PR.
