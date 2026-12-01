# Dark pass, stage 1: results

Date: 2026-12-01. Stage 1 of `2026-12-01-frottage-dark-pass-design.md`, plan `../plans/2026-12-01-frottage-dark-pass-capture.md`.

## Live Mainline (Next.js build, Laptop 1512 px)

The walker and the component probe were bundled as the extension injects them, then run through `darkContext` and `inOtherTheme`.

| Page | Context found | Pass | Time | `<html>` after |
|---|---|---|---|---|
| `/` | `.dark` class | Dark | 85 ms | unchanged: `class="light" style="color-scheme: light;"` |
| `/privacy` | `.dark` class | Dark | 45 ms | unchanged |

- **Keys pair:** 599 of 600 elements on `/`, and 397 of 398 on `/privacy`.
- **Text colours that change in Dark:** 124 on `/` and 159 on `/privacy`. The privacy body text goes from 0.21 to 0.82 (`dark:prose-invert`), the text the import check found dark on dark.
- **Outline buttons:** white in Light, and in Dark white at about 4 % alpha (`dark:bg-input/30` over `--input` at 15 %).
- **Visibility changes: none.** The theme toggle swaps its sun and moon with `dark:scale-0` / `dark:scale-100`, a transform, not `display`. **For stage 2:** a layer scaled to 0 counts as hidden.

## Fixed after review

An independent review found 7 issues, all fixed with tests:
- **Images:** a one-size run with Light and Dark lost its images on import. The pair made the file hold two captures, and a shortcut counted it.
- **The switch:** next-themes keeps `class="light"`, which could hold Light tokens over the dark ones. It now comes off during the pass, and an inline `color-scheme` follows the theme. After the fixes, the pass on Mainline is `class="dark"` and `color-scheme: dark`, about 90 ms, and `<html>` is identical after.
- **A switch that changes nothing:** the first 400 elements' colours, borders, scheme, display and opacity are compared before and after. A stray `.dark` rule on a system-setting site no longer yields a "Dark" copy that is still light.
- **A full file:** it ends the pairs, so later sizes keep the room.
- **Cancel:** it takes no pair.
- **No dark mode on one page:** it holds for that page, not the whole run. The counts follow a page's rollback and a failed save.
- **The pair's colour scheme:** it is recorded as the theme it was switched to.

## Known limits

- A site that turns dark only through `prefers-color-scheme` gets no pass. The run records `darkPass.none`, and stage 2 reports it.
- The popup doesn't show the pass's counts yet (`darkPass` in the run's result). Stage 2's import report covers them.
- The import leaves pair captures out until stage 2.
