import { describe, expect, test } from "bun:test";
import type { PlanOp } from "../plan";
import { type ModePage, modesLabel, unifyPages } from "../responsive";
import { layerJoiner } from "../variants";

type FrameOp = Extract<PlanOp, { op: "frame" }>;
const ALL = ["base", "md", "lg"];
const column = {
  mode: "VERTICAL",
  wrap: false,
  itemSpacing: 0,
  counterSpacing: null,
  padding: [0, 0, 0, 0],
  primaryAlign: "MIN",
  counterAlign: "MIN",
  sizingH: "FIXED",
  sizingV: "HUG",
} as FrameOp["layout"];
const fills = { positioning: "AUTO", sizingH: "FILL", sizingV: "HUG" } as const;
const fixed = { positioning: "AUTO", sizingH: "FIXED", sizingV: "FIXED" } as const;

const frame = (id: string, parent: string | null, over: Partial<FrameOp> = {}): PlanOp =>
  ({
    op: "frame",
    id,
    parent,
    name: id,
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
    layout: column,
    childCount: 0,
    nodeKey: id,
    ...(parent === null ? {} : { childLayout: fills }),
    ...over,
  }) as PlanOp;
const text = (id: string, parent: string, words = id): PlanOp =>
  ({
    op: "text",
    id,
    parent,
    name: id,
    x: 0,
    y: 0,
    w: 40,
    h: 16,
    text: words,
    runs: [],
    align: "LEFT",
    wrap: false,
    lineCount: 1,
    nodeKey: id,
    childLayout: { positioning: "AUTO", sizingH: "HUG", sizingV: "HUG" },
  }) as PlanOp;

const page = (mode: string, width: number, ops: PlanOp[]): ModePage => ({
  mode,
  width,
  ops: [frame("root", null, { w: width, childCount: 1 }), ...ops],
});
const same = layerJoiner(() => false);
const unify = (...pages: ModePage[]) => {
  const made = unifyPages(pages, same, ALL);
  if (!made) throw new Error("no frame");
  return made;
};
const named = (ops: PlanOp[]) => ops.map((o) => o.name);
const shown = (ops: PlanOp[], name: string) => ops.find((o) => o.name === name)?.visibleKey;

