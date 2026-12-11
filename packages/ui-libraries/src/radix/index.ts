import type { LibraryAdapter } from "../types";
import { isRadix } from "./detect";
import { RADIX_DIALECT, radixComponent } from "./dialect";

export const radix: LibraryAdapter = {
  id: "radix",
  label: "Radix",
  detect: isRadix,
  component: radixComponent,
  headless: true,
};

export { isRadix, RADIX_DIALECT, radixComponent };
