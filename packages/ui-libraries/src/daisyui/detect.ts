// The v4 primary is bare OKLCH components (`65.69% .196 275.75`).
export const OKLCH_PARTS = /^\d+(\.\d+)?% [\d.]+ [\d.]+$/;

// Reads the root's computed style only: Tailwind alone, Bootstrap and others write none of these.
export function isDaisyUI(doc: Document): boolean {
  const view = doc.defaultView;
  const style = view ? view.getComputedStyle(doc.documentElement) : null;
  const read = (name: string) => style?.getPropertyValue(name).trim() ?? "";
  if (read("--color-base-100") && read("--color-primary-content") && read("--radius-field")) {
    return true;
  }
  return !!read("--b1") && !!read("--pc") && !!read("--bc") && OKLCH_PARTS.test(read("--p"));
}
