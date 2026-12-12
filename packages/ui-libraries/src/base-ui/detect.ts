// Attributes only Base UI writes. data-checked is not one: Chakra v2 writes it too.
const DISTINCTIVE = [
  "data-unchecked",
  "data-activation-direction",
  "data-panel-open",
  "data-popup-open",
  "data-progressing",
];
const NEEDED = 3;
const SCAN_LIMIT = 5000;

function distinctive(el: Element): boolean {
  for (const attr of DISTINCTIVE) if (el.hasAttribute(attr)) return true;
  for (const name of el.getAttributeNames()) if (name.startsWith("data-base-ui-")) return true;
  return false;
}

// At least 3 of the first 5000 elements carry one of Base UI's distinctive attributes.
export function isBaseUi(doc: Document): boolean {
  const nodes = doc.getElementsByTagName("*");
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    if (distinctive(nodes[i]) && ++found >= NEEDED) return true;
  }
  return false;
}
