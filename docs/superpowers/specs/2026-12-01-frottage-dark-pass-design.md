# Frottage dark pass: design

Date: 2026-12-01. Status: proposed, waiting for the owner's approval. A builder check was run on 2026-12-01; its questions are answered in the text.

## Why

An imported file's Dark mode should look like the site in dark mode. Today Frottage reads a theme only where the stylesheet sets it on the root (`.dark { --background: … }`), so every rule that changes one element in dark mode is missing:
- Mainline's privacy text, which `dark:prose-invert` lightens through variables set on the article;
- the outline buttons' `dark:bg-input/30` and `dark:border-input`;
- the theme toggle's sun and moon icons, which swap by `dark:scale-0` / `dark:rotate-0`;
- 19 logos with `dark:invert`;
- hover colours in dark (`dark:hover:bg-input/50`).

In the file's Dark mode these show their Light look. The real Mainline import showed it: `/privacy` text dark on dark, with 136 contrast failures that aren't the site's.

## Decided by the owner (2026-12-01)

- **Scope B:** everything Figma can switch by Color Mode follows the site's dark mode:
  - colours (fills, strokes, text);
  - opacity;
  - whether a layer shows.

  Filters (an inverted logo) can't switch by mode; they stay as in Light and are named in the report.
- **Approach 2:** the extension captures each size a second time with the site switched into its own dark mode, then puts the page back. The import pairs the Light and Dark captures by element key.

## What the user gets

- In the file's Dark mode, each device frame and the Responsive frame look like the site in dark mode wherever colours, opacity or visibility differ. The privacy text becomes light, the outline buttons get their dark background and border, and the theme toggle shows its other icon.
- A difference rides on the theme token the layer is already bound to when that token's Dark value is the captured one. Otherwise:
  - it binds to another existing Color Mode token whose Light and Dark values both match;
  - failing that, a new variable in the **Theme** collection holds the pair. Its Light and Dark values alias Color Mode or Palette tokens where one matches, or are plain values otherwise. It is named `color/<component or frame>/<layer>/<fill|stroke|text>`, `opacity/…` or `show/…`, like the breakpoint sizes' `size/…`.
- Component states in dark: a state patch's colour that differs in Dark (`dark:hover:bg-input/50`) follows the mode the same way.
- The report says:
  - how many layers follow Dark through tokens and through new variables;
  - which layers have a dark-only filter that can't switch (`3 logos are inverted in dark mode, which Figma can't switch by mode; they keep their Light look.`);
  - when a site couldn't be switched (below).
- The capture's contrast rating then has real Dark values, and the "check by hand" notes from the import check (PR #60) fall away where the pass ran.

## How it works

### When the dark pass runs

- Only when the user ticked **Dark** in the popup (`themeChoice.dark`), and the page has a switchable dark context. A context is switchable when it is a class or an attribute selector on `html` (`.dark`, `[data-theme="dark"]`, `[data-mode=dark]`, …). It is found in either of two ways:
  - from the page's theme blocks, which `readThemes` already finds;
  - from `dark:` rules alone, for a site with no theme variables (Tailwind 3 style, owner's decision 2026-12-01): `.dark .x`, `:is(.dark *)`, `:where(.dark, .dark *)`, and the same with a dark attribute. For such a site the import makes Color Mode's Dark mode from the dark capture alone.
- A site whose dark mode is only `@media (prefers-color-scheme: dark)` can't be switched without the debugger permission. It keeps today's behaviour, with a report line (`This site switches to dark by the system setting only, so its Dark mode comes from its theme variables alone.`).
- A page already in dark when captured: the pass switches it to Light instead (removing the context), so both captures exist either way. The page is always put back as it was.
- **The base is always the Light capture:** frames, geometry, text, images and components are built from it, and Dark is laid on. With a page captured in dark, the pass's Light capture is the base.
- **Only Dark ticked:** Color Mode has one mode, so there is nothing to switch. No pass runs, and the page's own (dark) capture is the frame, as today.

### Extension

- Per size, after the Light capture (or the page's own mode), the run:
  1. adds the dark context to `<html>`;
  2. waits two animation frames, and `transition-duration` is zeroed for the pass by a style element it adds and removes (otherwise colours are read mid-transition, as measured on Mainline's buttons);
  3. captures again with the same walker and the component probe;
  4. removes the context and its style element.
- Element keys are the same in both, as the page isn't reloaded.
- The dark capture is stored in the same file beside its Light one. It is never a frame of its own.
- Format: the dark capture carries `version: { kind: "viewport", … }` like its Light twin, plus a new `pairOf: { theme: "Dark" | "Light" }` saying it is the other theme of the capture with the same device and breakpoint.
- Schema version unchanged; older files have no pair and import as today.
- Time: one more walk per size. On Mainline about 0.1 s per size.

### Mapper

- `mapCapture` maps both captures. A new `pairTheme(light: LayerPlan, dark: LayerPlan, layers)` walks the Light plan's ops and finds each one's Dark op by `nodeKey`. For each paint, stroke, text run colour, opacity and visibility, it compares the Dark value with what the Light op's binding resolves to in Dark:
  - equal: nothing to do;
  - different: a binding, per **What the user gets**.
- Ops only in one capture (Dark shows a layer Light hides, or the other way round) become a `show/…` boolean, as the Responsive frame's per-breakpoint layers do. A layer only in Dark is added, hidden in Light.
- **Sharing:** layers whose difference is the same pair (the same Light and Dark value for the same kind of property) share one new variable, named after the first layer that needed it. Mainline's privacy paragraphs, which all take `--tw-prose-body`, share one. Variables this import made count as existing tokens for the next difference.
- **Breakpoint and theme together:** a value that differs by breakpoint and by theme can't be one variable. In the owner's collections Breakpoint and Color Mode are siblings, and Theme aliases one of them. The widest breakpoint's Dark value is kept, and the report names the layer, as `mergeSet` does today ("differs by breakpoint in Color Mode; kept the … value"). A layer hidden by breakpoint and also shown only in Dark keeps its breakpoint switch, and the report names it.
- **The cap:** when the file has no room for more variables, the remaining differences keep their Light look, counted in the report (`12 dark-mode differences couldn't get a variable and keep their Light look.`).
- Component mains: a difference inside a main applies to the main when every occurrence differs the same way. Otherwise it goes to the instance as an override bound to its own variable.
- States: the Dark capture's state patches are paired with the Light ones by layer path; a colour that differs becomes a Color Mode value on the patch's paint.
- Device sets: each device frame pairs with its own size's dark capture. The Responsive frame pairs per breakpoint, as its other values do.

