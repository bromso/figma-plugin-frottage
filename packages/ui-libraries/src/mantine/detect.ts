const NEEDED = 3;
const SCAN_LIMIT = 5000;
const ROOT = /^mantine-[A-Z][A-Za-z]*-root$/;

// True when <html> carries `data-mantine-color-scheme` (written by MantineProvider from v7) and at
// least three of the first 5000 elements with `mantine-` in their class carry a component root
// class. Mantine 6 writes the same classes but not the attribute, so it is not detected.
export function isMantine(doc: Document): boolean {
  if (!doc.documentElement?.hasAttribute("data-mantine-color-scheme")) return false;
  const nodes = doc.querySelectorAll('[class*="mantine-"]');
  const end = Math.min(nodes.length, SCAN_LIMIT);
  let found = 0;
  for (let i = 0; i < end; i++) {
    const classes = (nodes[i].getAttribute("class") ?? "").split(/\s+/);
    if (classes.some((c) => ROOT.test(c)) && ++found >= NEEDED) return true;
  }
  return false;
}
