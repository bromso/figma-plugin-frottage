const NEEDED = 3;
const SCAN_LIMIT = 5000;

// True when the page has a `.radix-themes` element and at least three of the first 5000
// elements with `rt-` in their class carry a class starting `rt-`.
export function isRadixThemes(doc: Document): boolean {
  if (!doc.querySelector(".radix-themes")) return false;
  const nodes = doc.querySelectorAll('[class*="rt-"]');
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    const classes = (nodes[i].getAttribute("class") ?? "").split(/\s+/);
    if (classes.some((c) => c.startsWith("rt-")) && ++found >= NEEDED) return true;
  }
  return false;
}
