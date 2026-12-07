import type { LibraryAdapter } from "../types";
import { bootstrapComponent } from "./classes";
import { bootstrapThemeFromCss } from "./theme";

// Detection reads the root's computed style only: DaisyUI and others write `btn btn-primary` too.
function reader(doc: Document): (name: string) => string {
  const view = doc.defaultView;
  const style = view ? view.getComputedStyle(doc.documentElement) : null;
  return (name) => style?.getPropertyValue(name).trim() ?? "";
}

export const bootstrap: LibraryAdapter = {
  id: "bootstrap",
  label: "Bootstrap",
  detect(doc) {
    const read = reader(doc);
    if (read("--bs-primary") && read("--bs-secondary") && read("--bs-success")) return true;
    return (
      !read("--bs-primary") &&
      !!read("--primary") &&
      !!read("--breakpoint-md") &&
      !!read("--font-family-sans-serif")
    );
  },
  component: bootstrapComponent,
  themeFromCss: bootstrapThemeFromCss,
};

export { bootstrapComponent };
