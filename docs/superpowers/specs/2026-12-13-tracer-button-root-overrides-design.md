# Marker-only buttons with their own padding and shadow

## Why

On Mainline, "Read our Customer Stories" is a shadcn Button with a trailing icon that stays a plain
frame on all three devices. The icon is not the cause: a set already takes an icon, before or after
the label, as `Show icon` and `Icon`. The button differs from the outline variant in two values on
its own root:

- side padding 12 px, not 16 px (shadcn's `has-[>svg]:px-3`);
- a drop shadow twice as strong (the page's own class on this one button).

It carries no props, only `data-slot="button"`, so nothing but its look ties it to a variant, and a
marker-only occurrence must match a variant exactly.

## Goal

A marker-only occurrence that looks like exactly one variant, but for its root's padding and
effects, is an instance of that variant with those two values overridden on the instance.

Non-goals: occurrences the code gives props to (their props already pick the variant, and a look
that differs there is reported as before); any other difference (fill, stroke, radius, a fixed
size, anything below the root); binding the overridden padding to a spacing variable or the shadow
to an effect style (the override holds plain values).

Anti-goal: a looser "looks like its variant" rule that joins buttons to the wrong variant. An
occurrence that fits two variants this way joins neither.

## Approaches

1. **Instance with a root override (chosen by the owner).** Three more instances on Mainline, and
   `Show icon` on the outline variant. Needs Figma to keep padding and effects set on an instance.
2. A variant of its own. Nothing overridden, but the set grows a variant the code never defined.
3. Leave it a frame and reword the report.

## Measured in Figma (2026-12-13)

A variant with auto layout, padding 17 and a linked effect style; an instance with `paddingLeft`,
`paddingRight` set to 13, the style unlinked and `effects` replaced. The instance reported
`overriddenFields: effectStyleId, effects, paddingLeft, paddingRight, width, height`, re-hugged to
the narrower width, and kept both values after the main was edited and after `swapComponent` to the
other variant. The main was unchanged.

## Design

- `PlanOverride` gains `{ path, kind: "root", padding, effects }`: the padding, as a frame op's
  `layout.padding`, and the effects of the instance at `path` (empty for the instance itself).
- `partsOf` (variants.ts): a marker-only occurrence that neither matches a variant exactly nor
  joins with a slot is compared once more with root padding and effects left out. One matching
  variant: it joins, marked `tuned`. None or several: it stays and is counted, as today.
- A variant's main is still its first occurrence with an icon, so `Show icon` has a place. When
  that one is tuned, the definition's root takes padding, effects and their tokens from the
  variant's first occurrence from the code (`Component.root`), and every comparison of that main
  with other parts and devices uses that root. A hugging root's size moves by the padding's change.
- Every tuned occurrence, the main's own too, carries the `root` override on its instance.
- The plugin sets the four paddings, less the stroke where the main counts it in its layout,
  unlinks the effect style and sets the effects. A refusal counts as an override failure.
