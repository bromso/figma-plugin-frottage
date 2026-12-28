import { describe, expect, test } from "bun:test";
import type { CaptureComponent } from "@repo/capture-schema";
import type { PlanOp } from "../plan";
import { findSiteParts, type SiteEntry } from "../site";

const frame = (id: string, parent: string | null, name: string, extra: object = {}): PlanOp =>
  ({
    op: "frame",
    id,
    parent,
    name,
    x: 0,
    y: 0,
    w: 100,
    h: 40,
    fills: [],
    strokes: null,
    radius: [0, 0, 0, 0],
    opacity: 1,
    effects: [],
    clips: false,
    layout: { mode: "NONE" },
    childCount: 0,
    ...extra,
  }) as unknown as PlanOp;

/** A header of `n` boxes (n + 1 layers), its ops keyed by `key`. */
function header(page: string, key = "hd", n = 5, extraChild = false): PlanOp[] {
  const root = frame(`${page}-${key}`, `${page}-root`, "Header", { nodeKey: key });
  const kids = Array.from({ length: n }, (_, i) =>
    frame(`${page}-${key}-${i}`, root.id, `Box ${i}`, { nodeKey: `${key}-${i}`, w: 10 + i })
  );
  const extra = extraChild
    ? [frame(`${page}-${key}-x`, root.id, "Extra", { nodeKey: `${key}-x` })]
    : [];
  return [root, ...kids, ...extra];
}

/** A page: its root, a header, and a body that differs per page. */
function entry(
  page: number,
  device: string,
  parts: PlanOp[][] = [],
  named = new Map<string, CaptureComponent>()
): SiteEntry {
  const p = `p${page}${device}`;
  const ops = [
    frame(`${p}-root`, null, "Page"),
    ...parts.flatMap((build) =>
      build.map((op) => ({
        ...op,
        id: op.id.replace(/^P/, p),
        parent: op.parent?.replace(/^P/, p) ?? null,
      }))
    ),
    frame(`${p}-body`, `${p}-root`, "Body", { w: 500 + page }),
  ] as PlanOp[];
  const tags = new Map<string, string>([[`${p}-hd`, "header"]]);
  return { ops, named, tags, page, device };
}

const H = (key = "hd", n = 5, extra = false) => header("P", key, n, extra);

