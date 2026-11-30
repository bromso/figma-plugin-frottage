# Frottage responsive frame: results

Date: 2026-11-30. Design: `2026-11-30-frottage-responsive-frame-design.md`. Plans: `../plans/2026-11-30-frottage-capture-keys.md`, `…-modes-from-section.md`, `…-responsive-frame-first.md`.

## Stage 1: keys (PR #35, merged)

Every captured node has a `key` that is the same for one DOM element in every capture of a document, and each capture names its document. Checked in a browser at two widths with the walker injected anew each time. Not run with the real extension popup.

## Stage 2: modes from the section (PR #36, merged)

The shared components' section carries the widest frame's Device and Breakpoint modes; shared mains give theirs up and instances set none. Not checked in a real Figma import.

## Stage 3: a first frame, by copies and visibility

**What was built**

- **Mapper.** Plan ops carry their node's key while plans merge (`nodeKey`). `responsive.ts` lays every Breakpoint mode's page over the widest by key into one plan: a layer the same in every mode is shared, one only some modes have gets `visibleKey`, and one that differs is kept once per group of modes that agree, with the same rules again inside each copy. Every op names the mode it is built in (`buildMode`), and a layer standing for several modes is marked `keepLayout`. The frame's root binds its width to `breakpoint/width`; each distinct set of modes is one `show/<modes>` boolean. A device's page has the instances the frames share. An extra capture makes no frame and takes no part in components, so in its modes the page's named components are plain layers.
- **Plugin.** The frame is one more member of the device set, on the widest Breakpoint mode and no Device mode. Before a layer built in another mode, the applier verifies what is ready, switches the frame's mode and waits a turn. A layer hidden in its parent's mode is no part of what the parent lays out. A `keepLayout` layer that fails verification keeps its auto layout. At the end the frame is switched through every mode and its layers one and two levels below the root are compared with the page.
- **UI.** Option **Responsive frame**, on by default. Report lines for what is shared, what is kept per breakpoint, and what the check found.

**Measured in Figma (Desktop Bridge, 2026-11-30)**

- A boolean variable binds to `visible`, a frame's own width follows a variable by mode, and a wrapping row re-wraps.
- After a mode switch, children's sizes, places and visibility are current in the same turn. A hugging frame's own size is one turn behind (212 px read, then 204). The applier waits one turn after every switch.

**Mainline (debug merge of one page resized to 1512, 1300, 1100, 834, 700 and 390 px without a reload)**

| | |
|---|---|
| Modes in the frame | 6 (min 1400, xl, lg, md, sm, base) |
| Layers in the frame | 2,876 (the widest page: 383) |
| Shared by every mode | 2 (the root and the page) |
| Instances | 88 (the three devices' modes; the extras' modes hold plain layers) |
| Layers with a visibility variable | 31 |
| Mode switches while building | 29 |
| Variables | 250 (7 `show/…` and `breakpoint/width` are new) |

The device frames' numbers and report lines are the same with the option on and off (12 buttons look different; Button 1 size and CarouselItem 4 sizes follow the breakpoint).

Almost nothing is shared, as this stage's rule gives: `Main` has a fixed size that differs in every mode, so it is kept six times, and everything below it with it. `Footer` is shared by lg, xl and min 1400 with three of its parts kept per mode inside. Stage 4 is what shares: reconciling layouts and binding sizes and spacing.

**Not run**

- A real import in Figma. The checks the owner's import should show: a frame named `… — Responsive` after the devices; switching its Breakpoint mode changes its width and which `Main · <mode>` shows; component instances inside take the mode's sizes; the report's `Responsive frame:` lines.
- A capture with the real extension, which is what gives the file its keys.

## The owner's import (2026-11-30, a new capture with the extension, Desktop Bridge)

A real capture carried keys, and the import made the frame: 2,871 layers, 88 instances, `Responsive frame: 2 of 382 layers shared across 6 breakpoints.`, and no line from the per-mode check.

Checked in the file by switching the frame through all six modes:

