# Frottage accessibility annotations: design

Date: 2026-12-01. Status: proposed, waiting for the owner's approval. A builder check was run on 2026-12-01; its questions are answered in the text. Stage 5 ("Accessibility as annotations") of `2026-11-03-frottage-intent-design.md`, check 7: "Contrast and focus-order annotations are present and match the site."

## Why

The imported file is a handoff spec. A developer opens it in Dev Mode and builds the page from it, and should ship it accessible. The annotations are the accessibility part of that spec: what each control is called and what it does, the order focus moves in, which states it has, which colour pairs must meet contrast, and where the captured site falls short.

## Decided by the owner (2026-12-01)

- **Readers:** developers building the page, so they ship it accessible.
- **Where the site falls short, flag it as an issue** rather than copying the mistake into the spec.
- **Every device frame** (Laptop, Tablet, Phone, …) gets annotations for its own width. The Responsive frame gets none.
- **Approach A:** the capture records what the page's markup states; the mapper computes names, roles, focus order and issues as browsers do; the plugin writes the annotations. No new extension permission.
- **Contrast is rated in every Color Mode the file has,** in one label (`Contrast: Light 7.1:1 · Dark 2.9:1, fails AA in Dark`); a failure in any mode is an issue.

## Measured (2026-12-01, Desktop Bridge, owner's account)

- `figma.annotations.addAnnotationCategoryAsync({ label, color })` makes a category; removing it works.
- `node.annotations = [{ label, categoryId }]` is accepted on a frame, a text, an instance, a layer inside an instance (the main stays unannotated) and a component main. `properties` (such as `{ type: "width" }`) is accepted too.
- The owner's plan allows annotations. Other plans are not measured; see Robustness.

## What the user gets

In each device frame, these layers carry an annotation, each in its own plugin-made category:

| Category | On | Label, for example |
|---|---|---|
| **Role and name** | links, buttons, form fields, other focusable or interactive controls; landmarks (navigation, main, header, footer, search, form, region with a name) | `Button: Get started` · `Link: Pricing → /pricing` · `Navigation: Main` |
| **Images** | images and `role="img"` SVGs | `Image: Team at work` · `Image: decorative` |
| **Headings** | `h1`–`h6` and `role="heading"` | `Heading 2` |
| **Focus order** | every focusable element shown at that width | `Focus 7` |
| **State** | controls with a state at capture time | `Expanded: no` · `Checked` · `Disabled` · `Current page` |
| **Contrast** | each text that fails in some mode, and each text over an image or gradient | `Contrast: Light 7.1:1 · Dark 2.9:1, fails AA in Dark (needs 4.5:1)` · `Contrast: over an image, check by hand` |
| **Issues** | where the site falls short | `Icon button has no accessible name. Add one.` |

One layer can carry several annotations (a nav link has Role and name, Focus order and maybe State).

The report gains one line per frame kind, for example `Accessibility: 148 annotations on Laptop.`, and the issues per page counted by page element (a missing alt is one issue however many device frames show it; a shared header's shortfall counts once per page), listed by kind with counts, and how many texts pass contrast in every mode.

### Issues, in this version

1. An image that isn't decorative with no alt text (`<img>` without `alt`; `alt=""` is decorative and fine).
2. An interactive element with no accessible name (an icon-only button or link).
3. Text below WCAG AA contrast: under 4.5:1, or under 3:1 for large text (at least 24 px, or 18.66 px bold).
4. Something that acts like a control but isn't one: a non-interactive element with `cursor: pointer` and no role, no `tabindex` and no interactive ancestor.
5. A heading level skipped (an `h4` after an `h2`), or no `h1` on the page.
6. A positive `tabindex`, which reorders focus.
7. No `main` landmark on the page.

Each issue's annotation says what to do, in one sentence.

## How it works

### Capture (extension and walker)

The capture records, per element, what the markup and the browser state, with no new permission:
- `tabindex` as written, and whether the element can take focus (`el.tabIndex >= 0` for natively focusable elements, or an explicit `tabindex`), and whether it is shown (already known).
- `aria-labelledby` resolved to the referenced elements' text, `aria-describedby` likewise, `title`, and the `<label>` text of a form field.
- States: `aria-expanded`, `aria-checked` / `checked`, `aria-selected`, `aria-pressed`, `disabled` / `aria-disabled`, `aria-current`, `required`, `aria-invalid`.
- `cursor: pointer` (for issue 4).
- `role`, `aria-label`, `alt`, heading level, landmark and `href` are captured already.

All fields are optional and additive; the schema version does not change, and older files import without accessibility annotations and a report line saying so.

### Mapper

- **Role:** the explicit `role`, else the element's implicit role (an `<a href>` is a link, `<button>` a button, `<input type=checkbox>` a checkbox, `<nav>` navigation, …), from a fixed table in the mapper.
- **Name:** in the order of the accessible name computation: `aria-labelledby` text, `aria-label`, a form field's label, `alt` for an image, the element's own text content for roles that take their name from content (link, button, heading, …), `title`.
- **Focus order:** elements with a positive `tabindex` first, by value then document order, then the rest of the focusable elements in document order; only those shown in that frame.
- **Contrast:** a text's colour against the nearest solid background below it (its own and its ancestors' fills, composited with opacity), in each Color Mode of the frame's layers: a colour bound to a variable takes that mode's value through its aliases, a colour set directly rates the same in every mode. Behind a text is everything painted at its middle before it: its parents and the siblings under them, not only its parents. A text over an image isn't rated; its annotation says `Contrast: over an image, check by hand`, which is not an issue. A gradient is rated against each of its stops (refined while building stage 2, as gradients sent most of Mainline's hero to a person): the text passes or fails when it does against every stop, and is `Contrast: over a gradient, check by hand` otherwise. Passing texts get no annotation; the report counts them.
- Each annotation travels on the plan op of the layer it belongs to (`a11y` on the op: a list of `{ category, label }`), like links do. An element folded into another layer gives its annotations to the layer it became. An instance carries its occurrence's annotations by child-index path, as it carries links.
- **Page-level issues** (no `h1`, no `main`) go on the device frame itself.
- A layer inside a component's main gets none: every instance's layer carries its own, since names and focus numbers differ per instance.

