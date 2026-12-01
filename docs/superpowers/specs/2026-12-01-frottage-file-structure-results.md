# Frottage file structure: results

## Stage 1: pages and routing

- **Pages:** `file-pages.ts` holds the template list. It matches pages by a key with emoji, case and extra spaces removed, so `---` matches only itself. A missing page goes after the nearest template page before it; with none, it goes after the last page.
- **Placement:** "File structure" is the review's first choice and its default.
- **Routing:** with File structure, the applier opens no section up front. Each frame's label picks its page: a device name, or `Responsive`. A label with no template page stays on the page that was open. Each page gets a section per site page, in a row below what the page held, and a flow named `<site> — <label>` at its first site page's frame.
- **Cancel:** it removes the sections and the pages the import made, latest first.
- **Tests:** file-pages unit tests, plus applier tests for routing, existing pages, a second import, cancel, and an unknown label. Each new applier test was checked by switching its code off.

### Not yet run in real Figma

The owner imports a site into the template file `ruHISmg60DrvHxXJm266mO` (goals 1–3).

### Left for later stages

- Shared mains still sit under the first frames' page.
- `🧩 Components` and `⚛️ Icons` come in stage 2.
- The element pages come in stage 3.
