# Dark pass, stage 1: results

Date: 2026-12-01. Stage 1 of `2026-12-01-frottage-dark-pass-design.md`, plan `../plans/2026-12-01-frottage-dark-pass-capture.md`.

## Live Mainline (Next.js build, Laptop 1512 px)

The walker and the component probe were bundled as the extension injects them, then run through `darkContext` and `inOtherTheme`.

| Page | Context found | Pass | Time | `<html>` after |
|---|---|---|---|---|
| `/` | `.dark` class | Dark | 85 ms | unchanged: `class="light" style="color-scheme: light;"` |
| `/privacy` | `.dark` class | Dark | 45 ms | unchanged |

- **Keys pair:** 599 of 600 elements on `/`, and 397 of 398 on `/privacy`.
- **Text colours that change in Dark:** 124 on `/` and 159 on `/privacy`. The privacy body text goes from 0.21 to 0.82 (`dark:prose-invert`), the text the import check found dark on dark.
- **Outline buttons:** white in Light, and in Dark white at about 4 % alpha (`dark:bg-input/30` over `--input` at 15 %).
- **Visibility changes: none.** The theme toggle swaps its sun and moon with `dark:scale-0` / `dark:scale-100`, a transform, not `display`. **For stage 2:** a layer scaled to 0 counts as hidden.

## Fixed after review

An independent review found 7 issues, all fixed with tests:
- **Images:** a one-size run with Light and Dark lost its images on import. The pair made the file hold two captures, and a shortcut counted it.
- **The switch:** next-themes keeps `class="light"`, which could hold Light tokens over the dark ones. It now comes off during the pass, and an inline `color-scheme` follows the theme. After the fixes, the pass on Mainline is `class="dark"` and `color-scheme: dark`, about 90 ms, and `<html>` is identical after.
- **A switch that changes nothing:** the first 400 elements' colours, borders, scheme, display and opacity are compared before and after. A stray `.dark` rule on a system-setting site no longer yields a "Dark" copy that is still light.
- **A full file:** it ends the pairs, so later sizes keep the room.
- **Cancel:** it takes no pair.
- **No dark mode on one page:** it holds for that page, not the whole run. The counts follow a page's rollback and a failed save.
- **The pair's colour scheme:** it is recorded as the theme it was switched to.

## Known limits

