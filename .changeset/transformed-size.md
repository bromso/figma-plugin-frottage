---
"@repo/capture-dom": patch
"@repo/chrome-extension": patch
---

An element moved or turned by a CSS transform is now captured at its true size, to the fraction of a pixel, not rounded to whole pixels. A carousel's slides lost up to half a pixel each, so a row of them drifted a pixel or two from where the page had them.
