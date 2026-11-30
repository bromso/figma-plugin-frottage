# Capture Several Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One press in the extension captures every ticked page of the site at every ticked width and saves one `.frottage` file, whose captures say which page of the run they are.

**Architecture:** The page probe also reads the same-origin links in the page's navigation, header and footer. The popup lists them under the devices; the ticked ones go to the run as addresses. The viewport run plans one pass per page (every width), loads each page after the first in the held tab as it loads languages today, and drops a page that does not finish, naming it. Every capture records `site: { pages, index }`.

**Tech Stack:** TypeScript, React (popup), Bun test with happy-dom, Zod (capture schema), Chrome MV3.

**Spec:** `docs/superpowers/specs/2026-11-30-frottage-several-pages-design.md`, stage 1.

## Global Constraints

- Only pages on the current page's origin are offered or accepted; a link to a file (`.pdf`, `.zip`, an image) or one with only a `#fragment` is not a page.
- Suggestions come from same-origin `<a href>` inside `nav`, `header`, `footer` or `[role=navigation]`, deduplicated by path ignoring a trailing slash and the query, in document order, the current page excluded.
- The current page is ticked, fixed and first; the others follow in the popup's order. At most 10 pages per run (`MAX_PAGES = 10`).
- Languages and several pages are exclusive: while a second page is ticked the language boxes are disabled, and while a second language is ticked the page boxes are disabled, each with one line saying why.
- A page loads with the run's existing load timeout (`LOAD_MS`, 25 s). A page whose load fails, ends on another origin, lands on a page already captured, or whose capture fails is left out and named; the run goes on.
- When a page would pass the file limits, that page and the ones after it are left out and named; pages already captured are kept.
- A page is kept whole or not at all: its captures are removed when it does not finish.
- The tab goes back to the page the run started on.
- Light and Dark apply to every page; the capture field is optional and additive (no schema version change).

## Rulings (author's calls on what the spec leaves to the builder)

- The capture field is `site: { pages: { url: string }[]; index: number }`: the run's requested addresses in popup order and which one this capture is. A capture's loaded address is its `source.url`, so the spec's "requested and loaded address" are both on every capture without a capture having to know later pages' loads; a page with no capture at its index failed.
- The ticked list is not stored: the popup shows the suggestions fresh on every open, as it does languages. A re-run sends the finished run's `request.pages`.

## Review Focus

1. A page that redirects to the start page or to a page already captured (e.g. `/login` → `/`): left out and named, no duplicate Section. (Task 3)
2. A page whose second width fails after the first was kept: none of its captures are in the file. (Task 3)
3. Cancel while a later page is half captured: the finished pages are saved, the half page is not. (Task 3)
4. A nav link written relative (`about`), with a query (`/pricing?plan=pro`), or to `/#top`: resolved, deduplicated with `/pricing`, and `/#top` dropped as the current page. (Task 1)
5. An address typed in the add field on another origin, a file, or malformed: refused with a line, nothing added. (Task 2)

---

### Task 1: Page links in the probe, and the capture field

**Files:**
- Create: `apps/chrome-extension/src/pages.ts`, test `apps/chrome-extension/src/__tests__/pages.test.ts`
- Modify: `apps/chrome-extension/src/probe.ts`, `__tests__/probe.test.ts`; `packages/capture-schema/src/schema.ts`, its parse test; regenerate `packages/capture-schema/schema/capture-v1.json`

**Interfaces:**
- Produces in `pages.ts`:
  ```ts
  export const MAX_PAGES = 10;
  export const MAX_SUGGESTIONS = 30;
  export type SitePage = { url: string; path: string; text: string };
  /** Origin + path without a trailing slash; query and fragment dropped. Null when not http(s). */
  export function pageKeyOf(url: string): string | null;
  /** The address as a page of `here`'s site, or why not (`OTHER_SITE`, `NOT_A_PAGE`, `NOT_AN_ADDRESS`). */
  export function pageAddress(input: string, here: string): { url: string } | { error: string };
  export function findPages(doc: Document, here: string): SitePage[];
  ```
  `text` is the link's collapsed text, else its `aria-label`, else the path; at most 60 characters. File links: a last path segment ending in `.pdf .zip .png .jpg .jpeg .gif .svg .webp .avif .ico .mp4 .webm .mp3 .wav .doc .docx .xls .xlsx .ppt .pptx .csv .txt .xml .json .rss .dmg .exe .gz .tar .rar .7z`. Errors: `OTHER_SITE = "Only pages on this site can be added."`, `NOT_A_PAGE = "That address is a file, not a page."`, `NOT_AN_ADDRESS = "That isn't a web address."`. `pageAddress` accepts a path (`/about`) or a full address.
- `PageProbe` and `probeReply` gain `pages: SitePage[]`.
- Schema: `site: z.object({ pages: z.array(z.object({ url: z.string().max(2048) })).min(2).max(10), index: z.number().int().min(0).max(9) }).optional()`, documented as the run's pages in the popup's order and which one this capture is.

- [ ] Tests in `pages.test.ts`: nav/header/footer/role=navigation links found in document order, a `<main>` link not; `about`, `/pricing?plan=pro` and `/pricing/` give one `/pricing` and one `/about`; `/#top` and the current page dropped; another origin, `mailto:` and `/brochure.pdf` dropped; link text from text, then `aria-label`, then path; at most 30. `pageAddress`: `/about` and `https://site/about` accepted, `https://other/about` → `OTHER_SITE`, `/a.pdf` → `NOT_A_PAGE`, `http://` → `NOT_AN_ADDRESS`. In `probe.test.ts`: the probe returns pages; `probeReply` keeps only well-formed entries. Schema: a capture with `site` parses; `index` 10 and one page are refused.
- [ ] Run `bun test apps/chrome-extension/src/__tests__/pages.test.ts` and see it fail; implement; run the extension and schema tests; regenerate the JSON schema (`bun run --filter @repo/capture-schema generate`, then `bunx biome format --write packages/capture-schema/schema/capture-v1.json`).
- [ ] Commit `feat: read the site's page links and record a capture's page in the run`.

