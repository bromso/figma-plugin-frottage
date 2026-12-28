---
"@repo/figma-mapper": patch
"@repo/design-plugin": patch
---

A site's header and footer now become site components on every page. A part no longer differs because one page bound a style or a token that another left plain, because the current page's navigation link is another colour inside a named component that takes a slot, or because each page made its own text style for the same heading. A bar at the top of the page that holds the navigation is named `Header` whatever its element is. On Mainline (Astro and Next.js), the header and the footer are instances in all nine frames.