describe("findSiteParts", () => {
  test("a header alike on two pages and two devices is one part, named by its landmark", () => {
    const entries = [
      entry(0, "Laptop", [H()]),
      entry(1, "Laptop", [H()]),
      entry(0, "Phone", [H()]),
      entry(1, "Phone", [H()]),
    ];
    const { parts, named } = findSiteParts(entries);
    expect(parts).toEqual([{ name: "Header", pages: 2, byDevice: false }]);
    for (const [i, e] of entries.entries()) {
      expect(named.get(i)?.get(`p${e.page}${e.device}-hd`)).toEqual({
        name: "Header",
        source: "marker",
        props: {},
      });
    }
  });

  test("a part whose shape differs on a device gets a variant per device", () => {
    const entries = [
      entry(0, "Laptop", [H()]),
      entry(1, "Laptop", [H()]),
      entry(0, "Phone", [H("hd", 5, true)]),
      entry(1, "Phone", [H("hd", 5, true)]),
    ];
    const { parts, named } = findSiteParts(entries);
    expect(parts[0]?.byDevice).toBe(true);
    expect(named.get(0)?.get("p0Laptop-hd")?.props).toEqual({ device: "Laptop" });
    expect(named.get(2)?.get("p0Phone-hd")?.props).toEqual({ device: "Phone" });
  });

  test("a small part, or one on a single page, isn't one", () => {
    const small = findSiteParts([
      entry(0, "Laptop", [H("hd", 3)]),
      entry(1, "Laptop", [H("hd", 3)]),
    ]);
    expect(small.parts).toEqual([]);
    const lonely = findSiteParts([entry(0, "Laptop", [H()]), entry(1, "Laptop")]);
    expect(lonely.parts).toEqual([]);
  });

  test("the largest part wins unless the inner one reaches more pages", () => {
    /** A header holding a 6-layer block keyed `bk`. */
    const withBlock = (): PlanOp[] => {
      const h = header("P", "hd", 5);
      const block = header("P", "bk", 5).map((op) =>
        op.parent === "P-root" ? { ...op, parent: "P-hd", name: "Block" } : op
      );
      return [...h.slice(0, 1), ...block, ...h.slice(1)].map((op) =>
        op.id === "P-hd" ? { ...op } : op
      ) as PlanOp[];
    };
    const both = findSiteParts([
      entry(0, "Laptop", [withBlock()]),
      entry(1, "Laptop", [withBlock()]),
    ]);
    expect(both.parts.map((p) => p.name)).toEqual(["Header"]);
    // On a third page the block sits without the header: it reaches more pages, so it stays.
    const blockOnly = header("P", "bk", 5).map((op) =>
      op.id === "P-bk" ? { ...op, name: "Block" } : op
    );
    const wider = findSiteParts([
      entry(0, "Laptop", [withBlock()]),
      entry(1, "Laptop", [withBlock()]),
      entry(2, "Laptop", [blockOnly]),
    ]);
    // The block reaches more pages than the header around it: it is the part, the header isn't.
    expect(wider.parts.map((p) => p.name)).toEqual(["Block"]);
  });

  test("a named component's root is never a part, and nothing shared gives nothing", () => {
    const named = new Map<string, CaptureComponent>();
    const named0 = new Map([
      ["p0Laptop-hd", { name: "Navbar", source: "marker", props: {} } as CaptureComponent],
    ]);
    const named1 = new Map([
      ["p1Laptop-hd", { name: "Navbar", source: "marker", props: {} } as CaptureComponent],
    ]);
    const r = findSiteParts([entry(0, "Laptop", [H()], named0), entry(1, "Laptop", [H()], named1)]);
    expect(r.parts).toEqual([]);
    expect(
      findSiteParts([entry(0, "Laptop", [], named), entry(1, "Laptop", [], named)]).parts
    ).toEqual([]);
  });

  test("a header laid out otherwise on a device, its layers the same, gets a variant per device", () => {
    const column = (): PlanOp[] =>
      H().map((op) =>
        op.id === "P-hd"
          ? ({
              ...op,
              layout: {
                mode: "VERTICAL",
                wrap: false,
                itemSpacing: 8,
                counterSpacing: null,
                padding: [0, 0, 0, 0],
                primaryAlign: "MIN",
                counterAlign: "MIN",
                sizingH: "FIXED",
                sizingV: "FIXED",
              },
            } as PlanOp)
          : op
      );
    const r = findSiteParts([
      entry(0, "Laptop", [H()]),
      entry(1, "Laptop", [H()]),
      entry(0, "Phone", [column()]),
      entry(1, "Phone", [column()]),
    ]);
    expect(r.parts[0]?.byDevice).toBe(true);
  });

  test("a part that binds a style or a token on one page only is still one part", () => {
    // Each page binds on its own: three shadows alike make a style on one page and none on another.
    const bound = (): PlanOp[] =>
      header("P").map((op, i) =>
        i === 1
          ? ({ ...op, effectStyleKey: "effect:shadow", radiusKeys: ["r", "r", "r", "r"] } as PlanOp)
          : op
      );
    const { parts } = findSiteParts([entry(0, "Laptop", [bound()]), entry(1, "Laptop", [H()])]);
    expect(parts).toEqual([{ name: "Header", pages: 2, byDevice: false }]);
  });

  /** A header holding a component named `Item` at its second box, a text of `color` inside it. */
  const withItem = (color: number, nested: boolean): PlanOp[] => {
    const ops = header("P");
    const item = ops[2] as PlanOp;
    const text = (parent: string): PlanOp =>
      ({
        op: "text",
        id: `${item.id}-t`,
        parent,
        name: "Link",
        x: 0,
        y: 0,
        w: 40,
        h: 16,
        text: "About",
        runs: [{ start: 0, end: 5, color: { r: color, g: color, b: color } }],
      }) as unknown as PlanOp;
    if (!nested) return [...ops, text(item.id)];
    return [...ops, frame(`${item.id}-f`, item.id, "Slot"), text(`${item.id}-f`)];
  };
  const itemAt = (page: number): [string, CaptureComponent][] => [
    [`p${page}Laptop-hd-1`, { name: "Item", source: "marker", props: {} }],
  ];

  test("a text in a named component that holds frames may differ in colour between pages", () => {
    // The component takes a slot there, whose content each instance holds as its own.
    const { parts } = findSiteParts([
      entry(0, "Laptop", [withItem(0, true)], new Map(itemAt(0))),
      entry(1, "Laptop", [withItem(0.5, true)], new Map(itemAt(1))),
    ]);
    expect(parts).toEqual([{ name: "Header", pages: 2, byDevice: false }]);
  });

  test("a named component's own text still compares its colour", () => {
    const { parts } = findSiteParts([
      entry(0, "Laptop", [withItem(0, false)], new Map(itemAt(0))),
      entry(1, "Laptop", [withItem(0.5, false)], new Map(itemAt(1))),
    ]);
    expect(parts).toEqual([]);
  });

  test("a bar at the page's top that holds the navigation is the header, whatever its tag", () => {
    const bar = (): PlanOp[] =>
      header("P", "top").map((op, i) =>
        i === 0 ? ({ ...op, name: "Section", w: 700 } as PlanOp) : op
      );
    const tagged = (page: number): SiteEntry => {
      const e = entry(page, "Laptop", [bar()]);
      e.tags.set(`p${page}Laptop-top`, "section");
      e.tags.set(`p${page}Laptop-top-2`, "nav");
      return e;
    };
    expect(findSiteParts([tagged(0), tagged(1)]).parts[0]?.name).toBe("Header");
    // Further down the page it is a section like any other.
    const low = (page: number): SiteEntry => {
      const e = tagged(page);
      const root = e.ops.find((op) => op.id === `p${page}Laptop-top`) as PlanOp & { y: number };
      root.y = 900;
      return e;
    };
    expect(findSiteParts([low(0), low(1)]).parts[0]?.name).not.toBe("Header");
  });

  describe("a part whose element keys differ between devices", () => {
    /** Two pages on two devices, the Phone's header keyed `phoneKey` and tagged `<header>`. */
    const drifted = (phoneKey: string, phoneParts: () => PlanOp[][] = () => [H(phoneKey)]) => {
      const entries = [
        entry(0, "Laptop", [H()]),
        entry(1, "Laptop", [H()]),
        entry(0, "Phone", phoneParts()),
        entry(1, "Phone", phoneParts()),
      ];
      for (const e of entries.slice(2)) e.tags.set(`p${e.page}Phone-${phoneKey}`, "header");
      return entries;
    };

    test("is one part when each device has one of its landmark", () => {
      const { parts, named } = findSiteParts(drifted("hx"));
      expect(parts).toEqual([{ name: "Header", pages: 2, byDevice: false }]);
      expect(named.get(2)?.get("p0Phone-hx")?.name).toBe("Header");
    });

    test("stays apart when a device has two of that landmark", () => {
      const entries = drifted("hx", () => [H("hx"), H("hy", 6)]);
      for (const e of entries.slice(2)) e.tags.set(`p${e.page}Phone-hy`, "header");
      const names = findSiteParts(entries).parts.map((p) => p.name);
      expect(names).toEqual(["Header", "Header 2", "Header 3"]);
    });

    test("stays apart without a landmark", () => {
      const entries = drifted("hx");
      for (const e of entries) e.tags.clear();
      expect(findSiteParts(entries).parts).toHaveLength(2);
    });
  });

  test("a part holding the page's main is never one", () => {
    const withMain = (): PlanOp[] => H().map((op) => op);
    const e0 = entry(0, "Laptop", [withMain()]);
    const e1 = entry(1, "Laptop", [withMain()]);
    for (const e of [e0, e1]) e.tags.set(`p${e.page}Laptop-hd-2`, "main");
    expect(findSiteParts([e0, e1]).parts).toEqual([]);
  });

  test("a wrapper that wins around a header is named by the header's landmark", () => {
    const wrapped = (): PlanOp[] => {
      const wrap = frame("P-wrap", "P-root", "Div", { nodeKey: "wrap" });
      return [wrap, ...H().map((op) => (op.id === "P-hd" ? { ...op, parent: "P-wrap" } : op))];
    };
    const r = findSiteParts([entry(0, "Laptop", [wrapped()]), entry(1, "Laptop", [wrapped()])]);
    expect(r.parts.map((p) => p.name)).toEqual(["Header"]);
  });

  test("a part named only 'Div' or 'List' takes its section's name, else its first words", () => {
    /** A generic part of 6 layers under `under`, its first box holding `words`. */
    const generic = (under: string, words: string, page: number): PlanOp[] => {
      // The holder differs between pages, so the list alone repeats.
      const holder = frame("P-hold", "P-root", under, { nodeKey: "hold", w: 900 + page });
      const part = frame("P-gen", "P-hold", "List", { nodeKey: "gen" });
      const kids = Array.from({ length: 5 }, (_, i) =>
        frame(`P-gen-${i}`, "P-gen", `Div`, { nodeKey: `gen-${i}`, w: 10 + i })
      );
      const text = {
        op: "text",
        id: "P-gen-t",
        parent: "P-gen-0",
        name: words,
        text: words,
        x: 0,
        y: 0,
        w: 50,
        h: 16,
        runs: [],
        align: "LEFT",
        wrap: false,
        lineCount: 1,
        nodeKey: "gen-t",
      } as unknown as PlanOp;
      return [holder, part, ...kids, text];
    };
    const named = findSiteParts([
      entry(0, "Laptop", [generic("Footer", "Docs", 0)]),
      entry(1, "Laptop", [generic("Footer", "Docs", 1)]),
    ]);
    expect(named.parts.map((p) => p.name)).toContain("Footer › List");
    const bare = findSiteParts([
      entry(0, "Laptop", [generic("Div", "Docs", 0)]),
      entry(1, "Laptop", [generic("Div", "Docs", 1)]),
    ]);
    expect(bare.parts.map((p) => p.name)).toContain("List · Docs");
  });
});
