// References whose value Radix prefixes with radix- (React useId with Radix's prefix).
const REFERENCES = ["id", "aria-controls", "aria-labelledby", "aria-describedby", "for"];
const NEEDED = 3;
const SCAN_LIMIT = 5000;

// data-state never counts: Zag/Ark and sites' own code write it too.
function distinctive(el: Element): boolean {
  for (const name of el.getAttributeNames()) if (name.startsWith("data-radix-")) return true;
  for (const attr of REFERENCES) if (el.getAttribute(attr)?.startsWith("radix-")) return true;
  return false;
}

// At least 3 of the first 5000 elements carry a data-radix-* attribute or a radix- reference.
export function isRadix(doc: Document): boolean {
  const nodes = doc.getElementsByTagName("*");
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    if (distinctive(nodes[i]) && ++found >= NEEDED) return true;
  }
  return false;
}
