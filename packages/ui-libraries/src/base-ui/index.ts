import type { LibraryAdapter } from "../types";
import { isBaseUi } from "./detect";
import { BASE_UI_DIALECT, baseUiComponent } from "./dialect";

export const baseUi: LibraryAdapter = {
  id: "base-ui",
  label: "Base UI",
  detect: isBaseUi,
  component: baseUiComponent,
  headless: true,
};

export { BASE_UI_DIALECT, baseUiComponent, isBaseUi };