- A site that turns dark only through `prefers-color-scheme` gets no pass. The run records `darkPass.none`, and stage 2 reports it.
- The popup doesn't show the pass's counts yet (`darkPass` in the run's result). Stage 2's import report covers them.
- The import leaves pair captures out until stage 2.

## Stage 2: pairing (Mainline debug merge, Laptop)

The stage 1 captures of `/` and `/privacy` with their dark pairs, mapped on the layered path.

| Page | Layers that follow Dark | New pair tokens | Only in Dark, added | Inverted images reported |
|---|---|---|---|---|
| `/privacy` | 146 | 5 colour, 2 show | 1 (the theme toggle's moon) | 1 |
| `/` | 12 | 4 colour, 2 show | 1 (the moon) | 10 |

- **Privacy body text:** about 140 paragraphs share one new token, `color/dark/text-364153-d1d5dc` (Light grey, Dark light grey). They were dark on dark before.
- **Outline buttons:** fill and border bound to new pair tokens; the primary button keeps `theme:color/primary`, already right in Dark.
- **Theme toggle:** the sun is shown in Light only (`show/dark/light-only`). The moon, absent from the Light capture (scaled to 0), is added hidden in Light (`show/dark/dark-only`).
- **Names:** a pair token is named by its values (`color/dark/<kind>-<light>-<dark>`, `opacity/dark/<light>-<dark>`), so the same pair on two devices is one token when the device frames merge.

## Fixed after review

An independent review found 8 issues, all fixed with tests:
- **Opacity:** measured in Figma, a number variable bound to opacity is read as a percentage (0.5 shows as 0.5 %). Opacity pairs are stored as 0–100.
- **Token names:** names came from the first layer that needed a pair, so devices merged unrelated pairs by name. They are now named by their values.
- **Components:** occurrences alike in Light but not in Dark joined, as token keys aren't compared. Their Dark bindings now join the look while components are found.
- **Linking pairs:** pairs are linked to their twin by file order, so two captures of one page can't take each other's.
- **A page captured dark:** it is swapped for its Light pair when read, so the language merge and every other step see the capture the frame is built from.
- **The review's Light/Dark ticks:** they decide pairing, and the capture-time choice applies only when the review didn't show them.
- **Scaled to 0:** an element is dropped with everything in it, not just hidden while its children still show.
- **Only in Dark, or wrongly scoped:** a fill only Dark has sits at no opacity, so a refused binding leaves Light clear, and a fill never binds to a text-scoped token.

## Not in this stage

- **Images that differ in Dark** (a `<picture>` dark source), and images only in Dark: counted, not added.
- **A value that differs by breakpoint and by mode:** the device merge keeps the widest breakpoint's Dark value, as it does for any Color Mode value.
- **The Responsive frame:** where it switches a layer by breakpoint, that switch replaces the layer's Dark show/hide.
- **A device set whose widest frame has no pair** (its dark pass failed) on a site without theme variables: the merged Color Mode follows that frame's modes, so the others' Dark values can be lost.

## Follow-up: states in Dark

- A state patch's fill, stroke and text colour each take a Dark value, from the dark capture's own look for that state. A state that clears the background in Dark gets a pair that is clear in Dark.
- Where the dark walk recorded no look for the state, the Light binding stays. A token such as `hover:bg-accent` is often right in Dark already. It binds the way the layer's own colours do: to the token itself when that is right in Dark, else to a token holding both values, else to a new pair token.
- Stroke and text colours carry their token as `strokeColorKey` and `textColorKey`, which the plugin binds on the state variant.
- Report: `Dark mode: 4 state colours follow it (hover, focus or disabled).` The count is per occurrence.
- A review found 4 issues, all fixed:
  - Dark text colours were read by run position;
  - a hover that clears the fill in Dark was skipped;
  - missing Dark data was treated as "no rule";
  - a version merge didn't rename the new keys.
- Still not handled:
  - an outline (focus ring) colour in Dark;
  - a state that only Dark has rules for;
  - a text whose state colour Dark leaves at its resting colour (it keeps its Light binding).
- The report's count includes occurrences that don't become components.

## Follow-up: the rest of the dark gaps

- **Focus rings:** a focus outline's colour pairs like a stroke's (`outlineColorKey`). The plugin binds it when the ring is an outside stroke. A ring drawn as a spread shadow, beside a stroke of the layer's own, keeps its Light colour, since effect colours aren't bound yet.
- **States only Dark has:** a hover, focus or disabled rule that only the dark page has gives that state a patch. It looks as the layer rests in Light and binds a pair to Dark's look, for the fill, the stroke and the text colour.
- **Swapped images:** an image whose Dark hash differs gets a `~dark` copy beside it with the dark image. It shows in Dark only (`show/dark/dark-only`), and the Light one shows in Light only. The pairing names the dark hashes, so the import sends their bytes, which the `.frottage` file already holds.
- **Images only in Dark:** they're added inside dark-only subtrees, no longer skipped.
- **Still not:** images inverted by a CSS filter (Figma can't switch a filter by mode); background images (`IMAGE` fills) that differ in Dark.
- **Review:** 2 important issues fixed with tests:
  - a text state only Dark has was dropped when the main took it, because its ranges were found again against Light's own colour. It now carries `resting`, and the main uses the runs at that colour.
  - a swapped image's dark copy had no key, so the responsive frame could show both images. It now keys as `<key>~dark`.

  The images of a capped dark-only subtree are no longer sent.
- **Recorded, not fixed:**
  - the state colour count includes elements in no component;
  - any image difference counts as a swap, so a rotating carousel or an image still loading gets one;
  - a variable cap reached between the two show tokens leaves one unused.
