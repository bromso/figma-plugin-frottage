import { describe, expect, test } from "bun:test";
import type { PlanOp } from "../plan";
import { type ModePage, modesLabel, unifyPages } from "../responsive";
import { layerSame } from "../variants";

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
const same = layerSame(() => false);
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
        frame("card", "hero", { childLayout: fixed, w: 200 }),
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
    const hero = (w: number, inner: number) => [
      frame("hero", "root", { childLayout: fixed, w }),
      frame("box", "hero", { childLayout: fixed, w: inner }),
      text("label", "box"),
    ];
    const made = unify(
      page("lg", 1200, hero(900, 50)),
      page("md", 800, hero(900, 60)),
      page("base", 390, hero(300, 60))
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
