# File Structure Stage 1 (Pages and Routing) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With the new **File structure** placement, a device-set import builds each frame on its device's page (`💻 Laptop`, …) and each Responsive frame on `↔️ Responsive`. Pages are matched by name or created in the template order, and each device page gets its own prototype flow.

**Architecture:**
- A new sandbox module `file-pages.ts` knows the template page list and matches the file's pages by a normalised name. It finds or creates pages, inserting each missing one after its nearest existing template predecessor.
- `beginDeviceSet` with placement `file-structure` opens no section up front.
- `begin` resolves the member's page from its label (the device name, or `Responsive`). It opens a section per (Figma page, site page) on that page, in a row below the page's existing content.
- `endSet` fits the sections per page. `addInteractions` sets one flow per Figma page.
- Cancel removes the sections and the pages the import created.

**Tech Stack:** TypeScript, Bun test, the fake Figma API (`apps/design-plugin/src/plugin/__tests__/fake-figma.ts`).

**Spec:** `docs/superpowers/specs/2026-12-01-frottage-file-structure-design.md`, stage 1.

## Global Constraints

- **Template page list, in this order:** `PROTOTYPE`, `↔️ Responsive`, `📺 TV`, `🖥️ Desktop`, `💻 Laptop`, `📱 Tablet Portrait`, `📱 Tablet Landscape`, `📱 Phone Portrait`, `📱 Phone Landscape`, `⌚️ Watch`, `---`, `ELEMENTS`, `🧩 Components`, `🎨 Palette`, `🔠 Typography`, `⚛️ Icons`, `📏 Spacing`, `⬜ Border radius`, `📐 Device`.
- **Matching:**
  - A page's key is its name with every character that isn't a letter, digit or space removed, spaces collapsed and trimmed, and lower-cased. `💻 Laptop` → `laptop`, `📱 Tablet Landscape` → `tablet landscape`.
  - `---` matches by exact text, after trimming.
  - The first page in file order with the key wins.
- **Labels to pages:** a member's label (`Laptop`, `Tablet portrait`, `Responsive`, …) maps to the template page with the same key. A label with no template page (a custom device) goes to the page open at the start, as "This page" does.
- **Creating pages:**
  - In stage 1 a created device page or `↔️ Responsive` also ensures `PROTOTYPE`. No element pages, `---` or `ELEMENTS` are created in stage 1.
  - A missing page is inserted right after the nearest existing page that precedes it in the template list. With none, it goes after the file's last page.
  - Created pages are loaded (`loadAsync`) before use.
- **Placement:**
  - Value `"file-structure"`, labelled "File structure", listed first. It's the review's default.
  - `sanitizeContents` keeps `"current-page"` and `"new-page"`, and maps anything else to `"file-structure"`.
  - "New page" and "This page" are unchanged.