### Plugin

Nothing new beyond binding the new variables: Theme and Color Mode variables already bind paints, opacity and visibility.

## Approaches

- **1. Read the dark rules from the stylesheet.** No page change, but it would have to redo the cascade, inheritance, variables and transforms by hand; every gap is a wrong colour.
- **2. A second capture in the site's own dark mode (chosen).** The browser computes every value exactly; pairing reuses element keys. Costs a split-second flash per size and about 0.1 s; media-query-only sites can't be switched.
- **3. The user captures Dark themselves.** Same pairing without the automatic switch: an extra step every time, and easy to forget.

## Goals, non-goals, anti-goals

**Goals,** on Mainline (Laptop, Tablet portrait, Phone portrait, several pages):

1. In Dark, the privacy text is light, and its contrast is rated against real Dark values. No "check by hand" notes where the pass ran.
2. The outline buttons' Dark background and border match the site in dark mode (`input` at 30 %).
3. The theme toggle shows the moon in Light and the sun in Dark (or as the site has it).
4. Logos with `dark:invert` are named in the report.
5. The page is back exactly as it was after the capture (class, attributes, scroll).

**Non-goals:** filters and transforms other than show/hide; a dark pass for media-query-only sites; themes beyond Light and Dark (a site with more contexts pairs only Dark); images that differ in Dark (`<picture>` with a dark source) beyond show/hide.

**Anti-goals:**
- a capture that leaves the page in another theme;
- a new variable for a difference an existing token already holds;
- Light changing because of the pass.

## Calls made by the author (owner may override)

- Variable names `color/…`, `opacity/…`, `show/…`, in the Theme collection, like `size/…`.
- The pass runs only with Dark ticked.
- A page in dark is switched to Light for the second capture.
- Transitions are zeroed during the pass (style element added and removed).
- Main versus instance: a difference applies to the main only when every occurrence has it.
- Layers share a new variable by their Light/Dark pair, named after the first; the cap leaves the rest in Light, counted.
- A value that differs by breakpoint and by theme keeps the widest breakpoint's Dark value, reported.
- The Light capture is always the base; with only Dark ticked, no pass.

## Left to the builder

- How the context is applied when the selector has several parts (`html.dark`, `:root[data-theme=dark]`): the simplest form that `readThemes` saw match.
- The report's exact wording.
- Where the pairing lives in the mapper's order, as long as it runs after keys are set and before components are found (so mains see both).

## Stages

1. **The dark pass in the capture.** Extension switching and restoring, the paired capture in the file, the schema. Check: a Mainline capture holds both, with matching keys, and the page is unchanged afterwards.
2. **Pairing in the import.** Colours, opacity and visibility of layers and component states become mode values, plus the report. Check: goals 1–4 in real Figma.
