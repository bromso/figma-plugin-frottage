# @repo/figma-mapper

## 0.24.1

### Patch Changes

- [#132](https://github.com/bromso/figma-plugin-frottage/pull/132) [`e5688d2`](https://github.com/bromso/figma-plugin-frottage/commit/e5688d2a0eed7540710e3b9296efadd415dced58) Thanks [@bromso](https://github.com/bromso)! - A page that scrolls sideways on the site because a layer inside it reaches past the device now gets a frame at the device's width, with that layer hanging past the edge, and a report line giving the page's width on the site. Before, the frame took the scrollable width and left an empty strip beside the page.
- Updated dependencies []:
  - @repo/capture-schema@0.24.1

## 0.24.0

### Minor Changes

- [#129](https://github.com/bromso/figma-plugin-frottage/pull/129) [`c1052ae`](https://github.com/bromso/figma-plugin-frottage/commit/c1052ae7c4b3e3224a785afcfec3f9494053acb4) Thanks [@bromso](https://github.com/bromso)! - A component nested inside another one can have a fixed size that differs between breakpoints: its copy in the outer component takes a size variable with one value per Breakpoint mode, as a picture or icon already does. Before, the outer component's occurrences on other devices stayed plain frames. On Mainline's Astro build the testimonial cards on tablet and phone now join their Card component.

### Patch Changes

- [#131](https://github.com/bromso/figma-plugin-frottage/pull/131) [`32d8049`](https://github.com/bromso/figma-plugin-frottage/commit/32d80493a7fa416096f6fc7e66ad260f3e64fb8f) Thanks [@bromso](https://github.com/bromso)! - Where occurrences with the same props look different, the variant is now the look most of them share, counted over every frame, and not the first one met. An occurrence the code gives props to also joins its variant with its own padding, shadow and the other values an instance keeps, as a marker-only button already did. Before, one customised button met first took the variant and the ordinary ones stayed plain frames: on Mainline's Astro build the buttons that stay frames drop from 34 to 12, on the Next.js build from 21 to 18.
- Updated dependencies []:
  - @repo/capture-schema@0.24.0

## 0.23.4

### Patch Changes

- [#128](https://github.com/bromso/figma-plugin-frottage/pull/128) [`8e842c7`](https://github.com/bromso/figma-plugin-frottage/commit/8e842c7ee578ec49a680f3f342fec43dd789147b) Thanks [@bromso](https://github.com/bromso)! - A flex row keeps auto layout when a child sits up to 2 px from the edge the row aligns to, as an icon does when the page nudges it onto its text's line. Auto layout places that child on the edge. On Mainline's Astro build the accordion triggers are auto layout again, so they join their component on every device.

- [#126](https://github.com/bromso/figma-plugin-frottage/pull/126) [`9e13662`](https://github.com/bromso/figma-plugin-frottage/commit/9e1366285f761e7fa16ed49545894a15d38324d4) Thanks [@bromso](https://github.com/bromso)! - A site component is now one component across devices when its element could not be matched between them: parts that stand for the same landmark (header, footer, navigation) are joined when each device has exactly one. On Mainline, `Footer`, `Footer 2` and `Footer 3` are one `Footer` with a `Device` property.
- Updated dependencies []:
  - @repo/capture-schema@0.23.4

## 0.23.3

### Patch Changes

- [#123](https://github.com/bromso/figma-plugin-frottage/pull/123) [`e0d548f`](https://github.com/bromso/figma-plugin-frottage/commit/e0d548f76fe933b937216b04c65007b38deb4fb8) Thanks [@bromso](https://github.com/bromso)! - A button that only a `data-slot` marker names now also joins its variant when it draws a fill over the variant's own, clips its content, hugs a height the variant fixes, or has a width of its own where the variant hugs: each is set on the instance. A link styled as a button joins although its one-line label is not centred. On Mainline, "Built by shadcnblocks.com" is a Button instance on all three devices.

- [#125](https://github.com/bromso/figma-plugin-frottage/pull/125) [`b25d0d2`](https://github.com/bromso/figma-plugin-frottage/commit/b25d0d259639effbf84301526f9e46480e32fdd5) Thanks [@bromso](https://github.com/bromso)! - A site's header and footer now become site components on every page. A part no longer differs because one page bound a style or a token that another left plain, because the current page's navigation link is another colour inside a named component that takes a slot, or because each page made its own text style for the same heading. A bar at the top of the page that holds the navigation is named `Header` whatever its element is. On Mainline (Astro and Next.js), the header and the footer are instances in all nine frames.
- Updated dependencies []:
  - @repo/capture-schema@0.23.3

## 0.23.2

### Patch Changes

- [#117](https://github.com/bromso/figma-plugin-frottage/pull/117) [`c58dac4`](https://github.com/bromso/figma-plugin-frottage/commit/c58dac464116b90510c474259f2cd78f3755a962) Thanks [@bromso](https://github.com/bromso)! - A button that only a `data-slot` marker names, and that differs from one variant only in its own padding and shadow, is now an instance of that variant with both set on the instance. On shadcn pages this is the button that holds an icon beside its label.
- Updated dependencies []:
  - @repo/capture-schema@0.23.2

## 0.23.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.23.1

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

- [#109](https://github.com/bromso/figma-plugin-frottage/pull/109) [`77a0729`](https://github.com/bromso/figma-plugin-frottage/commit/77a07298d5a10956bbbfb3ed99f61e78005974e6) Thanks [@bromso](https://github.com/bromso)! - An empty Select from Radix, Base UI or Radix Themes keeps its placeholder state, so it becomes its own variant in Figma.

- [#108](https://github.com/bromso/figma-plugin-frottage/pull/108) [`9950db3`](https://github.com/bromso/figma-plugin-frottage/commit/9950db31ff0466a1f1cbe70ef82bfbb4730797c4) Thanks [@bromso](https://github.com/bromso)! - On a page that uses more than one headless library, such as shadcn's docs with Radix and Base UI, each library names its own parts.

- [#107](https://github.com/bromso/figma-plugin-frottage/pull/107) [`3fc0e8c`](https://github.com/bromso/figma-plugin-frottage/commit/3fc0e8cb8bc3aca4a7608f6d04d6a170ff420113) Thanks [@bromso](https://github.com/bromso)! - A site's own component is named even when its outer element is a UI library's layout component.

- [#111](https://github.com/bromso/figma-plugin-frottage/pull/111) [`80607b5`](https://github.com/bromso/figma-plugin-frottage/commit/80607b503390f1964fcd8b08d298971765cd7c1e) Thanks [@bromso](https://github.com/bromso)! - A site's header becomes one component even when each page colours its own nav link differently; the link's colour is an override on that page's instance.
- Updated dependencies [[`77a0729`](https://github.com/bromso/figma-plugin-frottage/commit/77a07298d5a10956bbbfb3ed99f61e78005974e6), [`9950db3`](https://github.com/bromso/figma-plugin-frottage/commit/9950db31ff0466a1f1cbe70ef82bfbb4730797c4), [`3fc0e8c`](https://github.com/bromso/figma-plugin-frottage/commit/3fc0e8cb8bc3aca4a7608f6d04d6a170ff420113), [`e191f67`](https://github.com/bromso/figma-plugin-frottage/commit/e191f67ec41eb344142c135073f15340bac381ae), [`d40876c`](https://github.com/bromso/figma-plugin-frottage/commit/d40876c017fe987fc0d334a46d7aa5c57274346c), [`0f318d1`](https://github.com/bromso/figma-plugin-frottage/commit/0f318d1cc98c7a5e46e593009c08e0f782a81b68), [`f38d9b9`](https://github.com/bromso/figma-plugin-frottage/commit/f38d9b91b8d325fc85abfbd26755ceddf0e7be15), [`2090c06`](https://github.com/bromso/figma-plugin-frottage/commit/2090c06f26802b17ec611747260715b4cd595ca7), [`8aaf234`](https://github.com/bromso/figma-plugin-frottage/commit/8aaf234e92f8e080941f9be00343059d45da2518), [`917f233`](https://github.com/bromso/figma-plugin-frottage/commit/917f2330c74d540e3000c6facdaa15d1c146202c), [`25e1521`](https://github.com/bromso/figma-plugin-frottage/commit/25e1521f31fdaecfc8b8c550b5800baa9ba65ce3), [`d320280`](https://github.com/bromso/figma-plugin-frottage/commit/d320280e8a0852c57df1ec298390b2dc594728ee)]:
  - @repo/capture-schema@0.23.0

## 0.22.0

### Minor Changes

- [#96](https://github.com/bromso/figma-plugin-frottage/pull/96) [`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e) Thanks [@bromso](https://github.com/bromso)! - Imports from MUI sites name components from MUI's classes and colours from MUI's theme.

### Patch Changes

- Updated dependencies [[`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e)]:
  - @repo/capture-schema@0.22.0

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

- [#86](https://github.com/bromso/figma-plugin-frottage/pull/86) [`b87c2b7`](https://github.com/bromso/figma-plugin-frottage/commit/b87c2b78cb2746318b73803594bab34ec20171f8) Thanks [@bromso](https://github.com/bromso)! - A site whose shared header holds menu items with their own slot content (Mainline's navigation) imports again, instead of every size failing with "Something went wrong importing this file".

- [#88](https://github.com/bromso/figma-plugin-frottage/pull/88) [`576e47a`](https://github.com/bromso/figma-plugin-frottage/commit/576e47abb0a09bec543deed81edbaed70b12ca7d) Thanks [@bromso](https://github.com/bromso)! - Site components: the Responsive frames keep plain layers again (they shared far less with site components in them), parts named only "Div" or "Item 2" take their section's name or their first words, and the report no longer writes "builderss".
- Updated dependencies []:
  - @repo/capture-schema@0.21.2

## 0.21.1

### Patch Changes

- [#84](https://github.com/bromso/figma-plugin-frottage/pull/84) [`32ae786`](https://github.com/bromso/figma-plugin-frottage/commit/32ae786e381c15b9ddc93ea16686796dd6faca11) Thanks [@bromso](https://github.com/bromso)! - A header or footer that every page repeats says its accessibility notes once, on the first page, instead of on every page.
- Updated dependencies []:
  - @repo/capture-schema@0.21.1

## 0.21.0

### Minor Changes

- [#81](https://github.com/bromso/figma-plugin-frottage/pull/81) [`c880e06`](https://github.com/bromso/figma-plugin-frottage/commit/c880e06c92e7703a86891eb5faba8ea6bb933fff) Thanks [@bromso](https://github.com/bromso)! - Far fewer accessibility annotations, each saying something new:
  - only each page's widest frame is annotated;
  - names only where they differ from the visible words or are missing;
  - focus order only where it jumps;
  - headings only for the H1 and outline problems;
  - a contrast failure once, as its issue;
  - texts over a gradient or an image counted once on the layer that paints it.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.21.0

## 0.20.0

### Minor Changes

- [#79](https://github.com/bromso/figma-plugin-frottage/pull/79) [`3dbdf36`](https://github.com/bromso/figma-plugin-frottage/commit/3dbdf366fb7a68d3265140caf6fad63291a43e01) Thanks [@bromso](https://github.com/bromso)! - Site components: parts that several pages of a site repeat, such as the header and the footer, become one component each, with an instance on every page and device frame, and a variant per device where their layout changes between devices.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [[`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af)]:
  - @repo/capture-schema@0.19.0

## 0.18.1

### Patch Changes

- [#76](https://github.com/bromso/figma-plugin-frottage/pull/76) [`f0a9e7a`](https://github.com/bromso/figma-plugin-frottage/commit/f0a9e7a461228d65114d122acd8fd36d98dbdc1f) Thanks [@bromso](https://github.com/bromso)! - Dark mode: a focus ring's colour follows it, a hover or focus only the dark page has becomes a state variant, and an image the dark page swaps (or only it shows) is added, shown in Dark only.
- Updated dependencies []:
  - @repo/capture-schema@0.18.1

## 0.18.0

### Minor Changes

- [#71](https://github.com/bromso/figma-plugin-frottage/pull/71) [`7502af1`](https://github.com/bromso/figma-plugin-frottage/commit/7502af195cc6dc0839ceb12296a87096e874cca8) Thanks [@bromso](https://github.com/bromso)! - File structure: shared components go on the `🧩 Components` page and icons on `⚛️ Icons` (with `---` and `ELEMENTS` added when missing), and a single-device capture goes on its device's page.

- [#73](https://github.com/bromso/figma-plugin-frottage/pull/73) [`4bf7c71`](https://github.com/bromso/figma-plugin-frottage/commit/4bf7c71e07b2586dac0ba26644898a60a63e8440) Thanks [@bromso](https://github.com/bromso)! - File structure: the import fills `🎨 Palette` (each colour in every Color Mode), `🔠 Typography`, `📏 Spacing`, `⬜ Border radius` and `📐 Device` with layers bound to the variables and styles it made.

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

- [#64](https://github.com/bromso/figma-plugin-frottage/pull/64) [`1350006`](https://github.com/bromso/figma-plugin-frottage/commit/1350006de6352d852b4783ce6bcab2f16e5f93c1) Thanks [@bromso](https://github.com/bromso)! - Dark pass: a gradient's stops take their Dark values, and the same Light/Dark pair from different pages or devices is one Color Mode variable instead of `-2` copies.

- [#66](https://github.com/bromso/figma-plugin-frottage/pull/66) [`7a19620`](https://github.com/bromso/figma-plugin-frottage/commit/7a196207f10aa8a367b46a8b587abf0759a7915a) Thanks [@bromso](https://github.com/bromso)! - A component's Hover, Focus and Disabled colours follow Dark: a state's fill, border or text colour that differs on the site's dark page binds to a token with both values.
- Updated dependencies []:
  - @repo/capture-schema@0.16.1

## 0.16.0

### Minor Changes

- [#63](https://github.com/bromso/figma-plugin-frottage/pull/63) [`6ff2968`](https://github.com/bromso/figma-plugin-frottage/commit/6ff29680a50adb28a677048bdb1259317520cd8d) Thanks [@bromso](https://github.com/bromso)! - An import pairs each capture with its dark pass: every colour, opacity and show/hide that differs in Dark becomes a Color Mode value, on an existing token where one fits, else on a shared new Theme token; a layer only in Dark is added, hidden in Light; inverted images are reported. The capture treats an element scaled to 0 as not visible.

### Patch Changes

- [#60](https://github.com/bromso/figma-plugin-frottage/pull/60) [`802658d`](https://github.com/bromso/figma-plugin-frottage/commit/802658d1f254be0fa40f329c91b56f19f953099d) Thanks [@bromso](https://github.com/bromso)! - Fixes from the first real Mainline import: a site's pages get their named prototype flows (Figma's own flows for the new frames no longer block them); slot content keeps its accessibility notes, in the first instance and in nested ones, and each instance's own slot content is rated for contrast and noted on itself; a text whose colour doesn't follow the mode is still rated in every mode, but a failure only in a mode the capture didn't see is flagged to check by hand rather than as the site's issue; a state's background binds to its one colour token of the same alpha.
- Updated dependencies [[`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a)]:
  - @repo/capture-schema@0.16.0

## 0.15.0

### Minor Changes

- [#56](https://github.com/bromso/figma-plugin-frottage/pull/56) [`65fea18`](https://github.com/bromso/figma-plugin-frottage/commit/65fea1833f0d2deeaa25b8069ec73c4954141b4c) Thanks [@bromso](https://github.com/bromso)! - Write each device frame's accessibility notes as Figma annotations in seven plugin-made categories, behind an "Accessibility annotations" option that is on by default, and report annotations per frame kind, issues per page and texts that pass contrast.

- [#58](https://github.com/bromso/figma-plugin-frottage/pull/58) [`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a) Thanks [@bromso](https://github.com/bromso)! - Capture what hover, focus and disabled change for every recognised component, focus rings and colours written through CSS variables included, as `states` on each element; the mapper reads hover from it and from older files' `hover`.

- [#59](https://github.com/bromso/figma-plugin-frottage/pull/59) [`da51d08`](https://github.com/bromso/figma-plugin-frottage/commit/da51d085b92228615a0d7471ba547471edc6d769) Thanks [@bromso](https://github.com/bromso)! - Components get a State property with Default, Hover, Focus and Disabled from the page's state rules; a disabled occurrence becomes an instance set to State=Disabled; the option is now "Component states", on by default; the report counts components per state.

### Patch Changes

- Updated dependencies [[`9f89623`](https://github.com/bromso/figma-plugin-frottage/commit/9f89623448ea248173dc5dfb4415551f57ce7b8a)]:
  - @repo/capture-schema@0.15.0

## 0.14.0

### Minor Changes

- [#55](https://github.com/bromso/figma-plugin-frottage/pull/55) [`1b48535`](https://github.com/bromso/figma-plugin-frottage/commit/1b48535427c1f1f96dc1e6f6a587e14764a2b403) Thanks [@bromso](https://github.com/bromso)! - Device frames' plans carry accessibility notes worked out from the capture: role and name, images, headings, focus order, states, contrast rated in every Color Mode against everything painted behind each text, and issues (missing alt, no accessible name, failing contrast, clickable non-controls, skipped headings or no h1, positive tabindex, no main landmark). They are written to Figma in the next stage.

### Patch Changes

- Updated dependencies [[`8158871`](https://github.com/bromso/figma-plugin-frottage/commit/8158871a368b5aa8d088e4d4ea8ce0f1bca7174e)]:
  - @repo/capture-schema@0.14.0

## 0.13.0

### Minor Changes

- [#51](https://github.com/bromso/figma-plugin-frottage/pull/51) [`e189330`](https://github.com/bromso/figma-plugin-frottage/commit/e1893300194603a6c05796aeff5aa3d2fe230cb7) Thanks [@bromso](https://github.com/bromso)! - A site's links become prototype interactions: a layer linking to another imported page navigates to that page's frame of the same kind, inside component instances too, and each page's frames are flow starting points. A site's pages that share a title are named by their paths, and a site has room for 1,000 variables per page.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.13.0

## 0.12.0

### Minor Changes

- [#49](https://github.com/bromso/figma-plugin-frottage/pull/49) [`dcff5a2`](https://github.com/bromso/figma-plugin-frottage/commit/dcff5a232fe5bc7bfacb02939a7a548fcfbe16e5) Thanks [@bromso](https://github.com/bromso)! - Import a site in one go. A file captured over several pages imports on one Figma page with a Section per page in the run's order, one components Section below them all, and one set of collections; named components and variables are merged across every page. "What's in this file" lists the pages to tick.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.12.0

## 0.11.0

### Patch Changes

- [#46](https://github.com/bromso/figma-plugin-frottage/pull/46) [`9ba7532`](https://github.com/bromso/figma-plugin-frottage/commit/9ba75329466832b964fac5e48f2e8e1e2f52ab05) Thanks [@bromso](https://github.com/bromso)! - In the Responsive frame, a shared text is widened in each breakpoint until it has as many lines as on the page, as texts in the device frames are, instead of breaking earlier where Figma's font sets wider than the page's.
- Updated dependencies [[`8ed1ea7`](https://github.com/bromso/figma-plugin-frottage/commit/8ed1ea7a01dc068c4ce4914ba4a8a786098c32bd)]:
  - @repo/capture-schema@0.11.0

## 0.10.0

### Minor Changes

- [#44](https://github.com/bromso/figma-plugin-frottage/pull/44) [`0bde470`](https://github.com/bromso/figma-plugin-frottage/commit/0bde470895d543290bf3cc928b14d817490f74fc) Thanks [@bromso](https://github.com/bromso)! - The Responsive frame shares a text across breakpoints where only its size, line height, letter spacing, width or wrapping differ: those follow Breakpoint variables, per run. A layer placed above or left of its parent now shares too.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.9.1

## 0.9.0

### Minor Changes

- [#41](https://github.com/bromso/figma-plugin-frottage/pull/41) [`e03cd5d`](https://github.com/bromso/figma-plugin-frottage/commit/e03cd5dd77eaf89b1e52968f02d979e301642387) Thanks [@bromso](https://github.com/bromso)! - In a breakpoint that only an extra capture covers, the Responsive frame now keeps the page's components as instances, and a component's size variable holds what that capture measured there instead of the nearest device's. A size that only such a breakpoint has otherwise gets a variable too.

- [#40](https://github.com/bromso/figma-plugin-frottage/pull/40) [`7bcdcc4`](https://github.com/bromso/figma-plugin-frottage/commit/7bcdcc4cad093bf7e2e3c4b842b86e4817dcdce6) Thanks [@bromso](https://github.com/bromso)! - The Responsive frame now shares a layer between breakpoints where it differs only in size, padding or gaps, which follow `layout/…` variables in the Breakpoint collection, or in a layout guess that changes nothing visible. A row that becomes a column is one wrapping row, and a layer that moves gets a small frame whose padding places it. On the reference page the frame went from 2,876 layers to about 1,000.

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.9.0

## 0.8.0

### Minor Changes

- [#33](https://github.com/bromso/figma-plugin-frottage/pull/33) [`3ed2b54`](https://github.com/bromso/figma-plugin-frottage/commit/3ed2b5417a1766e5e83142fecd88f5b483b2490f) Thanks [@bromso](https://github.com/bromso)! - A component whose picture, icon or box has another fixed size at another breakpoint now binds that size to a Breakpoint variable, so the occurrences on every device frame are instances that show their own size.

- [#37](https://github.com/bromso/figma-plugin-frottage/pull/37) [`99e2d89`](https://github.com/bromso/figma-plugin-frottage/commit/99e2d89e00ba230a807a6e08e69ac550a0098ec8) Thanks [@bromso](https://github.com/bromso)! - A page captured on several devices now also imports a Responsive frame: switch its Breakpoint mode and it shows that breakpoint's layout, with layers that are the same in every breakpoint shared and the rest kept per breakpoint. The import checks the frame against the page in every breakpoint and reports what is off. Turn it off with the Responsive frame option.

### Patch Changes

- Updated dependencies [[`8f4064d`](https://github.com/bromso/figma-plugin-frottage/commit/8f4064d21c61b58351ee6cd102f2c5ff4a57755f)]:
  - @repo/capture-schema@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies []:
  - @repo/capture-schema@0.7.1

## 0.7.0

### Minor Changes

- [#27](https://github.com/bromso/figma-plugin-frottage/pull/27) [`cd56657`](https://github.com/bromso/figma-plugin-frottage/commit/cd56657d206ec615085be781c50594daca59f3b8) Thanks [@bromso](https://github.com/bromso)! - Components whose occurrences differ only in what they hold now join as instances with a slot. Mainline's pricing cards, card contents, accordions and collapsibles become one component each: the component gets a `Content` slot where its occurrences differ, and each instance fills it with its own layers, inside nested components too. Buttons and other label-and-icon components never get a slot.

### Patch Changes

- [#29](https://github.com/bromso/figma-plugin-frottage/pull/29) [`2e3091e`](https://github.com/bromso/figma-plugin-frottage/commit/2e3091e4c2786ae289e910e23974cb22a3392178) Thanks [@bromso](https://github.com/bromso)! - Components keep the look the page had. Figma ignores resizing a layer inside an instance, so occurrences whose picture, icon or box has another fixed size no longer join as instances that showed the main's size (the carousel on Tablet and Phone kept its Laptop pictures); a carousel item now holds its content in a slot instead. A row's label that wraps on a smaller screen, such as an FAQ question, now joins its component and wraps again in the instance. Instances of a component the code names carry its name, texts inside a nested slot bind their Language variable, and the report no longer counts the FAQ triggers as looking different.
- Updated dependencies []:
  - @repo/capture-schema@0.7.0

## 0.6.3

### Patch Changes

- A named component whose picture sits in a fixed box, such as a carousel item whose picture box is smaller on Tablet or Phone, is now an instance of the same component with the box and picture resized, instead of staying a plain frame counted as looking different. Only a size that neither hugs its content nor fills its parent is resized.
- Updated dependencies []:
  - @repo/capture-schema@0.6.3

## 0.6.2

### Patch Changes

- [#22](https://github.com/bromso/figma-plugin-frottage/pull/22) [`e0cf63c`](https://github.com/bromso/figma-plugin-frottage/commit/e0cf63c7ca68b98692b9600acbf6b15b33253694) Thanks [@bromso](https://github.com/bromso)! - A named component whose picture, icon or empty box has another fixed size, such as a card's picture on Tablet or Phone, is now an instance of the same component with that layer resized, instead of staying a plain frame counted as looking different.
- Updated dependencies []:
  - @repo/capture-schema@0.6.2

## 0.6.1

### Patch Changes

- [#20](https://github.com/bromso/figma-plugin-frottage/pull/20) [`1d83ffe`](https://github.com/bromso/figma-plugin-frottage/commit/1d83ffea1d3e277935424e6ec7534275f0225b8d) Thanks [@bromso](https://github.com/bromso)! - Gradients now switch with Color Mode: every gradient's stops bind to theme colors, a theme color at partial strength binds to a translucent version of it, and a page captured in Light no longer pins its Section to Light, so switching the page to Dark switches it.

- [#18](https://github.com/bromso/figma-plugin-frottage/pull/18) [`fb65578`](https://github.com/bromso/figma-plugin-frottage/commit/fb65578bf2002fdb566d79014b163b637f827da6) Thanks [@bromso](https://github.com/bromso)! - Components nested inside another component's instance now follow their device frame's modes, and a component set's Label shows the component's name instead of the first label found.
- Updated dependencies []:
  - @repo/capture-schema@0.6.1

## 0.6.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

### Patch Changes

- Updated dependencies [[`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3)]:
  - @repo/capture-schema@0.6.0

## 0.5.0

### Minor Changes

- [#12](https://github.com/bromso/figma-plugin-frottage/pull/12) [`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc) Thanks [@bromso](https://github.com/bromso)! - Languages always become modes of the Language collection; the popup finds more languages, names them simply and lists breakpoints as rows; breakpoints a pixel apart count as one.

- [#11](https://github.com/bromso/figma-plugin-frottage/pull/11) [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c) Thanks [@bromso](https://github.com/bromso)! - Finds a page's languages, captures the ones you tick, and pairs their texts into a Language collection so switching its mode swaps the text.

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

- [#9](https://github.com/bromso/figma-plugin-frottage/pull/9) [`ed1ef1e`](https://github.com/bromso/figma-plugin-frottage/commit/ed1ef1e98245a17d3529e96ac7a8238d8225d98a) Thanks [@bromso](https://github.com/bromso)! - Imports a page's variables as layered collections — Palette, Spacing, Border radius, Typography, Color Mode and a final Theme — so layers bind to Theme and Color Mode switches the page between themes.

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

### Minor Changes

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`71c3748`](https://github.com/bromso/figma-plugin-frottage/commit/71c374865cd9383227242386a4ac3a05f16f06c6) Thanks [@bromso](https://github.com/bromso)! - Build repeated custom elements as components: mains go in a section beside the imported page and each occurrence becomes an instance, with its own text and images set as overrides. The report counts components and instances and says how many overrides failed. Cancelling removes the section, and your own components stay.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`68d0a79`](https://github.com/bromso/figma-plugin-frottage/commit/68d0a7980d1f2318f5dcd0793a891c4ba17088a0) Thanks [@bromso](https://github.com/bromso)! - Turn values a page repeats into text styles and colour variables. Variables go in a collection named after the hostname and take their names from matching CSS custom properties. Repeat imports reuse what is already there, and exact matches bind to your own styles and variables without changing them. Cancelling removes only the tokens that import created, and leaves any still in use on the current page.

### Patch Changes

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - The import report counts text blocks that came out a different size. A role, tag or font style named like `constructor` can no longer break a layer name, text alignment or font matching.

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`4842e6a`](https://github.com/bromso/figma-plugin-frottage/commit/4842e6a669d0a98c08c8ce058cb6bd5f5e8d9519) Thanks [@bromso](https://github.com/bromso)! - Keep imported text on the lines it had in the browser. Single-line text such as button labels never wraps, and wrapped text is widened by up to 8% when Figma's Inter runs wider than the browser's. The import report counts text blocks that still wrap differently.
- Updated dependencies []:
  - @repo/capture-schema@0.1.0
