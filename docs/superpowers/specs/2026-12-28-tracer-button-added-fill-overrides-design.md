# Marker-only buttons with a fill on top, clipping and their own sizing

## Why

On Mainline, "Built by shadcnblocks.com" is a link styled as a shadcn Button that stays a plain
frame on all three devices. It carries no props, only `data-slot="button"`, so it joins a variant
by its look alone, and since 2026-12-13 that look may differ in root padding and effects
(`2026-12-13-tracer-button-root-overrides-design.md`). Against the outline variant it differs in
five more ways:

- a white-to-transparent gradient drawn over the variant's own white fill (invisible here);
- it clips its content;
- its height hugs at 38 px, where the variant's is fixed at 36 px;
- on the phone, its container squeezes it to a fixed 224 px, where the variant hugs its width;
- its label is left-aligned, as a link's text is, where a `<button>` centres its own.

## Goal

A marker-only occurrence that looks like exactly one variant, but for what Figma keeps on an
instance, is an instance of that variant with those values set on it.

Non-goals: occurrences the code gives props to; another base fill, stroke or radius; a height of
its own where the variant hugs (that is another size of button, so it stays as it is); anything
below the root other than a one-line label's alignment.

Anti-goal: joining a button to the wrong variant. One that fits two variants this way joins
neither, as before.

## Approaches

1. **Extend the instance's root override (chosen by the owner).** Narrow: fills only when added
   over all of the variant's own, so another base colour still stays out.
2. Leave it a frame. Accurate, but a button the page styles lightly is lost to the set.
3. A variant of its own, which the code never defined.

## Measured in Figma (2026-12-28)

A two-variant set with auto layout, one solid fill, no clipping, hugged width and a fixed 36 px
height; an instance with a gradient appended to `fills`, `clipsContent` set and
`layoutSizingVertical = "HUG"`. It reported `overriddenFields: clipsContent,
counterAxisSizingMode, fills, height, width`, hugged to 38 px, and kept all three after the main's
fill and padding were edited. An instance resized narrower than its hugging main became `FIXED`
on that side and stayed so after the main was edited.

Two limits, neither of which an import meets:

- An overridden fill list is the instance's own: the main's base fill no longer follows into it.
- `swapComponent` to a variant with another fill drops the fill override, and resets a fixed
  width to the new variant's hugged width. Clipping and the hugged height stay.

## Design

- `PlanOverride` kind `"root"` gains optional `fills` (the whole list), `clips`, `hugs` (sides it
  hugs where the main's are fixed) and `ownWidth`. Each is present only where the occurrence
  differs from its main, so earlier overrides are unchanged.
- `rootLike` (variants.ts) also gives the occurrence its variant's fills where it draws over all
  of them, its clipping, the sizing and size of a side the variant alone fixes, and the sizing of a
  width the variant alone hugs.
- `treeLike` gives a direct text child that is on one line and does not wrap its variant label's
  alignment. A hugging one-line text draws the same at any alignment, so nothing is overridden.
- An occurrence that joins without any difference an instance has to hold carries no override.
- An instance with `ownWidth` is resized (`resize: true`), and the plugin does not put that side
  back to hugging. `hugs` is applied after the instance is sized, since `resize` fixes both sides.
- The plugin unlinks a fill style before setting the fills, as it does for effects. `ownWidth` on
  a layer inside an instance counts as an override failure: Figma ignores `resize` there.

## Result on Mainline

Three captures (1280, 768, 390): "Built by shadcnblocks.com" is an instance of
`Variant=outline, Size=default` on each, the phone's with `ownWidth`. The 36 px "Get template"
link joins `Variant=default` on each by its alignment alone, with no override. "Buttons that look
different" drops from 12 to 6. The 40 px "Get template" stays a frame: its height is its own.
