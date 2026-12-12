import { HSL } from "./theme";

const NEEDED = 3;
const SCAN_LIMIT = 5000;

// True when <html>'s `--heroui-primary` or `--nextui-primary` holds HSL components and at least
// three of the first 5000 elements carry HeroUI's `tap-highlight-transparent` class, so a page that
// only borrows the theme's variables is not taken for HeroUI.
export function isHeroUI(doc: Document): boolean {
  const root = doc.documentElement;
  const view = doc.defaultView;
  if (!root || !view) return false;
  const style = view.getComputedStyle(root);
  const hsl = (prop: string) => HSL.test(style.getPropertyValue(prop).trim());
  if (!hsl("--heroui-primary") && !hsl("--nextui-primary")) return false;
  const nodes = doc.getElementsByTagName("*");
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    if (nodes[i].classList?.contains("tap-highlight-transparent") && ++found >= NEEDED) return true;
  }
  return false;
}
