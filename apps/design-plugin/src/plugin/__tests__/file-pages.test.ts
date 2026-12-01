import { describe, expect, test } from "bun:test";
import { ensurePage, findPage, pageKey, templateFor } from "../file-pages";
import { fakeFigma } from "./fake-figma";

/** A fake file whose pages are `names`, the first the one open. */
async function file(names: string[]) {
  const f = fakeFigma();
  const api = f.figma as unknown as PluginAPI;
  const [first, ...rest] = names;
  (api.currentPage as { name: string }).name = first as string;
  for (const name of rest) {
    const p = api.createPage();
    p.name = name;
    await p.loadAsync();
  }
  const names_ = () => api.root.children.map((p) => p.name);
  return { f, api, names: names_ };
}

describe("file pages", () => {
  test("a page's key drops emoji, case and extra spaces", () => {
    expect(pageKey("💻 Laptop")).toBe("laptop");
    expect(pageKey("  📱 Tablet   Landscape ")).toBe("tablet landscape");
    expect(pageKey("---")).toBe("---");
  });

  test("a device's label names its template page", () => {
    expect(templateFor("Tablet portrait")).toBe("📱 Tablet Portrait");
    expect(templateFor("Responsive")).toBe("↔️ Responsive");
    expect(templateFor("Laptop")).toBe("💻 Laptop");
    expect(templateFor("Kiosk")).toBeNull();
  });

  test("missing pages go after the user's own, in template order, with PROTOTYPE", async () => {
    const { api, names } = await file(["Page 1", "Notes"]);
    const created: PageNode[] = [];
    await ensurePage(api, "💻 Laptop", created);
    await ensurePage(api, "📱 Phone Portrait", created);
    expect(names()).toEqual(["Page 1", "Notes", "PROTOTYPE", "💻 Laptop", "📱 Phone Portrait"]);
    expect(created.map((p) => p.name)).toEqual(["PROTOTYPE", "💻 Laptop", "📱 Phone Portrait"]);
  });

  test("a missing page goes right after the nearest template page before it", async () => {
    const { api, names } = await file(["PROTOTYPE", "💻 Laptop", "---", "Mine"]);
    const created: PageNode[] = [];
    await ensurePage(api, "📺 TV", created);
    expect(names()).toEqual(["PROTOTYPE", "📺 TV", "💻 Laptop", "---", "Mine"]);
    expect(created).toHaveLength(1);
  });

  test("the first page that matches wins, and an existing page is never made again", async () => {
    const { api, names } = await file(["Laptop", "💻 Laptop"]);
    expect(findPage(api, "💻 Laptop")?.name).toBe("Laptop");
    const created: PageNode[] = [];
    const got = await ensurePage(api, "💻 Laptop", created);
    expect(got.name).toBe("Laptop");
    expect(created).toHaveLength(0);
    expect(names()).toEqual(["Laptop", "💻 Laptop"]);
  });

  test("an element page comes after its divider and label", async () => {
    const { api, names } = await file(["Page 1"]);
    const created: PageNode[] = [];
    await ensurePage(api, "🧩 Components", created);
    await ensurePage(api, "⚛️ Icons", created);
    expect(names()).toEqual(["Page 1", "---", "ELEMENTS", "🧩 Components", "⚛️ Icons"]);
  });
});
