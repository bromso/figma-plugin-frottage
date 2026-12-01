# Frottage component states: design

Date: 2026-12-01. Status: proposed, waiting for the owner's approval. A builder check was run on 2026-12-01; its questions are answered in the text. Check 1 of `2026-11-03-frottage-intent-design.md`: "Buttons arrive as one Button component … plus hover, focus and disabled states as variants."

## Why

An imported page should read like the design system it was built with. In a real library a Button has its states: a designer switches an instance to Focus and sees the ring, and a developer reads the disabled look off the component rather than guessing. Today Frottage gives Hover only to repeated web components, and nothing else. Mainline's shadcn buttons, which are React, get no states at all.

## Decided by the owner (2026-12-01)

- **Every recognised component** gets its states, not only Button: buttons, links, inputs, tabs, accordion triggers, and cards that react to hover.
- **Approach A:** states are read from the page's style rules, as Hover is today. No element is put into a state, nothing on the page changes, and no extension permission is added.

## How it works today (for the builder)

- `packages/capture-dom/src/hover.ts`:
  - `hoverCandidates` picks repeated custom elements (a hyphen in the tag, twice or more) and everything under them.
  - `readHover` reads `:hover` rules by rewriting `:hover` to `:is(*)` and matching. The pointer never moves.
  - It records `backgroundColor`, `color`/`restingColor`, `borderColor`, `opacity`, `decoration` and `boxShadows` per element (`ElementNode.hover` in the schema).
- `packages/figma-mapper/src/hover.ts` turns these into `PlanHoverPatch`es (a layer path and what changes), behind the `hoverComponents` option, which is off by default and labelled "Hover components (slower)".
- `apps/design-plugin/src/plugin/components.ts` clones a main, applies the patches, names the copy `State=Hover`, and combines it with the main as `State=Default` (`hoverCopy`).
  - The axis is named `State` unless the code already gave the set a `State` (Radix `data-state`). See `hoverAxis` in `variants.ts`.
- A `disabled` prop that varies between occurrences becomes a `Disabled` variant property (`true`/`false`), only when some occurrence on the page is disabled.

## What the user gets

Each component that has state rules becomes a set with a `State` axis:

