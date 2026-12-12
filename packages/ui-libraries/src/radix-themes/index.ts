import type { LibraryAdapter } from "../types";
import { RADIX_THEMES_INTERNALS, RADIX_THEMES_PRIMITIVES, radixThemesComponent } from "./classes";
import { isRadixThemes } from "./detect";
import { radixThemesThemeElement, radixThemesThemeFromCss } from "./theme";

export const radixThemes: LibraryAdapter = {
  id: "radix-themes",
  label: "Radix Themes",
  detect: isRadixThemes,
  component: radixThemesComponent,
  // Every Themes prop is on the element (classes and `data-*`), so there is nothing to read from
  // the fibers. The hook exists so that the library names the element, over the readable internal
  // names (`BaseButton`, `Toggle`) of the code under it.
  codeProps: () => undefined,
  primitives: RADIX_THEMES_PRIMITIVES,
  internals: RADIX_THEMES_INTERNALS,
  themeElement: radixThemesThemeElement,
  themeFromCss: radixThemesThemeFromCss,
};

export {
  isRadixThemes,
  RADIX_THEMES_PRIMITIVES,
  radixThemesComponent,
  radixThemesThemeElement,
  radixThemesThemeFromCss,
};
