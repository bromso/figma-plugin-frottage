# Frottage responsive frame: design

Date: 2026-11-30. Status: proposed, waiting for the owner's approval. A builder check was run on 2026-11-30; its questions are answered in the text. Stage 3 ("Responsive single frame") of `2026-11-03-frottage-intent-design.md`. Builds on `2026-11-04-frottage-devices-themes-languages-design.md` (Device and Breakpoint collections, one frame per device) and `2026-11-17-frottage-breakpoint-sizes-design.md` (sizes bound to Breakpoint variables in component mains).

## Why

An import today gives one frame per captured device. They share tokens and components, but each is a separate layer tree: a change to the page has to be made three times, and nothing shows how the layout responds between sizes.

The intent design asks for one frame that behaves like the coded page: switch its Breakpoint mode and widths, spacing, type and visibility change. The owner decided on 2026-11-30:

- The responsive frame is **added next to** the device frames. The device frames stay as they are, as the faithful reference.
- Where a part cannot switch by variable, **the smallest part that differs** is kept once per layout and shown by breakpoint. Whole sections are not duplicated when only a row inside them differs.
- Layers are matched across widths **by identity**: the capture gives every element one id for the whole run, so the same element is known at every width.

## Measured

**In Figma, through the Desktop Bridge (2026-11-17 and 2026-11-30).**

- A frame's own `width` bound to a number variable follows the frame's mode: switching the mode resizes the frame and its auto layout reflows.
- A horizontal auto-layout row with wrap, in a parent that narrows by mode, wraps its children onto more lines. A row that becomes a column on a narrow screen can therefore be one layer.
- `visible` bound to a boolean variable hides a layer by mode and takes it out of its parent's auto layout.
- `width`, `height` and `minWidth` bind on frames, rectangles and nested instances. Binding `width` on a child that fills its parent makes it fixed.
- **An instance follows the mode of the frame it is in only when its main has no explicit mode of its own.** A main that gets its mode from its section leaves its instances free; a main with an explicit mode holds every instance to that mode unless the instance sets its own. Today the plugin sets explicit Device and Breakpoint modes on each shared main.
- Layout direction, wrap on or off, alignment, hug/fill/fixed sizing, a grid's column count and a layer's x and y do not bind to variables (intent design, and the Figma plugin API).
- Unverified: sizes read in the same call right after a mode switch looked one step behind for an instance's root. To be measured before the per-mode check below relies on such reads.

**On Mainline (Laptop 1512, Tablet portrait 834, Phone portrait 390; layers outside component mains; a script over the merged plans, pairing by structure, so an estimate).**

| How a difference between Laptop and Phone is treated | Layers shared | One frame holds |
|---|---|---|
| Any difference that cannot bind means a duplicate | 28 of about 330 | 641 (the two frames: 669) |
| Alignment that changes nothing visible counts as the same | 40 | 629 |
| A hug/fill/fixed difference becomes a bound size as well | 158 | 511 |

What then still cannot switch: about 5 containers that change direction or become a grid, and about 31 groups present on one device only (the desktop navigation and the menu button, for example).

**In the extension.** Every width of one run is captured in the same tab by resizing the window, with no reload (`viewport-run.ts`). Another language is another address, loaded into the tab, so it is another document.

## What the user gets

- One more frame in the page's Section, named `<page title> — Responsive`, after the device frames. Its width is bound to a Breakpoint variable, and it opens on the widest mode that has a capture.
- Switching the frame's **Breakpoint** mode re-lays the page for that range: widths, heights, padding, gaps and type sizes follow their variables, layers that exist only in some ranges show and hide, and component instances show that range's sizes.
- The frame covers **every Breakpoint mode that has a capture**, device or extra. A mode without a capture shows the nearest wider mode's layout, as tokens already do.
- The report says how much is shared and names every part kept per breakpoint, and it says where the frame did not match the page in some mode.
- A new import option, **Responsive frame**, on by default, with the other options. Off, the import is exactly today's.

## How it works

### 1. One id per element for the whole run (extension, capture)

- Every captured node carries a `key`: the same value for the same DOM element in every capture of one run. Text nodes and pseudo-elements take their parent's key plus their place.
- Each capture of a run carries the run's id, so the importer knows which captures share keys.
- A capture without keys, or captures from different runs, make no responsive frame. The report says: `This file was captured before responsive frames existed, so none was made. Capture the page again to get one.`
- Keys are for matching only. They are not shown and are not in the finished plan.

