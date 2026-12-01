import { describe, expect, test } from "bun:test";
import type { A11yNote, FontRef, PlanOp } from "@repo/figma-mapper";
import { CATEGORIES, CATEGORIES_KEY } from "../annotations";
import { createApplier } from "../applier";
import { type FakeNode, fakeFigma } from "./fake-figma";

const inter: FontRef = { family: "Inter", style: "Regular" };
const meta = { name: "Import", fonts: [inter], totalOps: 4 };

const frame = (id: string, parent: string | null, extra: object = {}): PlanOp => ({
  op: "frame",
  id,
  parent,
  name: id,
  x: 0,
  y: 0,
  w: 100,
  h: 50,
  fills: [],
  strokes: null,
  radius: [0, 0, 0, 0],
  opacity: 1,
  effects: [],
  clips: false,
  layout: { mode: "NONE" },
  childCount: 0,
  ...extra,
});
const text = (id: string, parent: string, extra: object = {}): PlanOp => ({
  op: "text",
  id,
  parent,
  name: id,
  x: 0,
  y: 0,
  w: 80,
  h: 20,
  text: "Pricing",
  runs: [
    {
      start: 0,
      end: 7,
      fontName: inter,
      fontSize: 12,
      lineHeight: null,
      letterSpacing: 0,
      color: { r: 0, g: 0, b: 0 },
      opacity: 1,
      decoration: "NONE",
      textCase: "ORIGINAL",
    },
  ],
  align: "LEFT",
  wrap: false,
  lineCount: 1,
  ...extra,
});
const instance = (id: string, extra: object = {}): PlanOp => ({
  op: "instance",
  id,
  parent: "a",
  name: id,
  x: 0,
  y: 0,
  w: 100,
  h: 50,
  key: "link",
  resize: false,
  overrides: [],
  ...extra,
});

const role: A11yNote = { category: "role", label: "Link: Pricing → /pricing" };
const focus: A11yNote = { category: "focus", label: "Focus 3" };
const issue: A11yNote = {
  category: "issue",
  label: "The page has no main landmark. Wrap the main content in <main>.",
  issue: "no-main",
};

/** A main holding a text, the page root, and the given ops on it. */
const page = (ops: PlanOp[], rootExtra: object = {}): PlanOp[] => [
  frame("link/n", null, { component: { key: "link", name: "Link" }, childCount: 1 }),
  text("link/t", "link/n"),
  frame("a", null, { w: 400, h: 300, ...rootExtra }),
  ...ops,
];

async function importOps(ops: PlanOp[], f = fakeFigma()) {
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch(ops);
  const r = await a.end();
  return { f, a, r };
}

/** A node's annotations, with each category's label in place of its id. */
function labels(f: ReturnType<typeof fakeFigma>, node: FakeNode) {
  return (node.annotations as { label: string; categoryId: string }[]).map(
    (a) => `${f.categories.get(a.categoryId)?.label}: ${a.label}`
  );
}

const named = (f: ReturnType<typeof fakeFigma>, name: string) =>
  f.created.find((n) => n.name === name) as FakeNode;

