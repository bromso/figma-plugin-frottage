# Keep the Select placeholder state

Status: approved by the owner (2026-12-12, "yes, go with your pick"). This is a small change.

## Why
Radix, Base UI and Radix Themes mark a Select that shows its placeholder (no value chosen yet) with `data-placeholder`. Tracer reads this as the prop `placeholder: true`, which gives an empty variant in Figma. But `placeholder` is on the privacy rule's never-keep list, because elsewhere it holds the page's own words. So the probe and the file check both drop the state.

## Design (approach A, chosen)
- `placeholder` is kept when its value is a boolean, and dropped when it is anything else.
- The rule is one function, `keepProp(key, value)`, in `@repo/capture-schema/component-rules`. The probe's `keepProps`, the capture's attribute reader and the schema's refine all use it, so the three stay in step.
- Only `placeholder` gets this exception. A blanket "booleans always pass" would let back in keys that are dropped for other reasons, such as `asChild`.

## Approaches considered
- **A (chosen):** a boolean `placeholder` is allowed. The Figma variant reads `placeholder=true`, the libraries' own word for the state.
- **B:** rename the state (`empty`) in the libraries. The rule stays untouched, but the variant gets a name none of the libraries uses.

## Non-goals
A closed Base UI Select with a chosen value is still not recognised as a Select; that needs measuring separately.
