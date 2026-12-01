---
"@repo/design-plugin": patch
---

Prototype links inside a site component's instance no longer get lost when Figma copies the instance's layers again (as it does after a note or a variable mode is set on a nested layer). Each link remembers its place in the frame and finds its layer there when the clicks are added.
