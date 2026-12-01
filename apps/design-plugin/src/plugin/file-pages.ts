/**
 * The file structure an import fills: the owner's template of pages, a page per device under
 * PROTOTYPE and the design system's pages under ELEMENTS. Pages are matched by name, ignoring emoji,
 * case and extra spaces; a missing one is created in the template's order. The file's other pages
 * keep their names and places.
 */
export const TEMPLATE_PAGES: readonly string[] = [
  "PROTOTYPE",
  "↔️ Responsive",
  "📺 TV",
  "🖥️ Desktop",
  "💻 Laptop",
  "📱 Tablet Portrait",
  "📱 Tablet Landscape",
  "📱 Phone Portrait",
  "📱 Phone Landscape",
  "⌚️ Watch",
  "---",
  "ELEMENTS",
  "🧩 Components",
  "🎨 Palette",
  "🔠 Typography",
  "⚛️ Icons",
  "📏 Spacing",
  "⬜ Border radius",
  "📐 Device",
];

const PROTOTYPE = "PROTOTYPE";
/** The pages PROTOTYPE labels: from the Responsive page to the Watch page. */
const UNDER_PROTOTYPE = new Set(TEMPLATE_PAGES.slice(1, TEMPLATE_PAGES.indexOf("---")));
/** The pages `---` and ELEMENTS set apart: from the Components page on. */
const UNDER_ELEMENTS = new Set(TEMPLATE_PAGES.slice(TEMPLATE_PAGES.indexOf("ELEMENTS") + 1));

/** A page's name to match by: letters, digits and single spaces, lower case. `---` stays as it is. */
export function pageKey(name: string): string {
  const trimmed = name.trim();
  if (/^-+$/.test(trimmed)) return trimmed;
  return trimmed
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const templateIndex = new Map(TEMPLATE_PAGES.map((name, i) => [pageKey(name), i]));

/** The template page a frame's label (a device's name, or `Responsive`) goes on; null for none. */
export function templateFor(label: string): string | null {
  const at = templateIndex.get(pageKey(label));
  if (at === undefined) return null;
  const name = TEMPLATE_PAGES[at] as string;
  return UNDER_PROTOTYPE.has(name) ? name : null;
}

/** The first page in the file whose name matches `name`'s. */
export function findPage(api: PluginAPI, name: string): PageNode | null {
  const key = pageKey(name);
  return api.root.children.find((p) => pageKey(p.name) === key) ?? null;
}

/**
 * The page named `name`, made if the file has none: right after the nearest page before it in the
 * template, or after the file's last page. A page under PROTOTYPE makes PROTOTYPE first. Each page
 * made goes in `created`, so an import that stops can take it back.
 */
export async function ensurePage(
  api: PluginAPI,
  name: string,
  created: PageNode[]
): Promise<PageNode> {
  const found = findPage(api, name);
  if (found) return found;
  if (UNDER_PROTOTYPE.has(name)) await ensurePage(api, PROTOTYPE, created);
  if (UNDER_ELEMENTS.has(name)) {
    await ensurePage(api, "---", created);
    await ensurePage(api, "ELEMENTS", created);
  }
  const own = templateIndex.get(pageKey(name)) ?? TEMPLATE_PAGES.length;
  const pages = api.root.children;
  let after = -1;
  let nearest = -1;
  for (const [at, page] of pages.entries()) {
    const index = templateIndex.get(pageKey(page.name));
    if (index !== undefined && index < own && index > nearest) {
      nearest = index;
      after = at;
    }
  }
  const made = api.createPage();
  try {
    made.name = name;
    // Under `dynamic-page` a page is used only once it is loaded.
    await made.loadAsync();
    api.root.insertChild(after >= 0 ? after + 1 : api.root.children.length - 1, made);
  } catch (e) {
    try {
      made.remove();
    } catch {
      // It stays, empty.
    }
    throw e;
  }
  created.push(made);
  return made;
}

/**
 * Whether `label` (PROTOTYPE, `---` or ELEMENTS) still sets apart a page the file has, which keeps
 * it though it is empty. Any other page is never a label.
 */
export function labelsSomething(api: PluginAPI, label: string): boolean {
  const key = pageKey(label);
  const under =
    key === pageKey(PROTOTYPE)
      ? UNDER_PROTOTYPE
      : key === "---" || key === "elements"
        ? UNDER_ELEMENTS
        : null;
  return under !== null && [...under].some((name) => findPage(api, name) !== null);
}

/** Whether `name` is one of the element pages under ELEMENTS, exactly as the template names it. */
export function isElementPage(name: string): boolean {
  return UNDER_ELEMENTS.has(name);
}
