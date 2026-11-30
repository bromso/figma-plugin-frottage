# Frottage several pages: design

Date: 2026-11-30. Status: proposed, waiting for the owner's approval. A builder check was run on 2026-11-30; its questions are answered in the text. Stage 4 ("Several pages") of `2026-11-03-frottage-intent-design.md`, which asks for: suggestions from the sitemap or navigation; accept, decline or add; one import; components built once; prototype links (check 5, "Clicking Pricing in the prototype goes to the Pricing frame"). Builds on the device sets (`2026-11-04-frottage-devices-themes-languages-design.md`) and the responsive frame (`2026-11-30-frottage-responsive-frame-design.md`).

## Why

A site is several pages, and a designer wants them in one Figma file, sharing one set of variables and one set of components, with the prototype going from page to page as the site does. Today one capture run takes one page.

## Decided by the owner (2026-11-30)

- **Every page gets the same frames as the page the run started on:** one frame per ticked device, plus the Responsive frame when that option is on.
- **One capture run, one file.** The popup suggests the site's other pages; one press captures every ticked page at every width and saves one `.frottage` file, which the plugin imports in one go.

## Measured

- **Permissions** (2026-11-04, real extension popup): `activeTab` survives the same tab moving to a same-origin address and back; it is lost on another origin. So the run can visit the site's other pages in the same tab with the permissions it has; another origin would need the optional site access the extension already asks for at runtime.
- **Where the pages are** (2026-11-30, both Mainline builds, at 1512 and 390 px): the Next.js build has no sitemap; the Astro build's `sitemap-index.xml` lists 14 pages, six of them blog posts. Both builds link the same pages from their header and footer at both widths: `/`, `/about`, `/contact`, `/faq`, `/pricing`, `/privacy`; `/login` is linked elsewhere on the page.
- **Cost** (headless browser, Mainline, six widths per page): about 7 s per page, 1.1 to 2.2 MB of capture and 1,000 to 2,100 captured nodes. The real extension resizes a real window and will be slower. In Figma one page is about 2,350 layers today (three device frames and the Responsive frame), so six pages are roughly 10,000 to 14,000.
- **File limits:** 256 MB a file, 180 MB of images. Six Mainline pages are about 70 MB of capture.
- **Prototype links** (Desktop Bridge): `setReactionsAsync` with an `ON_CLICK` → `NODE` `NAVIGATE` action works on a text in a nested frame, on a nested frame and on a component instance, to a frame inside another Section. A frame in a Section is a valid destination. Destinations must be on the same Figma page.
- **The plugin already** groups one file's captures by page address and imports each page as its own Section.
- **Capture keys** are per document: each page load is a new document, so the responsive frame works per page, which is what it needs.

## What the user gets

### In the extension

- The popup gets a **Pages** list under the devices: the current page, ticked and fixed, then the other pages the current page links to from its navigation, header or footer, unticked. Each shows its path and link text. A field adds a page by address.
- Only pages on the current page's origin are offered or accepted. A link to a file (`.pdf`, `.zip`, an image) or one with only a `#fragment` is not a page.
- One press captures every ticked page: for each, in the order listed, the run loads the page in the same tab and captures it at every ticked device width and extra breakpoint, as it does the first page today, then goes to the next. Light and Dark apply to every page.
- **Languages and several pages do not combine in this version:** ticking a second page unticks and disables the languages, with one line saying why, and the reverse.
- A page that does not load, or refuses the capture, is left out and named when the run ends; the others are kept. The tab goes back to the page the run started on.
- At most 10 pages per run.

### In the plugin

- The "What's in this file" screen lists the pages with checkboxes, all ticked.
- One import makes, on one Figma page named after the site:
  - one Section per site page, in the popup's order, side by side, each with its device frames and Responsive frame as a single page gets today;
  - one Section of components below them all, holding every page's named components, made once;
  - one set of variable collections for the site.
- **Links.** A layer that links to another imported page gets a click interaction that navigates to the target page's frame of the same kind: a Laptop frame's link goes to the target's Laptop frame, the Responsive frame's to the target's Responsive frame. A link to the page it is on, to a page not imported, or to another site gets none.
- The report lists the pages, says how many links became interactions, and how many point to pages that were not imported.

## How it works

### Capture

- The suggestions come from the current page's same-origin `<a href>` in `nav`, `header`, `footer` or `[role=navigation]`, read in the page like the language links are. Deduplicated by path, ignoring a trailing slash and the query; in document order.
- A capture records the address it was taken at, which is how the plugin groups pages (`source.url`, the loaded `location.href`). A run of several pages also records, on every capture, the run's page list: each page's requested address and the address it loaded at, in the popup's order. The field is optional and additive, with no schema version change, so older files import as today. The captures of one file come from one run and carry the same list; the first capture's list is the one read. The list is the authority on page order, and on which pages failed.
- The walker already records links resolved to absolute addresses (`semantic.href` from the anchor's resolved `href`, and a text run's `href`). Links are matched to pages by origin and path, ignoring a trailing slash, the query and the fragment, against both a page's requested and loaded address, so a redirect within the site still matches.
- **Robustness.** A page loads with the run's existing load timeout (25 s, as for languages). A page whose load fails, times out, ends on another origin or is not an HTML page is left out and named at the end. The run keeps going for the rest. The run already holds the tab with its run page while it works; pages are captured in that same machinery, one after another.
- **Size.** The run already enforces the file and image limits. When adding a page would pass them, that page and the ones after it are left out and named, and the pages already captured are kept.

