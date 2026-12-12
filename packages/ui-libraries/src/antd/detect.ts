const ROOTS = new Set([
  "ant-btn",
  "ant-input",
  "ant-select",
  "ant-checkbox-wrapper",
  "ant-radio-wrapper",
  "ant-switch",
  "ant-tag",
  "ant-alert",
  "ant-card",
  "ant-menu-item",
  "ant-tabs-tab",
  "ant-pagination-item",
  "ant-avatar",
  "ant-badge",
  "ant-form-item",
  "ant-table",
  "ant-layout",
]);
const NEEDED = 3;
const SCAN_LIMIT = 5000;

const split = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

// Ant elements in document order, among the first 5000 matches of `[class*="ant-"]`.
export function antdElements(doc: Document): Element[] {
  const nodes = doc.querySelectorAll('[class*="ant-"]');
  const end = Math.min(nodes.length, SCAN_LIMIT);
  const found: Element[] = [];
  for (let i = 0; i < end; i++) {
    if (split(nodes[i]).some((c) => ROOTS.has(c))) found.push(nodes[i]);
  }
  return found;
}

export function isAntd(doc: Document): boolean {
  return antdElements(doc).length >= NEEDED;
}

function hashed(c: string): boolean {
  if (c.startsWith("css-dev-only-do-not-override-") || c.startsWith("css-var-")) return true;
  if (!c.startsWith("css-") || c.length === 4) return false;
  for (let i = 4; i < c.length; i++) {
    const k = c.charCodeAt(i);
    const ok = (k >= 97 && k <= 122) || (k >= 48 && k <= 57);
    if (!ok) return false;
  }
  return true;
}

// Ant 5 and later put a hashed `css-` class on every component.
export function isModernAntd(doc: Document): boolean {
  return antdElements(doc).some((el) => split(el).some(hashed));
}