### Plugin

- Makes the seven categories once per file, reusing ones it made before (by plugin data), with fixed colours.
- Writes each annotation on its layer as the frame is built; inside an instance, on the instance's layer by path.
- Device frames only; the Responsive frame's ops carry none.
- An option **Accessibility annotations**, on by default; off, an import is exactly as today.

### Robustness

- A plan or file where Figma refuses categories or annotations: the import goes on without them, and the report says `Accessibility annotations couldn't be added in this file.` once.
- An annotation Figma refuses on one layer is counted and reported, not fatal.
- Very large pages: annotations are written in the same batches as their layers, so they count against the same time slices.

## Approaches

- **A. Compute from the markup (chosen by the owner).** No new permission; testable here; names follow the spec's rules, so rare edge cases may differ slightly from Chrome's own result.
- **B. Chrome's accessibility tree through the debugger API.** Exact names and roles, but a new "debugger" permission, a visible "is debugging this browser" bar, and stricter store review.
- **C. Tab through the page for real.** True focus order including script-managed focus, but slow, needs the same permission and changes the page while capturing.

## Goals, non-goals, anti-goals

**Goals,** on Mainline (Laptop, Tablet portrait, Phone portrait):

1. Every link, button and form field in each device frame has a Role and name annotation that matches what the page shows.
2. Focus order numbers follow the page's tab order at that width: the Phone frame numbers its menu button where the Laptop numbers its nav links.
3. Contrast annotations match a manual check of five sampled texts per frame, in Light and in Dark, within 0.1 of the ratio.
4. Every issue the annotations raise is a real shortfall of the page (no false positives in a manual review of the Laptop frame).

**Non-goals for this version:** focusable elements out of view as an issue; keyboard traps and script-managed focus; live regions; colour contrast of non-text elements (icons, borders); motion and timing; screen reader announcements; fixing the page.

**Anti-goals:** an annotation that tells a developer to reproduce a shortfall without flagging it; annotations that change how a frame looks or lays out; an import that fails because annotations couldn't be added.

## Calls made by the author (owner may override)

- The seven categories and their names; Issues as its own category.
- What gets annotated (only what a developer acts on), not every layer.
- The issue list above, and that a text over an image is "check by hand", not an issue.
- Large text thresholds per WCAG (24 px, or 18.66 px bold).
- Instances carry their own annotations; mains carry none, and variant mains carry no State (the page's instances do, as captured).
- Contrast annotations only on texts that fail in some mode, and on texts over an image or gradient; passes are counted in the report only.
- Labels in the page's own language; a file with several languages annotates in the current one.
- Focusable layers outside the frame's view (a skip link, an off-canvas menu) get focus numbers where their layer exists; flagging "takes focus while out of view" is left out of this version, as skip links would be false alarms.
- On by default, with an option to turn it off.
- Single-page imports and sites both get annotations; a capture from before this stage gets none, with a report line.

## Left to the builder

- The implicit role table and which input types it covers.
- Exact category colours.
- How annotation labels are worded beyond the examples, within one short line each.
- Whether the capture records the accessible-name inputs or a pre-joined name per element.

## Stages

Each with its own plan, checked on Mainline.

1. **Capture the facts.** Schema fields and the walker. Check: a Mainline capture has tab indexes, states, resolved label texts and pointer cursors where the page has them.
2. **Annotations in the plan.** Role, name, focus order, states, contrast and issues computed in the mapper and carried on ops and instances. Check: goals 1–3 against the plan, in tests and a Mainline debug merge.
3. **Annotations in Figma.** Categories, annotations, the option and the report. Check: goals 1–4 in real Figma.
