---
"@repo/design-plugin": patch
---

A page's shared components now read their Device and Breakpoint modes from their section instead of carrying their own, so an instance follows the modes of the frame it sits in, also when you move it to another frame.