- In `base`, `md` and `min 1400` the frame's size and its top layers' places and sizes equal the Phone, Tablet and Laptop frames exactly (390 × 9523, 834 × 6890, 1512 × 7408).
- In `sm`, `lg` and `xl` it shows the extra captures' layouts at 640, 1024 and 1280 px.
- Instances carry no modes of their own and follow the frame: the carousel arrows' icon is 32 px in `min 1400` and 24 px in `md` and `base`, the carousel picture 328 and 288 px.

Two report faults found there and fixed:

- `7 styles or variables could not be made or applied`: the seven `show/…` booleans. Figma throws on setting scopes on a boolean variable (`Invalid scope for this variable type`); they were made and bound all the same. Booleans now get no scopes.
- `Raw values left unbound` counted the Laptop's twice, once for the responsive frame. The frame's report no longer carries them.

## Stage 4: sharing

**What was built** (mapper only; the plugin already binds `sizeKeys` and `spacingKeys`)

- `unifyPages` asks a joiner (`layerJoiner` in `variants.ts`) for a layer's *shape*, what must be equal, and for the *merge* of a group's layers into one op with the values that differ by mode. Frames, pictures, vectors and instances leave out of their shape what a variable can hold; a text keeps its strict look.
- **Sizes.** Hug or fill in every mode binds nothing; a fixed size that differs binds; a mix of fill, hug and fixed becomes fixed with each mode's own size bound.
- **Gaps and padding** bind where they differ and no one token switches them for every mode.
- **Alignment** may differ in a mode whose children take up exactly the room on that axis; **direction** where the frame has at most one child.
- **A row in some modes and a column in others** is one wrapping row when each row fits on a line and no two of a column's children would; its children get fixed, bound widths.
- **A layer placed by its own x and y that moves** sits in a `<layer> · position` frame at its parent's corner, whose bound padding places it. Figma binds no layer's x or y.
- **A grid of one row or one column** lays out as a row or column where every cell is taken in order and filled.
- Layout variables are in Breakpoint only, `layout/<section>/<layer>/<width|height|gap|…>`, one value per mode; layers with the same values share one. Their room is reserved when layers join, so without room layers stay per layout.

**Mainline (the six keyed captures)**

| | Stage 3 | Stage 4 |
|---|---|---|
| Layers in the frame | 2,876 | 1,001 |
| Shared by every mode | 2 of 383 | 171 of 383 (45%) |
| Layout variables | 0 | 250 |
| Variables in all | 250 | 522 |
| Mode switches while building | 29 | 154 |

What is still kept per breakpoint: grids with another number of columns, rows and columns that do not fit a wrapping row, frames with auto layout in one mode and none in another, texts that wrap differently, and component instances in the extras' modes, where components are plain layers.

**Found by an independent review of stage 4 and fixed, each with a failing test first**

- A one-track grid was rewritten as a flow even with an empty cell or a child not filling its cell, which moved the children.
- Content that overflows its frame, and a wrapping frame's lines, counted as "fills the axis", so an alignment that matters was dropped.
- A layer at a negative x or y that moved along the other axis got negative padding.
- Without room for variables a merged layer kept the widest's values; it is now kept per layout.
- A row with a text that fills was made a wrapping row though nothing would wrap it.
- A column that does not fill its height became a wrapping row with centred lines.
- A vector resized out of proportion was bound and would stretch.
- Padding was bound on a frame that counts its stroke, which a plain variable does not allow for.
- Two vectors differing only in a hex colour compared as one; the per-mode check missed a layer hidden through its position frame.

**Known limits of stage 4**

- A gap that is the same value in every mode but bound to a token in only some keeps the first mode's token.
- A variable is named after the first layer that uses it, so a shared one can read `…/width` on a height.
- A row label that wraps on one device is compared more strictly than between device frames: more copies, not wrong ones.
- Forty variables are kept back for the frame's width and visibility booleans; a page needing more of those, with the layout variables at the limit, gets no frame.

**Not run:** a real import in Figma with stage 4. The plugin's per-mode check is what will say where a merged layer does not lay out as the page; expect some.

## After stage 4: the extra captures' breakpoints (2026-11-30)

Stage 4 was checked in a real import: in `base`, `md` and `min 1400` the frame's size, every text and every image sit where the device frames have them; the frame had 997 layers.

