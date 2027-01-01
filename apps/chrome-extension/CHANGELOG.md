# @repo/chrome-extension

## 0.24.1

### Patch Changes

- Updated dependencies [[`d87eda8`](https://github.com/bromso/figma-plugin-frottage/commit/d87eda8c02a6f79e2d50c5f3359a90ce28957e35), [`cc02aeb`](https://github.com/bromso/figma-plugin-frottage/commit/cc02aebbc77745b2206f08c509e10809486400f2)]:
  - @repo/capture-dom@0.24.1
  - @repo/component-probe@0.24.1
  - @repo/ui@2.15.12
  - @repo/capture-schema@0.24.1

## 0.24.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.24.0
  - @repo/ui@2.15.11
  - @repo/capture-schema@0.24.0
  - @repo/component-probe@0.24.0

## 0.23.4

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.23.4
  - @repo/ui@2.15.10
  - @repo/capture-schema@0.23.4
  - @repo/component-probe@0.23.4

## 0.23.3

### Patch Changes

- [#120](https://github.com/bromso/figma-plugin-frottage/pull/120) [`fdde5ea`](https://github.com/bromso/figma-plugin-frottage/commit/fdde5ea26e7671d929f2a612cf1bec1d94c05ae2) Thanks [@bromso](https://github.com/bromso)! - `initial`, `inherit` and the other CSS-wide keywords are no longer read as colour values. Tailwind's `scheme-*` utilities, which Lightning CSS compiles to `--lightningcss-dark: initial` switches, were listed as colour modes ("Scheme dark", "Scheme only light", …).

- [#122](https://github.com/bromso/figma-plugin-frottage/pull/122) [`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6) Thanks [@bromso](https://github.com/bromso)! - MUI's ButtonBase, the unstyled button under every MUI control, no longer names a component. A Switch's thumb and a site's own nav button were one "ButtonBase" set, told apart only by `Checked`; the thumb is now a layer of its Switch, and a button a site builds on ButtonBase is named by the site's own component or stays a layer.
- Updated dependencies [[`fdde5ea`](https://github.com/bromso/figma-plugin-frottage/commit/fdde5ea26e7671d929f2a612cf1bec1d94c05ae2), [`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6)]:
  - @repo/capture-dom@0.23.3
  - @repo/component-probe@0.23.3
  - @repo/ui@2.15.9
  - @repo/capture-schema@0.23.3

## 0.23.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.23.2
  - @repo/ui@2.15.8
  - @repo/capture-schema@0.23.2
  - @repo/component-probe@0.23.2

## 0.23.1

### Patch Changes

- Updated dependencies []:
  - @repo/ui@2.15.7
  - @repo/capture-dom@0.23.1
  - @repo/capture-schema@0.23.1
  - @repo/component-probe@0.23.1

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
  - @repo/component-probe@0.23.0
  - @repo/capture-dom@0.23.0
  - @repo/capture-schema@0.23.0
  - @repo/ui@2.15.6

## 0.22.0

### Minor Changes

- [#96](https://github.com/bromso/figma-plugin-frottage/pull/96) [`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e) Thanks [@bromso](https://github.com/bromso)! - Imports from MUI sites name components from MUI's classes and colours from MUI's theme.

### Patch Changes

- Updated dependencies [[`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e)]:
  - @repo/component-probe@0.22.0
  - @repo/capture-dom@0.22.0
  - @repo/capture-schema@0.22.0
  - @repo/ui@2.15.5

## 0.21.4

### Patch Changes

- [#94](https://github.com/bromso/figma-plugin-frottage/pull/94) [`d77f828`](https://github.com/bromso/figma-plugin-frottage/commit/d77f82876e85cc3f060729385c25bd64516f3039) Thanks [@bromso](https://github.com/bromso)! - Polish the popup and the plugin. The popup gives every list a heading, shows the width fields as fields, puts the Light, Dark and language ticks on the right like the other lists, shows the last run's result at the top, and gives the run a progress bar. The plugin shows one heading per screen, labels where the frames go, and folds a set's notes and each frame's report into rows that say which frames have issues.
- Updated dependencies [[`d77f828`](https://github.com/bromso/figma-plugin-frottage/commit/d77f82876e85cc3f060729385c25bd64516f3039)]:
  - @repo/ui@2.15.4
  - @repo/capture-dom@0.21.4
  - @repo/capture-schema@0.21.4
  - @repo/component-probe@0.21.4

## 0.21.3

### Patch Changes

- [#91](https://github.com/bromso/figma-plugin-frottage/pull/91) [`2983baa`](https://github.com/bromso/figma-plugin-frottage/commit/2983baafb8cac4b66bbf540304e8b64673e4b0e3) Thanks [@bromso](https://github.com/bromso)! - New Tracer icon. The build now renders the toolbar, extensions page and store sizes from the one `icons/tracer-icon.png`, so replacing that file changes every size.
- Updated dependencies [[`fa90b65`](https://github.com/bromso/figma-plugin-frottage/commit/fa90b65fa0690c499345f41b54c9d85db5d2b1ee)]:
  - @repo/ui@2.15.3
  - @repo/capture-dom@0.21.3
  - @repo/capture-schema@0.21.3
  - @repo/component-probe@0.21.3

## 0.21.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.21.2
  - @repo/ui@2.15.2
  - @repo/capture-schema@0.21.2
  - @repo/component-probe@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies [[`32ae786`](https://github.com/bromso/figma-plugin-frottage/commit/32ae786e381c15b9ddc93ea16686796dd6faca11)]:
  - @repo/ui@2.15.1
  - @repo/capture-dom@0.21.1
  - @repo/capture-schema@0.21.1
  - @repo/component-probe@0.21.1

## 0.21.0

### Patch Changes

- Updated dependencies [[`c880e06`](https://github.com/bromso/figma-plugin-frottage/commit/c880e06c92e7703a86891eb5faba8ea6bb933fff)]:
  - @repo/ui@2.15.0
  - @repo/capture-dom@0.21.0
  - @repo/capture-schema@0.21.0
  - @repo/component-probe@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.20.0
  - @repo/ui@2.14.1
  - @repo/capture-schema@0.20.0
  - @repo/component-probe@0.20.0

## 0.19.0

### Minor Changes

- [#77](https://github.com/bromso/figma-plugin-frottage/pull/77) [`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af) Thanks [@bromso](https://github.com/bromso)! - Frottage is now Tracer: the plugin, the extension and the docs carry the new name, and captures are saved as `.tracer` files. Older `.frottage` files still open, and files imported before keep working with re-imports.

### Patch Changes

- Updated dependencies [[`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af)]:
  - @repo/ui@2.14.0
  - @repo/capture-schema@0.19.0
  - @repo/capture-dom@0.19.0
  - @repo/component-probe@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.18.1
  - @repo/ui@2.13.1
  - @repo/capture-schema@0.18.1
  - @repo/component-probe@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [[`7502af1`](https://github.com/bromso/figma-plugin-frottage/commit/7502af195cc6dc0839ceb12296a87096e874cca8), [`4bf7c71`](https://github.com/bromso/figma-plugin-frottage/commit/4bf7c71e07b2586dac0ba26644898a60a63e8440)]:
  - @repo/ui@2.13.0
  - @repo/capture-dom@0.18.0
  - @repo/capture-schema@0.18.0
  - @repo/component-probe@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [[`180a0d8`](https://github.com/bromso/figma-plugin-frottage/commit/180a0d82e176d09f80357cd1609209efd396ec05)]:
  - @repo/ui@2.12.0
  - @repo/capture-dom@0.17.0
  - @repo/capture-schema@0.17.0
  - @repo/component-probe@0.17.0

## 0.16.2

### Patch Changes

- Updated dependencies [[`40ac662`](https://github.com/bromso/figma-plugin-frottage/commit/40ac6624d7f5e28559709922e211b1737bddc952)]:
  - @repo/ui@2.11.2
  - @repo/capture-dom@0.16.2
  - @repo/capture-schema@0.16.2
  - @repo/component-probe@0.16.2

## 0.16.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.16.1
  - @repo/ui@2.11.1
  - @repo/capture-schema@0.16.1
  - @repo/component-probe@0.16.1

## 0.16.0

### Minor Changes

- [#62](https://github.com/bromso/figma-plugin-frottage/pull/62) [`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a) Thanks [@bromso](https://github.com/bromso)! - With Light and Dark ticked, each size is captured a second time with the site switched into its other theme for a moment (its own `.dark` class or dark attribute, found from its theme blocks or its `dark:` rules), and the page is put back exactly as it was. The pair is stored beside its twin as `pairOf`; the import leaves it out until pairing lands.

### Patch Changes

- Updated dependencies [[`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a), [`6ff2968`](https://github.com/bromso/figma-plugin-frottage/commit/6ff29680a50adb28a677048bdb1259317520cd8d), [`802658d`](https://github.com/bromso/figma-plugin-frottage/commit/802658d1f254be0fa40f329c91b56f19f953099d)]:
  - @repo/capture-schema@0.16.0
  - @repo/capture-dom@0.16.0
  - @repo/ui@2.11.0
  - @repo/component-probe@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [[`65fea18`](https://github.com/bromso/figma-plugin-frottage/commit/65fea1833f0d2deeaa25b8069ec73c4954141b4c), [`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a), [`da51d08`](https://github.com/bromso/figma-plugin-frottage/commit/da51d085b92228615a0d7471ba547471edc6d769)]:
  - @repo/ui@2.10.0
  - @repo/capture-schema@0.15.0
  - @repo/capture-dom@0.15.0
  - @repo/component-probe@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`8158871`](https://github.com/bromso/figma-plugin-frottage/commit/8158871a368b5aa8d088e4d4ea8ce0f1bca7174e), [`1b48535`](https://github.com/bromso/figma-plugin-frottage/commit/1b48535427c1f1f96dc1e6f6a587e14764a2b403)]:
  - @repo/capture-schema@0.14.0
  - @repo/capture-dom@0.14.0
  - @repo/ui@2.9.0
  - @repo/component-probe@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [[`e189330`](https://github.com/bromso/figma-plugin-frottage/commit/e1893300194603a6c05796aeff5aa3d2fe230cb7)]:
  - @repo/ui@2.8.0
  - @repo/capture-dom@0.13.0
  - @repo/capture-schema@0.13.0
  - @repo/component-probe@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [[`dcff5a2`](https://github.com/bromso/figma-plugin-frottage/commit/dcff5a232fe5bc7bfacb02939a7a548fcfbe16e5)]:
  - @repo/ui@2.7.0
  - @repo/capture-dom@0.12.0
  - @repo/capture-schema@0.12.0
  - @repo/component-probe@0.12.0

## 0.11.0

### Minor Changes

- [#48](https://github.com/bromso/figma-plugin-frottage/pull/48) [`8ed1ea7`](https://github.com/bromso/figma-plugin-frottage/commit/8ed1ea7a01dc068c4ce4914ba4a8a786098c32bd) Thanks [@bromso](https://github.com/bromso)! - Capture several pages of a site in one run. The popup lists the pages the current page links to from its navigation, header and footer, and takes added addresses on the same site; one press captures every ticked page at every ticked size into one file, at most 10 pages. A page that fails is left out and named, and each capture records the run's pages and which one it is.

### Patch Changes

- Updated dependencies [[`8ed1ea7`](https://github.com/bromso/figma-plugin-frottage/commit/8ed1ea7a01dc068c4ce4914ba4a8a786098c32bd)]:
  - @repo/capture-schema@0.11.0
  - @repo/capture-dom@0.11.0
  - @repo/component-probe@0.11.0
  - @repo/ui@2.6.4

## 0.10.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.10.0
  - @repo/ui@2.6.3
  - @repo/capture-schema@0.10.0
  - @repo/component-probe@0.10.0

## 0.9.1

### Patch Changes

- [#42](https://github.com/bromso/figma-plugin-frottage/pull/42) [`a399e7a`](https://github.com/bromso/figma-plugin-frottage/commit/a399e7aa12fb5f477c072936e332a0ab85a692ba) Thanks [@bromso](https://github.com/bromso)! - An element moved or turned by a CSS transform is now captured at its true size, to the fraction of a pixel, not rounded to whole pixels. A carousel's slides lost up to half a pixel each, so a row of them drifted a pixel or two from where the page had them.
- Updated dependencies [[`a399e7a`](https://github.com/bromso/figma-plugin-frottage/commit/a399e7aa12fb5f477c072936e332a0ab85a692ba)]:
  - @repo/capture-dom@0.9.1
  - @repo/capture-schema@0.9.1
  - @repo/component-probe@0.9.1
  - @repo/ui@2.6.2

## 0.9.0

### Patch Changes

- [#38](https://github.com/bromso/figma-plugin-frottage/pull/38) [`b7b8713`](https://github.com/bromso/figma-plugin-frottage/commit/b7b8713f6b27846d6d4dbee1cb899f0107191e83) Thanks [@bromso](https://github.com/bromso)! - The extension has an icon: in Chrome's toolbar, on the extensions page and in the store listing.
- Updated dependencies []:
  - @repo/capture-dom@0.9.0
  - @repo/ui@2.6.1
  - @repo/capture-schema@0.9.0
  - @repo/component-probe@0.9.0

## 0.8.0

### Minor Changes

- [#35](https://github.com/bromso/figma-plugin-frottage/pull/35) [`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f) Thanks [@bromso](https://github.com/bromso)! - Every captured layer now carries a key that stays the same across the widths of one capture run, so a later import can tell that a layer on the phone is the same element as on the laptop. Files captured before this still import.

### Patch Changes

- Updated dependencies [[`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f), [`99e2d89`](https://github.com/bromso/figma-plugin-frottage/commit/99e2d89e00ba230a807a6e08e69ac550a0098ec8)]:
  - @repo/capture-dom@0.8.0
  - @repo/capture-schema@0.8.0
  - @repo/ui@2.6.0
  - @repo/component-probe@0.8.0

## 0.7.1

### Patch Changes

- [#31](https://github.com/bromso/figma-plugin-frottage/pull/31) [`d556be2`](https://github.com/bromso/figma-plugin-frottage/commit/d556be2a10c684ef7c52d4ddebcb8b8ed46c69d8) Thanks [@bromso](https://github.com/bromso)! - Update Tailwind CSS to 4.3.5.
- Updated dependencies [[`d556be2`](https://github.com/bromso/figma-plugin-frottage/commit/d556be2a10c684ef7c52d4ddebcb8b8ed46c69d8)]:
  - @repo/ui@2.5.5
  - @repo/capture-dom@0.7.1
  - @repo/capture-schema@0.7.1
  - @repo/component-probe@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.7.0
  - @repo/ui@2.5.4
  - @repo/capture-schema@0.7.0
  - @repo/component-probe@0.7.0

## 0.6.3

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.6.3
  - @repo/ui@2.5.3
  - @repo/capture-schema@0.6.3
  - @repo/component-probe@0.6.3

## 0.6.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.6.2
  - @repo/ui@2.5.2
  - @repo/capture-schema@0.6.2
  - @repo/component-probe@0.6.2

## 0.6.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-dom@0.6.1
  - @repo/ui@2.5.1
  - @repo/capture-schema@0.6.1
  - @repo/component-probe@0.6.1

## 0.6.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

### Patch Changes

- Updated dependencies [[`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3)]:
  - @repo/ui@2.5.0
  - @repo/capture-schema@0.6.0
  - @repo/capture-dom@0.6.0
  - @repo/component-probe@0.6.0

## 0.5.0

### Minor Changes

- [#12](https://github.com/bromso/figma-plugin-frottage/pull/12) [`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc) Thanks [@bromso](https://github.com/bromso)! - Languages always become modes of the Language collection; the popup finds more languages, names them simply and lists breakpoints as rows; breakpoints a pixel apart count as one.

- [#11](https://github.com/bromso/figma-plugin-frottage/pull/11) [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c) Thanks [@bromso](https://github.com/bromso)! - Finds a page's languages, captures the ones you tick, and pairs their texts into a Language collection so switching its mode swaps the text.

### Patch Changes

- Updated dependencies [[`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc), [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c)]:
  - @repo/capture-dom@0.5.0
  - @repo/ui@2.4.0
  - @repo/capture-schema@0.5.0

## 0.4.0

### Minor Changes

- [#10](https://github.com/bromso/figma-plugin-frottage/pull/10) [`7e6df47`](https://github.com/bromso/figma-plugin-frottage/commit/7e6df47c13adef56846d92167ff94c59ef95d0f9) Thanks [@bromso](https://github.com/bromso)! - Choose Light, Dark or both in the popup and in the plugin; Color Mode gets exactly those modes, with Dark read from the page's stylesheet.

### Patch Changes

- Updated dependencies [[`7e6df47`](https://github.com/bromso/figma-plugin-frottage/commit/7e6df47c13adef56846d92167ff94c59ef95d0f9)]:
  - @repo/capture-schema@0.4.0
  - @repo/capture-dom@0.4.0
  - @repo/ui@2.3.0

## 0.3.0

### Minor Changes

- [#9](https://github.com/bromso/figma-plugin-frottage/pull/9) [`20de74e`](https://github.com/bromso/figma-plugin-frottage/commit/20de74e2c0454e629d91a10e6ad1b88dcb64f1e0) Thanks [@bromso](https://github.com/bromso)! - Captures each device by name, adds captures for breakpoints no device covers, and imports them as Device and Breakpoint collections with one frame per device in a section.

### Patch Changes

- Updated dependencies [[`20de74e`](https://github.com/bromso/figma-plugin-frottage/commit/20de74e2c0454e629d91a10e6ad1b88dcb64f1e0), [`a349d00`](https://github.com/bromso/figma-plugin-frottage/commit/a349d001179ed38d82ed1d61dbeb087f5fe35938), [`e4f9148`](https://github.com/bromso/figma-plugin-frottage/commit/e4f9148143d5d990577eaebde9578da60ff2805a), [`ed1ef1e`](https://github.com/bromso/figma-plugin-frottage/commit/ed1ef1e98245a17d3529e96ac7a8238d8225d98a)]:
  - @repo/capture-schema@0.3.0
  - @repo/capture-dom@0.3.0
  - @repo/ui@2.2.0

## 0.2.0

### Minor Changes

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`4a79d42`](https://github.com/bromso/figma-plugin-frottage/commit/4a79d42aaa540814c4fd5453fdde77db9574d73f) Thanks [@bromso](https://github.com/bromso)! - Choose widths in the popup: "Capture at several widths" resizes the window to each ticked width (1512, 1440 and 834 by default, each editable from 320 to 3840) and saves one file per width, with a Cancel button. Widths under 500 can't be reached by resizing, so the popup explains how to capture them in Chrome's DevTools device mode, and a plain capture at that width is labelled with it.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`beb3854`](https://github.com/bromso/figma-plugin-frottage/commit/beb385421b0ad882a0a3bfb3cddd62ecd47dffb5) Thanks [@bromso](https://github.com/bromso)! - Label a capture by theme or language: the popup has an optional Theme or Language selector and a label such as Dark or Svenska, saved in the file and added to its name.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`84fc4fe`](https://github.com/bromso/figma-plugin-frottage/commit/84fc4fe36e24a5d724a0ea14730a34a2db24daa6) Thanks [@bromso](https://github.com/bromso)! - One Capture button and eight fixed sizes in the popup: TV, Desktop, Laptop, Tablet landscape, Tablet portrait, Phone landscape, Phone portrait and Watch. Each has its own width (120 to 3840, editable) and a tick, and the button saves every ticked size in one `.frottage` file. The plain "Capture this page" path is gone.

### Patch Changes

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`34f5993`](https://github.com/bromso/figma-plugin-frottage/commit/34f5993681b8fea23ea0ca69dfaaa9a1c781d58c) Thanks [@bromso](https://github.com/bromso)! - A capture at several widths now stops and says why when Developer Tools' device toolbar holds the page at one width, instead of saving the same file once per width.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`f3a7a68`](https://github.com/bromso/figma-plugin-frottage/commit/f3a7a68eb829639edecce7217042f9305a04d4d6) Thanks [@bromso](https://github.com/bromso)! - A label's invisible characters and tildes stay out of the file name, and a label cut at the 40 character limit stays valid text. A viewport run stopped by navigation now says the page changed address.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`a1ff031`](https://github.com/bromso/figma-plugin-frottage/commit/a1ff031416d29ccebb1202041b1db4bb9695901c) Thanks [@bromso](https://github.com/bromso)! - Read custom properties from every rule that applies to the page, so a dark capture holds its dark values, including those set in media queries, layers, or by a class on the root.
- Updated dependencies [[`d7e51c9`](https://github.com/bromso/figma-plugin-frottage/commit/d7e51c983e326a062ba0878f53f50c12254a508c), [`1bf5a22`](https://github.com/bromso/figma-plugin-frottage/commit/1bf5a221705c9fdb8fa1d855907beb411a94cfd6)]:
  - @repo/capture-schema@0.2.0
  - @repo/ui@2.1.0
  - @repo/capture-dom@0.2.0

## 0.1.0

### Minor Changes

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`1baa41a`](https://github.com/bromso/figma-plugin-frottage/commit/1baa41a3ba9356775688e742161c0f37c2ffe4e3) Thanks [@bromso](https://github.com/bromso)! - Add the Chrome extension: capture the rendered page into a `.frottage` file from the toolbar popup.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`bda45ed`](https://github.com/bromso/figma-plugin-frottage/commit/bda45ed565c0846e1cdefd112267b5643b8f9449) Thanks [@bromso](https://github.com/bromso)! - Read `:hover` rules in the page, without moving a pointer or changing anything, and store what hovering changes (background, text and border colour, opacity, shadows, underline) on repeated custom elements and what is inside them. Rules in shadow roots and adopted stylesheets count, including closed roots. A colour hover carries the element's resting colour, so a hover variant recolours only the text that inherits it. Rules in stylesheets from another site are skipped and counted in the warnings, never named. Script-driven hovers can't be seen and are not counted. Only the parsed values are stored, never rule text, selectors or URLs, and nothing is read from or inside editable elements.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`8174fd8`](https://github.com/bromso/figma-plugin-frottage/commit/8174fd847c57ab3d727455ae3c8fa17866fbd276) Thanks [@bromso](https://github.com/bromso)! - When a capture leaves images as placeholders because their site does not let the page read them, the popup says how many and offers "Allow image access". That asks Chrome for permission to download images from any site, used only while you capture, and then captures again with the extension fetching those images itself. The extension only fetches public addresses (unless the page you capture is itself on a local or private address), only http and https, and only files that are images. The access stays until you remove it in Chrome's extension settings. Declining changes nothing. SVG images are now drawn at the screen's pixel density, at least twice their display size, so they stay sharp on high-density displays.

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`e344ff8`](https://github.com/bromso/figma-plugin-frottage/commit/e344ff8ad79ed22f1a1cd3b64fb210ada807455d) Thanks [@bromso](https://github.com/bromso)! - Capture images: `img` and CSS background images are saved into the `.frottage` file, converted to PNG, JPEG or GIF at up to 4096 px per side. Images the page's CORS rules block become placeholders that keep their size and source URL.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`8a9efa7`](https://github.com/bromso/figma-plugin-frottage/commit/8a9efa7ee7671245993b493fcc05d6380e492424) Thanks [@bromso](https://github.com/bromso)! - After a capture the popup tells you when the file holds 5,000 or more layers, which can be slow to import. When a page hits the 20,000 layer limit it offers "Capture again without wrappers", which leaves out elements that only hold one other element and add no paint, spacing, position or meaning of their own, so more of the page fits.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - Capture more of the page: open and closed shadow DOM with slots flattened, inline SVG as cleaned markup, `::before` and `::after` content, and video posters as images. SVG content that cannot come along, such as a sprite from another file or `foreignObject`, is listed in the report.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`ea2c169`](https://github.com/bromso/figma-plugin-frottage/commit/ea2c1692e0782e22cea4b6a1fd4b3bc4914582a6) Thanks [@bromso](https://github.com/bromso)! - Keep z-index order among siblings: positioned boxes with a negative z-index land under the page's flow content, and those with a positive one above, as layers in the imported file.

### Patch Changes

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - Fix capture details: a row of inline blocks stays a row instead of merging into one text layer, an ancestor's underline reaches the text inside it, block pseudo-elements inside a link keep the link, and pages with MathML links, `constructor` as a role or font name, or pseudo-elements at the depth limit no longer fail.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`d08e0fe`](https://github.com/bromso/figma-plugin-frottage/commit/d08e0feb0c40108fca71b4cd8b4aa739bc0a3e9c) Thanks [@bromso](https://github.com/bromso)! - Only a web page on a private address may fetch private images: a `file:` page no longer can.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`8a56724`](https://github.com/bromso/figma-plugin-frottage/commit/8a5672480d675456d7f741c3b8d91412daa7896b) Thanks [@bromso](https://github.com/bromso)! - Capture `background-clip` and the painted text colour (`-webkit-text-fill-color`), so gradient headlines keep a colour when imported.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - Keep the colour and underline of a hover on an inline element that is all of its parent's text, such as `<x-btn><a>Label</a></x-btn>`, by storing them on the parent; what it does to its own box is counted in the warnings. A repeated custom element that is all of its parent's text stays an element, so it can become a component. A hover on an inline element beside other text is counted in the warnings too.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - A gradient holds at most 256 colour stops: the extension cuts it there with a warning, and a file with more is refused. A long chain of plain wrappers now stops at the depth limit instead of running out of stack.

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`8010ce0`](https://github.com/bromso/figma-plugin-frottage/commit/8010ce064391ab846584c171e50f512ec41fc2fe) Thanks [@bromso](https://github.com/bromso)! - Captures no longer store URL queries, fragments or login details, so tokens in links and image addresses stay out of the file. Password fields now appear as empty boxes, content below the first screen is kept when the page sets `overflow` on `body`, and a page with too much content gets a plain error instead of a file the plugin refuses.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - Image access also treats `*.internal`, `*.lan`, `*.home.arpa` and `*.intranet` names, and names with no dot, as private addresses.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - Keep more private data out of the file. Text in `contenteditable` elements is never read, so they appear as empty boxes, counted in one warning. `mailto:` and `tel:` links store no address and are counted in one warning. Only colours, lengths and `var()` chains are kept from `:root` custom properties, inline SVGs keep only drawing attributes, and URLs in generated text lose their queries even when they are relative or contain a comma.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - Text with no colour of its own now shows. Text clipped to a background takes the first gradient stop that shows, then the background colour, then black on an image, with a warning. Text with a transparent fill outside a clip takes its stroke colour, else its text colour, with a warning.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - An opaque absolute layer no longer paints over text. Siblings are ordered by CSS paint layer, so a positioned, transformed, filtered or translucent element stays above a backdrop placed before it, and a `::before` with a negative z-index stays under its text. Auto layout keeps its flow order.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`e0e2237`](https://github.com/bromso/figma-plugin-frottage/commit/e0e223737de12d71d955ef528332c36a5e689ae6) Thanks [@bromso](https://github.com/bromso)! - Import CSS `filter: blur()` and `drop-shadow()` as Figma layer blur and drop shadow, and `backdrop-filter: blur()` as a background blur. Other filters are left out and listed in the report.
- Updated dependencies [[`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4), [`37c78e7`](https://github.com/bromso/figma-plugin-frottage/commit/37c78e7b805eb38729b0102c9bbbfbd10491ccd8), [`71c3748`](https://github.com/bromso/figma-plugin-frottage/commit/71c374865cd9383227242386a4ac3a05f16f06c6), [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75), [`68d0a79`](https://github.com/bromso/figma-plugin-frottage/commit/68d0a7980d1f2318f5dcd0793a891c4ba17088a0)]:
  - @repo/ui@2.0.1
  - @repo/capture-dom@0.1.0
  - @repo/capture-schema@0.1.0
