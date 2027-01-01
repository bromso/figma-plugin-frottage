---
"@repo/figma-mapper": patch
---

Where occurrences with the same props look different, the variant is now the look most of them share, counted over every frame, and not the first one met. An occurrence the code gives props to also joins its variant with its own padding, shadow and the other values an instance keeps, as a marker-only button already did. Before, one customised button met first took the variant and the ordinary ones stayed plain frames: on Mainline's Astro build the buttons that stay frames drop from 34 to 12, on the Next.js build from 21 to 18.