Three changes, all in `shareComponents` (`devices.ts`), asked for by the owner one after the other:

- **Instances in the extras' modes.** A second sharing pass runs with the extras among the inputs as entries that do not decide. Its only use for pages is `extraPage`: an instance stands where the main it names, and every main inside it or swapped into it, serialises the same in both passes, and each size such a main would show in the extra's mode is the extra's own. Anything else goes back to the layers it was captured as. The first pass is untouched.
- **Extras give bound sizes their own mode's value.** A size a main binds took the nearest wider device's value in an extra's mode; it now takes what the extra measured, where the extra has the very main. This runs with the responsive frame or without, so the variables are the same either way.
- **Sizes that differ only in an extra's mode** get a variable too, from the second pass.

Mainline (six widths): 751 layers in the frame (stage 4: 1,001), 242 of 383 shared by every mode (63%; stage 4: 45%). The carousel items are shared across all six modes; their size variables hold each extra's own measure (the picture's width 377.59 in `sm`, 275.19 in `lg`, 349.67 in `xl`). The device frames' layers, instance counts and report lines are unchanged.

An independent review of the first of the three found no way to make the device output differ with the option on and off, and one gap, now closed: a main nested inside an instance, or swapped into it, was not itself checked.

Known limits: an occurrence without its main's icon is not size-checked for its other layers (as between devices); with the variable room nearly used up, the second pass may not see a size the first bound.

Not run: a real import in Figma with these three changes.

## The 1–2 px drift of the carousel's pictures (2026-11-30)

In the owner's import with the extras' changes, carousel pictures 2 to 8 sat 1 to 2 px from where the Tablet and Laptop frames have them. Tracked down through the Desktop Bridge and the captures:

- The capture itself was off. For an element with a CSS transform the walker took `offsetWidth`, a whole number, so each slide was 324 px wide where the page has 324.47, at its true x.
- The device frames hid this: their carousel row fails layout verification, falls back to absolute positions and so keeps each slide's x.
- The responsive frame keeps the row's auto layout, as a layer that stands for several breakpoints must, so eight slides 0.47 px short add up.

Fixed in the walker: a transformed element's own size comes from its used width and height, to the fraction, checked against the offset size. On a new capture of Mainline the slides are 324.47 px wide and 324.47 px apart at 1512, and likewise at the other five widths; the report lines and the sharing are unchanged. It needs a new capture to take effect.

## Texts (2026-11-30)

**Measured first.** On Mainline 25 of the 64 layers still kept per breakpoint at the top were texts, in seven groups: four differing only in width, line count and wrapping, three also in font size and line height (a heading at 60, 48, 36 and 30 px), where the wide breakpoints linked a text style and the narrow ones did not. In Figma (Desktop Bridge): a range's `fontSize` and `lineHeight` bind to a number variable and follow the frame's mode, a text's width binds and its height reflows, and binding a range's size on a styled text unlinks the style.

**What was built**

- A text's shape no longer holds its size, line height, tracking, width, line count or wrapping, nor its text style. Its font, colour, decoration, case, alignment and where its runs break still must match.
- Per run, a size, line height or tracking that differs binds to a `layout/…/font-size`, `…/line-height` or `…/letter-spacing` Breakpoint variable (scoped to that use). A run whose style every mode links and that switches by breakpoint binds nothing. Where a size differs, a style only some modes link is left off and counted: `Responsive frame: n texts set at another size by breakpoint have no text style there.`
- Width: a text that hugs its words everywhere binds nothing; one that fills everywhere fills; otherwise it is a fixed width bound per breakpoint and wraps at it. The plugin does not widen such a text to its captured line count, since the variable sets the width.
- A layer placed by x and y sits in a `· position` frame at its furthest-up-left place in any mode, its padding the difference: a slightly negative place, which a text's leading gives, no longer keeps it apart.

**Mainline (the six captures of the drift fix)**

| | Before | After |
|---|---|---|
| Layers in the Responsive frame | 743 | 686 |
| Shared by every breakpoint | 242 of 383 (63%) | 262 of 383 (68%) |
| Texts kept per breakpoint | 25 | 0 at the top (centred texts that move stay per breakpoint) |
| Texts left without their text style | — | 1 |

