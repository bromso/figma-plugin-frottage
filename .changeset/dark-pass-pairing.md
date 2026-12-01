---
"@repo/figma-mapper": minor
"@repo/capture-dom": minor
"@repo/design-plugin": minor
"@repo/ui": minor
---

An import pairs each capture with its dark pass: every colour, opacity and show/hide that differs in Dark becomes a Color Mode value, on an existing token where one fits, else on a shared new Theme token; a layer only in Dark is added, hidden in Light; inverted images are reported. The capture treats an element scaled to 0 as not visible.
