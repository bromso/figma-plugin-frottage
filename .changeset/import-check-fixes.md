---
"@repo/figma-mapper": patch
"@repo/design-plugin": patch
"@repo/ui": patch
---

Fixes from the first real Mainline import: a site's pages get their named prototype flows (Figma's own flows for the new frames no longer block them); the first instance's slot content keeps its accessibility notes, and each instance's own slot content is rated for contrast and noted on itself; a text whose colour doesn't follow the mode is rated only where it was captured, and the report says so; a state's background binds to the colour token it is.