**Known limit, measured:** a shared text's width is each breakpoint's captured width. Inter, which Figma uses for the page's dmSans, sets wider. On Mainline's 45 wrapped texts in the device frames, set at their captured width in Figma, 11 break onto one more line than the page had, 33 keep their line count and one needs fewer. The device frames widen such texts; the Responsive frame now does too (below).

**The owner's import (Desktop Bridge):** 120 texts shared, every font size right in `base`, `md` and `min 1400`, frame sizes equal to the device frames; 5 of the shared texts came out one line taller than the page (1 in `min 1400`, 1 in `md`, 3 in `base`) and, their containers having bound heights, overflowed into what follows.

**Widening fix (the owner reversed the width call):** each shared text whose width a variable holds now has a width variable of its own and its captured line count per breakpoint (`fitLines`). When the plugin switches the finished frame through every breakpoint, it widens each such text there 1% at a time, up to the device frames' limit, until it has the page's lines again, writing the widened width into that breakpoint's value of the text's variable. Measured in Figma first: a text follows a change to its width variable's value in the same turn. A text that still has more lines is counted under "Text blocks that wrap differently".

In the owner's next import `md` and `min 1400` had no text taller than the page; `base` still had three. Two filled their parent in every breakpoint and so had no width variable to widen; one filled its parent on the Phone only, where its variable held the width of its lines (217 px) instead of the room it fills (322 px). Now every text that does not hug its words in every breakpoint has a width variable of its own, and in a breakpoint where it fills its parent the value is the room the parent gives it. Mainline: 289 layout variables (was 257), 553 in the file.

**Found by an independent review and fixed:** a style that switches by breakpoint but only some modes link was kept, which in the other modes would hold its own size (a regression); words of another length split a single-run text per mode instead of being shared and counted; a centred or right-set text that moves would grow from its left in its position frame and now stays per mode; texts are counted once in the style line, not once per run. Not changed: two runs that share a variable name it after the first (cosmetic).

**Not run:** a real import in Figma.

## Found by an independent review and fixed

- **Extras changed the device frames.** They first took part in component sharing, which could add size variables, a report line and `sizeKeys` to the shared mains. They no longer take part: an extra's page is plain layers, and a test holds the device frames, components, report and variables equal with the option on and off.
- **Variables off gave a stacked frame**, every breakpoint showing at once. No responsive frame is made then, and the option is greyed out.
- **A mode was wrongly left out as differing too much**, because keys were counted after components, where one instance stands for many layers. They are counted before.
- **Images that are another file in some mode** are shared, showing the widest's; they are now counted in the report as texts are.
- `mapCapture` no longer leaves keys on its ops, the progress no longer counts past the last file, and a frame that could not be put back on its widest mode is reported.

## Known limits

- In an extra capture's modes (`sm`, `lg`, `xl` on Mainline) the page's named components are plain layers, not instances.
- Only the root's width is bound. A root that does not hug its content keeps the widest mode's height.
- A layer standing for several modes with a hidden child is never truly verified while building; the frame's check at the end is what reports it.
- A single-mode copy that fills its parent is verified before later siblings arrive, so it may fall back to absolute positions.
- Mode switches while building grow with the number of sibling copies times modes; Mainline needs 29 because it splits near the top.
- A node without a key is paired by its place under its parent, which can pair two different elements. The walker keys every node, so this needs a hand-made capture.
- If the shared components' section refuses its modes, instances in the frame stay on the widest breakpoint.

## Rulings made while building

- A key under another parent in some mode is not searched for: it comes out as a layer present in some modes in each place, shown per mode. The design said the smallest layer holding the difference is kept per layout; this costs less and looks the same.
- The root is always one layer; a mode whose children come in another order there has them beside the others', shown in that mode.
- A mode's page is its page before structural components. With components on and no component named by the page's code, a capture's plan holds structural components only and gives no such page, so that mode is left out.
- A layer standing for several modes is never put back to absolute positions when verification fails; the frame's own check reports what is off.
- Check sections are the layers one and two levels below the root.
