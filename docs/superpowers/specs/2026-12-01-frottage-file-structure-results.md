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

## Stage 2: Components and Icons

- **Which mains are icons:** `iconKeys` (mapper) decides. An icon is a swap property's default, an instance's swap or `Icon` value, or a main that is one vector. The UI passes the shared icons with the shared keys.
- **Where mains go:** with File structure, shared mains are built on `🧩 Components` and icons on `⚛️ Icons`, in sections named `<site> components` and `<site> icons`, in a row below what the page held. A page that would hold nothing isn't made.
- **Label pages:** creating an element page first makes `---` and `ELEMENTS`. An empty label page stays only while a page under it exists.
- **A lone capture:** a capture with one device goes on that device's page, below what it held. A device with no page of its own uses the open page.
- **Not done:** plain mains don't join an earlier import's copy, as on the other placements. Each import adds its own section.