- **Device pages:**
  - Sections are named after the site page (`ImportMeta.page.name`), or after the set's name without one.
  - Sections sit left to right in site order, `VERSION_GAP` apart. The row is at y = (bottom of the page's existing content + `VERSION_GAP`), or 0 on an empty page.
- **Flows:** one starting point per Figma page this import built on, at the frame of the lowest site-page index there, named `<set name> — <label>` (the set name is the site's name). The other flows on the page stay.
- **Mains:** in stage 1, the shared mains stay where the first frame's page puts them (its page, below its sections), as today.
- **Never** rename, move, or remove a page or node the import didn't make.

## Review Focus

1. A file whose only pages are the user's own ("Page 1", "Notes"), with Laptop and Phone portrait: `PROTOTYPE`, `💻 Laptop` and `📱 Phone Portrait` are added after "Notes", in that order. "Page 1" and "Notes" keep their places and names. (Task 1)
2. A cancel after the second device's frame, on a file where `💻 Laptop` existed and `📱 Phone Portrait` didn't: Laptop's content from before is untouched, the new sections are gone, and `📱 Phone Portrait` and `PROTOTYPE` are removed, with the user back on the page they started on. (Task 3)
3. A second import into the same file: new sections sit below the first import's on every page, and the first import's flows stay. (Task 3)
4. A site link from `/` to `/pricing` on Laptop navigates to `/pricing`'s Laptop frame on the same page, never to the Phone frame on another page. (Task 3)
5. The open page is `📱 Tablet Portrait` and a device page is created before it: the user stays on the page they were on, as today. (Task 3)

---

### Task 1: Template pages, matching and creation

**Files:**
- Create: `apps/design-plugin/src/plugin/file-pages.ts`
- Modify: `apps/design-plugin/src/plugin/__tests__/fake-figma.ts`. `root.insertChild(index, page)` reorders `pages`, and a page's `remove()` takes it out of `pages`, if either isn't there yet.
- Test: `apps/design-plugin/src/plugin/__tests__/file-pages.test.ts`

**Interfaces:**
- Produces:
  - `export const TEMPLATE_PAGES: readonly string[]` (the list above);
  - `export function pageKey(name: string): string`;
  - `export function templateFor(label: string): string | null` (the template name whose key equals `pageKey(label)`, or null);
  - `export function findPage(api: PluginAPI, name: string): PageNode | null`;
  - `export async function ensurePage(api: PluginAPI, name: string, created: PageNode[]): Promise<PageNode>`, which returns the matching page or creates it (pushing it to `created`), and for a name between `PROTOTYPE` and `⌚️ Watch` first ensures `PROTOTYPE`.

- [ ] **Step 1: Tests**
  - `pageKey("💻 Laptop") === "laptop"`;
  - `pageKey("  📱 Tablet   Landscape ") === "tablet landscape"`;
  - `templateFor("Tablet portrait") === "📱 Tablet Portrait"`;
  - `templateFor("Responsive") === "↔️ Responsive"`;
  - `templateFor("Kiosk") === null`.
  - In a fake file with pages `["Page 1", "Notes"]`, `ensurePage(api, "💻 Laptop", created)` then `ensurePage(api, "📱 Phone Portrait", created)` gives the page names `["Page 1", "Notes", "PROTOTYPE", "💻 Laptop", "📱 Phone Portrait"]`, with `created` holding the three new pages.
  - In a file `["PROTOTYPE", "💻 Laptop", "---", "Mine"]`, ensuring `📺 TV` gives `["PROTOTYPE", "📺 TV", "💻 Laptop", "---", "Mine"]`.
  - A file with both `Laptop` and `💻 Laptop` (in that order): `findPage` returns `Laptop`.
  - `ensurePage` of an existing page creates nothing.
- [ ] **Step 2:** Run `bun test src/plugin/__tests__/file-pages.test.ts` from `apps/design-plugin`; expect FAIL (module missing).
- [ ] **Step 3:** Implement `file-pages.ts`.
- [ ] **Step 4:** Run the tests; expect PASS.
- [ ] **Step 5:** Commit `feat: find or create the file structure's pages by name`.

### Task 2: The File structure placement

**Files:**
- `packages/common/src/networkSides.ts`: `placement: "new-page" | "current-page" | "file-structure"`.
- `apps/design-plugin/src/plugin/applier.ts`: `DeviceSetMeta.placement`, the same union.
- `packages/ui/src/import/import-flow.ts`:
  - the `Placement` type;
  - the review default `"file-structure"`;
  - `const placement = deviceChoice?.placement ?? "file-structure"`;
  - `sanitizeContents` as in Global Constraints.
- `packages/ui/src/import/contents.tsx`: a `PlacementRow value="file-structure" label="File structure"` first, and `onValueChange` keeps the three values.
- Tests: the existing UI tests for the review and contents (find them with `grep -rln "placement" packages/ui/src`).

- [ ] **Step 1: Tests**
  - the review's contents default to `placement: "file-structure"`;
  - `sanitizeContents({ ..., placement: "bogus" }).placement === "file-structure"`;
  - `"current-page"` and `"new-page"` survive;
  - the contents radio shows "File structure" first.
- [ ] **Step 2:** Run the UI tests; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun run --filter @repo/ui test` and `bun run types`; expect PASS.
- [ ] **Step 5:** Commit `feat: File structure placement, the default`.

### Task 3: Frames on their pages, flows per page, cancel across pages

**Files:**
- `apps/design-plugin/src/plugin/applier.ts`:
  - `HeldSet` gets `fileStructure?: { start: PageNode; created: PageNode[]; rows: Map<PageNode, { x: number; y: number }> }`;
  - each `finished` entry records its `page: PageNode` (rename the existing `page` meta field on finished entries to `sitePage` if it clashes);
  - `beginDeviceSet` makes no section in this mode;
  - `begin` resolves `set.page`, the section and `container` per member;
  - `openPage` opens sections per (Figma page, site page);
  - `endSet` fits sections per page and `select`s on the start page;
  - `addInteractions` makes flows per Figma page and links within the same Figma page;
  - `reset` drops `fileStructure.created` pages via `dropPage` (back to `start`).
- Test: `apps/design-plugin/src/plugin/__tests__/applier.test.ts` (reuse its site and device-set helpers).

**Interfaces:**
- Consumes: Task 1's `templateFor` and `ensurePage`; Task 2's placement value.

- [ ] **Step 1: Tests**, with a two-page site (`/` and `/pricing`), Laptop and Phone portrait, and a Responsive member, placement `"file-structure"`:
  - the `💻 Laptop` page holds sections `/` then `/pricing`, left to right, each with that page's Laptop frame;
  - `📱 Phone Portrait` the same;
  - `↔️ Responsive` holds the two Responsive frames;
  - nothing is on the page that was open.
  - A link on `/`'s Laptop frame navigates to `/pricing`'s Laptop frame. `💻 Laptop`'s `flowStartingPoints` is one flow named `<site> — Laptop` at `/`'s frame, and `↔️ Responsive` gets `<site> — Responsive`.
  - On an existing `💻 Laptop` page holding a frame 0–500 high, the new row sits at y = 500 + `VERSION_GAP`, and that frame and its flow are untouched.
  - Review Focus 2: cancel after the second frame removes the new sections and the created pages, the user is back on the start page, and the existing Laptop frame is untouched.
  - Review Focus 3: a second import adds a row below the first on each page and keeps the first import's flows.
  - Review Focus 5: the user ends on the page they started on.
  - A member labelled `Kiosk` lands on the start page.
  - `"new-page"` and `"current-page"` give exactly today's layout (the existing tests pass unchanged).
- [ ] **Step 2:** Run `bun test src/plugin/__tests__/applier.test.ts` from `apps/design-plugin`; expect the new tests to FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun run --filter @repo/design-plugin test`; expect PASS.
- [ ] **Step 5:** Commit `feat: build each frame on its device's page, with a flow per page`.

### Task 4: Finish

- [ ] Changeset (`@repo/design-plugin`, `@repo/ui`, `@repo/common` minor).
- [ ] A docs section "File structure" in `apps/docs/content/docs/index.mdx`.
- [ ] A results file `docs/superpowers/specs/2026-12-01-frottage-file-structure-results.md`.
- [ ] Full local CI.
- [ ] Review.
- [ ] Push and PR. The owner imports a site into the template file (goals 1–3).
