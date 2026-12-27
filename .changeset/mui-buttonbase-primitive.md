---
"@repo/ui-libraries": patch
"@repo/component-probe": patch
"@repo/capture-dom": patch
"@repo/chrome-extension": patch
---

MUI's ButtonBase, the unstyled button under every MUI control, no longer names a component. A Switch's thumb and a site's own nav button were one "ButtonBase" set, told apart only by `Checked`; the thumb is now a layer of its Switch, and a button a site builds on ButtonBase is named by the site's own component or stays a layer.
