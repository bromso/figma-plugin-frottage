# Tracer UI libraries: Bootstrap

Date: 2026-12-07. Status: proposed, waiting for the owner's approval. Builds on the MUI design (`2026-12-04-tracer-ui-libraries-design.md`, PR #96) and its package `@repo/ui-libraries`.

## Why

The owner wants Tracer to work on sites built with the big UI libraries, not only shadcn: both components and colours, one library at a time, each as a small addition to `@repo/ui-libraries`. MUI is done (PR #96). Bootstrap is next.

## Decided by the owner (2026-12-07)

- **All of Bootstrap 5.x** (5.0 to 5.3): components and colours, with Dark values where the site has them (5.3).
- **Bootstrap 4: components only.** Its colour variables have no prefix (`--primary`), so its colours are left to Tracer's normal naming.
- Bootstrap 3 gets nothing.
- How it's built is the author's call ("go with your pick").

## Measured (2026-12-07, Bootstrap's own stylesheets from jsDelivr)

- **5.0.2:** `:root` holds 21 colours: the named colours `--bs-blue` to `--bs-cyan`, `--bs-white`, `--bs-gray` and `--bs-gray-dark`, plus the 8 roles `--bs-primary`, `secondary`, `success`, `info`, `warning`, `danger`, `light` and `dark`.
- **5.2.3:** adds `--bs-black`, `--bs-gray-100` to `--bs-gray-900`, `--bs-body-color`, `--bs-body-bg`, `--bs-border-color`, `--bs-border-color-translucent`, `--bs-link-color`, `--bs-link-hover-color`, `--bs-code-color` and `--bs-highlight-bg`.
- **5.3.3:** adds, per role, `--bs-<role>-text-emphasis`, `--bs-<role>-bg-subtle` and `--bs-<role>-border-subtle`. It also adds `--bs-emphasis-color`, `--bs-secondary-color`, `--bs-secondary-bg`, `--bs-tertiary-color`, `--bs-tertiary-bg`, `--bs-heading-color`, `--bs-highlight-color` and the form valid/invalid colours.
  - `[data-bs-theme=dark]` restyles the body, emphasis, subtle, border, link, code, highlight and form colours.
  - The 8 roles and the named colours stay the same in Dark.
- **4.6.2:** `:root` has the same colours without a prefix (`--blue`, `--primary`, …), next to `--breakpoint-xs` to `--breakpoint-xl` and `--font-family-sans-serif`.
- Tracer's dark-theme reader (`capture-dom/src/themes.ts`) already accepts `:root, [data-bs-theme=light]` as Light and `[data-bs-theme=dark]` as Dark, because the attribute name contains "theme". No change is needed there.
- Not yet measured on a live Bootstrap page; that is a stage of this work (see Stages).

## Approaches

- **A. A Bootstrap adapter built from a shared "flat classes" table (chosen).**
  - Bootstrap's classes are unprefixed words (`btn btn-outline-primary btn-sm`, `alert alert-warning`).
  - A small shared helper in `@repo/ui-libraries` reads such classes from a table. Each row gives a base class, a component name, and how its modifier classes become props.
  - Bootstrap's adapter is mostly that table. DaisyUI (`btn btn-primary`), and partly HeroUI and Ant Design (`ant-btn-primary`), can reuse it. This is the "good reusable components" the owner asked for.
- **B. A hand-written Bootstrap matcher like `mui/classes.ts`.** Quicker for Bootstrap alone, but every later class-based library would repeat the same loop.
- **C. Reading Bootstrap's components through React-Bootstrap's code.** Out: most Bootstrap sites are plain HTML, and the classes already say everything.

There is no theme object to read through code; Bootstrap's theme exists only as CSS variables. So the colours side has one way: `themeFromCss`.

## Goals, non-goals, anti-goals

**Goals:**

1. On a Bootstrap 5 page, the components in the table below become named component sets with props from their classes, for example `Button`: `Variant=Outline`, `Color=Primary`, `Size=Sm`.
2. Page colours equal to Bootstrap's theme colours take Bootstrap's names (`primary`, `body-bg`, `gray-100`). On 5.3, the colours that change in Dark get Dark values.
3. On a Bootstrap 4 page, the same components are named; colours are not.
4. Adding the next class-based library means a table and a registry line, not new matching code.

**Non-goals:**
- Bootstrap 3.
- Bootstrap's spacing, radius, typography and breakpoints.
- Component-level variables (`--bs-btn-bg` on `.btn`).
- `navbar`, `container`, `row`, `col-*` and the utility classes as components.
- Matching Bootstrap's Figma kits.

**Anti-goals:**
- A site that isn't Bootstrap but has a `btn` class named as Bootstrap. Detection must not rely on class names alone, because DaisyUI also writes `btn btn-primary`.
- An import that looks different from the page.
- Theme colours the page doesn't use flooding the file. PR #96's pruning already covers this.

## How it works

### Detection (`bootstrap/index.ts`)

- **Bootstrap 5:** the root's computed style has `--bs-primary`, `--bs-secondary` and `--bs-success`. Bootstrap always writes its role colours, even in a trimmed build or a Bootswatch theme, while the named colours (`--bs-blue`) can be dropped.
- **Bootstrap 4:** the root has `--primary`, `--breakpoint-md` and `--font-family-sans-serif`, and no `--bs-primary`. Bootstrap 4's own `:root` block is the only common source of all three.
- A build with a custom Sass `$prefix` (`--xyz-primary`) isn't detected. This is a known limit.
- Class names never decide on their own. Bootstrap is registered after MUI in `ADAPTERS`.
- A page where both match (MUI inside a Bootstrap shell) gets MUI, the first match. That is the existing registry rule.

### Colours (`bootstrap/theme.ts`, `themeFromCss`)

- **Names:** each colour is named after Bootstrap's own variable without `--bs-`: `primary`, `primary-bg-subtle`, `body-bg`, `gray-100`. Developers know these names from Bootstrap's docs.
- **Kinds:**
  - The named colours (`blue` … `cyan`, `white`, `black`, `gray-100` … `gray-900`) are `scale`.
  - Everything else is `semantic`.
- **Left out:**
  - `--bs-gray` and `--bs-gray-dark`, which are copies of `gray-600` and `gray-800`.
  - The `-rgb` triplets.
  - Non-colour values (`--bs-heading-color: inherit`).
- **No prefix (Bootstrap 4):** `themeFromCss` returns null.
- **No `dark` values:** the reader gives none. A colour's Dark value comes from the site's `[data-bs-theme=dark]` variables, through PR #96's renaming of a site variable by its suffix. That path keeps the site's Dark value.
- **Ties between flat names (fix in shared code):** `alikeInTheme` in `figma-mapper/src/library.ts` works out a colour's group from the text before its last `/`. A name with no slash gets a nonsense group today, its own name minus the last character. The fix: a name with no slash is a group of its own. Bootstrap's reader gives no `dark` values, so two Bootstrap roles with one value are never alike. The colour then takes the single equal named colour (`white`, `gray-900`), or none, by PR #96's rule. MUI's names all have a slash, so MUI is unaffected.
- **Dark values:** they exist only on an import with Light and Dark, through the dark capture and the site's `[data-bs-theme=dark]` variables. A Light-only import has no Dark mode, so it needs none. The reader doesn't parse dark rules itself.
- **Names with hyphens (schema change):** `LIBRARY_COLOR_NAME` in `capture-schema/component-rules.ts` today allows only letters and digits between slashes. It is widened to allow single hyphens inside a segment: `^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)*$`.
  - **Compatibility (author's call):** `tokens.library` is new in PR #96 and not yet released. The plugin on master drops it as an unknown key. To keep a later mismatch from breaking imports, `tokens.library` gets `.catch(undefined)` in the schema. A library theme that a plugin can't read is then ignored, and the rest of the capture imports. This helps every later library that needs a new name shape.
  - Why flat names and not slashes: a slash would put `primary` and `primary/bg-subtle` side by side as a variable and a group of the same name.

### Components (`flat-classes.ts` shared, `bootstrap/classes.ts` table)

**The shared helper,** `flatComponent(el, table)`:
- It finds the first table row whose base class the element has. Rows are in priority order.
- It then reads props from the element's other classes:
  - A **choice** prop takes the value from a class pattern such as `btn-{color}`, `btn-outline-{color}`, `alert-{color}` or `text-bg-{color}`, checked against a closed list of values.
  - A **flag** prop is true when a class such as `active`, `disabled` or `alert-dismissible` is present.
  - A **size** prop comes from `-sm` and `-lg` classes.
- Disabled is also read from the `disabled` attribute and `aria-disabled="true"`.
- It returns `{ name, props }`, like `muiComponent`. Prop keys are lowercase (`variant`, `color`, `size`, `active`), as MUI's are; the mapper capitalises them for Figma.
- **React-Bootstrap (author's call, after the builder check):** React-Bootstrap's own props don't match the classes' shape. It passes `variant="outline-primary"` as one prop, where the classes give `variant=outline` and `color=primary`. So when a readable code name equals the library's name (`Button` is `Button`), the element is the library's own component: its props come from the classes only, as for a minified name. The same Button then makes the same set whether the site is React or plain HTML. A site's own wrapper with a different name (`PrimaryButton`) still keeps its code props, as decided for MUI. This changes the probe's merge rule in `component-probe/src/index.ts` for MUI too, where a readable `Button` (a development build) now gets class props only.

**The colour values:** `primary secondary success info warning danger light dark`. Buttons also take `link`.

| Base class | Component | Props |
|---|---|---|
| `btn` | Button | Variant (`solid` / `outline` from `btn-outline-*` / `link` from `btn-link`), Color, Size, Active, Disabled |
| `btn-close` | CloseButton | Disabled |
| `badge` | Badge | Color (`text-bg-*` 5.2+, `bg-*` 5.0–5.1, `badge-*` 4), Pill (`rounded-pill`, `badge-pill`) |
| `alert` | Alert | Color, Dismissible |
| `card` | Card | — |
| `list-group-item` | ListGroupItem | Color, Action, Active, Disabled |
| `nav-link` | NavLink | Active, Disabled |
| `dropdown-item` | DropdownItem | Active, Disabled |
| `page-item` | PageItem | Active, Disabled |
| `breadcrumb-item` | BreadcrumbItem | Active |
| `accordion-button` | AccordionButton | Collapsed |
| `form-control` | Input | Size, Valid (`is-valid`), Invalid (`is-invalid`) |
| `form-select` | Select | Size, Valid, Invalid |
| `form-check` | Check | Switch (`form-switch`), Inline (`form-check-inline`) |
| `spinner-border`, `spinner-grow` | Spinner | Variant (`border` / `grow`), Size, Color (`text-*`) |
| `progress` | Progress | — |
| `toast` | Toast | — |

The order in the table is the priority order. For example, `btn` comes before `nav-link` on an `<a class="nav-link btn">`. The table covers Bootstrap 4 as well as 5; 4's `badge-*` and `badge-pill` are listed above, and 4's custom forms (`custom-select`) are left out.

### Where it runs

- Unchanged from PR #96.
- The component probe calls `adapter.component(el)`, and the capture calls `themeFromCss` with the root's collected custom properties.
- The report lines are generic already: "N components named by Bootstrap's classes." and "N colours named from Bootstrap's theme."
- React-Bootstrap sites work through the existing rule: a readable code name (`Button`) is kept, and the library's props fill in.

### Boundaries and limits

- **Boundary test:** extended so `Bootstrap` and `--bs-` don't appear in the non-test code of capture-dom, capture-schema, component-probe or figma-mapper.
- **Probe bundle size:** about 10.3 KB against a 12 KB limit today, and Bootstrap's table adds roughly 1.5 to 2 KB. **Author's call:** if it goes over, the limit rises to 16 KB, recorded in `scripts/check-bundles.sh` with the reason.

## Stages

1. Schema: widen `LIBRARY_COLOR_NAME` and make `tokens.library` fall back to absent, with tests. The probe's merge rule for a code name equal to the library's goes in this stage too.
2. The shared flat-class helper, with tests on a made-up table.
3. Bootstrap detection and the class table, with tests per row and for Bootstrap 4.
4. `themeFromCss` for Bootstrap, with tests from the measured 5.0, 5.2 and 5.3 variable lists.
5. Mapper tests: a 5.3 page with Light and Dark, and a 5.0 page with Light only. The extended boundary test and a changeset also go in this stage.
6. **Real-page check:** capture a Bootstrap 5.3 example page (for example getbootstrap.com's dashboard or cheatsheet example) in Light and Dark, map it without Figma, and record what it gives. This is the same as the MUI check.

## Risks to measure in stage 6

- **Body text ties with the `dark` role.**
  - In 5.2 and 5.3, `--bs-body-color` and `--bs-dark` are both `#212529`.
  - By PR #96's tie rule, two roles that are different colours in Dark don't name the colour; the equal scale step `gray-900` does.
  - So body text may come out `gray-900` instead of `body-color`, and stay dark in Dark mode.
  - If the real page shows that, the fix belongs in the shared tie rule: a role whose Dark value matches the dark capture should win. A Bootstrap special case would be the wrong place. **Author's call:** that fix is in scope for this branch if stage 6 shows the problem, provided every MUI test still passes. It is reported to the owner as a ruling.
- **Same values in other pairs.** `light` and `tertiary-bg` are both `#f8f9fa`, and `white` and `body-bg` are both `#fff`.

## Settled after the builder check (author's calls)

- React-Bootstrap props: class props only when the code name equals the library's name, which also changes MUI.
- Prop keys are lowercase.
- Flat names are their own tie group.
- Dark values come only from an import with Light and Dark.
- `tokens.library` is ignored, not fatal, when a plugin can't read it.
- Stricter detection for both 5 and 4.
- The body-text tie fix is in scope if measured.

## Left to the builder

- File layout inside `@repo/ui-libraries` beyond the names above.
- The exact form of the table rows.
- The test fixtures.
