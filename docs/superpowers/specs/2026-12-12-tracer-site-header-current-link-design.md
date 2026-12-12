# Tracer: a site header whose current-page link has its own colour

Date: 2026-12-12. Status: approved by the owner (approach A, "go with your pick").

## Why

On Mainline the header is the same on all six pages except one thing: the link for the page you are on is grey (`oklch(0.556 0 0)`) instead of black (`oklch(0.145 0 0)`). Measured on mainline-nextjs-template.vercel.app on 2026-12-12: About Us is grey on /about, Pricing on /pricing, FAQ on /faq and Contact on /contact, while / and /privacy have no grey link. Nothing marks the link as current: there is no `aria-current` and no data attribute. The site-component rule said "texts may differ, looks may not", so the header came in as loose copies rather than one component.

## Decided

- **Approach A:** a text's colour may differ between pages, like its wording. It comes back as a text override on that page's instance, bound to its colour token, so Color Mode still switches it.
- Only text colour (each run's colour, opacity and token). Fills, strokes, weight, size and everything else must still match.
- The main is built from the first page's occurrence, as before. On Mainline that is the home page, where every link is black.

## Approaches

- **A. Text colour may differ (chosen).** This is small: text overrides already carry their runs, colour included. Two unrelated parts still have to match in everything else to join.
- **B. A "Nav link" component with a Current variant.** It reads better as a design system, but the page gives no signal for which link is current, and this is several times the work.
- **C. Allow any small look difference.** It would catch more sites, but it weakens the rule that keeps unrelated parts apart.

## How

- `uncoloured(op)` (figma-mapper `components.ts`) is a text op with its runs' colour and opacity set to one value.
- `findSiteParts` signs ops through it, so pages whose header differs only in a text colour find the same part.
- `buildSet` uses it for site sets (`siteNames`) when comparing a variant's parts across entries, so other pages join the main. A text's own `colorKey` already never compared (`INNER`).
- `overridesOf` was unchanged: a text whose runs differ from the main's gets a text override with its runs.
- Within one page, the structural pass and named components (Button, Card) still compare colour.
- **Texts inside a named component keep their colour in the site pass (fixed after review).** A named set compares colour, so a nav link that is a named component (a `data-slot` link) and is grey on one page stays plain layers. A header holding it can't be one component either. Before this fix, the site pass still claimed that header, and the report said "Site components: Header (2 pages)" while only one page had it. On Mainline the nav links carry no `data-slot`, measured 2026-12-12.
- **A site part has no `Label` property (fixed after review).** Its first text used to become the Label, and the Label carries wording only. A first text whose wording and colour both differed then lost its colour. Every differing text is now a text override, as the parent spec says.

## Goals

1. Mainline's header is one `Header` (or `Navigation`) component with an instance in every page and device frame.
2. On each page, that page's link shows its own colour through an override, and every frame looks as the page does.
3. A header that differs in anything other than text colour still doesn't join.

## Not done

- Telling a "current" link apart from any other differently coloured text: any text colour may differ in a site part.
- Not yet run on the real Mainline import. The owner re-imports to check goals 1 and 2.
