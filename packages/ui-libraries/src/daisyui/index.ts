import type { LibraryAdapter } from "../types";
import { daisyuiComponent } from "./classes";
import { isDaisyUI } from "./detect";
import { daisyuiThemeElement, daisyuiThemeFromCss } from "./theme";

export const daisyui: LibraryAdapter = {
  id: "daisyui",
  label: "DaisyUI",
  detect: isDaisyUI,
  component: daisyuiComponent,
  themeFromCss: daisyuiThemeFromCss,
  themeElement: daisyuiThemeElement,
};

export { DAISYUI_ROWS, daisyuiComponent } from "./classes";
export { isDaisyUI } from "./detect";
export { daisyuiThemeElement, daisyuiThemeFromCss } from "./theme";
