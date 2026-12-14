---
"@repo/capture-dom": patch
"@repo/chrome-extension": patch
---

`initial`, `inherit` and the other CSS-wide keywords are no longer read as colour values. Tailwind's `scheme-*` utilities, which Lightning CSS compiles to `--lightningcss-dark: initial` switches, were listed as colour modes ("Scheme dark", "Scheme only light", …).