### 2. Mains take their modes from their section (plugin)

- The components Section carries the widest device's Device and Breakpoint modes. Mains no longer set their own.
- Instances in a device frame then read their frame's modes without any of their own, and instances in the responsive frame follow its mode when it is switched.
- On a re-import that reuses a set Frottage made earlier, its mains' explicit Device and Breakpoint modes are cleared.

### 3. One tree from all captures (mapper)

The widest capture's tree is the base. Every other mode's capture is laid over it by key.

- **Present in every mode, same parent, same order among siblings:** one shared layer. The parent is the nearest layer above it in the plan that has a key, so a collapsed wrapper does not count as a move. Order is compared among the layers both modes have.
- **Present in some modes only:** one layer with its `visible` bound to a boolean that is true in those modes. It sits where the page's own order puts it.
- **Another parent or another sibling order in some mode:** that cannot switch. The smallest layer that contains the difference is kept per layout (below).
- **A component instance that is another component, or the same with other properties, in some mode:** kept per layout, as instances are cheap.

For a shared container, each mode has the auto layout the importer worked out for it from that mode's positions. These often differ only because a guess was free: a child that fills its parent sits the same whether its parent is centred or left-aligned.

- **Reconcile.** One layout is chosen for all modes when, with each mode's sizes, it puts every child where that mode's capture has it, within 1 px. The widest mode's layout is tried first, then each other mode's.
- **Wrap.** Where a row in wide modes is a column in narrow ones, a wrapping row is tried as well.
- **Otherwise the container cannot switch**, and it is kept per layout.

What differs in value on a shared layer binds:

- **Sizes.** A fixed width or height that differs by mode binds to a variable. A layer that hugs or fills in every mode binds nothing. A layer that fills in one mode and is fixed in another becomes fixed with a bound size.
- **Padding and gaps** bind to a variable when they differ and no token already switches them.
- **Type, colour and radius** already follow their tokens and text styles.
- **Text** that differs for the same key keeps the widest mode's and is counted in the report.

**Kept per layout.** The layer exists once per distinct layout, each named `<layer> · <modes>` (`Navigation · base–md`, `Navigation · lg–min 1400`), with `visible` bound to its modes. Two modes have the same layout for a layer when laying one over the other by key finds nothing in it that cannot switch, under the rules of the stage being built. Modes are grouped from the widest down; a group need not be neighbours (`base, lg`). Inside a copy the same rules apply again across the modes it covers. A layer under a parent without auto layout whose x or y differs by mode is kept per layout too.

### 4. Variables

- **Modes.** Tokens switch by Breakpoint; Device holds only the reference width and height. The Responsive frame sets a Breakpoint mode and no Device mode. The components Section carries the widest device's Device and Breakpoint modes. Device frames already set both on themselves and keep doing so.
- **Frame width:** `breakpoint/width` in Breakpoint, the capture width of each mode.
- **Layout sizes and spacing:** one Breakpoint variable each, with a value per mode, named `layout/<section>/<layer>/<width|height|gap|padding-…>`. Layers bind to it directly.
- **Visibility:** one Breakpoint boolean per distinct set of modes, named `show/<modes>` (`show/base–md`), shared by every layer and copy with that set.
- At the 1,000-variable limit a value keeps the widest mode's and the report counts it, as today.

### 5. Build and check (plugin)

- The frame is built as a device frame is, from its own plan, after the device frames.
- A text in the frame binds to the Language variable of the device frame's text that has the same key. Languages are still paired with device frames as today, by structure, since another language is another document with other keys. A text that only an extra capture has stays unbound.
- After the build the plugin switches the frame through each mode that has a capture and compares every top-level section's position and size with that mode's capture. A section more than 2 px off is named in the report: `Responsive frame: in md, Pricing is 14 px taller than on the page.` It ends on the widest mode. If sizes cannot be read reliably after a switch, even after yielding, that mode is reported as `Responsive frame: not checked in md.` and never passed silently.
- Report lines: `Responsive frame: 158 of 330 layers shared across 6 breakpoints.` and `Kept per breakpoint: Navigation, Feature grid, …` (up to 10 names, then a count).

