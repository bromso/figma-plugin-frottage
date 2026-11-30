# One Site in the Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A file from a run over several pages imports in one go: one Figma page, one Section per site page in the run's order with its device frames and Responsive frame, one components Section below them all, and one set of collections.

**Architecture:** Each page is merged on its own, exactly as it would import alone, so its frames hold its own values. The pages' variables and text styles then join into one set by name and value; a name that holds other values on another page is numbered on (`-2`), and that page's keys are renamed to it. The named components are shared across every page's captures as across one page's devices, and each page gets its own Responsive frame. The plugin opens one device set; each frame says which page it belongs to, and a new page starts a new Section to the right of the last.

**Tech Stack:** TypeScript, Bun test, the plugin's fake Figma, React (contents screen).

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-several-pages-design.md`, stage 2.

## Global Constraints

- A file is a site when its captures carry `site` and fall in two or more page sets; the first capture's `site.pages` gives the order. Pages missing from the file are skipped.
- One merge for the site: tokens and text styles merged across every page's captures; Device and Breakpoint modes are the run's; named components shared across all pages as across devices.
- Each page gets its device frames and, with the option on, its own Responsive frame. Goal 4: a page's frames have the same layers in the same places with the same values as that page imported alone; variable names and order may differ.
- One Figma page (placement "New page" named after the site, or "Current page" as today), one Section per site page in the run's order, side by side, each named after its page's title; one components Section below all of them.
- The contents screen lists the pages with checkboxes, all ticked; the device and breakpoint ticks apply to every page.
- At most 10 pages; a site file holds at most `MAX_CAPTURES` (16) captures per page.
- A file without `site`, or with one page set, imports exactly as today.

## Rulings

- `MergeOptions.pages?: number[]` gives each entry's page; the merge (`mergeSite`) then returns `frames[].page` and `responsivePages`, one Responsive frame (or none) per page, instead of `responsive`. (First built as one merge over every capture; review showed a later page then read the first page's values at the same width, so it was rebuilt per page.)
- A drop is one site only when every capture lists the same pages and each page index is one set; otherwise the pages import one by one as before.
- Responsive frame variables are shared by name across pages: `breakpoint/width` and `show/<modes>` with the same values are one variable; a layout variable gets a free name across pages.
- Report: one set report for the site, named after the site, with a `Pages: <titles>` line; a responsive line from page n > 1 is prefixed with that page's path.

## Review Focus

1. Two pages whose captures give the same device: one Device mode, not `Laptop (2)`. (Task 1)
2. A Button on Home and on Pricing: one main, instances on both pages. (Task 1)
3. A page left unticked in the review: no Section, its components not made from it. (Task 3)
4. A page all of whose frames fail: its Section is removed, the others stay. (Task 2)
5. Cancel during page 3: nothing of the site stays. (Task 2)

---

### Task 1: Site merge in the mapper

**Files:** `packages/figma-mapper/src/devices.ts`, `responsive.ts`, tests `__tests__/devices.test.ts`.

**Interfaces:**
- `MergeOptions.pages?: number[]` (per entry, its page, 0 first).
- `DeviceFrame.page?: number`; `DeviceMerge.responsivePages?: (DeviceMerge["responsive"] | undefined)[]`.
- `unifyPages(pages, joiner, allModes, room, taken?: Set<string>)`: layout names free across the calls that share `taken`.

- [ ] Tests: two pages × Laptop and Phone: frames carry pages 0,0,1,1 and devices `Laptop`, `Phone`, `Laptop`, `Phone`; Device modes are two; the same button on both pages is one main with instances in all four plans; the token values equal a one-page merge's; no "shares the … breakpoint" line across pages; with `responsive` each page gets its own Responsive frame and `breakpoint/width` exists once; a layout variable name used on both pages is free on the second.
- [ ] Run, fail, implement, run `bun run --filter @repo/figma-mapper test`.
- [ ] Commit `feat: merge a site's pages into one set of tokens and components`.

### Task 2: Sections per page in the plugin

**Files:** `apps/design-plugin/src/plugin/applier.ts`, tests `__tests__/applier.test.ts`.

**Interfaces:** `ImportMeta.page?: { index: number; name: string }`. A device set member whose page differs from the open Section's closes that Section (fitted to its frames) and opens a new one named `name`, `VERSION_GAP` right of it, on the same modes. `endSet` fits every Section, removes empty ones, places the shared mains and every frame's mains below the lowest Section, and selects the Sections. `reset` removes them all.

- [ ] Tests: two pages of two frames give two Sections side by side, named, holding their frames; shared mains below both; a page whose frames all fail leaves no Section; cancel removes both.
- [ ] Run, fail, implement, run `bun run --filter @repo/design-plugin test`.
- [ ] Commit `feat: put each page of a site in its own section`.

### Task 3: The site import and the pages screen

**Files:** `packages/ui/src/import/import-flow.ts`, `versions.ts`, `contents.tsx`, tests `import-flow.test.ts`, `versions.test.ts`, the contents test.

**Interfaces:**
- `versions.ts`: `siteOrder(sets: VersionSet[]): VersionSet[] | null` — the sets in `site.pages` order, or null when not a site.
- `ReviewContents.pages?: { name: string; path: string; on: boolean }[]`; `ReviewDecision.contents.pages?: boolean[]`.
- `runImports` imports a site as one device set: members per kept page in order, each with `page`.

- [ ] Tests: a site file of two pages × two devices imports through one `beginDeviceSet` with four frames, pages 0,0,1,1 with each page's title, one set report with `Pages: Home, Pricing`; unticking Pricing makes two frames; a non-site multi-page file still imports set by set; the review lists the pages ticked.
- [ ] Run, fail, implement, run `bun run --filter @repo/ui test`.
- [ ] Docs paragraph in `apps/docs/content/docs/index.mdx` (Several pages), changeset (`@repo/design-plugin`, `@repo/figma-mapper`, `@repo/ui` minor), full local CI, commit, push, PR.
