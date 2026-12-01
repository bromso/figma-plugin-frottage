# Component states, stage 1: results

Date: 2026-12-01. Stage 1 of `2026-12-01-frottage-component-states-design.md`, plan `../plans/2026-12-01-frottage-states-capture.md`.

## Mainline (live, Next.js build, Laptop 1512 px)

Captured with the walker and the component probe bundled as the extension injects them.

- **States found:** 23 elements with Hover, 12 with Focus, 14 with Disabled.
  - Hover: Button, CollapsibleTrigger, NavigationMenuItem, NavigationMenuTrigger.
  - Focus: Button, NavigationMenuTrigger.
  - Disabled: Button, NavigationMenuTrigger, Switch.
- **Buttons:** all 11 have Hover, Focus and Disabled.
- **Against Chrome:** the values were compared with what Chrome paints when DevTools forces each state (`CSS.forcePseudoState`, transitions off).

  | Button | State | Captured | Chrome |
  |---|---|---|---|
  | default | hover background | 0.937 0.890 0.776 / 0.902 | 0.937 0.890 0.776 / 0.902 |
  | default | focus border | 0.630 | 0.631 |
  | default | focus ring | 3 px spread, 0.631 / 0.502 | `oklab(0.708 0 0 / 0.5) 0 0 0 3px` (0.631 / 0.5) |
  | outline | hover background | 0.961 | 0.961 |
  | outline | focus shadows | ring 3 px, then `0 1px 3px` at 0.051 | the same |
  | every button | disabled | opacity 0.5 | `disabled:opacity-50` |

- **Capture time:** 77 ms on master, 88 ms with states (two runs each), so about 10 ms extra. Well inside the 1 s budget.
- **Warnings:** one `hover-partial`: a state rule was only partly read.

## How the focus ring is read

Tailwind 4 writes the ring through custom properties:
- the `focus-visible:ring-ring/50` rule sets only `--tw-ring-color`;
- the `focus-visible:ring-[3px]` rule sets `--tw-ring-shadow` and a `box-shadow` built from five variables, with an empty fallback (`var(--tw-ring-inset,)`) and an unspaced `calc(3px + …)var(…)`.

So the reader:
1. gathers each element's rules per state;
2. resolves every rule's values through the custom properties any of them set, then the element's resting ones;
3. works out `calc()` of px and splits the unspaced tokens;
4. drops the transparent shadows Tailwind leaves in unused slots.

## Fixed after review

An independent review found 7 bugs. All are fixed, with tests:
- An outline written one longhand per rule (Tailwind 3's `focus-visible:outline outline-2 outline-offset-2 outline-indigo-600`) is now read from all of a state's rules together, and `outline: none` after a ring takes it away.
- A rule is counted once per state, not once per shadow root that adopts its sheet. Many web components no longer hit the rule limit.
- A component nested in another keeps its own focus target, whatever order the page lists them in.
- An outline width in `rem` or another unit is reported as partly read, not misread as a colour or as 3 px.
- A rule whose state sits on an ancestor (`a:focus-visible .label`) counts only when that ancestor is the focus target.
- `:host:focus-within` is no longer mangled, and `:host:disabled` is read.
- `-webkit-calc()` is left alone, and a `calc()` nested in another is worked out.

## Known limits

- A resting rule that overrides a state rule by coming later at equal specificity is not seen. For example, a site-wide `:focus-visible { outline }` placed before `.outline-none` reads as an outline Chrome wouldn't draw. Mainline has no such rule.
- Focus and Disabled sit on the first element in a component that takes focus. A component with several focusable parts gets states on the first only.
- States drawn by script, and `:focus-within`, are not read.

## Stage 2: states as variants (Mainline debug merge, Laptop)

The stage 1 capture, mapped with the default options:

| Component | States |
|---|---|
| Button, each of its 3 variants (Variant × Size) | Hover, Focus, Disabled |
| Switch | Disabled |
| CollapsibleTrigger, Collapsible, Accordion, NavigationMenuItem, Card, CardContent | Hover |

- **Report line:** `States: 7 components with Hover, 1 with Focus, 2 with Disabled.`
- **Disabled folded into State:** Button had four variants with the option off (Variant × Size × Disabled) and has three with it on. The two carousel arrows' code passes `disabled`, but the page showed them enabled when captured: no `disabled` attribute, opacity 1. So they are enabled instances, as the page showed them. An occurrence counts as disabled only when the element its disabled rules sit on is disabled and looks it.
- **One button more stays plain (5 against 4):** the theme toggle. With the option off it had a variant to itself (`Disabled=false`). Now it shares the outline icon combination with the carousel arrows, and its icon sits differently from theirs, which is the existing "different icon place" limit.
- **Hover reaches into nested components, as hovering does on the page:** a card holding a button gets a Hover variant showing that button hovered. Focus and Disabled stop at nested components, which carry their own.
- **Fixed after review:** an independent review found 8 bugs, all fixed with tests:
  - A disabled button that stays a plain layer keeps its dimming; the fold now hands the opacity back to any layer that didn't become an instance.
  - A disabled button inside a repeated card is neither lost nor spread to every card; only occurrences on the page itself fold.
  - A disabled element beside the one the rules sit on (a submit beside a field) no longer disables the component.
  - The device merge's input keeps which occurrences were disabled.
  - A later device frame's instances get their Disabled state.
  - No instance is set to a state variant Figma refused to make, so there is no false "properties" note.
  - Failures are counted per component.
  - The "swapped component" warning no longer counts Focus and Disabled left out on purpose.
- **Not checked yet:** a real import, and the option's import time. The owner checks both in real Figma.