## Approaches

- **A. Match layers by structure**, as the device merge does today. Works on existing files. A guess: where a section gains or loses a layer, later layers can pair wrongly, and in one frame a wrong pair shows as wrong content after a mode switch. Not chosen.
- **B. Match by identity.** Chosen by the owner. Exact, and an element missing at a width is known to be hidden there. Needs a new capture.
- **C. Translate the site's media queries.** Stylesheets are often unreadable across origins, and the cascade is hard to replay. Dropped.

For the duplicates: the smallest part that differs (chosen) against whole sections (easier to read, about twice the duplication).

## Goals, non-goals, anti-goals

**Goals.** On Mainline with the default devices and the extra breakpoint captures:

1. Switching the Responsive frame from the widest mode to `base` changes widths, spacing and type, shows the menu button and hides the desktop navigation (check 3 of the intent design).
2. In every mode with a capture, no top-level section is more than 2 px from the page, or the report names it.
3. At least 40% of the page's layers outside component mains are shared across all modes.
4. Component instances in the frame show each mode's sizes.
5. The device frames, their report numbers and a single-device import are unchanged, apart from mains no longer carrying their own modes.

**Non-goals.**

- Replacing the device frames, or a frame for files captured before keys.
- Pages that render different elements by script at different widths: they get copies per layout, not shared layers.
- Layout between captured widths (a frame dragged to 1000 px wide): only the captured modes are checked.
- Languages: the frame's texts bind to Language as a device frame's do, from the page's own language captures.
- Hover variants, prototype links and accessibility annotations on the frame.

**Anti-goals.**

- A frame that is right in the widest mode and wrong in another without the report saying so.
- A layer or text of the page missing from the frame in the mode where the page shows it.
- Any change to what the device frames look like.

## Calls made by the author (owner may override)

- **Layout variables live in Breakpoint only**, one variable with a value per mode, without the Spacing raw values and Theme token that tokens and component sizes use. Mainline needs about 55 sizes for two devices; with six modes the three-tier form costs eight variables each, which alone is close to half the 1,000-variable limit. They are layout measurements, not design tokens. This departs from the owner's three-tier collections for this one group.
- The frame covers extra captures' modes, not only devices'.
- The frame comes last in the Section and opens on the widest captured mode.
- The option is on by default.
- Mismatch tolerance: 1 px for choosing a layout, 2 px for the report.
- On a re-import, explicit Device and Breakpoint modes are cleared only on mains Frottage made itself (tagged as its own), even if the user edited them since.
- When under half of a mode's layers have a key the widest capture also has, that mode is left out of the frame and the report says so. When that leaves fewer than two modes, no frame is made.

## Left to the builder

- How a key is made and kept between the captures of a run (a property on the element, a map in the content script's world, or other), measured in Chrome first, and its form in the capture schema.
- How keys travel from capture nodes to plan ops, given that the walker collapses wrappers.
- The layout model used to test whether a layout reproduces a mode's positions.
- The order of trying layouts beyond what is stated, and how sibling order is compared.
- How the plugin reads sizes reliably after a mode switch.
- Names where two layers would get the same variable name.

## Stages

Each gets its own plan and is checked on Mainline.

1. **Keys.** The extension and walker give every node its run-wide key; the schema carries it. Check: the three device captures and the extras of one run share keys for the same elements.
2. **Modes from the section.** Mains lose their explicit modes. Check: a Mainline import looks as before, and an instance placed by hand in a frame of another mode follows that frame.
3. **A first frame, by copies and visibility only.** One tree by key, visibility booleans, parts kept per layout, the frame's bound width, the option, the build, the per-mode check and the report. No reconciling and no new bound sizes yet. In this stage a layer is shared only when its plan op is the same in every mode, compared as component occurrences are compared across devices: a value a token already switches by Breakpoint counts as the same, and so does a size the layer hugs or fills. Any other difference keeps the smallest layer containing it per layout. So little is shared, but every mode is right, and widths change through the frame's bound width, the tokens and the copies. Check: goals 1, 2, 4 and 5.
4. **Sharing.** Reconcile layouts, the wrapping row, bound sizes and spacing. Check: goal 3, with goal 2 still holding.
