# Tracer UI libraries (MUI first): design

Date: 2026-12-04. Status: proposed, waiting for the owner's approval.

## Why

Tracer has mostly been tried on shadcn sites. shadcn labels its own HTML (`data-slot="button"`, `data-variant`, `data-size`), so its buttons, cards and inputs come into Figma as named components with variants. Sites built with other big UI libraries get much less:

- their component names are minified in production (`?`, `o`), so they rarely become named components;
- their colours get generic names (`color/blue-600`) rather than the names their designers use (`primary/main`).

The owner wants Tracer to support MUI, Bootstrap, Ant Design, Chakra UI, Base UI, Radix UI, Mantine, HeroUI and DaisyUI: **both components and colours, starting with MUI**. The code should be reusable and use the monorepo well, so each later library is a small addition, not a new pipeline.

## Measured on MUI (2026-12-04, mui.com dashboard template, Chromium)

- **Classes name components and their props.** A button: `MuiButtonBase-root MuiButton-root MuiButton-text MuiButton-sizeSmall MuiButton-colorPrimary`. About 40 kinds on one page: SvgIcon 82, ButtonBase 59, Typography 58, Stack 37, IconButton 25, Chip 25, Box 21, Checkbox 21, Paper 13, Card 9, ListItemButton 7, Button 6, Select 3, Avatar 2, Drawer 1, …
- **Code names are minified** (`?`) on the fiber chain, but props survive (`variant`, `size`, `startIcon`).
- **The theme object is reachable from React** in the page's MAIN world: an ancestor fiber's props hold `theme` with `palette` (`primary.main/light/dark/contrastText`, a `50`–`900` scale, `grey`, `text`, `background`, `divider`, `action`, `common`), `colorSchemes.light/dark`, `typography`, `spacing`, `shape`, `breakpoints`, `vars`, `cssVarPrefix`.
- **CSS variables are optional.** This site uses MUI's CSS-variables mode (`--mui-palette-primary-main`, 42 palette vars; the docs prefix is `muidocs`). Many MUI sites, especially v5, don't, and their CSS holds raw colours only.
- **Dark** is switched with `data-mui-color-scheme="dark"` on `<html>`, an attribute valued `dark`, which the dark pass already recognises.

## Decided by the owner (2026-12-04)

- Both components and colours.
- MUI first; the other eight later, each as an adapter.
- Approach B: read the page's classes and CSS variables **and** MUI's theme through React.
- Reusable components and code, using the monorepo fully.
- **A readable code name beats the library's name** (2026-12-05). When the site's own component (`PrimaryButton`) wraps an MUI one, the Figma component set is `PrimaryButton`; the library name is kept as a secondary label (`MUI: Button`). Where the code name is minified, the library name is used. Code props win; library props fill the rest. *Amended:* where the library name wins over a minified code name, the code's props are dropped and only the class-derived props remain; a readable code name still keeps its code props (changed 2026-12-06 after the real-page check; owner to confirm).

## Approaches

