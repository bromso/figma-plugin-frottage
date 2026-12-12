import type { LibraryAdapter } from "../types";
import { MANTINE_PRIMITIVES, mantineComponent } from "./classes";
import { isMantine } from "./detect";
import { mantineCodeProps } from "./props";
import { mantineThemeFromCss } from "./theme";

export const mantine: LibraryAdapter = {
  id: "mantine",
  label: "Mantine",
  detect: isMantine,
  component: mantineComponent,
  codeProps: mantineCodeProps,
  primitives: MANTINE_PRIMITIVES,
  themeFromCss: mantineThemeFromCss,
};

export { isMantine, MANTINE_PRIMITIVES, mantineCodeProps, mantineComponent, mantineThemeFromCss };
