import type { LibraryAdapter } from "../types";
import { daisyuiComponent } from "./classes";
import { isDaisyUI } from "./detect";
import { daisyuiThemeElement, daisyuiThemeFromCss } from "./theme";

export const daisyui: LibraryAdapter = {
  id: "daisyui",
  label: "DaisyUI",
  detect: isDaisyUI,
  component: daisyuiComponent,
  // Every DaisyUI prop is in the element's classes, so there is nothing to read from the fibers.
  // The hook exists so that the library names the element over a site component around it (a
  // site's BuyButton on a btn is DaisyUI's Button), as Radix Themes does.
  codeProps: () => undefined,
  themeFromCss: daisyuiThemeFromCss,
  themeElement: daisyuiThemeElement,
};

export { DAISYUI_ROWS, daisyuiComponent } from "./classes";
export { isDaisyUI } from "./detect";
export { daisyuiThemeElement, daisyuiThemeFromCss } from "./theme";