- **A. Classes and CSS variables only.** Simple, works without React, extends to Bootstrap/DaisyUI. Misses colour names on MUI sites without CSS-variables mode.
- **B. A, plus the theme read through React (chosen).** Colour names on every MUI site, Light and Dark values from the theme's two schemes, same permission Tracer already uses for props. Risk: two theme colours with one value need a tie-break.
- **C. Figma-kit matching** (map to MUI's official Figma kit components). Out: needs the kit in the file and licence questions.

## Goals, non-goals, anti-goals

**Goals,** on the MUI dashboard template:

1. Button, IconButton, Chip, Card, Checkbox, Select, Avatar, ListItemButton, Badge become named component sets, with props from their classes (`Variant=Contained`, `Size=Small`, `Color=Primary`).
2. Every page colour equal to a theme palette colour gets the theme's name (`primary/main`, `grey/500`, `text/secondary`), with or without MUI's CSS variables.
3. Theme colours that differ by scheme get Light and Dark values in Color Mode.
4. Adding the next library touches only the new package's adapter file(s), its tests, and a registry line.

**Non-goals (now):** the other eight libraries; radius, spacing, typography and breakpoints from the theme; Joy UI; MUI X widgets (DataGrid, charts) as components; matching MUI's Figma kit.

**Anti-goals:** an import that looks different from the page; theme colours the page doesn't use flooding the file; a site that isn't MUI named as if it were.

## How it works

### A new package: `@repo/ui-libraries`

Pure TypeScript, JIT source like the others, no dependency beyond `@repo/capture-schema` types. It holds everything library-specific, so the probe, capture and mapper stay generic.

```
packages/ui-libraries/src/
  types.ts      LibraryAdapter, LibraryTheme, LibraryComponent
  registry.ts   ADAPTERS = [mui]; detect(doc) → adapter | null
  palette.ts    shared: flatten a nested palette to "path/name" → colour, drop non-colours
  mui/
    classes.ts  element classes → { name, props } | null
    theme.ts    raw theme object or CSS custom properties → LibraryTheme
    index.ts    the adapter
```

```ts
type LibraryComponent = { name: string; props: Record<string, string | boolean> };
type LibraryTheme = {
  library: string;                 // "mui"
  colors: { name: string; light: string; dark?: string }[]; // name "primary/main", CSS colour strings
};
type LibraryAdapter = {
  id: string; label: string;       // "mui", "MUI"
  detect(doc: Document): boolean;  // MUI: any element with a `Mui…-root` class
  component(el: Element): LibraryComponent | null;
  themeFromCode?(raw: unknown): LibraryTheme | null;          // from a framework's theme object
  themeFromCss?(props: Record<string, string>): LibraryTheme | null; // from custom properties
};
```

Each later library implements what it has: Bootstrap and DaisyUI `component` + `themeFromCss`; Ant Design, Mantine, Chakra classes + their theme objects; Radix/Base UI `data-state`-style attributes.

### MUI components (`mui/classes.ts`)

- The name is the **last** `Mui<Name>-root` class on the element, so `MuiButtonBase-root MuiButton-root` is Button and `MuiPaper-root MuiCard-root` is Card.
- Props from that name's modifier classes: `Mui<Name>-<variant>` for the bare variant words (`text`, `contained`, `outlined`, `filled`, `standard`, `elevation`, `rounded`…) → `variant`; `-size<Value>` → `size`; `-color<Value>` → `color`; `Mui-disabled` → `disabled: true`. Values as MUI writes them in code (`contained`, `small`, `primary`).
- **Not components** (layout, text and transitions, listed in the adapter): Box, Stack, Grid, Container, Typography, SvgIcon (the icon pass handles icons), TouchRipple, Collapse, Fade, Grow, Backdrop, and anything whose name starts with `Charts`, `DataGrid` or `Pickers`, or ends in `Chart`; also the MUI X trees (RichTreeView, SimpleTreeView, TreeItem, TreeItem2), Gauge, SparkLineChart, DateCalendar and DayCalendar.

### Where it runs

- **component-probe (page's MAIN world).** After the React/Vue adapters, `detect` picks the page's library. Its `component(el)` plays the part `data-slot` plays today: a library name beats a minified code name (kept as `codeName`, its props dropped: minified components are internals, so only the class-derived props remain), a readable code name beats the library name (kept as `library` label) and keeps its code props, with library props filling the rest (changed 2026-12-06 after the real-page check; owner to confirm). The React walker gains `findTheme(doc, has, roots)`: the theme read from the ThemeProvider nearest the library's own components, walking up the fiber chain from each library root; the theme governing most of them wins, a tie going to the first found; without one there, the first fiber whose props hold an object with `palette` (changed 2026-12-06 after the real-page check; owner to confirm). It is passed raw to `themeFromCode`. The probe writes the theme JSON to `<html data-tracer-library="…">`, bounded (at most 300 colours, names ≤ 60 chars, values ≤ 60 chars).
- **capture-dom (isolated world).** Reads and validates the attribute (by hand, like `component.ts`), and when the probe gave none but `detect` says MUI, calls `themeFromCss(cssCustomProperties)`. Puts the result on `capture.tokens.library`.
- **capture-schema.** `tokens.library?: { library: string; colors: { name; light; dark? }[] }` in Zod, with the same bounds; older captures have none.
- **figma-mapper.** Before Tracer's own naming (`primitiveName`, Tailwind names), a page colour exactly equal (8-bit) to a theme colour takes the theme's name, Light value first. Where two theme colours share a value, ties are decided from the theme's own light/dark pair, not from the modes the import makes: colours equal in both Light and Dark are alike and the first in the palette's order wins; where the theme has no dark values, only colours of one palette group are alike (`background/default` before `background/paper`); any other tie (`primary/contrastText` and `background/default`, both `#fff`) is ambiguous and binds the one equal scale primitive (`common/white`), else Tracer's usual naming (changed 2026-12-06 after the real-page check; owner to confirm). Theme colours only become variables when the page uses them. `main/light/dark/contrastText`, `text`, `background`, `divider` and `action` names are Theme tokens; the numbered scales, `grey` and `common` are Palette primitives, in the collections `layering.ts` already makes. A theme colour with a `dark` value gives its Color Mode variable that Dark value when no dark capture did.
- **Report:** `UI library: MUI (34 components, 18 colours named from its theme).`

### What stays generic

The probe, capture, schema and mapper only see `LibraryComponent` and `LibraryTheme`. Nothing outside `packages/ui-libraries` mentions MUI.

## Stages

1. **Package and MUI components:** `@repo/ui-libraries` with types, registry, MUI classes; probe uses it. Check goal 1 on a self-capture of the dashboard template.
2. **Theme to capture:** MUI theme from code and from CSS variables, schema field, capture-dom. Check on the template and on one MUI site without CSS variables.
3. **Colours in the mapper:** naming, Light/Dark, report line. Check goals 2–3, then the owner's real import.

## Calls made by the author (owner may override)

- One new package rather than growing `component-probe`, so capture-dom and the mapper can share the adapter types without bundling the React walker.
- Layout/text components (Box, Stack, Typography…) and MUI X widgets are not components.
- Theme names follow MUI's palette paths (`primary/main`), as MUI's docs and Figma kit write them.
- Only colours the page uses become variables.
- Radius, spacing, typography and breakpoints from the theme wait for a later stage.

## Settled after the builder check (author's calls)

- **A site already on MUI's CSS variables:** the theme name replaces the name Tracer would make from `--mui-palette-primary-main`; it's the same colour under MUI's own path. Where the dark capture and `theme.colorSchemes.dark` both give a Dark value, the dark capture wins (it is what the page showed); the theme's Dark value only fills in where no dark capture did. The hook sits where custom properties and inferred colours get their names (catalogue and inference), so both paths name alike.
- **One value that is both semantic and a scale step** (`primary/main` = `primary/400`): two linked variables, as the owner's layered setup has it. The semantic name is a Color Mode variable (same Light and Dark when it doesn't switch), aliased by the Theme token, and its value is the Palette primitive named after the scale step (`primary/400`). A value with no scale name gets Tracer's usual primitive name.
- **Placement:** semantic names (`main`, `light`, `dark`, `contrastText`, `text`, `background`, `divider`, `action`) follow the path captured custom properties already take in `layering.ts`: Color Mode variable plus Theme alias. Scales, `grey` and `common` are Palette primitives.
- **A library theme is a theme source:** with one, `inferTheme` adds no guessed `background`/`foreground`/`primary`. *Amended:* only where at least one of the library's colours binds; a page whose colours the theme doesn't hold (one embedding a few MUI widgets) keeps the theme source and inferred roles it would have had without it (changed 2026-12-06 after the real-page check; owner to confirm).
- **Library classes name a component on every element**, not only where code names none (the `data-slot` gating doesn't apply): a Button inside a Card is a Button instance inside the Card main, as with code-named components. Parts (`MuiButton-startIcon`, `MuiChip-label`) aren't roots, so never components. Where the React walker found a minified name on an element with a library root, the library's name wins and the code's props are dropped (minified components are internals), so only the class-derived props remain; a readable code name still keeps its code props (changed 2026-12-06 after the real-page check; owner to confirm).
- **The theme is read from the ThemeProvider nearest the library's own components,** not the first one found on the page: the theme governing most of them wins, so a template's inner theme beats an app's outer one where it wraps the library's elements (changed 2026-12-06 after the real-page check; owner to confirm).

## Known limits

- Colours inside inline SVG (charts, for example) are not bound to variables. This is pre-existing for all sites, not only library ones; binding them needs a new SVG op field and sandbox work.

## Left to the builder

- Exact modifier-word list per component, from MUI's class docs.
- How the mapper's naming hook slots into `infer.ts` / `layering.ts`.
- Test fixtures (happy-dom snippets with MUI classes; a theme object literal).