describe("unifyPages", () => {
  test("the same page in two modes is one tree, with nothing to show or hide", () => {
    const body = () => [frame("main", "root"), text("title", "main")];
    const made = unify(page("lg", 1200, body()), page("base", 390, body()));
    expect(named(made.ops)).toEqual(["root", "main", "title"]);
    expect(made.ops.some((o) => o.visibleKey)).toBe(false);
    expect(made.shows.size).toBe(0);
    expect(made.shared).toBe(3);
    expect(made.kept).toEqual([]);
    expect(made.ops.every((o) => o.buildMode === "lg")).toBe(true);
    expect(made.ops.some((o) => o.nodeKey !== undefined)).toBe(false);
    expect(made.ops[0]?.sizeKeys).toEqual({ w: "breakpoint:breakpoint/width" });
    expect(made.ops.map((o) => o.id)).toEqual(["r0/root", "r0/main", "r0/title"]);
    expect(made.ops[1]?.parent).toBe("r0/root");
  });

  test("a layer one mode hides is one layer, shown in its modes, in the page's order", () => {
    const made = unify(
      page("lg", 1200, [frame("logo", "root"), frame("nav", "root"), frame("cta", "root")]),
      page("base", 390, [frame("logo", "root"), frame("menu", "root"), frame("cta", "root")])
    );
    expect(named(made.ops)).toEqual(["root", "logo", "nav", "menu", "cta"]);
    expect(shown(made.ops, "nav")).toBe("breakpoint:show/lg");
    expect(shown(made.ops, "menu")).toBe("breakpoint:show/base");
    expect(shown(made.ops, "logo")).toBeUndefined();
    expect(made.shows).toEqual(
      new Map([
        ["breakpoint:show/lg", ["lg"]],
        ["breakpoint:show/base", ["base"]],
      ])
    );
    const menu = made.ops.find((o) => o.name === "menu");
    // Built where it shows, so it is laid out as on the page at that width.
    expect(menu?.buildMode).toBe("base");
    expect(menu?.id).toBe("r1/menu");
    expect((made.ops[0] as FrameOp).childCount).toBe(4);
    expect(made.kept).toEqual([]);
  });

  test("a layer that looks different in one mode is kept twice, its parent and siblings once", () => {
    const made = unify(
      page("lg", 1200, [
        frame("hero", "root"),
        frame("card", "hero", { childLayout: fixed, w: 300 }),
      ]),
      page("md", 800, [
        frame("hero", "root"),
        frame("card", "hero", { childLayout: fixed, w: 300 }),
      ]),
      page("base", 390, [
        frame("hero", "root"),
        // Clipping is no variable's to hold.
        frame("card", "hero", { childLayout: fixed, w: 300, clips: true }),
      ])
    );
    expect(named(made.ops)).toEqual(["root", "hero", "card · md–lg", "card · base"]);
    expect(shown(made.ops, "card · md–lg")).toBe("breakpoint:show/md–lg");
    expect(shown(made.ops, "card · base")).toBe("breakpoint:show/base");
    expect(shown(made.ops, "hero")).toBeUndefined();
    expect(made.kept).toEqual(["card"]);
    expect(made.shared).toBe(2);
  });

  test("inside a copy, its own modes share what they agree on", () => {
    // What differs is whether a layer clips, which no variable holds.
    const hero = (outer: boolean, inner: boolean) => [
      frame("hero", "root", { childLayout: fixed, clips: outer }),
      frame("box", "hero", { childLayout: fixed, clips: inner }),
      text("label", "box"),
    ];
    const made = unify(
      page("lg", 1200, hero(false, false)),
      page("md", 800, hero(false, true)),
      page("base", 390, hero(true, true))
    );
    expect(named(made.ops)).toEqual([
      "root",
      "hero · md–lg",
      "box · lg",
      "label",
      "box · md",
      "label",
      "hero · base",
      "box",
      "label",
    ]);
    // The md box is hidden while its copy is built on lg, so it is built on md and back.
    expect(made.ops.map((o) => o.buildMode)).toEqual([
      "lg",
      "lg",
      "lg",
      "lg",
      "md",
      "md",
      "base",
      "base",
      "base",
    ]);
  });

  test("children in another order in one mode keep their parent per layout", () => {
    const made = unify(
      page("lg", 1200, [frame("row", "root"), frame("a", "row"), frame("b", "row")]),
      page("base", 390, [frame("row", "root"), frame("b", "row"), frame("a", "row")])
    );
    expect(named(made.ops)).toEqual(["root", "row · lg", "a", "b", "row · base", "b", "a"]);
  });

  test("the root is one layer whatever, and a text's other words are counted", () => {
    const made = unify(
      {
        mode: "lg",
        width: 1200,
        ops: [frame("root", null, { w: 1200 }), text("t", "root", "Wide words")],
      },
      {
        mode: "base",
        width: 390,
        ops: [frame("root", null, { w: 390 }), text("t", "root", "Narrow")],
      }
    );
    expect(named(made.ops)).toEqual(["root", "t"]);
    expect(made.textsDiffer).toBe(1);
    expect((made.ops[1] as Extract<PlanOp, { op: "text" }>).text).toBe("Wide words");
  });

  test("an image that is another file in one mode is shared and counted", () => {
    const image = (hash: string): PlanOp =>
      ({
        op: "image",
        id: "pic",
        parent: "root",
        name: "pic",
        x: 0,
        y: 0,
        w: 100,
        h: 60,
        hash,
        fit: "FILL",
        radius: [0, 0, 0, 0],
        strokes: null,
        opacity: 1,
        nodeKey: "pic",
        childLayout: { positioning: "AUTO", sizingH: "FILL", sizingV: "FILL" },
      }) as PlanOp;
    const made = unify(page("lg", 1200, [image("wide")]), page("base", 390, [image("narrow")]));
    expect(named(made.ops)).toEqual(["root", "pic"]);
    expect(made.imagesDiffer).toBe(1);
  });

  test("the checks hold each mode's own boxes for the page's top layers", () => {
    const body = (h: number) => [
      frame("main", "root", { y: 10, h }),
      frame("hero", "main", { y: 5 }),
    ];
    const made = unify(page("lg", 1200, body(400)), page("base", 390, body(700)));
    expect(made.checks).toEqual([
      {
        mode: "lg",
        sections: [
          { id: "r0/main", name: "main", x: 0, y: 10, w: 100, h: 400 },
          { id: "r0/hero", name: "hero", x: 0, y: 15, w: 100, h: 40 },
        ],
      },
      {
        mode: "base",
        sections: [
          { id: "r0/main", name: "main", x: 0, y: 10, w: 100, h: 700 },
          { id: "r0/hero", name: "hero", x: 0, y: 15, w: 100, h: 40 },
        ],
      },
    ]);
  });

  describe("sharing what a variable can hold", () => {
    const row = { ...column, mode: "HORIZONTAL" } as FrameOp["layout"];
    /** A frame of its own fixed size, not its content's. */
    const box = { ...column, sizingH: "FIXED", sizingV: "FIXED" } as FrameOp["layout"];
    const flowOf = (op: PlanOp | undefined) =>
      (op as FrameOp).layout as Extract<FrameOp["layout"], { mode: "HORIZONTAL" | "VERTICAL" }>;
    const find = (ops: PlanOp[], name: string) => ops.find((o) => o.name === name);

    test("a child whose fixed height differs is one layer with its height bound", () => {
      const body = (h: number) => [
        frame("section", "root"),
        frame("art", "section", { childLayout: fixed, h, layout: box }),
      ];
      const made = unify(page("lg", 1200, body(300)), page("base", 390, body(180)));
      expect(named(made.ops)).toEqual(["root", "section", "art"]);
      expect(find(made.ops, "art")?.sizeKeys).toEqual({
        h: "breakpoint:layout/art/height",
      });
      expect(made.layout).toEqual([
        {
          key: "breakpoint:layout/art/height",
          name: "layout/art/height",
          field: "h",
          values: [300, 180],
        },
      ]);
      expect(made.shared).toBe(3);
    });

    test("a child that fills on wide and is fixed on narrow is fixed, its width bound", () => {
      const made = unify(
        page("lg", 1200, [frame("card", "root", { w: 1200 })]),
        page("base", 390, [frame("card", "root", { w: 320, childLayout: fixed })])
      );
      const card = find(made.ops, "card");
      expect(card?.childLayout?.sizingH).toBe("FIXED");
      expect(card?.sizeKeys?.w).toBe("breakpoint:layout/card/width");
      expect(made.layout.find((v) => v.field === "w")?.values).toEqual([1200, 320]);
    });

    test("a layer that hugs or fills in every mode binds nothing, whatever it measures", () => {
      const made = unify(
        page("lg", 1200, [frame("card", "root", { w: 1200, h: 80 })]),
        page("base", 390, [frame("card", "root", { w: 390, h: 140 })])
      );
      expect(find(made.ops, "card")?.sizeKeys).toBeUndefined();
      expect(made.layout).toEqual([]);
    });

    test("centred on wide and left-aligned on narrow is one layer where the child fills", () => {
      const holder = (counterAlign: string, childW: number) => [
        frame("holder", "root", {
          w: 400,
          layout: { ...column, counterAlign } as FrameOp["layout"],
        }),
        frame("child", "holder", { childLayout: fixed, w: childW }),
      ];
      const made = unify(
        page("lg", 1200, holder("CENTER", 200)),
        page("base", 390, holder("MIN", 400))
      );
      expect(named(made.ops)).toEqual(["root", "holder", "child"]);
      expect(flowOf(find(made.ops, "holder")).counterAlign).toBe("CENTER");
    });

    test("the same where the child does not fill on narrow is kept per layout", () => {
      const holder = (counterAlign: string, childW: number) => [
        frame("holder", "root", {
          w: 400,
          layout: { ...column, counterAlign } as FrameOp["layout"],
        }),
        frame("child", "holder", { childLayout: fixed, w: childW }),
      ];
      const made = unify(
        page("lg", 1200, holder("CENTER", 200)),
        page("base", 390, holder("MIN", 200))
      );
      expect(named(made.ops)).toEqual(["root", "holder · lg", "child", "holder · base", "child"]);
    });

    test("a gap that differs binds, and one a switching token holds does not", () => {
      const stack = (gap: number, key?: string) => [
        frame("stack", "root", {
          layout: {
            ...column,
            itemSpacing: gap,
            ...(key ? { spacingKeys: { itemSpacing: key } } : {}),
          } as FrameOp["layout"],
        }),
        frame("a", "stack"),
        frame("b", "stack"),
      ];
      const made = unify(page("lg", 1200, stack(32)), page("base", 390, stack(16)));
      expect(flowOf(find(made.ops, "stack")).spacingKeys?.itemSpacing).toBe(
        "breakpoint:layout/stack/gap"
      );
      expect(made.layout.map((v) => v.values)).toEqual([[32, 16]]);
      const switching = layerJoiner((key) => key === "theme:spacing/gap");
      const held = unifyPages(
        [
          page("lg", 1200, stack(32, "theme:spacing/gap")),
          page("base", 390, stack(16, "theme:spacing/gap")),
        ],
        switching,
        ALL
      );
      expect(held?.layout).toEqual([]);
      expect(flowOf(find(held?.ops ?? [], "stack")).spacingKeys?.itemSpacing).toBe(
        "theme:spacing/gap"
      );
    });

    test("a row on wide that is a column on narrow is one wrapping row, its children's widths bound", () => {
      const made = unify(
        page("lg", 1200, [
          frame("cards", "root", {
            w: 1200,
            layout: { ...row, itemSpacing: 24 } as FrameOp["layout"],
          }),
          frame("a", "cards", { childLayout: fixed, w: 588 }),
          frame("b", "cards", { childLayout: fixed, w: 588 }),
        ]),
        page("base", 390, [
          frame("cards", "root", {
            w: 390,
            layout: { ...column, itemSpacing: 16 } as FrameOp["layout"],
          }),
          frame("a", "cards", { w: 390 }),
          frame("b", "cards", { w: 390 }),
        ])
      );
      expect(named(made.ops)).toEqual(["root", "cards", "a", "b"]);
      const cards = flowOf(find(made.ops, "cards"));
      expect([cards.mode, cards.wrap, cards.itemSpacing, cards.counterSpacing]).toEqual([
        "HORIZONTAL",
        true,
        24,
        16,
      ]);
      // Each child is fixed at what it measures in each mode, which is what wraps the row.
      expect(find(made.ops, "a")?.childLayout?.sizingH).toBe("FIXED");
      expect(made.layout.find((v) => v.name === "layout/a/width")?.values).toEqual([588, 390]);
      // Both children hold the same widths, so they share the variable.
      expect(find(made.ops, "b")?.sizeKeys?.w).toBe(find(made.ops, "a")?.sizeKeys?.w);
    });

    test("a row whose children would fit side by side on narrow is not a wrapping row", () => {
      const cards = (layout: FrameOp["layout"], w: number, child: number) => [
        frame("cards", "root", { w, layout }),
        frame("a", "cards", { childLayout: fixed, w: child }),
        frame("b", "cards", { childLayout: fixed, w: child }),
      ];
      const made = unify(
        page("lg", 1200, cards(row, 1200, 500)),
        page("base", 390, cards(column, 390, 100))
      );
      expect(named(made.ops).filter((n) => n.startsWith("cards"))).toEqual([
        "cards · lg",
        "cards · base",
      ]);
    });

    test("a direction that differs with one child is one layer", () => {
      const made = unify(
        page("lg", 1200, [frame("wrap", "root", { layout: row }), frame("only", "wrap")]),
        page("base", 390, [frame("wrap", "root"), frame("only", "wrap")])
      );
      expect(named(made.ops)).toEqual(["root", "wrap", "only"]);
    });

    test("a layer placed by its own x and y that moves gets a frame whose padding places it", () => {
      const free = { mode: "NONE" } as FrameOp["layout"];
      const made = unify(
        page("lg", 1200, [
          frame("stage", "root", { layout: free }),
          frame("badge", "stage", { x: 300, y: 40, childLayout: undefined }),
        ]),
        page("base", 390, [
          frame("stage", "root", { layout: free }),
          frame("badge", "stage", { x: 20, y: 90, childLayout: undefined }),
        ])
      );
      expect(named(made.ops)).toEqual(["root", "stage", "badge · position", "badge"]);
      const holder = find(made.ops, "badge · position") as FrameOp;
      expect([holder.x, holder.y]).toEqual([0, 0]);
      expect(flowOf(holder).padding).toEqual([40, 0, 0, 300]);
      expect(flowOf(holder).spacingKeys?.padding).toEqual([
        "breakpoint:layout/badge/top",
        undefined,
        undefined,
        "breakpoint:layout/badge/left",
      ]);
      expect(find(made.ops, "badge")?.parent).toBe(holder.id);
      expect((find(made.ops, "stage") as FrameOp).childCount).toBe(1);
      expect(made.layout.map((v) => v.values)).toEqual([
        [300, 20],
        [40, 90],
      ]);
    });

    test("a layer that moves to a negative place is kept per layout: padding cannot be negative", () => {
      const free = { mode: "NONE" } as FrameOp["layout"];
      const made = unify(
        page("lg", 1200, [
          frame("stage", "root", { layout: free }),
          frame("badge", "stage", { x: 300, childLayout: undefined }),
        ]),
        page("base", 390, [
          frame("stage", "root", { layout: free }),
          frame("badge", "stage", { x: -20, childLayout: undefined }),
        ])
      );
      expect(named(made.ops)).toEqual(["root", "stage", "badge · lg", "badge · base"]);
    });

    test("a text whose look differs is two texts under one shared parent", () => {
      const body = (wrap: boolean) => [
        frame("section", "root"),
        {
          ...text("title", "section"),
          wrap,
          lineCount: wrap ? 2 : 1,
          childLayout: fixed,
        } as PlanOp,
      ];
      const made = unify(page("lg", 1200, body(false)), page("base", 390, body(true)));
      expect(named(made.ops)).toEqual(["root", "section", "title · lg", "title · base"]);
    });

    test("without room for variables the layer is not bound, and that is counted", () => {
      const body = (h: number) => [frame("art", "root", { childLayout: fixed, h, layout: box })];
      const made = unifyPages(
        [page("lg", 1200, body(300)), page("base", 390, body(180))],
        same,
        ALL,
        0
      );
      expect(made?.layout).toEqual([]);
      expect(made?.unbound).toBe(1);
      expect(made?.ops.find((o) => o.name === "art")?.sizeKeys).toBeUndefined();
    });
  });

  test("one mode alone makes no frame", () => {
    expect(unifyPages([page("lg", 1200, [])], same, ALL)).toBeNull();
  });
});

describe("modesLabel", () => {
  test("neighbours read as a range, others apart, in the collection's order", () => {
    expect(modesLabel(["lg", "base"], ALL)).toBe("base+lg");
    expect(modesLabel(["lg", "md", "base"], ALL)).toBe("base–lg");
    expect(modesLabel(["md", "lg"], ALL, ", ")).toBe("md–lg");
  });
});
