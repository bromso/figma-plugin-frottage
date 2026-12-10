import type { LibraryAdapter } from "../types";
import { antdComponent } from "./classes";
import { isAntd } from "./detect";

export const antd: LibraryAdapter = {
  id: "antd",
  label: "Ant Design",
  detect: isAntd,
  component: antdComponent,
};

export { antdComponent };