| State | From the rules | Shown as |
|---|---|---|
| Default | the element at rest | the main as today |
| Hover | `:hover` | changed fills, text colour, border, shadow, opacity, underline |
| Focus | `:focus-visible`, and `:focus` where no `:focus-visible` rule exists | the same, plus the ring (shadcn's `focus-visible:ring-[3px]` is a box shadow) and `outline` |
| Disabled | `:disabled`, `[disabled]`, `[aria-disabled="true"]`, `[data-disabled]` (Tailwind's `disabled:`, `aria-disabled:` and `data-[disabled]:` compile to these) | usually opacity, and colour |

- A state appears only where the rules change something for that component. A card with only a hover gets Default and Hover.
- The states sit beside the code's own variant properties. Button is `Variant × Size × State`, with each combination's states made from that combination's rules.
- **Disabled folds into State.** A component that would have had a `Disabled` property gets `State=Disabled` instead.
  - An instance whose occurrence was disabled on the page is set to `State=Disabled`; every other instance is `State=Default`.
  - A Disabled state is made from the rules even when no occurrence on the page is disabled.
- Layers inside a component change with it: the label's colour on a hovered button, an icon's colour on a focused tab. This already works for Hover through `restingColor` and per-layer patches.
- The report says how many components got each state (`States: 14 components with Hover, 9 with Focus, 6 with Disabled.`). It names the components that look interactive (a button, link, tab or form-field role) where no state rule was found, as their states may be drawn by script.

## How it works

### Capture

- **Candidates** grow beyond web components to every element the mapper recognises as a component, and everything under them:
  - repeated custom elements, as today;
  - elements with a `data-slot`;
  - elements carrying framework component information (`component` in the capture).

  A plain `<a>` or `<button>` that is not inside a recognised component is not a component, and gets no states (the owner chose "every recognised component"). The existing element limits apply.
- **Which element is in the state.** Hover applies to the component and everything in it, as hovering a child hovers its ancestors. Focus and Disabled apply to one element per component: the root when it can take focus or be disabled, otherwise the first element inside it that can (a `<button>`, `<a href>`, form field, `[tabindex]`, or an element with an interactive `role`). A rule counts when its state part is on that element. Descendants change through rules that reach them from it (`.btn:focus-visible svg`), not because they are themselves "focused". A site-wide `:focus-visible { outline }` therefore rings the focusable element only, which is what a browser shows.
- **Reading:** the selector rewriting that turns `:hover` into "assume hovered" is generalised to a state at a time:
  - Hover: `:hover`.
  - Focus: `:focus-visible`, and `:focus` (`:focus-within` is not read).
  - Disabled: `:disabled`, `[disabled]`, `[aria-disabled="true"]` and `[data-disabled]`, rewritten so they match an enabled element.

  `:not(<state>)` stays a resting selector, as `:not(:hover)` does today, so `hover:not(:disabled)` reads as a Hover rule.
- **Properties:** those recorded today, plus `outline` (colour, width, style, offset), which focus rings often use.
- **Rules that only set custom properties.** Tailwind 4's `focus-visible:ring-[3px] focus-visible:ring-ring/50` sets `--tw-ring-shadow` and `--tw-ring-color` in the state rule, while the `box-shadow` that uses them sits in a resting rule, and `hover:bg-primary/90` gives `color-mix()` over variables. The capture works the state's value out: it takes the element's resting declarations of the recorded properties, substitutes the state rule's custom properties, and resolves the result (including `color-mix()` in sRGB and oklab, which Chrome's computed style can be asked for through a hidden probe element styled with the substituted value). This is in scope: without it Goal 2 fails on Mainline. Stage 1 starts by measuring it on Mainline's button.
- **Time:** the capture always reads all three states, whatever the plugin's option, as the extension can't see it. They share one pass and one time budget, raised from 500 ms to 1 s. Stage 1 measures Mainline's capture with and without the states; more than 1 s extra is brought to the owner.
- **Schema:** `ElementNode.states?: { hover?, focus?, disabled? }`, each of the hover shape plus `outline`. The schema version stays the same. `hover` stays readable: an older file's `hover` is read as `states.hover`, and new captures write `states` only.
- **Limits:** the rule limits apply to each state separately. A page over them is read up to the limit and reported, as Hover is today.

### Mapper

- `PlanHoverPatch` becomes `PlanStatePatch` with an optional `outline`. Patches are produced per state.
- The `State` axis, and its `hoverAxis` rename rule, takes the values Default, Hover, Focus, Disabled in that order. Only states with patches are included.
- A `disabled` prop, or an `aria-disabled` / `disabled` fact, is no longer a variant property. A disabled occurrence joins the enabled occurrences of its combination, and its instance is set to `State=Disabled`.
  - The Disabled variant is the main with the Disabled rule patches. Where no Disabled rule is readable but a disabled occurrence exists, the Disabled variant is that occurrence as captured: exact, but with no rule behind it.
  - A combination that exists only disabled has no enabled rendering. Its captured occurrence becomes `State=Disabled`, and it has no Default, Hover or Focus. Figma allows such gaps in a set, and the report names them.
- Shared mains of a device set and site carry the states once. Every frame's instances choose among them.

### Plugin

- `hoverCopy` generalises to one copy per state, named `State=Focus` and so on, combined into the set with the main.
- An `outline` becomes an outside stroke of its width and colour. Outline offset can't be shown, and is left out and counted in the report. Where the layer already has a stroke, the outline goes on as a drop shadow with spread instead, as a ring.
- An instance takes its occurrence's State.
- A set from an earlier import whose variant properties no longer match (it had `Disabled`, or a `State` with only Default and Hover) is not changed: the new set is made beside it, as for any set whose properties differ, and the report says so. Designers' overrides on the old one stay intact.

### Option

- "Hover components (slower)" becomes **Component states**, under Enhancements. A domain that stored `hoverComponents` keeps its choice.
- Whether it's on by default is decided by measurement in stage 1: on if a Mainline Laptop/Tablet/Phone import takes at most 25 % longer with it than without, off otherwise, with the measured cost in the label.

## Approaches

- **A. Read the states from the style rules (chosen by the owner).** No page change, no new permission, fast, the same for every framework, and it can make a Disabled state the page never shows. It misses states drawn by script; the report names likely ones.
- **B. Put each element into each state while capturing.** Exact, but hover needs the debugger permission and its warning bar, which the owner turned down for accessibility. It also changes the page during capture and is slow with hundreds of components.
- **C. A plus real `focus()` where no rule is found.** A script `focus()` often doesn't trigger `:focus-visible`, so it adds moving parts for little.

## Goals, non-goals, anti-goals

**Goals,** on Mainline (Next.js; then the Astro build):

1. Button is one set: `Variant × Size × State` with Default, Hover, Focus and Disabled for each combination the page uses. Every button on every device frame is an instance with its State set.
2. Each state matches the site: for five sampled buttons and links, the Hover and Focus colours, ring width and colour, and Disabled opacity equal what Chrome shows when that state is forced in DevTools.
3. Accordion triggers, links, tabs and inputs that have state rules get them; the report names the interactive components that have none.
4. The web-component Hover that works today works the same.

**Non-goals:** active (`:active`), checked and open states (these are `data-state` variants already where the code says so); `:focus-within`; transitions and animation; states drawn by script; making a component interactive in the prototype.

**Anti-goals:** a state that looks different from the site, without being reported; a capture that changes the page; a capture or import noticeably slower with the option off; losing the hover the web components have today.

## Calls made by the author (owner may override)

- One `State` axis, not booleans: Figma's booleans only show or hide layers.
- `Disabled` folds into `State` rather than staying a separate property, so a disabled button can't also be hovered.
- Focus reads `:focus-visible` first, since that is the ring keyboard users see. `:focus` is used only where no `:focus-visible` rule exists.
- An outline becomes an outside stroke, or a spread shadow where a stroke exists; the offset is left out.
- The candidate list above: recognised components only, not plain links and buttons outside them.
- Focus and Disabled sit on one focusable element per component; Hover on the whole component.
- States set through custom properties (Tailwind 4 rings, `color-mix()`) are resolved, which is the largest piece of stage 1.
- The capture always reads all three states, within one 1 s budget.
- A disabled occurrence joins its combination; a combination only seen disabled gets just `State=Disabled`.
- Sets from earlier imports are left alone; a new set is made beside one that no longer matches.
- The default for the option is set by measurement (25 % rule).
- Older files' `hover` keeps working.

## Left to the builder

- How `readHover` is generalised (one pass per state or one pass reading all three).
- Exact report wording beyond the example.
- Which interactive roles the "no state rule found" line covers, within the list above.

## Stages

Each with its own plan, checked on Mainline.

1. **Capture the states.** Candidates, focus and disabled reading, outline, the schema with the old `hover` still read. Check: a Mainline capture has hover, focus and disabled on its buttons, the focus ring included. Measure the capture time.
2. **States as variants.** Mapper patches per state, Disabled folded in, the plugin's copies, the option and the report. Check: goals 1–4 in real Figma, and the import time for the option's default.
