# A variant is the look most of its occurrences share

## Why

Among occurrences with the same props, the first one met defined the variant, and any that looked
different stayed a plain frame. A site part's content (the header) is met late, so a customised
button in the page body could take the variant.

Measured on the 18 Mainline captures (Astro and Next.js, three pages at three widths):

- Astro: "Read our Customer Stories" is named in the code as `variant="outline"` and carries the
  page's own 12 px side padding and heavier shadow. It was met first, so the 22 ordinary outline
  buttons ("Get started", "Login": 16 px, faint shadow) stayed frames.
- Next.js: the carousel's arrows (58 px, grey) were met before the theme toggle (36 px, white);
  both are `variant="outline" size="icon"`. The 9 toggles stayed frames.
- On both, 12 more are the 40 px marker-only "Get template" and "View open roles": a size of their
  own, left as they are.

## Approaches

1. **The most common look is the variant (chosen).** Count each look over every frame that
   decides; the others join by a slot, or with what an instance keeps, or stay frames.
2. Leave it: accurate counts, but the variant keeps a customised look.
3. Prefer the look without a class override: the capture does not say which classes the page
   added, so this cannot be told.

## Design

In `partsOf` (`packages/figma-mapper/src/variants.ts`), per combination of props:

- The occurrences are grouped by bare look. The base is the look with the highest count over all
  deciding entries (`shared`, counted in `buildSet` without sizes, so one card at three device
  sizes is one look), then the entry's own count, then the first met.
- Every other occurrence joins by a slot (`slotPath`), or as a tuned one: it looks like the base
  but for what `rootLike` gives its root (padding, effects, a fill drawn over, clipping, a hugged
  side, a width of its own). This is the rule marker-only buttons already had; it now also holds
  for occurrences the code gives props to, within their own combination only.
- A slot opens one way (a fuller first occurrence can hold the others' content, not the reverse),
  so when the most common look leaves some out and the first met lets every one join, the first
  met is the base.

## Result

| | Before | After |
|---|---|---|
| Astro buttons that stay frames | 34 | 12 |
| Next.js buttons that stay frames | 21 | 18 |
| Every other report line, both sites | | unchanged |

On Next.js the 9 theme toggles join and the 6 carousel arrows become frames: another size and
fill, which an instance cannot hold.

## Not checked

A real import in Figma. Sites other than Mainline.
