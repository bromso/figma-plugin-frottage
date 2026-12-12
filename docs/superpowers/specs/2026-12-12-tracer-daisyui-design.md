# Tracer UI libraries: DaisyUI (v4 and v5)

- **Date:** 2026-12-12.
- **Status:** proposed, waiting for the owner's approval. Builder check done (2026-12-12); its questions are settled below as the author's calls.
- **Builds on:** Bootstrap (#98: `flat-classes` table, root-style detection), Radix Themes (#103: `themeElement`), HeroUI (#105: bare colour components converted, read from `<html>`).
- **Branch:** `feat/ui-libraries-daisyui` (worktree `~/Sites/figma-plugin-frottage-daisyui`), stacked on `feat/ui-libraries-heroui`.

## Why

DaisyUI is the last library on the owner's list (MUI, Bootstrap, Ant Design, Chakra UI, Base UI, Radix UI, Radix Themes, Mantine, HeroUI, DaisyUI). Today a DaisyUI page's components come through as unnamed layers. On React sites, a site's own code name sometimes wins instead. Its theme colours aren't read.

## Decided by the owner (2026-12-12)

- **v4 and v5 both.** v5 is current (daisyui.com); v4 is still on many deployed sites (v4.daisyui.com).
- Everything else is the author's call ("go with your pick").

## Measured (2026-12-12, daisyui.com v5 and v4.daisyui.com, component pages)

**CSS only, class-named.** DaisyUI ships no JavaScript components. Every component is a class on the element, with modifier classes `<base>-<modifier>`. That works on any site (React, Vue, Svelte, plain HTML). daisyui.com itself is not React.

Modifier families, the same on every form-like component:
- **colours** `primary secondary accent neutral info success warning error`. v4 lacks `neutral` on radio, and has fewer colour classes on some rows.
- **sizes** `xs sm md lg xl`. `xl` is v5 only.
- **styles** `outline dash soft ghost link`. `dash` and `soft` are v5 only. v4 inputs have `-bordered`, which v5 dropped (v5 inputs are always bordered).

Classes measured (v5 unless marked):

| Row | Base | Modifiers |
|---|---|---|
| Button | `btn` | colour; size; style `outline dash soft ghost link`; shape `square circle wide block`; `btn-active`, `btn-disabled` |
| Badge | `badge` | colour; size; style `outline dash soft ghost` |
| Card | `card` | size (v5); `card-border`, `card-dash` (v5), `card-bordered`, `card-compact` (v4); `card-side` |
| Input / Textarea / Select / FileInput | `input` `textarea` `select` `file-input` | colour; size; `-ghost`; `-bordered` (v4) |
| Checkbox / Radio / Toggle / Range | `checkbox` `radio` `toggle` `range` | colour; size (v4 radio has none) |
| Tab | `tab` | `tab-active`, `tab-disabled`. Style and size sit on the parent `tabs` (`tabs-box/border/lift` in v5, `tabs-boxed/bordered/lifted` in v4) |
| Alert | `alert` | colour (`info success warning error`); style `outline dash soft` (v5); `alert-vertical` (v5) |
| Progress | `progress` | colour |
| Loading | `loading` | kind `spinner dots ring ball bars infinity`; size |
| Kbd | `kbd` | size |
| Avatar | `avatar` | `avatar-online`, `avatar-offline`, `avatar-placeholder` (v5) |
| Status (v5) | `status` | colour; size |
| Link | `link` | colour; `link-hover` (not a row: see Anti-goals) |
| Stat | `stat` | — (not a row: see Anti-goals) |

**Theme variables on the root:**
- **v5** keeps 20 ready colours, for example `--color-primary: oklch(45% .24 277.023)`. The names are `--color-{base-100, base-200, base-300, base-content, primary, primary-content, secondary, secondary-content, accent, accent-content, neutral, neutral-content, info, info-content, success, success-content, warning, warning-content, error, error-content}`. It also has `--radius-field`, `--radius-box`, `--radius-selector`, `--size-field`, `--border` and `--depth`.
- **v4** keeps the same 20 colours as bare OKLCH components in short names, for example `--p: 65.69% .196 275.75`. The names are `--p --pc --s --sc --a --ac --n --nc --b1 --b2 --b3 --bc --in --inc --su --suc --wa --wac --er --erc`. It also has `--rounded-btn`, `--rounded-box` and `--tab-radius`.
- Themes switch through `data-theme` on `<html>`, or on any element for a scoped theme.

## Approaches

- **A. Class table (chosen; the only one that fits).** A `flat-classes` table, as Bootstrap, Chakra, Mantine and Radix Themes use. DaisyUI names everything in classes and has no code, so this is a complete match.
- *Code names (HeroUI's hook):* no. DaisyUI has no components in code.
- *Markers only:* no. That would give names without props or attribution.

## Goals, non-goals, anti-goals

**Goals**
1. On a DaisyUI v4 or v5 page, the rows above are named with library attribution. Props are read from modifier classes: variant (style), colour, size, shape, and states (active, disabled, checked).
2. The 20 theme colours come through with v5 names on both versions. v4's bare components are converted to `oklch(…)`.
3. Report line: "N components named by DaisyUI."
4. Shared code changes nowhere. Earlier libraries behave exactly as before.

**Non-goals**
- Layout-only and overlay parts: Join, Menu, Dropdown, Modal, Drawer, Navbar, Footer, Hero, Indicator, Swap, Tooltip, Mask, Divider, Steps, Timeline, Chat, List, Fieldset.
- Scoped themes (`data-theme` on an element below `<html>`) and the dark theme when the page serves light. One scheme is read, as served, like every other library.
- Tailwind's own colour scale (`--color-red-500` and so on). It's Tailwind's, not DaisyUI's.
- DaisyUI v3 and older.

**Anti-goals**
- **Tailwind utilities named as components.** `collapse` and `table` are Tailwind utilities as well as DaisyUI classes, so they aren't rows.
- **Site classes named as components.** Several bases are plain words a site's own CSS also uses (`link`, `stat`, `loading`, `input`, `progress`). `link` and `stat` aren't rows (author's call: too generic, and nothing in them to read). Every other row names an element only when its tag fits (table below).
- **Bootstrap pages detected as DaisyUI**, or the reverse. Both write `btn`, `card`, `badge` and `alert`.
- **Non-colour variables in the palette** (`--radius-*`, `--size-*`, `--border`, `--depth`, `--rounded-*`).
- Exceeding the probe bundle limit (49152, unchanged).

## How it works

### Adapter (`packages/ui-libraries/src/daisyui/`)

- **Table (`classes.ts`).** One `FlatRow` per row above, matched on its base class, in table order with Button first.
  - The shared families (colours, sizes, styles) are written once and reused.
  - **Tags (author's call).** Each row names only an element whose tag fits:
    - Button: `button a input label div`;
    - Badge, Kbd: `span div kbd`;
    - Card, Alert, Avatar: `div section article`;
    - Input: `input label`;
    - Textarea: `textarea`;
    - Select: `select label`;
    - FileInput, Checkbox, Radio, Toggle, Range: `input`;
    - Tab: `a button input div`;
    - Progress: `progress`;
    - Loading, Status: `span div`.

    A thin `daisyuiComponent(el)` checks the tag, then calls `flatComponent`. `flat-classes` itself is unchanged.
  - **Prop keys and values:**
    - `variant`: the style modifier, or a fallback when none is present.
      - Button, Badge, Alert: `outline dash soft ghost link`, fallback `"solid"`.
      - Card: `card-border` and v4 `card-bordered` both give `"border"`, `card-dash` gives `"dash"`, fallback `"solid"`.
      - Input, Textarea, Select, FileInput: `-ghost` gives `"ghost"`, v4 `-bordered` gives `"bordered"`, fallback `"default"`. A plain v4 input has no border and a plain v5 one does, and the element doesn't say which version it is, so `"default"` makes no claim.
    - `size`: the size modifier, fallback `"md"`, so `btn` and `btn btn-md` share a variant. Only on rows that have sizes.
    - `color`: the colour modifier, fallback `"default"`. Only on rows that have colours.
    - `shape`: Button only;
    - `kind`: Loading only;
    - flags `active`, `disabled`, `checked`, `vertical`, `side`, `compact`, `online`, `offline`, `placeholder`.
  - **States.**
    - `disabled` comes from `<base>-disabled` or the shared attribute check (`disabled`, `aria-disabled="true"`).
    - Button `active` comes from `btn-active`.
    - Tab `active` comes from `tab-active`, `aria-selected="true"` or a `checked` attribute (v5 radio tabs).
    - Checkbox, Radio and Toggle `checked` come from the `checked` attribute.
- **Detection (`detect.ts`).** It reads the root's computed style, as Bootstrap does.
  - v5 needs `--color-base-100`, `--color-primary-content` and `--radius-field` all set.
  - v4 needs `--b1`, `--pc` and `--bc` set, and `--p` holding OKLCH components (`<number>% <number> <number>`). `--rounded-btn` isn't required, because sites override it.
  - DaisyUI writes its default theme on `:root` even when a site puts `data-theme` on `<body>` or a wrapper, so detection holds there too.
  - Tailwind v4 alone defines none of these.
- **Colours (`theme.ts`).** Read from `<html>` via `themeElement`. Like HeroUI, v4's bare values would be dropped by the walk's root-variable filter.
  - The order is a fixed list of the 20 names: `base-100`, `base-200`, `base-300`, `base-content`, then each of `primary secondary accent neutral info success warning error` followed by its `-content`.
  - For each name, v5's `--color-<name>` is used when set. Otherwise v4's short name is used, converted to `oklch(<components>)`.
  - Every value passes `isColor` and `MAX_LIBRARY_TEXT`.
  - Kind is `semantic`. DaisyUI has no scales.
  - The palette is null when `primary` is missing.
- **Registry.** `daisyui` goes after `heroui` and before `baseUi`: `[mui, bootstrap, antd, chakra, mantine, heroui, daisyui, baseUi, radixThemes, radix]`. Bootstrap comes earlier, so a page with Bootstrap's `--bs-*` variables stays Bootstrap.

### Boundary, bundle, report

- The boundary pattern gains `DaisyUI|daisyui|daisyUI`. No library names in shared packages.
- **Budget.** About 3.5 KB is left (probe at 45615 of 49152). If the build goes over, cut rows in this order: Status, Avatar, Kbd, Loading.
- Mapper report line: "N components named by DaisyUI."
- One changeset, `minor`, with the same seven packages as earlier libraries.

## Known limits

- **Tab carries no style or size.** They sit on the parent `tabs`, and a row reads only its own element.
- **`checked` is the attribute,** so it reflects the page as written, not a box the visitor ticked afterwards.
- **v5 `input` on a `<label>` wrapper.** v5 often writes `<label class="input">` around a bare `<input>`, and the label is what gets named Input. That's correct for Figma, since the label is the visible field.
- **No Collapse and no Table rows,** because of the Tailwind utility clash. No Link or Stat rows either.
- **A theme set on `<body>` or a wrapper.** The palette is DaisyUI's default theme from `:root`, not the wrapper's.
- **One colour scheme.** A page switching light/dark by media query reports the scheme it serves, in the `light` field, as for every other library.
- **Radio tabs.** A `checked` radio tab is reported active as written.
- **Class names win over code names.** On a React DaisyUI site, an element carrying `btn` is DaisyUI's Button even when the site's own `BuyButton` component renders it. This isn't shared behaviour (on Bootstrap pages the site's name wins); the adapter opts in with an empty `codeProps`, as Radix Themes does.

## Stages

1. Adapter: table, detection and theme, with tests on a fixture of measured v5 and v4 markup.
2. Registration plus probe, capture, mapper and e2e tests, the boundary test, the changeset, full local CI uncached, and the bundle measurement.
3. Real-page check on daisyui.com (v5) and v4.daisyui.com, recorded in this spec.

## Left to the builder

- How the shared families are written to keep the table small.
- Fixture contents, as long as they are the measured classes above.
- Which pages the real-page check covers (at least button, input, tab and alert on each version).

## Built (2026-12-12)

- No rows were cut. Shrinking the class table without changing behaviour brought the probe bundle from 49501 to 49102 bytes (limit 49152 unchanged, 50 bytes left).
- The adapter has `codeProps: () => undefined` so its class names win over a site's own code names (see Known limits).

## Real-page check (2026-12-12, branch build, light scheme as served, mapped without Figma)

| Page | Named by DaisyUI | Sets (props) | Palette (captured → variables) |
|---|---|---|---|
| v5 button | 5 | Button ×58 (Variant, Color, Size, Shape, Active, Disabled), Badge ×6, Input ×2, Tab ×2 (Active), Loading | 20 → 20 |
| v5 input | 5 | Input ×15 (Variant, Color, Size), Button ×6, Badge ×6, Tab ×2, Kbd | 20 → 13 |
| v5 tab | 4 | Tab ×2 (Active), Button ×5, Badge ×6, Input ×2 | 20 → 12 |
| v5 alert | 5 | Alert ×18 (Variant, Color, Vertical), Button ×6, Badge ×5, Input ×2, Tab ×2 | 20 → 18 |
| v5 checkbox | 5 | Checkbox ×14 (Color, Size, Checked), Button ×5, Badge ×4, Input ×2, Tab ×2 | 20 → 13 |
| v5 badge | 4 | Badge ×45 (Variant, Color, Size), Button ×6, Input ×2, Tab ×2 | 20 → 20 |
| v4 button | 5 | Button ×37 (Variant, Color, Size, Active, Shape), Badge ×4, Tab ×2, Loading, Kbd | 20 → 20 |
| v4 input | 5 | Input ×13 (Variant, Color, Size), Button ×4, Badge ×5, Tab ×2, Kbd | 20 → 16 |
| v4 tab | 4 | Tab ×2 (Active), Button ×4, Badge ×4, Kbd | 20 → 11 |
| v4 alert | 5 | Alert ×5 (Color), Button ×5, Badge ×3, Tab ×2, Kbd | 20 → 17 |

- Both versions give the 20 colours under the same names; v4's bare values arrive as `oklch(…)` (v4 primary `oklch(49.12% .3096 275.75)`).
- The mapper keeps only the colours the page uses, so 11–20 become variables.
- The docs pages' example tabs are rendered as code snippets, so only the site's own two navigation tabs are real Tab elements.
- No site element was named wrongly.
