import type { LibraryAdapter } from "../types";
import { herouiCodeComponent } from "./component";
import { isHeroUI } from "./detect";
import { herouiCodeProps } from "./props";
import { HEROUI_PRIMITIVES } from "./rows";
import { herouiThemeElement, herouiThemeFromCss } from "./theme";

// HeroUI writes no component classes: names come from its code (`codeComponent`) alone. Its theme
// is read from <html> named as the theme element: the walk keeps only root variables that are
// colours or lengths, and HeroUI's are bare HSL components.
export const heroui: LibraryAdapter = {
  id: "heroui",
  label: "HeroUI",
  detect: isHeroUI,
  component: () => null,
  codeComponent: herouiCodeComponent,
  codeProps: herouiCodeProps,
  primitives: HEROUI_PRIMITIVES,
  themeElement: herouiThemeElement,
  themeFromCss: herouiThemeFromCss,
};

export {
  HEROUI_PRIMITIVES,
  herouiCodeComponent,
  herouiCodeProps,
  herouiThemeElement,
  herouiThemeFromCss,
  isHeroUI,
};
