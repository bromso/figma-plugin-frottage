# @repo/design-plugin

## 0.24.1

### Patch Changes

- Updated dependencies []:
  - @repo/common@2.15.12
  - @repo/ui@2.15.12

## 0.24.0

### Minor Changes

- [#129](https://github.com/bromso/figma-plugin-frottage/pull/129) [`c1052ae`](https://github.com/bromso/figma-plugin-frottage/commit/c1052ae7c4b3e3224a785afcfec3f9494053acb4) Thanks [@bromso](https://github.com/bromso)! - A component nested inside another one can have a fixed size that differs between breakpoints: its copy in the outer component takes a size variable with one value per Breakpoint mode, as a picture or icon already does. Before, the outer component's occurrences on other devices stayed plain frames. On Mainline's Astro build the testimonial cards on tablet and phone now join their Card component.

### Patch Changes

- Updated dependencies []:
  - @repo/common@2.15.11
  - @repo/ui@2.15.11

## 0.23.4

### Patch Changes

- [#128](https://github.com/bromso/figma-plugin-frottage/pull/128) [`8e842c7`](https://github.com/bromso/figma-plugin-frottage/commit/8e842c7ee578ec49a680f3f342fec43dd789147b) Thanks [@bromso](https://github.com/bromso)! - A flex row keeps auto layout when a child sits up to 2 px from the edge the row aligns to, as an icon does when the page nudges it onto its text's line. Auto layout places that child on the edge. On Mainline's Astro build the accordion triggers are auto layout again, so they join their component on every device.

- [#126](https://github.com/bromso/figma-plugin-frottage/pull/126) [`9e13662`](https://github.com/bromso/figma-plugin-frottage/commit/9e1366285f761e7fa16ed49545894a15d38324d4) Thanks [@bromso](https://github.com/bromso)! - A site component is now one component across devices when its element could not be matched between them: parts that stand for the same landmark (header, footer, navigation) are joined when each device has exactly one. On Mainline, `Footer`, `Footer 2` and `Footer 3` are one `Footer` with a `Device` property.
- Updated dependencies []:
  - @repo/common@2.15.10
  - @repo/ui@2.15.10

## 0.23.3

### Patch Changes

- [#123](https://github.com/bromso/figma-plugin-frottage/pull/123) [`e0d548f`](https://github.com/bromso/figma-plugin-frottage/commit/e0d548f76fe933b937216b04c65007b38deb4fb8) Thanks [@bromso](https://github.com/bromso)! - A button that only a `data-slot` marker names now also joins its variant when it draws a fill over the variant's own, clips its content, hugs a height the variant fixes, or has a width of its own where the variant hugs: each is set on the instance. A link styled as a button joins although its one-line label is not centred. On Mainline, "Built by shadcnblocks.com" is a Button instance on all three devices.

- [#119](https://github.com/bromso/figma-plugin-frottage/pull/119) [`608342e`](https://github.com/bromso/figma-plugin-frottage/commit/608342ed3502759a8af2c7bfe495e07f993ce186) Thanks [@bromso](https://github.com/bromso)! - A variant that arrives after its component set was already made now joins the set with its layers in place. Before, its state variant could come out empty or be missing, and its Label property was not connected, as on MUI's ButtonBase.

- [#125](https://github.com/bromso/figma-plugin-frottage/pull/125) [`b25d0d2`](https://github.com/bromso/figma-plugin-frottage/commit/b25d0d259639effbf84301526f9e46480e32fdd5) Thanks [@bromso](https://github.com/bromso)! - A site's header and footer now become site components on every page. A part no longer differs because one page bound a style or a token that another left plain, because the current page's navigation link is another colour inside a named component that takes a slot, or because each page made its own text style for the same heading. A bar at the top of the page that holds the navigation is named `Header` whatever its element is. On Mainline (Astro and Next.js), the header and the footer are instances in all nine frames.
- Updated dependencies []:
  - @repo/common@2.15.9
  - @repo/ui@2.15.9

## 0.23.2

### Patch Changes

- [#117](https://github.com/bromso/figma-plugin-frottage/pull/117) [`c58dac4`](https://github.com/bromso/figma-plugin-frottage/commit/c58dac464116b90510c474259f2cd78f3755a962) Thanks [@bromso](https://github.com/bromso)! - A button that only a `data-slot` marker names, and that differs from one variant only in its own padding and shadow, is now an instance of that variant with both set on the instance. On shadcn pages this is the button that holds an icon beside its label.
- Updated dependencies []:
  - @repo/common@2.15.8
  - @repo/ui@2.15.8

## 0.23.1

### Patch Changes

- The plugin's import settings have their ticks on the right, in bordered lists like the popup's, and a set's failures show in red above its folded Notes.
- Updated dependencies []:
  - @repo/ui@2.15.7
  - @repo/common@2.15.7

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
- Updated dependencies []:
  - @repo/ui@2.15.6
  - @repo/common@2.15.6

## 0.22.0

### Minor Changes

- [#96](https://github.com/bromso/figma-plugin-frottage/pull/96) [`a0d1d54`](https://github.com/bromso/figma-plugin-frottage/commit/a0d1d5482730e2b2099f3e759b2b7bb85589c17e) Thanks [@bromso](https://github.com/bromso)! - Imports from MUI sites name components from MUI's classes and colours from MUI's theme.

### Patch Changes

- Updated dependencies []:
  - @repo/ui@2.15.5
  - @repo/common@2.15.5

## 0.21.4

### Patch Changes

- Updated dependencies [[`d77f828`](https://github.com/bromso/figma-plugin-frottage/commit/d77f82876e85cc3f060729385c25bd64516f3039)]:
  - @repo/ui@2.15.4
  - @repo/common@2.15.4

## 0.21.3

### Patch Changes

- [#90](https://github.com/bromso/figma-plugin-frottage/pull/90) [`8b54427`](https://github.com/bromso/figma-plugin-frottage/commit/8b54427015cac7df5c845fb38585865c595deb0f) Thanks [@bromso](https://github.com/bromso)! - Prototype links inside a site component's instance no longer get lost when Figma copies the instance's layers again (as it does after a note or a variable mode is set on a nested layer). Each link remembers its place in the frame and finds its layer there when the clicks are added.

- [#93](https://github.com/bromso/figma-plugin-frottage/pull/93) [`fa90b65`](https://github.com/bromso/figma-plugin-frottage/commit/fa90b65fa0690c499345f41b54c9d85db5d2b1ee) Thanks [@bromso](https://github.com/bromso)! - The import report names each link it couldn't add: the layer, its frame, the page it points to and why. Up to 10 are named, and the rest are counted.
- Updated dependencies [[`fa90b65`](https://github.com/bromso/figma-plugin-frottage/commit/fa90b65fa0690c499345f41b54c9d85db5d2b1ee)]:
  - @repo/ui@2.15.3
  - @repo/common@2.15.3

## 0.21.2

### Patch Changes

- Updated dependencies []:
  - @repo/common@2.15.2
  - @repo/ui@2.15.2

## 0.21.1

### Patch Changes

- Updated dependencies [[`32ae786`](https://github.com/bromso/figma-plugin-frottage/commit/32ae786e381c15b9ddc93ea16686796dd6faca11)]:
  - @repo/ui@2.15.1
  - @repo/common@2.15.1

## 0.21.0

### Patch Changes

- Updated dependencies [[`c880e06`](https://github.com/bromso/figma-plugin-frottage/commit/c880e06c92e7703a86891eb5faba8ea6bb933fff)]:
  - @repo/ui@2.15.0
  - @repo/common@2.15.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @repo/common@2.14.1
  - @repo/ui@2.14.1

## 0.19.0

### Minor Changes

- [#77](https://github.com/bromso/figma-plugin-frottage/pull/77) [`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af) Thanks [@bromso](https://github.com/bromso)! - Frottage is now Tracer: the plugin, the extension and the docs carry the new name, and captures are saved as `.tracer` files. Older `.frottage` files still open, and files imported before keep working with re-imports.

### Patch Changes

- Updated dependencies [[`0328336`](https://github.com/bromso/figma-plugin-frottage/commit/0328336197279d421d37ef72323b98b99d8a07af)]:
  - @repo/ui@2.14.0
  - @repo/common@2.14.0

## 0.18.1

### Patch Changes

- [#76](https://github.com/bromso/figma-plugin-frottage/pull/76) [`f0a9e7a`](https://github.com/bromso/figma-plugin-frottage/commit/f0a9e7a461228d65114d122acd8fd36d98dbdc1f) Thanks [@bromso](https://github.com/bromso)! - Dark mode: a focus ring's colour follows it, a hover or focus only the dark page has becomes a state variant, and an image the dark page swaps (or only it shows) is added, shown in Dark only.

- [#74](https://github.com/bromso/figma-plugin-frottage/pull/74) [`a8438d5`](https://github.com/bromso/figma-plugin-frottage/commit/a8438d557b4ae9ade2d84b2916b664d56c3726e5) Thanks [@bromso](https://github.com/bromso)! - With the File structure, component sets and their Hover, Focus and Disabled variants are made again: Figma puts a copy of a component on a page that isn't open onto the open page, so each copy now goes back beside its component before the set is combined.
- Updated dependencies []:
  - @repo/common@2.13.1
  - @repo/ui@2.13.1

## 0.18.0

### Minor Changes

- [#71](https://github.com/bromso/figma-plugin-frottage/pull/71) [`7502af1`](https://github.com/bromso/figma-plugin-frottage/commit/7502af195cc6dc0839ceb12296a87096e874cca8) Thanks [@bromso](https://github.com/bromso)! - File structure: shared components go on the `🧩 Components` page and icons on `⚛️ Icons` (with `---` and `ELEMENTS` added when missing), and a single-device capture goes on its device's page.

- [#73](https://github.com/bromso/figma-plugin-frottage/pull/73) [`4bf7c71`](https://github.com/bromso/figma-plugin-frottage/commit/4bf7c71e07b2586dac0ba26644898a60a63e8440) Thanks [@bromso](https://github.com/bromso)! - File structure: the import fills `🎨 Palette` (each colour in every Color Mode), `🔠 Typography`, `📏 Spacing`, `⬜ Border radius` and `📐 Device` with layers bound to the variables and styles it made.

### Patch Changes

- Updated dependencies [[`7502af1`](https://github.com/bromso/figma-plugin-frottage/commit/7502af195cc6dc0839ceb12296a87096e874cca8), [`4bf7c71`](https://github.com/bromso/figma-plugin-frottage/commit/4bf7c71e07b2586dac0ba26644898a60a63e8440)]:
  - @repo/ui@2.13.0
  - @repo/common@2.13.0

## 0.17.0

### Minor Changes

- [#69](https://github.com/bromso/figma-plugin-frottage/pull/69) [`180a0d8`](https://github.com/bromso/figma-plugin-frottage/commit/180a0d82e176d09f80357cd1609209efd396ec05) Thanks [@bromso](https://github.com/bromso)! - File structure placement, the default: each device's frames go on that device's page (found by name or created in the template's order), the Responsive frames on `↔️ Responsive`, with a prototype flow per page.

### Patch Changes

- Updated dependencies [[`180a0d8`](https://github.com/bromso/figma-plugin-frottage/commit/180a0d82e176d09f80357cd1609209efd396ec05)]:
  - @repo/ui@2.12.0
  - @repo/common@2.12.0

## 0.16.2

### Patch Changes

- Updated dependencies [[`40ac662`](https://github.com/bromso/figma-plugin-frottage/commit/40ac6624d7f5e28559709922e211b1737bddc952)]:
  - @repo/ui@2.11.2
  - @repo/common@2.11.2

## 0.16.1

### Patch Changes

- [#66](https://github.com/bromso/figma-plugin-frottage/pull/66) [`7a19620`](https://github.com/bromso/figma-plugin-frottage/commit/7a196207f10aa8a367b46a8b587abf0759a7915a) Thanks [@bromso](https://github.com/bromso)! - A component's Hover, Focus and Disabled colours follow Dark: a state's fill, border or text colour that differs on the site's dark page binds to a token with both values.
- Updated dependencies []:
  - @repo/common@2.11.1
  - @repo/ui@2.11.1

## 0.16.0

### Minor Changes

- [#63](https://github.com/bromso/figma-plugin-frottage/pull/63) [`6ff2968`](https://github.com/bromso/figma-plugin-frottage/commit/6ff29680a50adb28a677048bdb1259317520cd8d) Thanks [@bromso](https://github.com/bromso)! - An import pairs each capture with its dark pass: every colour, opacity and show/hide that differs in Dark becomes a Color Mode value, on an existing token where one fits, else on a shared new Theme token; a layer only in Dark is added, hidden in Light; inverted images are reported. The capture treats an element scaled to 0 as not visible.

### Patch Changes

- [#60](https://github.com/bromso/figma-plugin-frottage/pull/60) [`802658d`](https://github.com/bromso/figma-plugin-frottage/commit/802658d1f254be0fa40f329c91b56f19f953099d) Thanks [@bromso](https://github.com/bromso)! - Fixes from the first real Mainline import: a site's pages get their named prototype flows (Figma's own flows for the new frames no longer block them); slot content keeps its accessibility notes, in the first instance and in nested ones, and each instance's own slot content is rated for contrast and noted on itself; a text whose colour doesn't follow the mode is still rated in every mode, but a failure only in a mode the capture didn't see is flagged to check by hand rather than as the site's issue; a state's background binds to its one colour token of the same alpha.
- Updated dependencies [[`e1348d7`](https://github.com/bromso/figma-plugin-frottage/commit/e1348d723b04e95c0f0b39521be4597eeaa0770a), [`6ff2968`](https://github.com/bromso/figma-plugin-frottage/commit/6ff29680a50adb28a677048bdb1259317520cd8d), [`802658d`](https://github.com/bromso/figma-plugin-frottage/commit/802658d1f254be0fa40f329c91b56f19f953099d)]:
  - @repo/ui@2.11.0
  - @repo/common@2.11.0

## 0.15.0

### Minor Changes

- [#56](https://github.com/bromso/figma-plugin-frottage/pull/56) [`65fea18`](https://github.com/bromso/figma-plugin-frottage/commit/65fea1833f0d2deeaa25b8069ec73c4954141b4c) Thanks [@bromso](https://github.com/bromso)! - Write each device frame's accessibility notes as Figma annotations in seven plugin-made categories, behind an "Accessibility annotations" option that is on by default, and report annotations per frame kind, issues per page and texts that pass contrast.

- [#59](https://github.com/bromso/figma-plugin-frottage/pull/59) [`da51d08`](https://github.com/bromso/figma-plugin-frottage/commit/da51d085b92228615a0d7471ba547471edc6d769) Thanks [@bromso](https://github.com/bromso)! - Components get a State property with Default, Hover, Focus and Disabled from the page's state rules; a disabled occurrence becomes an instance set to State=Disabled; the option is now "Component states", on by default; the report counts components per state.

### Patch Changes

- Updated dependencies [[`65fea18`](https://github.com/bromso/figma-plugin-frottage/commit/65fea1833f0d2deeaa25b8069ec73c4954141b4c), [`da51d08`](https://github.com/bromso/figma-plugin-frottage/commit/da51d085b92228615a0d7471ba547471edc6d769)]:
  - @repo/ui@2.10.0
  - @repo/common@2.10.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`1b48535`](https://github.com/bromso/figma-plugin-frottage/commit/1b48535427c1f1f96dc1e6f6a587e14764a2b403)]:
  - @repo/ui@2.9.0
  - @repo/common@2.9.0

## 0.13.0

### Minor Changes

- [#51](https://github.com/bromso/figma-plugin-frottage/pull/51) [`e189330`](https://github.com/bromso/figma-plugin-frottage/commit/e1893300194603a6c05796aeff5aa3d2fe230cb7) Thanks [@bromso](https://github.com/bromso)! - A site's links become prototype interactions: a layer linking to another imported page navigates to that page's frame of the same kind, inside component instances too, and each page's frames are flow starting points. A site's pages that share a title are named by their paths, and a site has room for 1,000 variables per page.

### Patch Changes

- Updated dependencies [[`e189330`](https://github.com/bromso/figma-plugin-frottage/commit/e1893300194603a6c05796aeff5aa3d2fe230cb7)]:
  - @repo/ui@2.8.0
  - @repo/common@2.8.0

## 0.12.0

### Minor Changes

- [#49](https://github.com/bromso/figma-plugin-frottage/pull/49) [`dcff5a2`](https://github.com/bromso/figma-plugin-frottage/commit/dcff5a232fe5bc7bfacb02939a7a548fcfbe16e5) Thanks [@bromso](https://github.com/bromso)! - Import a site in one go. A file captured over several pages imports on one Figma page with a Section per page in the run's order, one components Section below them all, and one set of collections; named components and variables are merged across every page. "What's in this file" lists the pages to tick.

### Patch Changes

- Updated dependencies [[`dcff5a2`](https://github.com/bromso/figma-plugin-frottage/commit/dcff5a232fe5bc7bfacb02939a7a548fcfbe16e5)]:
  - @repo/ui@2.7.0
  - @repo/common@2.7.0

## 0.11.0

### Patch Changes

- [#46](https://github.com/bromso/figma-plugin-frottage/pull/46) [`9ba7532`](https://github.com/bromso/figma-plugin-frottage/commit/9ba75329466832b964fac5e48f2e8e1e2f52ab05) Thanks [@bromso](https://github.com/bromso)! - In the Responsive frame, a shared text is widened in each breakpoint until it has as many lines as on the page, as texts in the device frames are, instead of breaking earlier where Figma's font sets wider than the page's.
- Updated dependencies []:
  - @repo/ui@2.6.4
  - @repo/common@2.6.4

## 0.10.0

### Minor Changes

- [#44](https://github.com/bromso/figma-plugin-frottage/pull/44) [`0bde470`](https://github.com/bromso/figma-plugin-frottage/commit/0bde470895d543290bf3cc928b14d817490f74fc) Thanks [@bromso](https://github.com/bromso)! - The Responsive frame shares a text across breakpoints where only its size, line height, letter spacing, width or wrapping differ: those follow Breakpoint variables, per run. A layer placed above or left of its parent now shares too.

### Patch Changes

- Updated dependencies []:
  - @repo/common@2.6.3
  - @repo/ui@2.6.3

## 0.9.1

### Patch Changes

- Updated dependencies []:
  - @repo/ui@2.6.2
  - @repo/common@2.6.2

## 0.9.0

### Patch Changes

- [#40](https://github.com/bromso/figma-plugin-frottage/pull/40) [`7bcdcc4`](https://github.com/bromso/figma-plugin-frottage/commit/7bcdcc4cad093bf7e2e3c4b842b86e4817dcdce6) Thanks [@bromso](https://github.com/bromso)! - The Responsive frame now shares a layer between breakpoints where it differs only in size, padding or gaps, which follow `layout/…` variables in the Breakpoint collection, or in a layout guess that changes nothing visible. A row that becomes a column is one wrapping row, and a layer that moves gets a small frame whose padding places it. On the reference page the frame went from 2,876 layers to about 1,000.
- Updated dependencies []:
  - @repo/common@2.6.1
  - @repo/ui@2.6.1

## 0.8.0

### Minor Changes

- [#33](https://github.com/bromso/figma-plugin-frottage/pull/33) [`3ed2b54`](https://github.com/bromso/figma-plugin-frottage/commit/3ed2b5417a1766e5e83142fecd88f5b483b2490f) Thanks [@bromso](https://github.com/bromso)! - A component whose picture, icon or box has another fixed size at another breakpoint now binds that size to a Breakpoint variable, so the occurrences on every device frame are instances that show their own size.

- [#37](https://github.com/bromso/figma-plugin-frottage/pull/37) [`99e2d89`](https://github.com/bromso/figma-plugin-frottage/commit/99e2d89e00ba230a807a6e08e69ac550a0098ec8) Thanks [@bromso](https://github.com/bromso)! - A page captured on several devices now also imports a Responsive frame: switch its Breakpoint mode and it shows that breakpoint's layout, with layers that are the same in every breakpoint shared and the rest kept per breakpoint. The import checks the frame against the page in every breakpoint and reports what is off. Turn it off with the Responsive frame option.

### Patch Changes

- [#36](https://github.com/bromso/figma-plugin-frottage/pull/36) [`15ffa07`](https://github.com/bromso/figma-plugin-frottage/commit/15ffa072f71416441a1c7a676e9a4ae416af6c6b) Thanks [@bromso](https://github.com/bromso)! - A page's shared components now read their Device and Breakpoint modes from their section instead of carrying their own, so an instance follows the modes of the frame it sits in, also when you move it to another frame.
- Updated dependencies [[`99e2d89`](https://github.com/bromso/figma-plugin-frottage/commit/99e2d89e00ba230a807a6e08e69ac550a0098ec8)]:
  - @repo/ui@2.6.0
  - @repo/common@2.6.0

## 0.7.1

### Patch Changes

- [#31](https://github.com/bromso/figma-plugin-frottage/pull/31) [`d556be2`](https://github.com/bromso/figma-plugin-frottage/commit/d556be2a10c684ef7c52d4ddebcb8b8ed46c69d8) Thanks [@bromso](https://github.com/bromso)! - Update Tailwind CSS to 4.3.5.
- Updated dependencies [[`d556be2`](https://github.com/bromso/figma-plugin-frottage/commit/d556be2a10c684ef7c52d4ddebcb8b8ed46c69d8)]:
  - @repo/ui@2.5.5
  - @repo/common@2.5.5

## 0.7.0

### Minor Changes

- [#27](https://github.com/bromso/figma-plugin-frottage/pull/27) [`cd56657`](https://github.com/bromso/figma-plugin-frottage/commit/cd56657d206ec615085be781c50594daca59f3b8) Thanks [@bromso](https://github.com/bromso)! - Components whose occurrences differ only in what they hold now join as instances with a slot. Mainline's pricing cards, card contents, accordions and collapsibles become one component each: the component gets a `Content` slot where its occurrences differ, and each instance fills it with its own layers, inside nested components too. Buttons and other label-and-icon components never get a slot.

### Patch Changes

- [#29](https://github.com/bromso/figma-plugin-frottage/pull/29) [`2e3091e`](https://github.com/bromso/figma-plugin-frottage/commit/2e3091e4c2786ae289e910e23974cb22a3392178) Thanks [@bromso](https://github.com/bromso)! - Components keep the look the page had. Figma ignores resizing a layer inside an instance, so occurrences whose picture, icon or box has another fixed size no longer join as instances that showed the main's size (the carousel on Tablet and Phone kept its Laptop pictures); a carousel item now holds its content in a slot instead. A row's label that wraps on a smaller screen, such as an FAQ question, now joins its component and wraps again in the instance. Instances of a component the code names carry its name, texts inside a nested slot bind their Language variable, and the report no longer counts the FAQ triggers as looking different.
- Updated dependencies []:
  - @repo/common@2.5.4
  - @repo/ui@2.5.4

## 0.6.3

### Patch Changes

- [#26](https://github.com/bromso/figma-plugin-frottage/pull/26) [`59e16ff`](https://github.com/bromso/figma-plugin-frottage/commit/59e16ff185b856fce333a1f4c95e0e27357fd541) Thanks [@bromso](https://github.com/bromso)! - On Tablet, Phone and every other frame after the first, a frame holding instances of the page's shared components (a card with its Button) keeps its auto layout when Figma's text comes out a little wider than the browser's, as it already did on the first frame. Before, the plugin did not know those instances held text, so such frames fell back to fixed positions.
- Updated dependencies []:
  - @repo/common@2.5.3
  - @repo/ui@2.5.3

## 0.6.2

### Patch Changes

- [#22](https://github.com/bromso/figma-plugin-frottage/pull/22) [`e0cf63c`](https://github.com/bromso/figma-plugin-frottage/commit/e0cf63c7ca68b98692b9600acbf6b15b33253694) Thanks [@bromso](https://github.com/bromso)! - A named component whose picture, icon or empty box has another fixed size, such as a card's picture on Tablet or Phone, is now an instance of the same component with that layer resized, instead of staying a plain frame counted as looking different.
- Updated dependencies []:
  - @repo/common@2.5.2
  - @repo/ui@2.5.2

## 0.6.1

### Patch Changes

- [#20](https://github.com/bromso/figma-plugin-frottage/pull/20) [`1d83ffe`](https://github.com/bromso/figma-plugin-frottage/commit/1d83ffea1d3e277935424e6ec7534275f0225b8d) Thanks [@bromso](https://github.com/bromso)! - Gradients now switch with Color Mode: every gradient's stops bind to theme colors, a theme color at partial strength binds to a translucent version of it, and a page captured in Light no longer pins its Section to Light, so switching the page to Dark switches it.

- [#21](https://github.com/bromso/figma-plugin-frottage/pull/21) [`e05783c`](https://github.com/bromso/figma-plugin-frottage/commit/e05783c040684fe975067ae642c52ebe576d0206) Thanks [@bromso](https://github.com/bromso)! - Gradient paint styles are made again: a gradient stop's variable key is no longer passed to Figma, which refused the style.

- [#18](https://github.com/bromso/figma-plugin-frottage/pull/18) [`fb65578`](https://github.com/bromso/figma-plugin-frottage/commit/fb65578bf2002fdb566d79014b163b637f827da6) Thanks [@bromso](https://github.com/bromso)! - Components nested inside another component's instance now follow their device frame's modes, and a component set's Label shows the component's name instead of the first label found.
- Updated dependencies []:
  - @repo/common@2.5.1
  - @repo/ui@2.5.1

## 0.6.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

### Patch Changes

- Updated dependencies [[`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3)]:
  - @repo/ui@2.5.0
  - @repo/common@2.5.0

## 0.5.0

### Minor Changes

- [#12](https://github.com/bromso/figma-plugin-frottage/pull/12) [`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc) Thanks [@bromso](https://github.com/bromso)! - Languages always become modes of the Language collection; the popup finds more languages, names them simply and lists breakpoints as rows; breakpoints a pixel apart count as one.

- [#11](https://github.com/bromso/figma-plugin-frottage/pull/11) [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c) Thanks [@bromso](https://github.com/bromso)! - Finds a page's languages, captures the ones you tick, and pairs their texts into a Language collection so switching its mode swaps the text.

### Patch Changes

- Updated dependencies [[`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc), [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c)]:
  - @repo/common@2.4.0
  - @repo/ui@2.4.0

## 0.4.0

### Patch Changes

- Updated dependencies [[`7e6df47`](https://github.com/bromso/figma-plugin-frottage/commit/7e6df47c13adef56846d92167ff94c59ef95d0f9)]:
  - @repo/ui@2.3.0
  - @repo/common@2.3.0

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
- Updated dependencies [[`20de74e`](https://github.com/bromso/figma-plugin-frottage/commit/20de74e2c0454e629d91a10e6ad1b88dcb64f1e0), [`a349d00`](https://github.com/bromso/figma-plugin-frottage/commit/a349d001179ed38d82ed1d61dbeb087f5fe35938), [`e4f9148`](https://github.com/bromso/figma-plugin-frottage/commit/e4f9148143d5d990577eaebde9578da60ff2805a), [`ed1ef1e`](https://github.com/bromso/figma-plugin-frottage/commit/ed1ef1e98245a17d3529e96ac7a8238d8225d98a)]:
  - @repo/ui@2.2.0
  - @repo/common@2.2.0

## 0.2.0

### Minor Changes

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`c3b73c2`](https://github.com/bromso/figma-plugin-frottage/commit/c3b73c2d8dcd23b8c9d696870a74d2558d3fe9bd) Thanks [@bromso](https://github.com/bromso)! - Import several files at once: choose or drop up to 8 `.frottage` files (600 MB in all). Files of one page are ordered widest first, then themes and languages, and import one after another with progress per file. The review step shows once, with the missing fonts of every file. A file that fails is named in the report and the others carry on, and the report lists each version.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`d7e51c9`](https://github.com/bromso/figma-plugin-frottage/commit/d7e51c983e326a062ba0878f53f50c12254a508c) Thanks [@bromso](https://github.com/bromso)! - One `.frottage` file with several sizes now imports as one set, with a frame and a mode for each size.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`bf74eb0`](https://github.com/bromso/figma-plugin-frottage/commit/bf74eb0c36fffe30df8e4517b508eea72f09990f) Thanks [@bromso](https://github.com/bromso)! - Gaps and padding whose length a spacing custom property holds, such as `--space-4: 16px`, now bind to a number variable named `spacing/4`, when the value is used three times or more. Only names that say spacing count: `space` at the start of a word, `spacing`, `gap`, `gutter`, `margin`, `padding` or `inset`, and never a name that also says `font`, `radius`, `border`, `shadow`, `line`, `height`, `width` or `breakpoint`, or that starts a word with `letter` or `word`. Across versions the variable gets a value per mode, joined by the custom property's name. Your own variables are never matched or changed.

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`1bf5a22`](https://github.com/bromso/figma-plugin-frottage/commit/1bf5a221705c9fdb8fa1d855907beb411a94cfd6) Thanks [@bromso](https://github.com/bromso)! - Import a set of versions as one: files of one page land side by side as `<page> — <label>`, each frame on its own mode of one shared variable collection, with its component section below it. One undo removes the whole set and Cancel takes it all back. A version that fails is named and the others stay. The report lists the modes, and says how many frames kept plain values when Figma has too few modes. In a set, uses count across its versions, so a heading set once at each of three widths becomes a text style that varies by mode. Adding a width to a set that's already in the file reuses its variables and styles and adds only a mode. Cancel in a later set keeps the sets already done and reports them.

### Patch Changes

- Updated dependencies [[`1bf5a22`](https://github.com/bromso/figma-plugin-frottage/commit/1bf5a221705c9fdb8fa1d855907beb411a94cfd6)]:
  - @repo/ui@2.1.0
  - @repo/common@2.1.0

## 0.1.0

### Minor Changes

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`8a9efa7`](https://github.com/bromso/figma-plugin-frottage/commit/8a9efa7ee7671245993b493fcc05d6380e492424) Thanks [@bromso](https://github.com/bromso)! - The import settings gain Components and Hover components (slower) under Enhancements. Hover components is off by default and unavailable while Components is off. While a file imports, a Cancel button stops it between images and batches and removes what was made so far.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`eed8e53`](https://github.com/bromso/figma-plugin-frottage/commit/eed8e5356b4a9f42b43ec0bf22c9375190ba6f6f) Thanks [@bromso](https://github.com/bromso)! - Components can get a State variant with Default and Hover. When hover components are on, a repeated element's `:hover` colours, border, shadow, opacity and underline become a Hover variant of its component, and the import report counts the variants made and the components that could not get one.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`0a1b4db`](https://github.com/bromso/figma-plugin-frottage/commit/0a1b4db6c63dd4b00b889a3ce0335643eacf2d60) Thanks [@bromso](https://github.com/bromso)! - Import CSS rotation: rotated frames, images and SVGs turn about their centre. A flex row holding a rotated item falls back to absolute positions, as CSS keeps the item's space. Scale and skew in a transform are left out and listed in the report.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`3ca4ac5`](https://github.com/bromso/figma-plugin-frottage/commit/3ca4ac5c59d28936d3bb2b22652306397aa90909) Thanks [@bromso](https://github.com/bromso)! - Build imported frames with auto layout, check each frame against the capture, and fall back to absolute positioning for just the frames that do not match

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`71c3748`](https://github.com/bromso/figma-plugin-frottage/commit/71c374865cd9383227242386a4ac3a05f16f06c6) Thanks [@bromso](https://github.com/bromso)! - Build repeated custom elements as components: mains go in a section beside the imported page and each occurrence becomes an instance, with its own text and images set as overrides. The report counts components and instances and says how many overrides failed. Cancelling removes the section, and your own components stay.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`e0e2237`](https://github.com/bromso/figma-plugin-frottage/commit/e0e223737de12d71d955ef528332c36a5e689ae6) Thanks [@bromso](https://github.com/bromso)! - Import CSS `filter: blur()` and `drop-shadow()` as Figma layer blur and drop shadow, and `backdrop-filter: blur()` as a background blur. Other filters are left out and listed in the report.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`a15c574`](https://github.com/bromso/figma-plugin-frottage/commit/a15c5745e2fb91e2612a2e553c8dbf331667c337) Thanks [@bromso](https://github.com/bromso)! - Import CSS linear, radial and conic gradients as Figma gradient paints, in the same order as the page's other backgrounds. Repeating gradients import their first cycle, and radial gradients with their own shape or position import centred; the report lists both.

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`8010ce0`](https://github.com/bromso/figma-plugin-frottage/commit/8010ce064391ab846584c171e50f512ec41fc2fe) Thanks [@bromso](https://github.com/bromso)! - Add the Figma plugin import: open a `.frottage` file and get native, editable layers with text, images, borders, shadows and placeholders. The root layer is named after the page, and the report lists layers, images, downscaled images, substituted fonts and capture warnings. The plugin makes no network requests.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`b4d38ce`](https://github.com/bromso/figma-plugin-frottage/commit/b4d38ce6129ead266eb3df942adca30bb18f4959) Thanks [@bromso](https://github.com/bromso)! - Plan auto layout from captured flex, grid and block layout, and drop wrapper layers that add nothing

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`a910be0`](https://github.com/bromso/figma-plugin-frottage/commit/a910be02c3b2244c32bb7ca4631b3a821f049ae8) Thanks [@bromso](https://github.com/bromso)! - Choose import options and replace missing fonts before importing. Press Options, then choose a file, to switch auto layout, HTML layer names, style and variable creation, existing local styles and hyperlinks on or off; the choices are remembered per site. When a capture uses fonts you do not have, pick a replacement for each, with the nearest match already chosen. The report now counts auto layout frames, frames without it, and styles and variables created and reused, and states plainly any that could not be created.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`68d0a79`](https://github.com/bromso/figma-plugin-frottage/commit/68d0a7980d1f2318f5dcd0793a891c4ba17088a0) Thanks [@bromso](https://github.com/bromso)! - Turn values a page repeats into text styles and colour variables. Variables go in a collection named after the hostname and take their names from matching CSS custom properties. Repeat imports reuse what is already there, and exact matches bind to your own styles and variables without changing them. Cancelling removes only the tokens that import created, and leaves any still in use on the current page.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - Import inline SVG as real vectors, turn captured links into text hyperlinks, and give layers readable names taken from landmarks, roles, headings, labels and custom elements.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`ea2c169`](https://github.com/bromso/figma-plugin-frottage/commit/ea2c1692e0782e22cea4b6a1fd4b3bc4914582a6) Thanks [@bromso](https://github.com/bromso)! - Keep z-index order among siblings: positioned boxes with a negative z-index land under the page's flow content, and those with a positive one above, as layers in the imported file.

### Patch Changes

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - A gradient holds at most 256 colour stops: the extension cuts it there with a warning, and a file with more is refused. A long chain of plain wrappers now stops at the depth limit instead of running out of stack.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - Text with no colour of its own now shows. Text clipped to a background takes the first gradient stop that shows, then the background colour, then black on an image, with a warning. Text with a transparent fill outside a clip takes its stroke colour, else its text colour, with a warning.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - A Hover variant now recolours the right characters when its hover came from an occurrence with different text, and hover on or below a nested swap is left out and reported. A main that lost layers gets no Hover variant, and the report counts it. A hover on a wrapper keeps that wrapper as a layer, and hover changes with nowhere to land are counted in one warning.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - More repeated elements become instances: elements with auto layout that differ only in a fixed width or height now share one component, and each instance is resized to fit.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - An opaque absolute layer no longer paints over text. Siblings are ordered by CSS paint layer, so a positioned, transformed, filtered or translucent element stays above a backdrop placed before it, and a `::before` with a negative z-index stays under its text. Auto layout keeps its flow order.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - A fill or effect Figma refuses, such as an enormous blur, no longer loses the frame and everything in it. The frame stays, without that paint, and the import report counts it. A rotated placeholder or blocked image now says its rotation was left out.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`37c78e7`](https://github.com/bromso/figma-plugin-frottage/commit/37c78e7b805eb38729b0102c9bbbfbd10491ccd8) Thanks [@bromso](https://github.com/bromso)! - The import report counts instances resized from a component that lost its auto layout, whose content does not move with them.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`e8de80d`](https://github.com/bromso/figma-plugin-frottage/commit/e8de80d81df68f6c799435a4ae257ec33acbd3be) Thanks [@bromso](https://github.com/bromso)! - Keep wrapped text inside a clipping frame instead of cutting off its line ends when a substitute font runs wider.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75) Thanks [@bromso](https://github.com/bromso)! - The import report counts text blocks that came out a different size. A role, tag or font style named like `constructor` can no longer break a layer name, text alignment or font matching.

- [#1](https://github.com/bromso/figma-plugin-frottage/pull/1) [`4842e6a`](https://github.com/bromso/figma-plugin-frottage/commit/4842e6a669d0a98c08c8ce058cb6bd5f5e8d9519) Thanks [@bromso](https://github.com/bromso)! - Keep imported text on the lines it had in the browser. Single-line text such as button labels never wraps, and wrapped text is widened by up to 8% when Figma's Inter runs wider than the browser's. The import report counts text blocks that still wrap differently.
- Updated dependencies [[`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4), [`37c78e7`](https://github.com/bromso/figma-plugin-frottage/commit/37c78e7b805eb38729b0102c9bbbfbd10491ccd8), [`71c3748`](https://github.com/bromso/figma-plugin-frottage/commit/71c374865cd9383227242386a4ac3a05f16f06c6), [`8923e32`](https://github.com/bromso/figma-plugin-frottage/commit/8923e32f9c314dc48c8d2c6e6a83bb5d450dde75), [`68d0a79`](https://github.com/bromso/figma-plugin-frottage/commit/68d0a7980d1f2318f5dcd0793a891c4ba17088a0)]:
  - @repo/common@2.0.1
  - @repo/ui@2.0.1
