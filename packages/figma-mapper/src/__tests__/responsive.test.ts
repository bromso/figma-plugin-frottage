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

    test("without room for variables the layer is kept per layout, each at its own size", () => {
      const body = (h: number) => [frame("art", "root", { childLayout: fixed, h, layout: box })];
      const made = unifyPages(
        [page("lg", 1200, body(300)), page("base", 390, body(180))],
        same,
        ALL,
        0
      );
      expect(made?.layout).toEqual([]);
      expect(named(made?.ops ?? [])).toEqual(["root", "art · lg", "art · base"]);
      expect(made?.ops.map((o) => o.h)).toEqual([40, 300, 180]);
    });

    const holder = (
      id: string,
      layout: FrameOp["layout"],
      w: number,
      over: Partial<FrameOp> = {}
    ) => frame(id, "root", { w, layout, ...over });
    const kid = (id: string, parent: string, w: number, over: Partial<FrameOp> = {}) =>
      frame(id, parent, { childLayout: fixed, w, layout: box, ...over });
    const kept = (ops: PlanOp[], name: string) =>
      named(ops).filter((n) => n.startsWith(`${name} ·`)).length;

    test("content that overflows its frame does not make the alignment free", () => {
      // A strip centred where it fits, and scrolling from the left where it is wider than its frame.
      const strip = (primaryAlign: string, w: number) => [
        holder("strip", { ...row, primaryAlign, sizingH: "FIXED" } as FrameOp["layout"], w),
        kid("a", "strip", 200),
        kid("b", "strip", 200),
        kid("c", "strip", 200),
      ];
      const made = unify(
        page("lg", 1200, strip("CENTER", 1200)),
        page("base", 390, strip("MIN", 390))
      );
      expect(kept(made.ops, "strip")).toBe(2);
    });

    test("a wrapping frame's lines do not make its alignment free", () => {
      const chips = (primaryAlign: string, w: number) => [
        holder(
          "chips",
          { ...row, wrap: true, primaryAlign, sizingH: "FIXED" } as FrameOp["layout"],
          w
        ),
        kid("a", "chips", 200),
        kid("b", "chips", 200),
      ];
      const made = unify(
        page("lg", 1200, chips("MIN", 1200)),
        page("base", 390, chips("CENTER", 390))
      );
      expect(kept(made.ops, "chips")).toBe(2);
    });

    test("a layer at a negative place that moves along the other axis is kept per layout", () => {
      const free = { mode: "NONE" } as FrameOp["layout"];
      const badge = (x: number) => [
        frame("stage", "root", { layout: free }),
        frame("badge", "stage", { x, y: -8, childLayout: undefined }),
      ];
      const made = unify(page("lg", 1200, badge(300)), page("base", 390, badge(20)));
      expect(kept(made.ops, "badge")).toBe(2);
      expect(named(made.ops).some((n) => n.includes("position"))).toBe(false);
    });

    test("a row with a text that fills is not made a wrapping row: nothing would wrap it", () => {
      const fill = { positioning: "AUTO", sizingH: "FILL", sizingV: "HUG" } as const;
      const body = (layout: FrameOp["layout"], w: number, pic: number) => [
        holder("media", layout, w),
        kid("pic", "media", pic),
        { ...text("copy", "media"), w: w - pic, childLayout: fill } as PlanOp,
      ];
      const made = unify(
        page("lg", 1200, body({ ...row, sizingH: "FIXED" } as FrameOp["layout"], 1200, 400)),
        page("base", 390, [
          holder("media", { ...column, sizingH: "FIXED" } as FrameOp["layout"], 390),
          kid("pic", "media", 120),
          { ...text("copy", "media"), w: 390, childLayout: fill } as PlanOp,
        ])
      );
      expect(kept(made.ops, "media")).toBe(2);
    });

    test("a column that does not fill its height is not a wrapping row with centred lines", () => {
      const made = unify(
        page("lg", 1200, [
          holder(
            "cards",
            {
              ...row,
              counterAlign: "CENTER",
              sizingH: "FIXED",
              sizingV: "FIXED",
            } as FrameOp["layout"],
            1200,
            { h: 200 }
          ),
          kid("a", "cards", 500, { h: 100 }),
          kid("b", "cards", 500, { h: 200 }),
        ]),
        page("base", 390, [
          holder(
            "cards",
            { ...column, sizingH: "FIXED", sizingV: "FIXED" } as FrameOp["layout"],
            390,
            { h: 600 }
          ),
          kid("a", "cards", 390, { h: 100 }),
          kid("b", "cards", 390, { h: 200 }),
        ])
      );
      expect(kept(made.ops, "cards")).toBe(2);
    });

    test("a vector resized out of proportion is kept per layout: bound, it would stretch", () => {
      const art = (w: number): PlanOp =>
        ({
          op: "svg",
          id: "art",
          parent: "root",
          name: "art",
          x: 0,
          y: 0,
          w,
          h: 100,
          markup: `<svg width="${w}" height="100" viewBox="0 0 10 10"><path d="M0 0"/></svg>`,
          opacity: 1,
          nodeKey: "art",
          childLayout: fixed,
        }) as PlanOp;
      const made = unify(page("lg", 1200, [art(1200)]), page("base", 390, [art(390)]));
      expect(kept(made.ops, "art")).toBe(2);
      const scaled = unify(
        page("lg", 1200, [art(100)]),
        page("base", 390, [{ ...art(50), h: 50 } as PlanOp])
      );
      expect(named(scaled.ops)).toEqual(["root", "art"]);
    });

    test("padding that differs on a frame that counts its stroke is kept per layout", () => {
      const boxed = (pad: number) => [
        holder(
          "card",
          { ...column, padding: [pad, pad, pad, pad], strokesIncluded: true } as FrameOp["layout"],
          300
        ),
      ];
      const made = unify(page("lg", 1200, boxed(25)), page("base", 390, boxed(17)));
      expect(kept(made.ops, "card")).toBe(2);
    });

    test("two vectors of other colours are not one, whatever their hex digits read as", () => {
      const art = (fill: string): PlanOp =>
        ({
          op: "svg",
          id: "art",
          parent: "root",
          name: "art",
          x: 0,
          y: 0,
          w: 24,
          h: 24,
          markup: `<svg viewBox="0 0 10 10"><path fill="#${fill}" d="M0 0"/></svg>`,
          opacity: 1,
          nodeKey: "art",
          childLayout: fixed,
        }) as PlanOp;
      const made = unify(page("lg", 1200, [art("5e9999")]), page("base", 390, [art("6e9999")]));
      expect(kept(made.ops, "art")).toBe(2);
    });

    describe("a grid of one row", () => {
      const grid = {
        mode: "GRID",
        rows: [{ type: "FIXED", value: 40 }],
        columns: [
          { type: "FLEX", value: 1 },
          { type: "FLEX", value: 1 },
          { type: "FLEX", value: 1 },
        ],
        rowGap: 0,
        columnGap: 20,
        padding: [0, 0, 0, 0],
      } as FrameOp["layout"];
      const cell = (column: number) => ({
        positioning: "AUTO" as const,
        sizingH: "FILL" as const,
        sizingV: "FILL" as const,
        cell: { row: 0, column },
      });
      const layoutOf = (ops: PlanOp[]) =>
        (ops.find((o) => o.name === "bar") as FrameOp).layout.mode;

      test("lays out as a row where every cell is taken and filled", () => {
        const bar = [
          frame("bar", "root", { w: 1200, layout: grid }),
          frame("a", "bar", { x: 0, w: 386.67, childLayout: cell(0) }),
          frame("b", "bar", { x: 406.67, w: 386.67, childLayout: cell(1) }),
          frame("c", "bar", { x: 813.33, w: 386.67, childLayout: cell(2) }),
        ];
        const made = unify(page("lg", 1200, bar), page("md", 800, bar));
        expect(layoutOf(made.ops)).toBe("HORIZONTAL");
      });

      test("stays a grid where a cell is empty or a child does not fill its cell", () => {
        const bar = [
          frame("bar", "root", { w: 1200, layout: grid }),
          frame("logo", "bar", { x: 0, w: 100, childLayout: cell(0) }),
          frame("cta", "bar", { x: 813.33, w: 386.67, childLayout: cell(2) }),
        ];
        const made = unify(page("lg", 1200, bar), page("md", 800, bar));
        expect(layoutOf(made.ops)).toBe("GRID");
        expect(made.ops.find((o) => o.name === "cta")?.childLayout?.cell).toEqual({
          row: 0,
          column: 2,
        });
      });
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
