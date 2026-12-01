---
"@repo/capture-schema": minor
"@repo/capture-dom": minor
"@repo/chrome-extension": minor
"@repo/ui": patch
---

With Light and Dark ticked, each size is captured a second time with the site switched into its other theme for a moment (its own `.dark` class or dark attribute, found from its theme blocks or its `dark:` rules), and the page is put back exactly as it was. The pair is stored beside its twin as `pairOf`; the import leaves it out until pairing lands.
