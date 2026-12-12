import type { LibraryAdapter } from "../types";
import { antdComponent } from "./classes";
import { isAntd } from "./detect";
import {
  antdCodeTheme,
  antdDefaultCodeTheme,
  antdThemeElement,
  antdThemeFromCode,
  antdThemeFromCss,
} from "./theme";

export const antd: LibraryAdapter = {
  id: "antd",
  label: "Ant Design",
  detect: isAntd,
  component: antdComponent,
  themeElement: antdThemeElement,
  themeFromCss: antdThemeFromCss,
  codeTheme: antdCodeTheme,
  themeFromCode: antdThemeFromCode,
  defaultCodeTheme: antdDefaultCodeTheme,
};

export { antdComponent };
