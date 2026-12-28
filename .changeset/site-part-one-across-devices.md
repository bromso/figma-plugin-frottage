---
"@repo/figma-mapper": patch
"@repo/design-plugin": patch
---

A site component is now one component across devices when its element could not be matched between them: parts that stand for the same landmark (header, footer, navigation) are joined when each device has exactly one. On Mainline, `Footer`, `Footer 2` and `Footer 3` are one `Footer` with a `Device` property.
