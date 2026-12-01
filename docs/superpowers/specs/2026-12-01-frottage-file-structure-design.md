# Frottage file structure: design

Date: 2026-12-01. Status: proposed, waiting for the owner's approval.

## Why

An import should leave a file organised the way a designer organises one: a page per device holding the site's views and their journey, and pages that document the design system the import made. The owner's template (Figma file `ruHISmg60DrvHxXJm266mO`) shows the layout.

Today an import puts everything on one page, named after the site (or the open page). Each web page is a section holding all its device frames and the Responsive frame, and the components sit in a section beside them.

## Decided by the owner (2026-12-01)

- **The page list, in order:**
  - `PROTOTYPE`
  - `↔️ Responsive` ("Responsive at the top")
  - `📺 TV`, `🖥️ Desktop`, `💻 Laptop`, `📱 Tablet Portrait`, `📱 Tablet Landscape`, `📱 Phone Portrait`, `📱 Phone Landscape`, `⌚️ Watch`
  - `---`
  - `ELEMENTS`
  - `🧩 Components`, `🎨 Palette`, `🔠 Typography`, `⚛️ Icons`, `📏 Spacing`, `⬜ Border radius`, `📐 Device`
- **Matching by name:** an import fills the pages the file already has, matched by name. Missing pages are created.
- **Palette:** each colour swatch is shown in every Color Mode, side by side.
- **Approach A:** the import plans the element pages as ordinary layers bound to the variables and styles it made, and the plugin builds each frame directly on its target page. Nothing is moved after it is built.

## What the user gets

- **Device pages:**
  - Each device page holds one section per captured web page (a "view"), named after the page's path (`/`, `/pricing`). Each section holds that view's frame at that device's size.
  - Views sit left to right in site order, home first.
  - The page's prototype starts at home, and its links lead to the views on the same page. Figma can't link across pages, so each device is its own journey.
- **Responsive page:** one Responsive frame per view, also with its own journey.
- **Components:**
  - `🧩 Components` holds every main component and variant set. The instances on all the device pages use them.
  - `⚛️ Icons` holds the icon components: those used as instance-swap icons, and any main that is a single vector.
- **Element pages:**
  - `🎨 Palette`: one row per colour variable, grouped by collection. Each row has one column per Color Mode (Light, Dark, …), and each column is a frame set to that mode, so a swatch is the variable itself switching. Raw Palette variables, which have one mode, show one column. Each swatch is labelled with the variable's name and its value in that mode.
  - `🔠 Typography`: one sample line per text style, with its name, font, size and line height.
  - `📏 Spacing`: a bar per spacing variable, its length bound to the variable, with name and value.
  - `⬜ Border radius`: a square per radius variable, its corners bound to the variable, with name and value.
  - `📐 Device`: a frame per device mode, sized by the Device and Breakpoint variables, with the device's name, width and breakpoint.
- **Label pages:** `PROTOTYPE`, `---` and `ELEMENTS` are empty label and divider pages. Frottage creates them when missing and never puts anything on them.
- **Importing again:**
  - New views land below what a page already holds; nothing is changed or deleted.
  - An element page that already has Frottage's content for these variables gets a fresh copy below, as an import made today does.
- **What gets pages:** only devices that were captured get a page. The element pages appear when the import made what they show: a page with nothing to show (no icons, say) is not created.

## How it works

### Matching pages by name

- A page matches when its name, with emoji, extra spaces and case removed, equals the target's: `💻 Laptop` matches `laptop`, and `📱 Tablet Landscape` matches the extension's `Tablet landscape`.
- The device id from the capture (`tv`, `desktop`, `laptop`, `tablet-landscape`, …) picks the target name.
- A created page takes the template's name with its emoji. It is inserted after the last existing page that comes before it in the list above, so a partly built file keeps the template order.

### Placement

- A new placement, **File structure**, joins "New page" and "This page" and becomes the default:
  - existing users keep the placement they chose;
  - the default only applies to a domain or user with no stored choice.
- "New page" and "This page" keep today's layout.
- An import with one device and one page, or an older capture without devices, uses the device page for its device. Without a device, it uses the open page, as today.
- Dark, language and other versions that are modes of one frame stay one frame. Version sets made as separate copies (no layers) sit beside each other in the view's section, as today.

### Building frames on their pages (plugin)

- `beginDeviceSet` resolves the page per member instead of once per set. `ImportMeta` gets the page target: device id, `responsive`, or an element page.
- Each section is created on its target page, at the page's next free row below existing content.
- Section modes (Color Mode, language) and frame modes (Device, Breakpoint) are set as today.
- Mains are built on `🧩 Components` (icons on `⚛️ Icons`), in a section per site, before the frames that use them.
- **Flows:** `addInteractions` runs per device page. Each page gets one flow starting point, named after the site and device (`example.com — Laptop`), at the home view. The reactions are as today.
- **Cancel** removes what this import made on every page it touched. It also removes the pages it created, after moving the user back to the page they were on.
- Pages are loaded with `loadAsync` before use, as `dynamic-page` requires.

