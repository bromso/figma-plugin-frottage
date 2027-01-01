# A page wider than its device keeps the device's width

## Why

Two Mainline frames came in wider than their device: Phone `/privacy` at 905 px and Tablet `/about` at 885 px. Both pages scroll sideways on the live site:

- `/privacy`: a long web address and a phrase joined by underscores cannot wrap (905 px at 390, 986 px at 834).
- `/about`: a dashed divider is scaled to 115 % of its width (885 px at 834, 408 px at 390).

The walker gives the page root the scrollable width, so the frame took that width. The page itself stayed at the device's width, with an empty strip beside it, and the report said nothing.

## Approaches

1. **Frame at the device's width, overflow hangs past the edge, one report line (chosen by the owner).** The frame matches its siblings and the report points at the fault on the site.
2. Keep the wide frame and add only the report line.
3. Leave it.

## Design

In `mapCaptureParts` (`packages/figma-mapper/src/map.ts`, `deviceWide`):

- Applies when the root is wider than `source.viewport.w` and none of the root's visible children reaches past that width. A page that is itself laid out wider (a fixed-width site) keeps its width.
- The root's width becomes the device's width. Nothing inside moves, and the root clips as the page says (not at all, for a page that scrolls).
- The report gets: "The page is N px wide on the site, wider than its M px device: K layer(s) reach past the frame." K counts the deepest layers that reach past and that no layer above them clips.

The capture is not changed; the walker still records the scrollable width.

## Result

Mainline `/about` (Next.js and Astro): frames 768 and 390 px wide (were 814 and 408), one layer named in the line. The merged reports of the 18 captures (components, instances, "look different" lines) are unchanged.

## Not checked

- A real import in Figma.
- `/privacy` through the mapper (measured in the browser only; no saved capture).
- Overflow to the left of the page, which does not widen the scrollable width.
