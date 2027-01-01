# @repo/capture-dom

## 0.24.1

### Patch Changes

- [#135](https://github.com/bromso/figma-plugin-frottage/pull/135) [`d87eda8`](https://github.com/bromso/figma-plugin-frottage/commit/d87eda8c02a6f79e2d50c5f3359a90ce28957e35) Thanks [@bromso](https://github.com/bromso)! - An icon that a page draws with a CSS mask over a solid colour, as Iconify's CSS icons and Nuxt UI's icons are, is captured as a vector instead of a solid square.
- Updated dependencies [[`cc02aeb`](https://github.com/bromso/figma-plugin-frottage/commit/cc02aebbc77745b2206f08c509e10809486400f2)]:
  - @repo/component-probe@0.24.1
  - @repo/capture-schema@0.24.1
  - @repo/ui-libraries@0.1.6

## 0.24.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.24.0
  - @repo/component-probe@0.24.0
  - @repo/ui-libraries@0.1.5

## 0.23.4

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.4
  - @repo/component-probe@0.23.4
  - @repo/ui-libraries@0.1.4

## 0.23.3

### Patch Changes

- [#120](https://github.com/bromso/figma-plugin-frottage/pull/120) [`fdde5ea`](https://github.com/bromso/figma-plugin-frottage/commit/fdde5ea26e7671d929f2a612cf1bec1d94c05ae2) Thanks [@bromso](https://github.com/bromso)! - `initial`, `inherit` and the other CSS-wide keywords are no longer read as colour values. Tailwind's `scheme-*` utilities, which Lightning CSS compiles to `--lightningcss-dark: initial` switches, were listed as colour modes ("Scheme dark", "Scheme only light", …).

- [#122](https://github.com/bromso/figma-plugin-frottage/pull/122) [`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6) Thanks [@bromso](https://github.com/bromso)! - MUI's ButtonBase, the unstyled button under every MUI control, no longer names a component. A Switch's thumb and a site's own nav button were one "ButtonBase" set, told apart only by `Checked`; the thumb is now a layer of its Switch, and a button a site builds on ButtonBase is named by the site's own component or stays a layer.
- Updated dependencies [[`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6)]:
  - @repo/ui-libraries@0.1.3
  - @repo/component-probe@0.23.3
  - @repo/capture-schema@0.23.3

## 0.23.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.2
  - @repo/component-probe@0.23.2
  - @repo/ui-libraries@0.1.2

## 0.23.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.1
  - @repo/component-probe@0.23.1
  - @repo/ui-libraries@0.1.1

## 0.23.0

### Minor Changes

- [#99](https://github.com/bromso/figma-plugin-frottage/pull/99) [`e191f67`](https://github.com/bromso/figma-plugin-frottage/commit/e191f67ec41eb344142c135073f15340bac381ae) Thanks [@bromso](https://github.com/bromso)! - Imports from Ant Design sites name components from Ant's classes, and colours from Ant's theme variables or, on Ant Design 5 without them, from its seed colours. Equal-valued theme colours inside a UI-library component now take the role the component's own colour names (a primary button's fill takes primary, its label primary's contrast colour), on every library.

- [#101](https://github.com/bromso/figma-plugin-frottage/pull/101) [`d40876c`](https://github.com/bromso/figma-plugin-frottage/commit/d40876c017fe987fc0d334a46d7aa5c57274346c) Thanks [@bromso](https://github.com/bromso)! - Tracer names Base UI's widgets and their states (checkbox, switch, radio, tab, select, slider, progress, accordion) on Base UI pages; a shadcn page built on Base UI keeps its own names.

- [#98](https://github.com/bromso/figma-plugin-frottage/pull/98) [`0f318d1`](https://github.com/bromso/figma-plugin-frottage/commit/0f318d1cc98c7a5e46e593009c08e0f782a81b68) Thanks [@bromso](https://github.com/bromso)! - Imports from Bootstrap sites name components from Bootstrap's classes and colours from Bootstrap's theme variables.

- [#100](https://github.com/bromso/figma-plugin-frottage/pull/100) [`f38d9b9`](https://github.com/bromso/figma-plugin-frottage/commit/f38d9b91b8d325fc85abfbd26755ceddf0e7be15) Thanks [@bromso](https://github.com/bromso)! - Imports from Chakra UI sites name components from Chakra's classes, with their variant, size and colour taken from the code's recipe props (or Chakra's defaults when the code sets none). Colours are named from Chakra's CSS variables, such as `blue/solid` and `gray/500`, on Chakra UI 2 and 3.

- [#106](https://github.com/bromso/figma-plugin-frottage/pull/106) [`2090c06`](https://github.com/bromso/figma-plugin-frottage/commit/2090c06f26802b17ec611747260715b4cd595ca7) Thanks [@bromso](https://github.com/bromso)! - DaisyUI v4 and v5 components are named with their styles, colours, sizes and states, and its theme colours are read.

- [#105](https://github.com/bromso/figma-plugin-frottage/pull/105) [`8aaf234`](https://github.com/bromso/figma-plugin-frottage/commit/8aaf234e92f8e080941f9be00343059d45da2518) Thanks [@bromso](https://github.com/bromso)! - HeroUI v2 components are named with their variants, sizes, colours, radius and states, and its palette is read.

- [#104](https://github.com/bromso/figma-plugin-frottage/pull/104) [`917f233`](https://github.com/bromso/figma-plugin-frottage/commit/917f2330c74d540e3000c6facdaa15d1c146202c) Thanks [@bromso](https://github.com/bromso)! - Mantine components are named with their variants, sizes, colours, radius and states, and its palette is read.

- [#103](https://github.com/bromso/figma-plugin-frottage/pull/103) [`25e1521`](https://github.com/bromso/figma-plugin-frottage/commit/25e1521f31fdaecfc8b8c550b5800baa9ba65ce3) Thanks [@bromso](https://github.com/bromso)! - Radix Themes components are named with their variants, sizes, colours and states, and its palette is read.

- [#102](https://github.com/bromso/figma-plugin-frottage/pull/102) [`d320280`](https://github.com/bromso/figma-plugin-frottage/commit/d320280e8a0852c57df1ec298390b2dc594728ee) Thanks [@bromso](https://github.com/bromso)! - Radix Primitives widgets are named with their states; Radix Themes comes later.

### Patch Changes

- [#110](https://github.com/bromso/figma-plugin-frottage/pull/110) [`f3eee81`](https://github.com/bromso/figma-plugin-frottage/commit/f3eee81b9fc24204d56d2bbb3f24b348f6b70955) Thanks [@bromso](https://github.com/bromso)! - A closed Base UI Select that already has a value is now recognised as a Select.

- [#109](https://github.com/bromso/figma-plugin-frottage/pull/109) [`77a0729`](https://github.com/bromso/figma-plugin-frottage/commit/77a07298d5a10956bbbfb3ed99f61e78005974e6) Thanks [@bromso](https://github.com/bromso)! - An empty Select from Radix, Base UI or Radix Themes keeps its placeholder state, so it becomes its own variant in Figma.

- [#108](https://github.com/bromso/figma-plugin-frottage/pull/108) [`9950db3`](https://github.com/bromso/figma-plugin-frottage/commit/9950db31ff0466a1f1cbe70ef82bfbb4730797c4) Thanks [@bromso](https://github.com/bromso)! - On a page that uses more than one headless library, such as shadcn's docs with Radix and Base UI, each library names its own parts.

- [#107](https://github.com/bromso/figma-plugin-frottage/pull/107) [`3fc0e8c`](https://github.com/bromso/figma-plugin-frottage/commit/3fc0e8cb8bc3aca4a7608f6d04d6a170ff420113) Thanks [@bromso](https://github.com/bromso)! - A site's own component is named even when its outer element is a UI library's layout component.
- Updated dependencies [[`f3eee81`](https://github.com/bromso/figma-plugin-frottage/commit/f3eee81b9fc24204d56d2bbb3f24b348f6b70955), [`77a0729`](https://github.com/bromso/figma-plugin-frottage/commit/77a07298d5a10956bbbfb3ed99f61e78005974e6), [`9950db3`](https://github.com/bromso/figma-plugin-frottage/commit/9950db31ff0466a1f1cbe70ef82bfbb4730797c4), [`3fc0e8c`](https://github.com/bromso/figma-plugin-frottage/commit/3fc0e8cb8bc3aca4a7608f6d04d6a170ff420113), [`e191f67`](https://github.com/bromso/figma-plugin-frottage/commit/e191f67ec41eb344142c135073f15340bac381ae), [`d40876c`](https://github.com/bromso/figma-plugin-frottage/commit/d40876c017fe987fc0d334a46d7aa5c57274346c), [`0f318d1`](https://github.com/bromso/figma-plugin-frottage/commit/0f318d1cc98c7a5e46e593009c08e0f782a81b68), [`f38d9b9`](https://github.com/bromso/figma-plugin-frottage/commit/f38d9b91b8d325fc85abfbd26755ceddf0e7be15), [`2090c06`](https://github.com/bromso/figma-plugin-frottage/commit/2090c06f26802b17ec611747260715b4cd595ca7), [`8aaf234`](https://github.com/bromso/figma-plugin-frottage/commit/8aaf234e92f8e080941f9be00343059d45da2518), [`917f233`](https://github.com/bromso/figma-plugin-frottage/commit/917f2330c74d540e3000c6facdaa15d1c146202c), [`25e1521`](https://github.com/bromso/figma-plugin-frottage/commit/25e1521f31fdaecfc8b8c550b5800baa9ba65ce3), [`d320280`](https://github.com/bromso/figma-plugin-frottage/commit/d320280e8a0852c57df1ec298390b2dc594728ee)]:
  - @repo/ui-libraries@0.1.0
  - @repo/component-probe@0.23.0
  - @repo/capture-schema@0.23.0

## 0.22.0

### Minor Changes

- [#96](https://github.com/bromso/figma-plugin-frottage/pull/96) [`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e) Thanks [@bromso](https://github.com/bromso)! - Imports from MUI sites name components from MUI's classes and colours from MUI's theme.

### Patch Changes

- Updated dependencies [[`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e)]:
  - @repo/component-probe@0.22.0
  - @repo/capture-schema@0.22.0
  - @repo/ui-libraries@0.0.1

## 0.21.4

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.4
  - @repo/component-probe@0.21.4

## 0.21.3

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.3
  - @repo/component-probe@0.21.3

## 0.21.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.2
  - @repo/component-probe@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.1
  - @repo/component-probe@0.21.1

## 0.21.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.0
  - @repo/component-probe@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.20.0
  - @repo/component-probe@0.20.0

## 0.19.0

### Minor Changes

- [#77](https://github.com/bromso/figma-plugin-frottage/pull/77) [`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af) Thanks [@bromso](https://github.com/bromso)! - Frottage is now Tracer: the plugin, the extension and the docs carry the new name, and captures are saved as `.tracer` files. Older `.frottage` files still open, and files imported before keep working with re-imports.

### Patch Changes

- Updated dependencies [[`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af)]:
  - @repo/capture-schema@0.19.0
  - @repo/component-probe@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.18.1
  - @repo/component-probe@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.18.0
  - @repo/component-probe@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.17.0
  - @repo/component-probe@0.17.0

## 0.16.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.16.2
  - @repo/component-probe@0.16.2

## 0.16.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.16.1
  - @repo/component-probe@0.16.1

## 0.16.0

### Minor Changes

- [#62](https://github.com/bromso/figma-plugin-frottage/pull/62) [`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a) Thanks [@bromso](https://github.com/bromso)! - With Light and Dark ticked, each size is captured a second time with the site switched into its other theme for a moment (its own `.dark` class or dark attribute, found from its theme blocks or its `dark:` rules), and the page is put back exactly as it was. The pair is stored beside its twin as `pairOf`; the import leaves it out until pairing lands.

- [#63](https://github.com/bromso/figma-plugin-frottage/pull/63) [`6ff2968`](https://github.com/bromso/figma-plugin-frottage/commit/6ff29680a50adb28a677048bdb1259317520cd8d) Thanks [@bromso](https://github.com/bromso)! - An import pairs each capture with its dark pass: every colour, opacity and show/hide that differs in Dark becomes a Color Mode value, on an existing token where one fits, else on a shared new Theme token; a layer only in Dark is added, hidden in Light; inverted images are reported. The capture treats an element scaled to 0 as not visible.

### Patch Changes

- Updated dependencies [[`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a)]:
  - @repo/capture-schema@0.16.0
  - @repo/component-probe@0.16.0

## 0.15.0

### Minor Changes

- [#58](https://github.com/bromso/figma-plugin-frottage/pull/58) [`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a) Thanks [@bromso](https://github.com/bromso)! - Capture what hover, focus and disabled change for every recognised component, focus rings and colours written through CSS variables included, as `states` on each element; the mapper reads hover from it and from older files' `hover`.

### Patch Changes

- Updated dependencies [[`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a)]:
  - @repo/capture-schema@0.15.0
  - @repo/component-probe@0.15.0

## 0.14.0

### Minor Changes

- [#53](https://github.com/bromso/figma-plugin-frottage/pull/53) [`8158871`](https://github.com/bromso/figma-plugin-frottage/commit/8158871a368b5aa8d088e4d4ea8ce0f1bca7174e) Thanks [@bromso](https://github.com/bromso)! - A capture records each element's accessibility facts: whether it takes focus and its tabindex, its aria-labelledby and aria-describedby texts, a form field's label, its title, an input's type, decorative images, aria-hidden, where a pointer cursor starts, and its states (expanded, checked, pressed, selected, disabled, required, invalid, current). Field values are never read.

### Patch Changes

- Updated dependencies [[`8158871`](https://github.com/bromso/figma-plugin-frottage/commit/8158871a368b5aa8d088e4d4ea8ce0f1bca7174e)]:
  - @repo/capture-schema@0.14.0
  - @repo/component-probe@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.13.0
  - @repo/component-probe@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.12.0
  - @repo/component-probe@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`8ed1ea7`](https://github.com/bromso/figma-plugin-frottage/commit/8ed1ea7a01dc068c4ce4914ba4a8a786098c32bd)]:
  - @repo/capture-schema@0.11.0
  - @repo/component-probe@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.10.0
  - @repo/component-probe@0.10.0

## 0.9.1

### Patch Changes

- [#42](https://github.com/bromso/figma-plugin-frottage/pull/42) [`a399e7a`](https://github.com/bromso/figma-plugin-frottage/commit/a399e7aa12fb5f477c072936e332a0ab85a692ba) Thanks [@bromso](https://github.com/bromso)! - An element moved or turned by a CSS transform is now captured at its true size, to the fraction of a pixel, not rounded to whole pixels. A carousel's slides lost up to half a pixel each, so a row of them drifted a pixel or two from where the page had them.
- Updated dependencies []:
  - @repo/capture-schema@0.9.1
  - @repo/component-probe@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.9.0
  - @repo/component-probe@0.9.0

## 0.8.0

### Minor Changes

- [#35](https://github.com/bromso/figma-plugin-frottage/pull/35) [`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f) Thanks [@bromso](https://github.com/bromso)! - Every captured layer now carries a key that stays the same across the widths of one capture run, so a later import can tell that a layer on the phone is the same element as on the laptop. Files captured before this still import.

### Patch Changes

- Updated dependencies [[`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f)]:
  - @repo/capture-schema@0.8.0
  - @repo/component-probe@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.7.1
  - @repo/component-probe@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.7.0
  - @repo/component-probe@0.7.0

## 0.6.3

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.3
  - @repo/component-probe@0.6.3

## 0.6.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.2
  - @repo/component-probe@0.6.2

## 0.6.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.1
  - @repo/component-probe@0.6.1

## 0.6.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

### Patch Changes

- Updated dependencies [[`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3)]:
  - @repo/capture-schema@0.6.0
  - @repo/component-probe@0.6.0

## 0.5.0

### Minor Changes

- [#12](https://github.com/bromso/figma-plugin-frottage/pull/12) [`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc) Thanks [@bromso](https://github.com/bromso)! - Languages always become modes of the Language collection; the popup finds more languages, names them simply and lists breakpoints as rows; breakpoints a pixel apart count as one.

### Patch Changes

- Updated dependencies [[`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c)]:
  - @repo/capture-schema@0.5.0

## 0.4.0

### Minor Changes

- [#10](https://github.com/bromso/figma-plugin-frottage/pull/10) [`7e6df47`](https://github.com/bromso/figma-plugin-frottage/commit/7e6df47c13adef56846d92167ff94c59ef95d0f9) Thanks [@bromso](https://github.com/bromso)! - Choose Light, Dark or both in the popup and in the plugin; Color Mode gets exactly those modes, with Dark read from the page's stylesheet.

### Patch Changes

- Updated dependencies [[`7e6df47`](https://github.com/bromso/figma-plugin-frottage/commit/7e6df47c13adef56846d92167ff94c59ef95d0f9)]:
  - @repo/capture-schema@0.4.0

## 0.3.0

### Minor Changes

- [#9](https://github.com/bromso/figma-plugin-frottage/pull/9) [`20de74e`](https://github.com/bromso/figma-plugin-frottage/commit/20de74e2c0454e629d91a10e6ad1b88dcb64f1e0) Thanks [@bromso](https://github.com/bromso)! - Captures each device by name, adds captures for breakpoints no device covers, and imports them as Device and Breakpoint collections with one frame per device in a section.

- [#7](https://github.com/bromso/figma-plugin-frottage/pull/7) [`e4f9148`](https://github.com/bromso/figma-plugin-frottage/commit/e4f9148143d5d990577eaebde9578da60ff2805a) Thanks [@bromso](https://github.com/bromso)! - Imports a page's theme as Primitives and Theme variable collections, with dark mode read from the stylesheet, and binds layers to the token the site used.

  A single-page import now creates two new collections, `<hostname> · Primitives` and `<hostname> · Theme`, beside any `<hostname>` collection an earlier import made. A page captured in dark mode opens in Dark, with Light still holding the light theme's values. With "Use existing local styles" on, repeated colours that no variable takes still link to your matching solid paint styles.

### Patch Changes

- [#9](https://github.com/bromso/figma-plugin-frottage/pull/9) [`a349d00`](https://github.com/bromso/figma-plugin-frottage/commit/a349d001179ed38d82ed1d61dbeb087f5fe35938) Thanks [@bromso](https://github.com/bromso)! - Binds corner radii to a Border radius collection named after the site's rounding classes (`radius/md`, `radius/2xl`, `radius/full`), and resolves `calc(var(--radius) * n)` refs.

  Counts a uniform border with no padding of its own as layout stroke, not raw spacing.

  Names Palette colors after Tailwind (`neutral/950`, `red/500`) when they exactly equal Tailwind's default color, instead of by family and step.

  Shows Breakpoint modes and each collection's variables smallest to largest (`base, sm, md, …`; `spacing/0_5, 1, 1_5, 2, …`). Under a file's mode limit, the modes the frames use are still the ones kept.

  Names mauve, olive, mist and taupe after Tailwind 4.3, and says "color" throughout the import report.

  Binds an image's rounded corners to the Border radius collection as it does a frame's, and counts the ones that stay plain as raw.

  A corner whose CSS uses the site's own light/dark token binds to that token rather than to the rounding class's name.
- Updated dependencies [[`20de74e`](https://github.com/bromso/figma-plugin-frottage/commit/20de74e2c0454e629d91a10e6ad1b88dcb64f1e0), [`a349d00`](https://github.com/bromso/figma-plugin-frottage/commit/a349d001179ed38d82ed1d61dbeb087f5fe35938), [`e4f9148`](https://github.com/bromso/figma-plugin-frottage/commit/e4f9148143d5d990577eaebde9578da60ff2805a)]:
  - @repo/capture-schema@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [[`d7e51c9`](https://github.com/bromso/figma-plugin-frottage/commit/d7e51c983e326a062ba0878f53f50c12254a508c)]:
  - @repo/capture-schema@0.2.0

## 0.1.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.1.0