### Element pages (mapper and UI)

- A new mapper module plans each element page as ordinary ops: frames, texts and rectangles, bound by `colorKey`, `spacingKeys`, `radiusKeys`, `sizeKeys` and text style keys to the variables and styles the merged layers hold. They are planned from `PlanLayers` and the text styles after the site merge, so every page's tokens are in.
- Palette columns are frames with a `modes` field the applier sets (`setExplicitVariableModeForCollection`), as it does for sections.
- The plugin builds these plans like any frame, on their pages, after the views.

## Approaches

- **A. Plan the element pages, route frames by page (chosen).** It reuses the mapper's binding and the applier's building. It's testable in the mapper with no Figma, and nothing is moved after it is built.
- **B. Import as today, then move nodes to pages.** Least new code, but every flow and starting point has to be redone, it's slow on big sites, and a cancel leaves things half moved.
- **C. The plugin draws element pages itself.** It's only testable against the fake Figma, and every look decision sits in sandbox code.

## Goals, non-goals, anti-goals

**Goals,** on the 5-page Mainline site with Laptop, Tablet portrait and Phone portrait, Light and Dark:

1. Into the owner's template file:
   - every view lands on its device page;
   - the Responsive frames land on `↔️ Responsive`;
   - the mains land on `🧩 Components`;
   - no new page is created except missing element pages.
2. Into an empty file: the page list above, in that order, with only captured devices.
3. Present on `💻 Laptop` starts at `/` and follows a nav link to another view on the same page.
4. `🎨 Palette` shows Light and Dark columns, and switching a column's mode is the variable's own value.
5. Cancel mid-import leaves the file as it was.

**Non-goals:**
- linking across device pages;
- moving or replacing frames from earlier imports;
- documentation styling beyond clear, aligned labels;
- a page per language.

**Anti-goals:**
- an import that rearranges or renames the user's own pages;
- frames moved after they are built;
- an element page that shows copied values rather than bound variables.

## Calls made by the author (owner may override)

- Responsive page name `↔️ Responsive`, first under `PROTOTYPE`. The new element pages are named `📏 Spacing`, `⬜ Border radius` and `📐 Device`.
- Matching ignores emoji, case and extra spaces.
- File structure becomes the default placement for new users; existing choices are kept.
- Missing pages are created in template order. Devices not captured get no page, and element pages with nothing to show are not created.
- Re-imports add below and never replace.
- One section per view on each device page, named by path.
- Icons are mains that are instance-swap targets or a single vector.

### Settled after the builder check (author's calls)

- **Build order:** mains are built first, once per import, on `🧩 Components` (icons on `⚛️ Icons`), in one section named after the site. The frames on every device page come after, as the first device set builds the shared mains today. A re-import adds a new section below; it doesn't reuse an earlier one.
- **Cancel:**
  - removes every section this import made, on every page;
  - removes the pages it created (after moving the user back);
  - removes variables and styles as cancel does today.

  Pages and content that were there before are never touched.
- **Views:**
  - Sections on device pages and on `↔️ Responsive` are named by path (`/pricing`).
  - Two sites in one file are told apart by their flow names (`site — device`) and by sitting in separate rows.
  - Version sets made as separate copies sit side by side in the view's section.
- **Matching edge cases:**
  - The first page in page order that matches wins. A user's page named `Components` counts as `🧩 Components`, as asked.
  - `PROTOTYPE`, `---` and `ELEMENTS` match the same way (`---` by its exact text).
- **Creation order:**
  - A missing page goes right after the nearest existing page that comes before it in the template list.
  - With none, it goes after the user's last page.
  - The user's other pages keep their places.
- **Element page data:**
  - only the variables and text styles this import made or reused for its own layers, never other variables in the file;
  - an element section carries plugin data naming the import, so a re-import can tell which sections are Frottage's, and it still adds a fresh copy below.
- **Icons:** the mapper knows them, since a main is an icon when it is the target of an instance-swap property or its only content is one vector. The mapper marks them, so the applier routes them without measuring.
- **Default placement:** File structure becomes the default for everyone. A stored "This page" or "New page" is kept only when the user picked it in the placement control; the stored value records that it was picked.
- **Responsive:** whenever an import makes a Responsive frame (several breakpoints), it goes to `↔️ Responsive`; otherwise that page isn't created.

## Left to the builder

- Swatch, sample and label sizes, and spacing between rows.
- The exact name normalisation (which characters count as emoji).
- How the stages split the applier change.

## Stages

1. **Pages and routing:** placement, name matching, page creation in order, views on their device pages, Responsive on its page, per-page flows, cancel across pages.
2. **Components and Icons pages:** mains routed to their pages.
3. **Element pages:** the Palette (by Color Mode), Typography, Spacing, Border radius and Device plans.
