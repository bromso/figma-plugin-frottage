# @repo/component-probe

## 0.24.1

### Patch Changes

- [#133](https://github.com/bromso/figma-plugin-frottage/pull/133) [`cc02aeb`](https://github.com/bromso/figma-plugin-frottage/commit/cc02aebbc77745b2206f08c509e10809486400f2) Thanks [@bromso](https://github.com/bromso)! - Vue's wrapper of a lazily loaded component (`AsyncComponentWrapper`, as `defineAsyncComponent` and Nuxt's `Lazy…` components make) is no longer taken as a component. The element takes the name of the component that loaded, or none.
- Updated dependencies []:
  - @repo/capture-schema@0.24.1
  - @repo/ui-libraries@0.1.6

## 0.24.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.24.0
  - @repo/ui-libraries@0.1.5

## 0.23.4

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.4
  - @repo/ui-libraries@0.1.4

## 0.23.3

### Patch Changes

- [#122](https://github.com/bromso/figma-plugin-frottage/pull/122) [`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6) Thanks [@bromso](https://github.com/bromso)! - MUI's ButtonBase, the unstyled button under every MUI control, no longer names a component. A Switch's thumb and a site's own nav button were one "ButtonBase" set, told apart only by `Checked`; the thumb is now a layer of its Switch, and a button a site builds on ButtonBase is named by the site's own component or stays a layer.
- Updated dependencies [[`26ef721`](https://github.com/bromso/figma-plugin-frottage/commit/26ef721fc38a1a07eb9441854e975b377b92f9e6)]:
  - @repo/ui-libraries@0.1.3
  - @repo/capture-schema@0.23.3

## 0.23.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.2
  - @repo/ui-libraries@0.1.2

## 0.23.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.1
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
  - @repo/capture-schema@0.23.0

## 0.22.0

### Minor Changes

- [#96](https://github.com/bromso/figma-plugin-frottage/pull/96) [`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e) Thanks [@bromso](https://github.com/bromso)! - Imports from MUI sites name components from MUI's classes and colours from MUI's theme.

### Patch Changes

- Updated dependencies [[`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e)]:
  - @repo/capture-schema@0.22.0
  - @repo/ui-libraries@0.0.1

## 0.21.4

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.4

## 0.21.3

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.3

## 0.21.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.1

## 0.21.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [[`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af)]:
  - @repo/capture-schema@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.17.0

## 0.16.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.16.2

## 0.16.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.16.1

## 0.16.0

### Patch Changes

- Updated dependencies [[`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a)]:
  - @repo/capture-schema@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [[`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a)]:
  - @repo/capture-schema@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`8158871`](https://github.com/bromso/figma-plugin-frottage/commit/8158871a368b5aa8d088e4d4ea8ce0f1bca7174e)]:
  - @repo/capture-schema@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`8ed1ea7`](https://github.com/bromso/figma-plugin-frottage/commit/8ed1ea7a01dc068c4ce4914ba4a8a786098c32bd)]:
  - @repo/capture-schema@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f)]:
  - @repo/capture-schema@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.7.0

## 0.6.3

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.3

## 0.6.2

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.2

## 0.6.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.6.1

## 0.6.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

### Patch Changes

- Updated dependencies [[`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3)]:
  - @repo/capture-schema@0.6.0
