import type { LibraryAdapter } from "../types";
import { chakraComponent } from "./classes";
import { isChakra } from "./detect";
import { chakraCodeProps } from "./props";
import { chakraThemeFromCss } from "./theme";

export const chakra: LibraryAdapter = {
  id: "chakra",
  label: "Chakra UI",
  detect: isChakra,
  component: chakraComponent,
  codeProps: chakraCodeProps,
  themeFromCss: chakraThemeFromCss,
};

export { chakraCodeProps, chakraComponent, chakraThemeFromCss, isChakra };
