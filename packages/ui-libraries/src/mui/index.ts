import type { LibraryAdapter } from "../types";
import { MUI_PRIMITIVES, muiComponent } from "./classes";
import { muiCodeTheme, muiThemeFromCode, muiThemeFromCss } from "./theme";

const ROOT = /(?:^|\s)Mui[A-Z][A-Za-z0-9]*-root(?:\s|$)/;
const NEEDED = 3;
const SCAN_LIMIT = 5000;

export const mui: LibraryAdapter = {
  id: "mui",
  label: "MUI",
  detect(doc) {
    const nodes = doc.querySelectorAll('[class*="Mui"]');
    const end = Math.min(nodes.length, SCAN_LIMIT);
    let roots = 0;
    for (let i = 0; i < end; i++) {
      if (ROOT.test(nodes[i].getAttribute("class") ?? "") && ++roots >= NEEDED) return true;
    }
    return false;
  },
  component: muiComponent,
  primitives: MUI_PRIMITIVES,
  codeTheme: muiCodeTheme,
  themeFromCode: muiThemeFromCode,
  themeFromCss: muiThemeFromCss,
};

export { muiComponent };
