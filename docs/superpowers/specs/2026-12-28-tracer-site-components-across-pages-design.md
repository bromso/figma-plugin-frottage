# Site components: one header and one footer — design

Date: 2026-12-28. Owner's choice: fix all five causes, in three steps (three PRs).

## Why

On a real multi-page import (Mainline, Astro and Next.js builds; home, about and pricing at 1280,
768 and 390 px) the header never became a site component, and the footer was a component on one
page of one device at best. A designer then edits the header nine times.

## What was measured

Five causes were listed before work began. Measuring each as it was fixed corrected two of them:

1. **Bindings compare.** `ownLook`'s `inner` set only dropped keys nested in a value, so a layer's
   own `effectStyleKey`, `radiusKeys` and `textKey` compared. Each page binds on its own (three
   shadows alike make a style on one page and none on another), so the same header differed.
2. **A text's colour inside a named component compares** in the site pass. The current page's
   navigation link is grey, and it sits in a `NavigationMenuItem`.
3. **The join compares bound values by token key.** A value bound to a token that switches by
   Breakpoint compares as that key. Each page makes its own text styles, so the footer's heading
   bound one style key on home and another on about, and two of three footers were rejected.
   (First attributed to the footer's marker-only button; tracing the join showed the heading.)
4. **A part is matched across devices by element key**, and the keys are positional: they drift
   once a page's content differs between widths. The footer becomes `Footer`, `Footer 2`,
   `Footer 3`.
5. **The header is a `<section>`**, so it was named `Section · Features`.

## Approaches

- **Fix the specific causes (chosen).** Each is small and testable, and the parts that work today
  stay as they are.
- Header only. Smaller, but leaves the footer in pieces.
- Rewrite site-part matching by structure and landmark. Rejected: the causes are specific, and a
  rewrite risks what works.

## Step one (this PR): causes 1, 2, 3 and 5

- **Bindings.** `ownLook` drops its `inner` keys wherever they sit. The site pass and the join
  share one `TOKENS` set (now in `components.ts`).
- **Colour inside a named component.** The 2026-12-12 rule stays for a component that cannot take
  a slot: its set compares colour, so the site pass must too, or it claims a part the join then
  rejects. Where the named component holds a frame of its own, a differing layer becomes a slot
  whose content each instance holds, so texts below its root's own children compare without
  colour. The root's direct texts still compare.
- **Join at the same breakpoint.** In `buildSet`, a part that fails the token-keyed comparison
  still joins when it shows exactly what an already joined part of the same breakpoint range
  shows, values compared as they are and keys left out. The main then shows it in that
  breakpoint's mode. Parts at another range are not compared this way.
- **Name.** A part directly in the page's body, starting within 200 px of its top, wider than
  tall, that holds the navigation (a `<nav>`, or a layer named `Navigation…`, which a collapsed
  `<nav>` leaves) is named `Header` whatever its element.

Measured on the 18 captures: Header is one set (a variant per device) with an instance in all
nine frames on both sites; Footer has an instance in all nine frames (still three components,
one per device, until step three). "Footers look different" lines are gone; buttons that look
different drop 37 → 34 (Astro) and 22 → 21 (Next.js). No main is left without a use that had one
before.

Not covered here: header instances on later pages carry text overrides whose text is unchanged
(each page's text style key differs). They draw the same; left as is.

## Step two: marker-only buttons across frames

A button named only by its marker joins only a variant coded in its own frame. It no longer
blocks the footer, so this step is about the remaining "buttons look different" count on
multi-page imports. To be measured again before building; it may prove not worth a change.

## Step three (built): one footer across devices

Element keys stay the first way to join a part across devices. After that, parts on different
devices that stand for the same landmark (`landmarkOf`: header, footer, navigation, sidebar) are
one part when every device has exactly one part of that landmark. A device with two of them
leaves all of them apart, and a part without a landmark is joined by key only.

Measured on the 18 captures: `Footer`, `Footer 2` and `Footer 3` are one `Footer` set with a
`Device` property on both sites, an instance in all nine frames. Nothing else in the reports
changed.

## Left to the builder

The 200 px threshold and the "wider than tall" test for a header are judgment calls; adjust if a
real site shows otherwise.
