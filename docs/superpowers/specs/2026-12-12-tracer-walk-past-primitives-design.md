# Tracer: walk past a library's primitives to the site's own component

- **Date:** 2026-12-12.
- **Status:** approved by the owner (2026-12-12); built.
- **Branch:** `feat/probe-walk-past-primitives` (worktree `~/Sites/figma-plugin-frottage-walk`), stacked on `feat/ui-libraries-daisyui` (#106).

## Why

This is the follow-up recorded in the Mantine spec's Known limits. A site's own component whose outer element comes from a library's layout or text primitive is not named today. For example, a `PricingCard` that renders a Mantine `Paper`, `Group` or `Stack` comes through as an unnamed layer.

The cause is in the React walk (`componentOf`, `packages/component-probe/src/react.ts`). It stops at the nearest readable name whose first element is the element, which is the primitive. The probe (`index.ts`) then drops that name as a primitive and never sees `PricingCard`, which sits one step above on the same element.

It affects every library with `primitives`: Mantine (`@mantine/*`), Chakra, Radix Themes and HeroUI (`HeroUI.*`, `NextUI.*`).

## Decided by the owner (2026-12-12)

- **Probe bundle limit:** raise 49152 → **51200** (50 KB) in `scripts/check-bundles.sh`, with a dated comment line like the earlier raises.
- Everything else is the author's call ("go with your pick").

## Approaches

- **A. Skip primitives inside the walk (chosen).** `findReact` takes one more predicate, `skip(name)`. `componentOf` treats a skipped name like a pass-through: it doesn't stop there and doesn't claim the fiber. The walk goes on to the next named fiber whose first element is still the element. The probe passes `skip = (name) => isPrimitive(lib, name)`, so the walk stays library-agnostic.
- *B. A second walk in the probe* (`namedFibers(el)` after a primitive is dropped). Rejected: it repeats the walk's root, claim and minified rules in a second place.
- *C. Per-library adapter hooks.* Rejected: the problem is the same for all four libraries.

## Design

- **Where skipping applies.** A primitive is skipped only on an element the library doesn't name itself (`!marked(el)`, the predicate the walk already gets). Where a library row names the element, the walk is unchanged, because the library's code path (`fromLibraryCode`, Chakra and Mantine `codeProps`, HeroUI's hook) reads the library's own fibers. Example: Mantine's Button keeps its colour and radius props.
- **HeroUI's code-named rows.** `marked(el)` is false for them, because HeroUI names elements from code, not classes. So the walk's skip must not hide `HeroUI.Button` from the hook. The hook already reads `namedFibers(el)` directly. What has to hold is that `react.get(el)` still exists for a lone `HeroUI.Button` (the hook is gated on it). The builder keeps that gate working, for example by gating the hook on "the walk met a component on this element, skipped or not". This is tested.
- **What gets named.** The site's own component (`PricingCard`) is named from code, as on a page without a library, with no library attribution. A primitive that has no site component above it on the same element stays a plain layer, as today.
- **`nearest`.** A skipped primitive counts like a pass-through. The first non-skipped name is still `nearest`, so the headless and `data-slot` rules that read `nearest` are unchanged.
- **Vue:** unchanged. None of these libraries are Vue.
- **Tests.**
  - The pinned known-limit test (`probe.test.ts`, "a site component whose root is a Mantine layout component stays unnamed (known limit)") flips to expect `PricingCard`.
  - Add the same case for Chakra, Radix Themes and HeroUI.
  - Pin that:
    - Mantine's Button and Chakra's rows keep their library props;
    - a lone `HeroUI.Button` is still a HeroUI Button;
    - `[MySection, HeroUI.Card]` still gives no Card;
    - a primitive alone is still no component.
- **Spec updates.** The Mantine and HeroUI specs' Known-limits lines about this get a "fixed in …" note.
- **Report, changeset.** One `patch` changeset for `@repo/component-probe` (plus whatever its dependants need, matching earlier changesets), worded: "A site's own component is named even when its outer element is a UI library's layout component."

## Anti-goals

- Changing any library's own component names or props.
- Naming a library primitive itself.
- Earlier libraries' tests changing, except the one pinned known-limit test, which flips.

## Left to the builder

- How `skip` and the hook gate are threaded through.
- The exact fixture chains: use the measured `@mantine/core/Paper`-style names already in the tests.

## Built (2026-12-12)

- **Primitives are skipped only on elements the library doesn't name.** Where the library names the element, the walk is unchanged. Probe bundle: 49087 → 49900 bytes (limit 51200).
- **A name reached by passing a primitive gives the old outcome** (no name) in each of these cases:
  - it is one of the library's own **internals**. This is a new optional adapter field, consulted only here. Radix Themes and Chakra list their components that render a layout component as their outer element, taken from each package's published display names;
  - it doesn't start with A–Z, so lowercase object-map helpers such as MDX `code` are excluded;
  - it is a trigger or `asChild` component.
- **A wrapped name `Outer(Inner)` whose `Inner` matches a namespaced (prefix, `*`) primitive is a primitive too.** An example is Mantine's own `WithProps(@mantine/core/Container)`. A bare primitive name (Chakra's or Radix Themes' `Container`, `Link`) doesn't make its wrapper one, so a site's `Connect(Container)` keeps its name.

## Real-page check (2026-12-12, base 476d1ef against this branch, same pages, captured minutes apart)

| Page | Change in named components |
|---|---|
| mantine.dev home, /core/button, /core/card | none |
| v2.heroui.com button | the site's own `App` 6 → 9 |
| v2.heroui.com card | none |
| chakra-ui.com home | none |
| radix-ui.com/themes getting-started | the site's own `CodeBlock.Root`, `CodeBlock.Pre`, `CodeBlock.Content` 0 → 6 each, `CodeBlock.Header` 0 → 1, `Description` 0 → 1 |

- No library internal, `WithProps(...)` wrapper or lowercase helper newly appears. These all did in the first build, before the rulings above.
- **Known limit:** a Radix Themes or Chakra component that isn't on the internals list, has no namespace, and renders a layout component as its outer element would be named from code.
