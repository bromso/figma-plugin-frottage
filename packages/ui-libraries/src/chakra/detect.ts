import { CHAKRA_BASES } from "./classes";

const NEEDED = 3;
const SCAN_LIMIT = 2000;

// True when at least three of the first 2000 `chakra-` classed elements carry a table base class.
export function isChakra(doc: Document): boolean {
  const nodes = doc.querySelectorAll('[class*="chakra-"]');
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    const classes = (nodes[i].getAttribute("class") ?? "").split(/\s+/);
    if (classes.some((c) => CHAKRA_BASES.has(c)) && ++found >= NEEDED) return true;
  }
  return false;
}
