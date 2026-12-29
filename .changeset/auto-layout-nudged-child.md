---
"@repo/figma-mapper": patch
"@repo/design-plugin": patch
---

A flex row keeps auto layout when a child sits up to 2 px from the edge the row aligns to, as an icon does when the page nudges it onto its text's line. Auto layout places that child on the edge. On Mainline's Astro build the accordion triggers are auto layout again, so they join their component on every device.
