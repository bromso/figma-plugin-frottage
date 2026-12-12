# Mixed headless libraries on one page

Status: approved by the owner (2026-12-12, "yes, go with your pick").

## Why

shadcn's docs site (ui.shadcn.com) uses Radix for its own tabs and Base UI for the demos. Tracer should name both.

## Measured (2026-12-12, branch feat/probe-walk-past-primitives)

| Page | Detected | What goes wrong |
|---|---|---|
| /docs/components/tabs | Base UI (Radix also detects) | The site's 6 Radix tab triggers are named `RovingFocusGroupItem`, a Radix internal. The 18 Base UI demo triggers inside `Preview` are unnamed. |
| /docs/components/switch | Base UI (Radix also detects) | The 6 Radix triggers are `RovingFocusGroupItem`. All 9 Base UI demo switches are unnamed. |
| /blocks | Radix only | Correct: "Tabs trigger", "Toggle group item". |

Two causes:

1. `detectLibrary` returns the first adapter that matches, so the probe applies only Base UI's dialect. Radix parts fall back to their code name, which is an internal display name.
2. The Base UI demo parts have anonymous fibers, so only their `data-slot` marker can name them. They sit inside the site's `Preview` root, and the marker pass treats a marker inside a found root as part of that component.

## Design

1. **Every headless library on the page applies.**
   - `detectLibrary` stays as it is: it gives the page's primary library, used for the theme, primitives, internals, code props and the code hook.
   - A new `detectHeadless(doc)` in the registry returns every other adapter with `headless: true` that detects, in registry order.
   - In the probe, an element is offered to the primary library first, then to each extra headless library. The first that names it wins.
   - The headless-only rules (`data-slot` yields; `fromHeadless` on a nearest code part) follow the library that named the element, not the primary one.
   - A page with one library, or none, is unchanged.
2. **An element a headless library would name is a component of its own.** In the marker pass, a `data-slot` element a headless library yielded is named even when it sits inside a found root. Other markers inside a found root stay parts, as today.

## Approaches considered

- **A (chosen): all headless libraries apply.** Generic, and it uses each library's own dialect.
- **B: add Radix's internal names to a skip list.** This hides the bad name, but the tabs stay unnamed. Rejected.
- **C: pick the library per element from distinctive attributes.** This does the same as A with more code. Rejected.

## Non-goals

- Two styled (class-based) libraries on one page.
- Mixing themes: the theme still comes from the primary library only.
- Vue: unchanged.

## Constraints

- The probe stays library-agnostic: no library name appears in `component-probe`.
- Probe bundle at most 51200 bytes (`scripts/check-bundles.sh`). It is 49919 at the base.
- The full local CI runs uncached before any push.

## Left to the builder

- Exact names, as long as the shape above holds.

## Known risk (builder's call, recorded)

- A page whose primary library is Chakra (Ark, which writes `data-state`) and that also carries real Radix parts gets Radix's dialect as an extra. Radix's role-gated rows could name an Ark part that Chakra's classes leave unnamed. Radix only counts as present with `data-radix-*` attributes or `radix-` references, so such pages are rare.
- A class-based primary (MUI, Chakra, …) also gets the headless extras that detect on its page, including their `data-slot` yields: a yielded marker inside a found root is named there too.

## Built (2026-12-12, branch feat/probe-mixed-headless)

- `detectHeadless(doc, primary)` in `packages/ui-libraries/src/registry.ts` returns the other headless adapters that detect, in registry order; a throwing detector counts as absent.
- `probeComponents` offers each element to the primary library, then to each extra headless one; the first find is cached. Each find carries the adapter that made it, so `fromHeadless` and the `data-slot` yield follow that adapter's `headless` flag. Only a find by the primary library goes through `fromLibraryCode`; primitives, internals, the code hook and the theme stay on the primary library.
- The marker pass names a yielded `data-slot` element even inside a found root; other markers inside a root stay parts.
- Tests: `detectHeadless` in `registry.test.ts`; "a page with Base UI and Radix" in `probe.test.ts` (marker-named Radix tab, Radix's Tab without a slot, Base UI switch inside `Preview`, its thumb staying a part, no Radix dialect without Radix).
- Probe bundle 50136 bytes (limit 51200, base 49919).
- Theme roots are only the elements the primary library names; an extra library's finds don't vote on the theme.

## Real-page check (2026-12-12)

Measured by the controller against the walk-branch build on the same pages.

| Page | Change |
|---|---|
| ui.shadcn.com/docs/components/switch | `RovingFocusGroupItem` 6 → 0; react "Tabs trigger" 0 → 6; marker "Switch" 0 → 9 |
| ui.shadcn.com/docs/components/tabs | `RovingFocusGroupItem` 6 → 0; react "Tabs trigger" 4 → 10; marker "Tabs trigger" 0 → 14 (all 24 triggers named) |
| ui.shadcn.com home, /blocks; mantine.dev; chakra-ui.com; radix-ui.com/themes getting-started; v2.heroui.com button | no change |

## Final review notes (2026-12-12)

- **Rule 2 applies to every page with a headless library, not only mixed ones.** On a page with only Radix or only Base UI, a `data-slot` part that the library recognises, that has no readable code of its own, and that sits inside a site's component is now named too. The real-page check shows no change on /blocks or radix-ui.com/themes.
- **Known risk: precedence.** An extra headless library is asked before the primary library's code hook. HeroUI is the only adapter with a hook today. So on a page with HeroUI plus Radix or Base UI, an element both would name is labelled by the headless library. HeroUI is built on React Aria, which makes this rare.
- **Pre-existing:** Base UI's Select mark (`[data-placeholder]`, role combobox) also matches a Radix select trigger. On a page where Base UI is the primary library, that trigger is labelled Base UI.