### Merge

- One merge for the whole site, made of every page's entries. Tokens and text styles are merged across all pages into one set of collections, as a page's devices are merged today; Device and Breakpoint modes are the run's, which are the same for every page.
- Named components are shared across all pages as they are across a page's devices today: occurrences are the same component by the name the page's code or markers give, and join a variant when they look like it. An occurrence that looks different from its variant stays plain layers and is counted, as now; a structure no variant can hold is not forced into one.
- Each page then gets its device frames' plans and its Responsive frame, as a single page does now.

### Links

- After the import, the plugin resolves each recorded link against the page it is on and matches its path, as the suggestions were matched, to an imported page.
- The interaction goes on the layer the link was recorded on: the element's frame, the text, or the instance when the whole occurrence is the link. A text run's link where the text holds other words too goes on the whole text.
- A link recorded on an element that the mapper folds into its parent goes on the layer that element became, or the text that holds its words. The link's target travels on the plan op of that layer, so the applier can find the layer when it adds interactions.
- A link inside a component's main is not given an interaction there, since its target depends on the frame; each instance's layer gets it. Whether Figma accepts an interaction on a layer inside an instance is to be measured first; where it does not, the instance itself gets it.
- Each page's Laptop frame, or its first device frame, becomes a prototype flow starting point named after the page; so does each Responsive frame.

## Approaches

- **A. One capture run, one file.** Chosen by the owner. The only way components are built once and links resolve reliably, because the plugin sees every page at the same time.
- **B. One file per page, combined in the plugin.** Each page captured by hand; the plugin merges files whose keys come from different documents. More work for the user, less reliable.
- **C. The plugin fetches the pages.** Ruled out: the plugin makes no network requests.

## Goals, non-goals, anti-goals

**Goals,** on Mainline (Next.js build) with Home, Pricing, About and FAQ ticked:

1. One run, one file; the import makes four Sections, one components Section and one set of collections.
2. The Button and every other named component exists once; every page's buttons are its instances.
3. In the prototype, clicking "Pricing" in the Laptop frame's navigation goes to the Pricing Laptop frame; the same from the Phone frame and from the Responsive frame.
4. Each page's frames look as that page imported alone would: the same layers in the same places, with the same values. Variable names and their order may differ from a single-page import, since the site's variables are merged across pages.

**Non-goals for this version:**

- Languages and several pages together.
- Crawling: only pages the user ticks or adds, from the current page's links or typed.
- Sitemaps. They are absent on the Next.js build; the navigation is the source. (Reading `sitemap.xml` can be added to the same list later.)
- Pages on another origin, and pages behind a login.
- Prototype interactions other than navigation: hover states, overlays, back.

**Anti-goals:**

- A page's frames that differ from what that page imported alone would give.
- An interaction that goes to the wrong page or the wrong kind of frame.
- A run that loses the pages it did capture because one page failed.

## Calls made by the author (owner may override)

- Suggestions come from the navigation, header and footer only, not every same-origin link on the page.
- The current page is always captured and comes first; the others follow in the popup's order.
- At most 10 pages per run.
- Languages and several pages are exclusive in this version.
- A link to a page that was not imported gets no interaction and is counted.
- One Figma page for the whole site, with the components Section below all page Sections. "New page" and "Current page" placement work as today: a new page is named after the site, and the current page takes the Sections beside what is there.
- Re-importing a site makes another set of Sections, as re-importing a page does today; updating an earlier import in place is out of scope.
- Flow starting points per page and frame kind.

## Left to the builder

- How the popup reads the links (a function injected like `findLanguages`) and stores the ticked list.
- The capture field that names the run's pages.
- How the site merge is put together from today's `mergeDevices`, and how the plugin is told which Section a set goes in.
- How a link layer is found again in Figma after the build (the op ids the applier keeps, or a field on the op).

## Stages

Each with its own plan, checked on Mainline.

1. **Capture several pages.** Popup list, the run over pages, one file, the failure lines. Check: one file holding four pages at three device widths each, which today's plugin imports as four Sections.
2. **One site in the plugin.** The pages screen, one merge across pages for tokens and components, one Figma page and one components Section. Check: goals 1, 2 and 4.
3. **Links.** Measure interactions on layers inside instances, then the interactions, flow starting points and report lines. Check: goal 3.
