import type { LibraryAdapter } from "../types";
import { antdComponent } from "./classes";
import { isAntd } from "./detect";
import { antdThemeElement, antdThemeFromCss } from "./theme";

export const antd: LibraryAdapter = {
  id: "antd",
  label: "Ant Design",
  detect: isAntd,
  component: antdComponent,
  themeElement: antdThemeElement,
  themeFromCss: antdThemeFromCss,
};

export { antdComponent };
