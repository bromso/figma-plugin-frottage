// The attribute the probe leaves on each component's root element, for the capture to read. Kept
// apart from the adapters so the capture script, in the extension's isolated world, can import it
// without bundling them.

export type FoundComponent = {
  source: "react" | "vue" | "marker" | "library";
  name: string;
  props: Record<string, string | number | boolean>;
  // The minified code name a `data-slot` or UI library name replaced (`o` for a Button), only then.
  codeName?: string;
  // The page's UI library's display label and its own name for the element, when it names one.
  library?: { label: string; name: string };
};

export const ATTRIBUTE = "data-tracer-component";
// On <html>: the page's UI library's theme colours, as JSON, for the capture to read.
export const LIBRARY_ATTRIBUTE = "data-tracer-library";

// The privacy rule, kept with the schema so a file is held to the same rule; zod-free there.
export { keepKey, keepProp, keepValue, MAX_PROPS } from "@repo/capture-schema/component-rules";

export function clearComponents(doc: Document): void {
  for (const el of doc.querySelectorAll(`[${ATTRIBUTE}]`)) el.removeAttribute(ATTRIBUTE);
  doc.documentElement?.removeAttribute(LIBRARY_ATTRIBUTE);
}
