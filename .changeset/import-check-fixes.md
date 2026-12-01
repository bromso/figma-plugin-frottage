---
"@repo/figma-mapper": patch
"@repo/design-plugin": patch
"@repo/ui": patch
---

Fixes from the first real Mainline import: a site's pages get their named prototype flows (Figma's own flows for the new frames no longer block them); slot content keeps its accessibility notes, in the first instance and in nested ones, and each instance's own slot content is rated for contrast and noted on itself; a text whose colour doesn't follow the mode is still rated in every mode, but a failure only in a mode the capture didn't see is flagged to check by hand rather than as the site's issue; a state's background binds to its one colour token of the same alpha.