### Task 2: Pages list in the popup

**Files:** `apps/chrome-extension/src/popup/popup.tsx`, `apps/chrome-extension/src/page.ts`, `apps/chrome-extension/src/messages.ts`, `__tests__/page.test.ts`, `__tests__/popup.test.tsx`.

**Interfaces:**
- Consumes `SitePage`, `pageAddress`, `MAX_PAGES` from Task 1; `Reply.pages?: SitePage[]` answering `breakpoints`.
- `ViewportRequest.pages?: string[]`: the ticked addresses, current first, sent only with two or more.
- `page.ts`: `captureCountLine(devices, languages, extras, pages = 1)` returns `"<total> captures: <d> devices × <p> pages, plus <e> for breakpoints"` with total `(devices + extras) × pages` when pages > 1; `runTotal(asked, languages?, pages = 1)` is `asked.length × pages` when pages > 1; `rerunRequest` carries `pages`.
- Copy: `PAGES_WITH_LANGUAGES = "Several pages can't be captured with several languages yet. Untick the other languages to choose pages."`, `LANGUAGES_WITH_PAGES = "Several languages can't be captured with several pages yet. Untick the other pages to choose languages."`, `PAGE_LIMIT = "At most 10 pages per run."`.

- [ ] Tests: `page.test.ts` for the count line (`3 devices × 4 pages` = 12; with 2 extras = 20), `runTotal` and `rerunRequest` with pages. `popup.test.tsx`: the Pages group lists the current page ticked and disabled then the suggestions unticked with path and text; ticking one disables the language boxes and shows the line, and the reverse; with 10 ticked the rest and the add field are disabled with `PAGE_LIMIT`; adding `/faq` appends it ticked, adding another site shows `OTHER_SITE`; Capture sends `pages` with the current address first and the button counts all captures.
- [ ] Run, fail, implement, run `bun run --filter @repo/chrome-extension test`.
- [ ] Commit `feat: choose the site's pages to capture in the popup`.

### Task 3: The run over pages

**Files:** `apps/chrome-extension/src/viewport-run.ts`, `capture-run.ts` (`request.pages`), `capture-set.ts`, `offscreen.ts`, `service-worker.ts`, `page-capture.ts`, `page.ts` (`cleanSite`), tests `__tests__/viewport-run.test.ts`, `capture-set.test.ts`, `page-capture.test.ts`.

**Interfaces:**
- `CaptureSet.mark(): number` and `CaptureSet.rollback(to: number): void` (removes the captures after `to` and the images only they added).
- `ViewportDeps` gains `mark(): number`, `rollback(to: number): void`; `capture(item, language?, site?: { pages: { url: string }[]; index: number })`.
- `ViewportRun.start(widths, { …, pages?: string[] })`: more than one page and no languages plans one pass per page with every width, page 0 not loaded; pages past `MAX_PAGES` are dropped; with pages, languages are ignored.
- Status labels and saved labels are tagged with the page's path (`Laptop · /pricing`); the first page is untagged.
- Lines: `pageNotLoaded(path) = "<path> couldn't be loaded, so it was left out."`, `pageFailed(path) = "<path> couldn't be captured, so it was left out."`, `pageNoRoom(paths) = "<paths joined> didn't fit in the file, so they were left out."` (singular `it`/`was` for one).
- The worker's `start` message carries `site`; it is injected as `__frottageSite` and `page-capture` sets `capture.site` from `cleanSite`.

- [ ] Tests in `viewport-run.test.ts`: four pages at three widths save twelve captures in order with `site.index` 0–3 and one `pages` list; the tab is navigated to each page then back to the start; a page whose load fails or lands on another origin or on an already captured page is left out with `pageNotLoaded` and the next is captured; a page whose second width fails is rolled back to its mark and named with `pageFailed`; `NO_ROOM` on page 3 of 4 keeps pages 1–2 and names 3 and 4; cancel during page 3 keeps pages 1–2 and rolls back 3; eleven pages capture ten; pages with languages captures pages only. In `capture-set.test.ts`: rollback removes captures and their own images, keeping images an earlier capture shares. In `page-capture.test.ts`: `__frottageSite` becomes `capture.site` and is cleared.
- [ ] Run, fail, implement, run the extension tests and `bun run types`.
- [ ] Commit `feat: capture every ticked page of the site in one run`.

### Task 4: Check, docs, changeset

**Files:** `apps/docs/content/docs/index.mdx` (or the extension guide that describes languages), `.changeset/capture-pages.md` (`@repo/chrome-extension` minor, `@repo/capture-schema` minor), a plugin test in `packages/ui/src/import/__tests__/` that a file of four pages × three devices with `site` groups into four sets.

- [ ] Test: `groupVersions` on twelve captures with `site` and four `source.url`s gives four sets of three, in `site.index` order.
- [ ] Docs paragraph: the Pages list, the 10-page limit, languages exclusive, failed pages named.
- [ ] Full local CI loop; build the extension; commit `docs: describe capturing several pages`; push; open the PR.
