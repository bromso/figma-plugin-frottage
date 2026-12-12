# Tracer site components: design

Date: 2026-12-01. Status: proposed, waiting for the owner's approval.

## Why

In a site import, the parts every page repeats (the header with its theme toggle and menu button, the footer, a call-to-action band) come in as plain layers, copied once per page and device. A designer who changes the header has to change it 18 times on Mainline (6 pages × 3 devices). Tracer only makes a structural component from parts that repeat within one page. A part that appears once per page never becomes one, however many pages share it.

Measured in the owner's import of Mainline (file WKMRHVJvJL3JhWVzKHcnKt, 6 pages, Laptop/Tablet portrait/Phone portrait):
- **The header** ("Navigation", 32 layers) is identical on all 6 pages: same layers, sizes and colours.
- **The footer** (43 layers) is the same on every page.
- **Across devices,** the header has the same layers but not the same size: 1220×64 on Laptop, 390×112 on Phone.
- **The theme toggle** is a plain layer in all 18 frames, because its Button props match the carousel arrows but its look doesn't.

## Decided by the owner (2026-12-01)

- Parts that repeat across a site's pages become one component each, with an instance on every page and device frame (item 1 of the options offered).
- **One component set, with a `Device` property only where needed (option 1).** Where a part changes between devices in a way a component can't switch (direction, layers shown on one device only), the set gets a `Device` variant per device, and each device frame uses its own. Where it doesn't, it's a single component whose sizes follow the Breakpoint, as Button's and CarouselItem's do.
- **Approach A:** find identical parts across pages anywhere, not only `<header>`/`<footer>`/`<nav>`, and not by asking in the review.

## What the user gets

- **Instances everywhere:** on Mainline, one `Navigation` component and one `Footer` component, each with 18 instances (one per page and device frame), and any other band the pages share, such as "Start your free trial".
- **What's inside:** components found inside a site component (Button, Card) are instances inside its main, as in any main.
- **Text that differs:** text that differs between pages is an override on that page's instance, as text in structural components is today. On Mainline nothing differs.
- **Where the mains go:** on `🧩 Components` with the File structure, else where shared mains go today.
- **Report:** `Site components: Navigation (6 pages), Footer (6 pages), Section - Start your free trial (5 pages).`, plus `Navigation: a variant per device (its layout changes between them).` when that applies.

## How it works

### What counts as a site component

- A frame subtree of at least 5 layers is a site component when an occurrence of the same look sits on at least two of the site's pages. "The same look" uses the same signature that `components.ts` uses for structural components: structure, look, placement, and nested components by tag. Texts may differ, and become overrides.
- **Largest wins:** if a part and its parent both repeat across pages, the parent is the component, and the part stays inside it. A part that is the page's whole root or its whole `Main` is never one.
- **Named components keep their own pass:** a named component's root (Button, Card) is never a site component itself. It's already a set, and site components hold its instances.
- **Matching is per device first:** the Laptop frames of all pages are compared with each other, then the Tablet frames, and so on. The same part on different devices is joined through its element key, as the device merge already pairs layers.

### Across devices

- Per part, if its occurrences on every device match once sizes are bound to the Breakpoint (the check the device merge already makes for shared mains), there's one main, from the widest device.
- Otherwise there's one set with a `Device` property whose values are the device names (`Device=Laptop`, `Device=Tablet portrait`, …). Each variant is built from its own device's occurrence, and each device frame's instances use their device's variant.
- A part that repeats across pages on some devices but not others is a site component on the devices where it repeats. Its variants cover those devices.

### Naming

- The landmark's role or tag where the page marks it: `Header`, `Footer`, `Navigation`, `Main`, `Aside`.
- Else the layer's name, as the import named it (`Section - Start your free trial`).
- Clashes get ` 2`, ` 3`.

### Where it runs

- In the site merge, after each page's own device merge and before the shared mains are laid out.
- Its output is shared mains: the same path as the named components shared across pages, so instances, overrides, Breakpoint-bound sizes, the Color Mode and Dark pairing all apply.
- It runs only in a site import (two or more pages) with the Components option on.

### Settled after the builder check (author's calls)

- **What is compared:**
  - each device's own plan of each page, as `mergeSet` leaves them;
  - after the site has given every page's variables and text styles one set of keys, so the same header carries the same token keys on every page.

  The pass runs before the shared mains are made, and its mains join them.
- **What's inside:**
  - A named component (Button, Card) inside a site component stays an instance of its shared set.
  - A structural component found within one page (`tag#n`) is taken back to plain layers inside the site component's main. Each page numbers those differently, so they can't be shared.
- **Largest wins:** only when the parent covers at least the same pages as the part inside it. Otherwise the part that reaches more pages is the component.
- **Sizes:**
  - A root that hugs, or has auto layout, matches whatever its size, as structural mains do (`rootSize`).
  - A fixed-size root must match per device.
  - A band whose height changes because its text wraps differently doesn't match, and stays as it is.
- **Instances:**
  - They use the existing `definition` and `instanceOp` path, so hover and the other state patches, language text bindings, Dark pairing and overrides work as for any shared main.
  - The main is built from the first page's occurrence on the widest device.
- **When a part gets Device variants:** its occurrences on the devices fail the same-signature check after Breakpoint sizes are bound. Then each device gets its own variant.
- **The 5-layer minimum** counts the main's own layers, with each nested instance counting as one.
- **A part that also repeats within one page** goes through today's structural pass first. The site pass sees what's left.

## Approaches

- **A. Identical parts across pages, anywhere (chosen).** It reuses the structural signature, and it finds the header, the footer and repeated bands. It could match two unrelated sections that look alike; a 5-layer minimum keeps that rare.
- **B. Landmarks only (`header`, `footer`, `nav`).** Predictable, with free names, but it misses repeated bands and sites built from plain `div`s.
- **C. Ask in the review which parts to share.** The owner decides, but every import gets an extra step, and matching is still A or B underneath.

## Goals, non-goals, anti-goals

**Goals,** on the owner's Mainline site import (6 pages, 3 devices):

1. `Navigation` and `Footer` are components with one instance per page and device frame (18 each).
2. Every device frame looks exactly as it does today, with no layer moved or recoloured.
3. A part whose layout changes per device gets `Device` variants, and each frame uses its own.
4. Switching a frame's Color Mode to Dark switches its site components too.

**Non-goals:**
- The Responsive frame keeps plain layers for now.
- Single-page imports: a part that repeats within one page is today's structural pass, unchanged.
- Matching parts that differ in look between pages, other than a text's colour (allowed since 2026-12-12, for a nav link coloured as the current page; see 2026-12-12-tracer-site-header-current-link-design.md).

**Anti-goals:**
- An import that looks different from the page.
- A whole page, or its `Main`, becoming one component.
- A user's own components changed.

## Calls made by the author (owner may override)

- At least 5 layers, on at least 2 pages.
- Largest repeating part wins, and named components are never site components themselves.
- Texts may differ (overrides); looks may not.
- Device variants are named by the device names.
- Landmark names first, then layer names.
- The Responsive frame is out for now.

## Left to the builder

- How the signature is compared across pages (an extra pass over the page plans after `mergeSet`).
- How Device variants reuse `combineAsVariants` and the existing variant naming.
- The report's exact wording.

## Stages

1. **Site components in the merge,** plus Device variants, with the Mainline debug check of goals 1–3.
2. **The owner's real-Figma check,** then whatever it finds.