describe("accessibility annotations", () => {
  test("makes the seven categories once, with fixed labels and colours, and keeps their ids", async () => {
    const { f, r } = await importOps(page([text("t", "a", { a11y: [role, focus] })]));
    expect([...f.categories.values()].map(({ label, color }) => ({ label, color }))).toEqual(
      CATEGORIES.map(({ label, color }) => ({ label, color }))
    );
    const stored = JSON.parse(f.rootData.get(CATEGORIES_KEY) as string);
    expect(Object.keys(stored)).toEqual(CATEGORIES.map((c) => c.category));
    expect(labels(f, named(f, "t"))).toEqual([
      "Role and name: Link: Pricing → /pricing",
      "Focus order: Focus 3",
    ]);
    expect(r.a11y).toEqual({ annotations: 2, failed: 0, refused: false });
  });

  test("a page-level issue goes on the root frame", async () => {
    const { f } = await importOps(page([], { a11y: [issue] }));
    expect(labels(f, named(f, "Import"))).toEqual([`Issues: ${issue.label}`]);
  });

  test("the categories are fetched once for every frame and import, and reused from the file", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    for (const _ of [1, 2]) {
      await a.begin(meta);
      await a.applyBatch(page([text("t", "a", { a11y: [role] })]));
      await a.end();
    }
    expect(f.count("addAnnotationCategoryAsync")).toBe(7);
    // Another run of the plugin finds them by the ids the file keeps.
    const again = createApplier(f.figma);
    await again.begin(meta);
    await again.applyBatch(page([text("t", "a", { a11y: [role] })]));
    await again.end();
    expect(f.count("addAnnotationCategoryAsync")).toBe(7);
    expect(f.categories.size).toBe(7);
  });

  test("categories the user removed are made again", async () => {
    const f = fakeFigma();
    await importOps(page([text("t", "a", { a11y: [role] })]), f);
    const roleId = JSON.parse(f.rootData.get(CATEGORIES_KEY) as string).role;
    f.categories.delete(roleId);
    const { r } = await importOps(page([text("t", "a", { a11y: [role] })]), f);
    expect(f.count("addAnnotationCategoryAsync")).toBe(8);
    expect(JSON.parse(f.rootData.get(CATEGORIES_KEY) as string).role).not.toBe(roleId);
    expect(r.a11y?.failed).toBe(0);
  });

  test("categories removed between imports of one plugin run are looked up and made again", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    const once = async () => {
      await a.begin(meta);
      await a.applyBatch(page([text("t", "a", { a11y: [role] })]));
      return a.end();
    };
    await once();
    f.categories.clear();
    const r = await once();
    expect(r.a11y).toEqual({ annotations: 1, failed: 0, refused: false });
    expect(f.count("addAnnotationCategoryAsync")).toBe(14);
  });

  test("an instance's notes land on its layers by path; a path it lacks costs those notes only", async () => {
    const { f, r } = await importOps(
      page([
        instance("i", {
          a11y: [focus],
          a11yAt: [
            { path: [], notes: [role] },
            { path: [0], notes: [{ category: "contrast", label: "Contrast: Light 2.1:1" }] },
            { path: [4], notes: [role] },
          ],
        }),
      ])
    );
    const made = f.created.find((n) => n.type === "INSTANCE") as FakeNode;
    expect(labels(f, made)).toEqual([
      "Focus order: Focus 3",
      "Role and name: Link: Pricing → /pricing",
    ]);
    expect(labels(f, made.children[0])).toEqual(["Contrast: Contrast: Light 2.1:1"]);
    // The main carries none.
    expect(named(f, "link/t").annotations).toEqual([]);
    expect(r.a11y).toEqual({ annotations: 3, failed: 1, refused: false });
  });

  test("a file that refuses categories gets its layers and no annotations", async () => {
    const { f, r } = await importOps(
      page([text("t", "a", { a11y: [role] }), text("u", "a", { a11y: [focus] })]),
      fakeFigma({ categoriesThrow: true })
    );
    expect(named(f, "t")).toBeDefined();
    expect(named(f, "u")).toBeDefined();
    expect(f.count("annotations")).toBe(0);
    expect(r.failedOps).toBe(0);
    expect(r.a11y).toEqual({ annotations: 0, failed: 0, refused: true });
    // Tried once in the import, not per layer.
    expect(f.count("addAnnotationCategoryAsync")).toBe(1);
  });

  test("a layer that refuses its annotations is counted, and the import goes on", async () => {
    const { f, r } = await importOps(
      page([text("t", "a", { a11y: [role, focus] }), frame("b", "a", { a11y: [issue] })]),
      fakeFigma({ annotationsThrow: ["TEXT"] })
    );
    expect(labels(f, named(f, "b"))).toEqual([`Issues: ${issue.label}`]);
    expect(r.failedOps).toBe(0);
    expect(r.a11y).toEqual({ annotations: 1, failed: 2, refused: false });
  });

  test("a plan without notes makes no categories and reports none", async () => {
    const { f, r } = await importOps(page([text("t", "a")]));
    expect(f.count("addAnnotationCategoryAsync")).toBe(0);
    expect(f.count("getAnnotationCategoryByIdAsync")).toBe(0);
    expect(r.a11y).toBeUndefined();
  });
});
