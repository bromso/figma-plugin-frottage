# @repo/common

## 2.15.12

No changes in this release.

## 2.15.11

No changes in this release.

## 2.15.10

No changes in this release.

## 2.15.9

No changes in this release.

## 2.15.8

No changes in this release.

## 2.15.7

No changes in this release.

## 2.15.6

No changes in this release.

## 2.15.5

No changes in this release.

## 2.15.4

No changes in this release.

## 2.15.3

### Patch Changes

- [#93](https://github.com/bromso/figma-plugin-frottage/pull/93) [`fa90b65`](https://github.com/bromso/figma-plugin-frottage/commit/fa90b65fa0690c499345f41b54c9d85db5d2b1ee) Thanks [@bromso](https://github.com/bromso)! - The import report names each link it couldn't add: the layer, its frame, the page it points to and why. Up to 10 are named, and the rest are counted.

## 2.15.2

No changes in this release.

## 2.15.1

No changes in this release.

## 2.15.0

No changes in this release.

## 2.14.1

No changes in this release.

## 2.14.0

No changes in this release.

## 2.13.1

No changes in this release.

## 2.13.0

### Minor Changes

- [#71](https://github.com/bromso/figma-plugin-frottage/pull/71) [`7502af1`](https://github.com/bromso/figma-plugin-frottage/commit/7502af195cc6dc0839ceb12296a87096e874cca8) Thanks [@bromso](https://github.com/bromso)! - File structure: shared components go on the `🧩 Components` page and icons on `⚛️ Icons` (with `---` and `ELEMENTS` added when missing), and a single-device capture goes on its device's page.

- [#73](https://github.com/bromso/figma-plugin-frottage/pull/73) [`4bf7c71`](https://github.com/bromso/figma-plugin-frottage/commit/4bf7c71e07b2586dac0ba26644898a60a63e8440) Thanks [@bromso](https://github.com/bromso)! - File structure: the import fills `🎨 Palette` (each colour in every Color Mode), `🔠 Typography`, `📏 Spacing`, `⬜ Border radius` and `📐 Device` with layers bound to the variables and styles it made.

## 2.12.0

### Minor Changes

- [#69](https://github.com/bromso/figma-plugin-frottage/pull/69) [`180a0d8`](https://github.com/bromso/figma-plugin-frottage/commit/180a0d82e176d09f80357cd1609209efd396ec05) Thanks [@bromso](https://github.com/bromso)! - File structure placement, the default: each device's frames go on that device's page (found by name or created in the template's order), the Responsive frames on `↔️ Responsive`, with a prototype flow per page.

## 2.11.2

No changes in this release.

## 2.11.1

No changes in this release.

## 2.11.0

No changes in this release.

## 2.10.0

No changes in this release.

## 2.9.0

No changes in this release.

## 2.8.0

No changes in this release.

## 2.7.0

No changes in this release.

## 2.6.4

No changes in this release.

## 2.6.3

No changes in this release.

## 2.6.2

No changes in this release.

## 2.6.1

No changes in this release.

## 2.6.0

### Minor Changes

- [#37](https://github.com/bromso/figma-plugin-frottage/pull/37) [`99e2d89`](https://github.com/bromso/figma-plugin-frottage/commit/99e2d89e00ba230a807a6e08e69ac550a0098ec8) Thanks [@bromso](https://github.com/bromso)! - A page captured on several devices now also imports a Responsive frame: switch its Breakpoint mode and it shows that breakpoint's layout, with layers that are the same in every breakpoint shared and the rest kept per breakpoint. The import checks the frame against the page in every breakpoint and reports what is off. Turn it off with the Responsive frame option.

## 2.5.5

No changes in this release.

## 2.5.4

No changes in this release.

## 2.5.3

No changes in this release.

## 2.5.2

No changes in this release.

## 2.5.1

No changes in this release.

## 2.5.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-frottage/pull/16) [`36ab8e8`](https://github.com/bromso/figma-plugin-frottage/commit/36ab8e81170f806d07a4ac7b2c5e2824c751f4f3) Thanks [@bromso](https://github.com/bromso)! - Imports components the page's code or shadcn markers name as Figma component sets with variant, text and icon properties.

## 2.4.0

### Minor Changes

- [#12](https://github.com/bromso/figma-plugin-frottage/pull/12) [`e40688e`](https://github.com/bromso/figma-plugin-frottage/commit/e40688e92f1b3560d015015332789c660b41ccfc) Thanks [@bromso](https://github.com/bromso)! - Languages always become modes of the Language collection; the popup finds more languages, names them simply and lists breakpoints as rows; breakpoints a pixel apart count as one.

- [#11](https://github.com/bromso/figma-plugin-frottage/pull/11) [`fd2f488`](https://github.com/bromso/figma-plugin-frottage/commit/fd2f48821b9975241a714a01862bc48104eba92c) Thanks [@bromso](https://github.com/bromso)! - Finds a page's languages, captures the ones you tick, and pairs their texts into a Language collection so switching its mode swaps the text.

## 2.3.0

No changes in this release.

## 2.2.0

No changes in this release.

## 2.1.0

### Minor Changes

- [#5](https://github.com/bromso/figma-plugin-frottage/pull/5) [`1bf5a22`](https://github.com/bromso/figma-plugin-frottage/commit/1bf5a221705c9fdb8fa1d855907beb411a94cfd6) Thanks [@bromso](https://github.com/bromso)! - Import a set of versions as one: files of one page land side by side as `<page> — <label>`, each frame on its own mode of one shared variable collection, with its component section below it. One undo removes the whole set and Cancel takes it all back. A version that fails is named and the others stay. The report lists the modes, and says how many frames kept plain values when Figma has too few modes. In a set, uses count across its versions, so a heading set once at each of three widths becomes a text style that varies by mode. Adding a width to a set that's already in the file reuses its variables and styles and adds only a mode. Cancel in a later set keeps the sets already done and reports them.

## 2.0.1

### Patch Changes

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`3a5e949`](https://github.com/bromso/figma-plugin-frottage/commit/3a5e949d9be472d00475d7214ac3b541ab74d6a4) Thanks [@bromso](https://github.com/bromso)! - A fill or effect Figma refuses, such as an enormous blur, no longer loses the frame and everything in it. The frame stays, without that paint, and the import report counts it. A rotated placeholder or blocked image now says its rotation was left out.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`37c78e7`](https://github.com/bromso/figma-plugin-frottage/commit/37c78e7b805eb38729b0102c9bbbfbd10491ccd8) Thanks [@bromso](https://github.com/bromso)! - The import report counts instances resized from a component that lost its auto layout, whose content does not move with them.

- [#4](https://github.com/bromso/figma-plugin-frottage/pull/4) [`71c3748`](https://github.com/bromso/figma-plugin-frottage/commit/71c374865cd9383227242386a4ac3a05f16f06c6) Thanks [@bromso](https://github.com/bromso)! - Build repeated custom elements as components: mains go in a section beside the imported page and each occurrence becomes an instance, with its own text and images set as overrides. The report counts components and instances and says how many overrides failed. Cancelling removes the section, and your own components stay.

- [#3](https://github.com/bromso/figma-plugin-frottage/pull/3) [`68d0a79`](https://github.com/bromso/figma-plugin-frottage/commit/68d0a7980d1f2318f5dcd0793a891c4ba17088a0) Thanks [@bromso](https://github.com/bromso)! - Turn values a page repeats into text styles and colour variables. Variables go in a collection named after the hostname and take their names from matching CSS custom properties. Repeat imports reuse what is already there, and exact matches bind to your own styles and variables without changing them. Cancelling removes only the tokens that import created, and leaves any still in use on the current page.

## 2.0.0

No changes in this release.

## 1.4.2

No changes in this release.

## 1.4.1

No changes in this release.

## 1.4.0

### Minor Changes

- [#16](https://github.com/bromso/figma-plugin-template/pull/16) [`22e5c70`](https://github.com/bromso/figma-plugin-template/commit/22e5c704ba8cd739faeb384c9dc963c4ecd60fe1) Thanks [@bromso](https://github.com/bromso)! - Replace Vite and Vitest with Bun's bundler and test runner. The plugin is built by a single `build.ts` (standalone HTML output, Tailwind, React Compiler); tests run under `bun test` with happy-dom. Storybook keeps Vite. Requires Bun 1.4.2+. The manifest now sets `documentAccess: "dynamic-page"` and `networkAccess`, and the plugin UI finally receives Figma's theme class (`themeColors: true`) so dark mode can apply.

### Patch Changes

- [#6](https://github.com/bromso/figma-plugin-template/pull/6) [`0369460`](https://github.com/bromso/figma-plugin-template/commit/03694601a10dae8ca663abfac67da41d9bcdb977) Thanks [@bromso](https://github.com/bromso)! - inital automatic release
