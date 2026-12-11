import type { LibraryAdapter } from "../types";
import { herouiCodeComponent } from "./component";
import { isHeroUI } from "./detect";
import { herouiCodeProps } from "./props";
import { HEROUI_PRIMITIVES } from "./rows";
import { herouiThemeFromCss } from "./theme";

// HeroUI writes no component classes: names come from its code (`codeComponent`) alone.
export const heroui: LibraryAdapter = {
  id: "heroui",
  label: "HeroUI",
  detect: isHeroUI,
  component: () => null,
  codeComponent: herouiCodeComponent,
  codeProps: herouiCodeProps,
  primitives: HEROUI_PRIMITIVES,
  themeFromCss: herouiThemeFromCss,
};

export { HEROUI_PRIMITIVES, herouiCodeComponent, herouiCodeProps, herouiThemeFromCss, isHeroUI };
