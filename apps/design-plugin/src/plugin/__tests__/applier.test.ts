import { describe, expect, test } from "bun:test";
import {
  DEFAULT_IMPORT_OPTIONS,
  type FontRef,
  type PlanEffect,
  type PlanLayers,
  type PlanOp,
  type PlanRun,
  type PlanTokens,
  type PlanVariable,
} from "@repo/figma-mapper";
import { createApplier } from "../applier";
import { type FakeNode, fakeFigma } from "./fake-figma";

const inter: FontRef = { family: "Inter", style: "Regular" };
const bold: FontRef = { family: "Inter", style: "Bold" };
const meta = { name: "Import", fonts: [inter, bold], totalOps: 2 };
const png = new Uint8Array([1, 2, 3]);

const frame = (id: string, parent: string | null = null, extra: object = {}): PlanOp => ({
  op: "frame",
  id,
  parent,
  name: id,
  x: 5,
  y: 6,
  w: 100,
  h: 50,
  fills: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 }, opacity: 1 }],
  strokes: null,
  radius: [1, 2, 3, 4],
  opacity: 1,
  effects: [],
  clips: true,
  layout: { mode: "NONE" },
  childCount: 0,
  ...extra,
});
const run = (start: number, end: number, fontName: FontRef): PlanRun => ({
  start,
  end,
  fontName,
  fontSize: 12,
  lineHeight: null,
  letterSpacing: 0,
  color: { r: 0, g: 0, b: 0 },
  opacity: 1,
  decoration: "NONE",
  textCase: "ORIGINAL",
});
const textOp = (
  id: string,
  parent: string,
  runs: PlanRun[],
  wrap = false,
  extra: object = {}
): PlanOp => ({
  op: "text",
  id,
  parent,
  name: id,
  x: 1,
  y: 2,
  w: 80,
  h: 20,
  text: "hello",
  runs,
  align: "LEFT",
  wrap,
  lineCount: 1,
  ...extra,
});
const imageOp = (hash: string): PlanOp => ({
  op: "image",
  id: "img",
  parent: "a",
  name: "pic",
  x: 0,
  y: 0,
  w: 10,
  h: 10,
  hash,
  fit: "FILL",
  opacity: 1,
  radius: [0, 0, 0, 0],
  strokes: null,
});

test("applies frames and text in order under one root", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, inter)])]);
  const r = await a.end();
  expect(f.node(r.rootId).children).toHaveLength(1);
  expect(f.node(r.rootId).children[0].type).toBe("TEXT");
  expect(f.node(r.rootId).clipsContent).toBe(true);
  expect(f.page.children).toHaveLength(1);
  expect(r.failedOps).toBe(0);
});

test("the root layer takes the import's name, not its tag", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin({ ...meta, name: "Pricing | Acme" });
  await a.applyBatch([frame("a"), frame("b", "a")]);
  const r = await a.end();
  expect(f.node(r.rootId).name).toBe("Pricing | Acme");
  expect(f.node(r.rootId).children[0].name).toBe("b");
});

test("an empty import name keeps the root op's name", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin({ ...meta, name: "" });
  await a.applyBatch([frame("a")]);
  expect(f.node((await a.end()).rootId).name).toBe("a");
});

test("loads every font before any text", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, inter)])]);
  expect(f.calls.indexOf("loadFontAsync")).toBeLessThan(f.calls.indexOf("createText"));
  expect(f.calls.lastIndexOf("loadFontAsync")).toBeLessThan(f.calls.indexOf("createText"));
});

test("sets ranges per run, font before characters", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 2, inter), run(2, 5, bold)])]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(
    t.ranges.filter((r: any) => r.m === "setRangeFontName").map((r: any) => r.v.style)
  ).toEqual(["Regular", "Bold"]);
  expect(t.ranges.filter((r: any) => r.m === "setRangeFills")).toHaveLength(2);
  expect(t.ranges.find((r: any) => r.m === "setRangeLineHeight").v).toEqual({ unit: "AUTO" });
  expect(t.fontName).toEqual(inter);
  expect(t.characters).toBe("hello");
  expect(t.textAutoResize).toBe("WIDTH_AND_HEIGHT");
  expect(t.x).toBe(1);
});

test("wrapping text fixes width", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, inter)], true)]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.textAutoResize).toBe("HEIGHT");
  expect(t.width).toBe(80);
});

test("a font that fails to load falls back to Inter Regular", async () => {
  const f = fakeFigma({ failFonts: ["Inter|Bold"] });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, bold)])]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.fontName).toEqual(inter);
  expect((await a.end()).failedOps).toBe(0);
});

test("text fails when the fallback font fails too", async () => {
  const f = fakeFigma({ failFonts: ["Inter|Bold", "Inter|Regular"] });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, bold)])]);
  expect((await a.end()).failedOps).toBe(1);
});

test("image ops use the hash from addImage", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  expect((await a.addImage("abc", png)).ok).toBe(true);
  await a.applyBatch([frame("a"), imageOp("abc")]);
  expect(f.lastRectangle().fills[0]).toMatchObject({ type: "IMAGE", imageHash: f.hashOf(png) });
});

test("a rejected image becomes a placeholder", async () => {
  const f = fakeFigma({ createImageThrows: true });
  const a = createApplier(f.figma);
  await a.begin(meta);
  expect((await a.addImage("abc", png)).ok).toBe(false);
  await a.applyBatch([frame("a"), imageOp("abc")]);
  expect(f.lastFrame().name).toContain("Image");
  expect((await a.end()).missingImages).toBe(1);
});

test("an unknown image hash in a frame fill is dropped and counted", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a", null, { fills: [{ type: "IMAGE", hash: "zzz", fit: "FILL" }] })]);
  const r = await a.end();
  expect(f.lastFrame().fills ?? []).toEqual([]);
  expect(r.missingImages).toBe(1);
  expect(r.failedOps).toBe(0);
});

test("placeholder op is a faint grey frame named by label", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    {
      op: "placeholder",
      id: "p",
      parent: "a",
      name: "p",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      opacity: 0.5,
      label: "Video",
    },
  ]);
  expect(f.lastFrame().name).toBe("Video");
  expect(f.lastFrame().fills[0].opacity).toBe(0.08);
  expect(f.lastFrame().opacity).toBe(0.5);
});

const styled = {
  opacity: 0.5,
  radius: [1, 2, 3, 4],
  strokes: {
    color: { r: 1, g: 0, b: 0 },
    opacity: 1,
    weights: { top: 4, right: 3, bottom: 2, left: 1 },
  },
};

test("an image rectangle takes opacity, radius and border", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.addImage("abc", png);
  await a.applyBatch([frame("a"), { ...imageOp("abc"), ...styled } as PlanOp]);
  expect(f.lastRectangle()).toMatchObject({
    opacity: 0.5,
    topLeftRadius: 1,
    topRightRadius: 2,
    bottomRightRadius: 3,
    bottomLeftRadius: 4,
    strokeAlign: "INSIDE",
    strokeTopWeight: 4,
    strokeRightWeight: 3,
    strokeBottomWeight: 2,
    strokeLeftWeight: 1,
  });
  expect(f.lastRectangle().strokes).toEqual([
    { type: "SOLID", color: { r: 1, g: 0, b: 0 }, opacity: 1 },
  ]);
});

test("an image with opacity 0 stays in the file at opacity 0", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.addImage("abc", png);
  await a.applyBatch([frame("a"), { ...imageOp("abc"), opacity: 0 } as PlanOp]);
  expect(f.lastRectangle().opacity).toBe(0);
});

test("a missing image keeps its opacity and radius", async () => {
  const f = fakeFigma({ createImageThrows: true });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.addImage("abc", png);
  await a.applyBatch([frame("a"), { ...imageOp("abc"), ...styled } as PlanOp]);
  expect(f.lastFrame()).toMatchObject({ opacity: 0.5, topLeftRadius: 1, bottomLeftRadius: 4 });
});

test("one failing op is counted, its children fail too, the rest continue", async () => {
  const f = fakeFigma({ failOn: "op-2" });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("op-1"),
    frame("op-2", "op-1"),
    frame("child", "op-2"),
    frame("op-4", "op-1"),
  ]);
  const r = await a.end();
  expect(r.failedOps).toBe(2);
  expect(f.node(r.rootId).children).toHaveLength(1);
});

test("commits undo once around the import and selects the root", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a")]);
  const r = await a.end();
  expect(f.count("commitUndo")).toBe(2);
  expect(f.page.selection[0].id).toBe(r.rootId);
  expect(f.count("scrollAndZoomIntoView")).toBe(1);
});

test("root sits 100px right of existing content", async () => {
  const f = fakeFigma({
    existingBounds: [
      { x: 0, width: 300 },
      { x: 50, width: 100 },
    ],
  });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a")]);
  const r = await a.end();
  expect(f.node(r.rootId).x).toBe(400);
  expect(f.node(r.rootId).y).toBe(0);
});

test("effects Figma refuses leave the frame and its children, and are counted", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const huge = [{ type: "LAYER_BLUR", radius: Number.POSITIVE_INFINITY }];
  await a.applyBatch([
    frame("a", null, { childCount: 1 }),
    frame("blurred", "a", { effects: huge, name: "blurred", childCount: 1 }),
    frame("inner", "blurred"),
  ]);
  const r = await a.end();
  expect(r).toMatchObject({ failedOps: 0, paintFailures: 1 });
  const blurred = f.created.find((n) => n.name === "blurred");
  expect(blurred?.fills).toEqual([{ type: "SOLID", color: { r: 1, g: 0, b: 0 }, opacity: 1 }]);
  expect(blurred?.effects).toEqual([]);
  expect(blurred?.children).toHaveLength(1);
  expect(blurred?.opacity).toBe(1);
});

test("fills Figma refuses leave the frame and its children, and are counted", async () => {
  const f = fakeFigma();
  const create = f.figma.createFrame.bind(f.figma);
  f.figma.createFrame = () => {
    const node = create();
    let held: unknown[] = [];
    Object.defineProperty(node, "fills", {
      get: () => held,
      set(v: { opacity?: number }[]) {
        if (v.some((p) => p.opacity === 0.25)) throw new Error("refused paint");
        held = v;
      },
    });
    return node;
  };
  const a = createApplier(f.figma);
  await a.begin(meta);
  const refused = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.25 }];
  await a.applyBatch([
    frame("a", null, { childCount: 1 }),
    frame("painted", "a", { fills: refused, name: "painted", childCount: 1 }),
    frame("inner", "painted"),
  ]);
  const r = await a.end();
  expect(r).toMatchObject({ failedOps: 0, paintFailures: 1 });
  expect(f.created.find((n) => n.name === "painted")?.children).toHaveLength(1);
});

test("a second begin removes the partial root", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a")]);
  const first = f.created[0];
  await a.begin(meta);
  expect(first.removed).toBe(true);
});

test("begin creates no node; the root op is the root and ignores its captured offset", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  expect(f.created).toHaveLength(0);
  await a.applyBatch([frame("a", null, { x: 77, y: 88 })]);
  const r = await a.end();
  expect(r.rootId).toBe(f.created[0].id);
  expect([f.node(r.rootId).x, f.node(r.rootId).y]).toEqual([0, 0]);
});

test("an import with no root op returns an empty rootId and counts a failure", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const r = await a.end();
  expect(r).toEqual({
    rootId: "",
    failedOps: 1,
    missingImages: 0,
    rewrappedTexts: 0,
    autoLayoutFrames: 0,
    fallbackFrames: 0,
    fallbackReasons: {},
    textDriftCount: 0,
    componentsCreated: 0,
    instancesCreated: 0,
    overrideFailures: 0,
    overrideFailuresInMains: 0,
    layoutFailures: 0,
    hoverVariants: 0,
    hoverFailures: 0,
    paintFailures: 0,
    resizedFallbacks: 0,
    componentNotes: [],
    stylesCreated: 0,
    stylesReused: 0,
    variablesCreated: 0,
    variablesReused: 0,
    tokenFailures: 0,
    modes: 0,
    modesDropped: 0,
    droppedVersions: [],
  });
});

test("a failed root op is counted once and fails its children", async () => {
  const f = fakeFigma({ failOn: meta.name });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), frame("b", "a")]);
  const r = await a.end();
  expect(r.rootId).toBe("");
  expect(r.failedOps).toBe(2);
  expect(f.page.children).toHaveLength(0);
});

test("cancel removes the partial root, commits undo, and ignores an idle applier", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  a.cancel();
  expect(f.count("commitUndo")).toBe(0);
  await a.begin(meta);
  await a.applyBatch([frame("a")]);
  a.cancel();
  expect(f.page.children).toHaveLength(0);
  expect(f.count("commitUndo")).toBe(2);
  expect(a.isActive()).toBe(false);
});

test("end keeps the result when selecting throws, and resets state", async () => {
  const f = fakeFigma({ viewportThrows: true });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a")]);
  const r = await a.end();
  expect(r.rootId).not.toBe("");
  expect(f.node(r.rootId).removed).toBe(false);
  expect(a.isActive()).toBe(false);
  await expect(a.end()).rejects.toThrow();
});

test("text is created only after its font is loaded (fake enforces it)", async () => {
  const f = fakeFigma();
  const t = f.raw_createText();
  expect(() => {
    t.characters = "x";
  }).toThrow();
  expect(() => {
    t.fontName = bold;
  }).toThrow();
});

test("run ranges are clamped to the text and empty ones skipped", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    textOp("t", "a", [run(0, 3, inter), run(3, 99, bold), run(5, 9, inter), run(4, 4, inter)]),
  ]);
  expect((await a.end()).failedOps).toBe(0);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  const spans = t.ranges.filter((r: any) => r.m === "setRangeFontSize").map((r: any) => [r.s, r.e]);
  expect(spans).toEqual([
    [0, 3],
    [3, 5],
  ]);
});

test("a font outside the loaded set uses the fallback", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const other = { family: "Nope", style: "Thin" };
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, other)])]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.fontName).toEqual(inter);
  expect((await a.end()).failedOps).toBe(0);
});

test("frame effects carry visible and blendMode, sizes clamp, default fill is replaced", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a", null, {
      w: 0,
      h: 0,
      fills: [],
      effects: [
        {
          type: "DROP_SHADOW",
          color: { r: 0, g: 0, b: 0, a: 0.5 },
          offset: { x: 0, y: 1 },
          radius: 2,
          spread: 0,
        },
      ],
    }),
  ]);
  const r = await a.end();
  expect(r.failedOps).toBe(0);
  const n = f.node(r.rootId);
  expect(n.width).toBe(0.01);
  expect(n.fills).toEqual([]);
  expect(n.effects[0]).toMatchObject({ visible: true, blendMode: "NORMAL" });
});

test("blur effects set blurType NORMAL and carry no shadow fields", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a", null, {
      effects: [
        { type: "LAYER_BLUR", radius: 8 },
        { type: "BACKGROUND_BLUR", radius: 20 },
      ],
    }),
  ]);
  const r = await a.end();
  expect(r.failedOps).toBe(0);
  expect(f.node(r.rootId).effects).toEqual([
    { type: "LAYER_BLUR", blurType: "NORMAL", radius: 8, visible: true },
    { type: "BACKGROUND_BLUR", blurType: "NORMAL", radius: 20, visible: true },
  ]);
});

test("a bad stroke weight drops the stroke, not the frame", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const strokes = {
    color: { r: 0, g: 0, b: 0 },
    opacity: 1,
    weights: { top: 1, right: Number.NaN, bottom: 1, left: 1 },
  };
  await a.applyBatch([frame("a", null, { strokes })]);
  const r = await a.end();
  expect(r.failedOps).toBe(0);
  expect(f.node(r.rootId).strokes).toEqual([]);
});

const textNodeOf = (f: ReturnType<typeof fakeFigma>) =>
  f.created.find((n) => n.type === "TEXT") as any;

test("centred single-line text wider than w stays one line, centred on the captured box", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  // 11 chars at 5 per char = 55 wide in a captured box of 40 at x=100.
  const op = textOp("t", "a", [run(0, 11, inter)], false, {
    text: "hello world",
    align: "CENTER",
    x: 100,
    w: 40,
  });
  await a.applyBatch([frame("a"), op]);
  const t = textNodeOf(f);
  expect(t.textAutoResize).toBe("WIDTH_AND_HEIGHT");
  expect(t.height).toBe(12);
  expect(t.width).toBe(55);
  expect(t.x + t.width / 2).toBe(120);
  expect(t.y).toBe(2);
  expect(t.textAlignHorizontal).toBe("CENTER");
});

test("right-aligned single-line text stays anchored to the right edge", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const op = textOp("t", "a", [run(0, 11, inter)], false, {
    text: "hello world",
    align: "RIGHT",
    x: 100,
    w: 40,
  });
  await a.applyBatch([frame("a"), op]);
  const t = textNodeOf(f);
  expect(t.x + t.width).toBe(140);
  expect(t.height).toBe(12);
});

test("left and justified single-line text keep x", async () => {
  for (const align of ["LEFT", "JUSTIFIED"]) {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.begin(meta);
    const op = textOp("t", "a", [run(0, 11, inter)], false, {
      text: "hello world",
      align,
      x: 100,
      w: 40,
    });
    await a.applyBatch([frame("a"), op]);
    expect(textNodeOf(f).x).toBe(100);
  }
});

const wrapped = (extra: object) =>
  textOp("t", "a", [run(0, 17, inter)], true, {
    text: "aaaaa bbbbb ccccc",
    x: 100,
    w: 105,
    h: 24,
    lineCount: 2,
    align: "CENTER",
    ...extra,
  });

test("wrapped text that needs 3 lines widens until 2 lines, keeping its centre", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({})]);
  const r = await a.end();
  const t = textNodeOf(f);
  expect(t.textAutoResize).toBe("HEIGHT");
  expect(t.height).toBe(24);
  expect(t.width).toBeGreaterThan(105);
  expect(t.width).toBeLessThanOrEqual(105 * 1.08 + 1e-9);
  expect(t.x + t.width / 2).toBeCloseTo(100 + 105 / 2, 9);
  expect(t.y).toBe(2);
  expect(r.rewrappedTexts).toBe(0);
});

test("wrapped text stays inside a clipping parent it fitted, and counts the rewrap", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([{ ...frame("a"), w: 207 }, wrapped({ x: 100, align: "LEFT" })]);
  const r = await a.end();
  expect(textNodeOf(f).width).toBeLessThanOrEqual(107);
  expect(r.rewrappedTexts).toBe(1);
});

test("widening right-aligned wrapped text moves x left by the whole added width", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({ align: "RIGHT" })]);
  const t = textNodeOf(f);
  expect(t.height).toBe(24);
  expect(t.x + t.width).toBeCloseTo(205, 9);
});

test("widening left-aligned wrapped text keeps x", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({ align: "LEFT" })]);
  const t = textNodeOf(f);
  expect(t.height).toBe(24);
  expect(t.x).toBe(100);
});

test("wrapped text that cannot fit at 8% stops there and counts rewrappedTexts", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({ w: 100 })]);
  const r = await a.end();
  const t = textNodeOf(f);
  expect(t.width).toBeCloseTo(108, 9);
  expect(t.height).toBe(36);
  expect(t.x + t.width / 2).toBeCloseTo(150, 9);
  expect(r.rewrappedTexts).toBe(1);
  expect(r.failedOps).toBe(0);
});

test("wrapped text that already fits is not widened", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({ w: 120 })]);
  const r = await a.end();
  expect(textNodeOf(f).width).toBe(120);
  expect(r.rewrappedTexts).toBe(0);
});

test("wrapped text uses the first run's pixel line height to judge the line count", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    wrapped({ runs: [{ ...run(0, 17, inter), lineHeight: 20 }], h: 40 }),
  ]);
  expect(textNodeOf(f).height).toBe(40);
});

test("a larger later run sets the line height, so the first run's smaller one does not force widening", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    wrapped({
      w: 120,
      h: 40,
      runs: [
        { ...run(0, 5, inter), lineHeight: 10 },
        { ...run(5, 17, inter), lineHeight: 20 },
      ],
    }),
  ]);
  const r = await a.end();
  expect(textNodeOf(f).width).toBe(120);
  expect(r.rewrappedTexts).toBe(0);
});

test("the line check counts lines, not pixels, for long paragraphs with fractional line heights", async () => {
  const f = fakeFigma({ charWidth: 10, lineHeightDrift: 0.05 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  const words = Array.from({ length: 12 }, () => "aaaaa").join(" ");
  await a.applyBatch([
    frame("a"),
    wrapped({
      text: words,
      runs: [{ ...run(0, words.length, inter), lineHeight: 12.4 }],
      w: 50,
      h: 150,
      lineCount: 12,
    }),
  ]);
  const r = await a.end();
  expect(textNodeOf(f).width).toBe(50);
  expect(r.rewrappedTexts).toBe(0);
});

test("wrapped text ends in HEIGHT mode with the captured line count, even when h differs", async () => {
  const f = fakeFigma({ charWidth: 10 });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), wrapped({ h: 99 })]);
  const r = await a.end();
  const t = textNodeOf(f);
  expect(t.textAutoResize).toBe("HEIGHT");
  expect(t.height).toBe(24);
  expect(r.rewrappedTexts).toBe(0);
});

const svgOp = (markup = "<svg/>", extra: object = {}): PlanOp => ({
  op: "svg",
  id: "vec",
  parent: "a",
  name: "Svg",
  x: 7,
  y: 8,
  w: 24,
  h: 16,
  markup,
  opacity: 0.5,
  ...extra,
});

test("applier creates a vector frame and sizes it", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp("<svg>ok</svg>")]);
  expect(f.calls).toContain("createNodeFromSvg");
  expect(f.svgSources).toEqual(["<svg>ok</svg>"]);
  const r = await a.end();
  const v = f.node(r.rootId).children[0];
  expect(v.name).toBe("Svg");
  expect([v.x, v.y, v.width, v.height, v.opacity]).toEqual([7, 8, 24, 16, 0.5]);
  expect(v.parent).toBe(f.node(r.rootId));
  expect(v.clipsContent).toBe(true);
  expect(r.failedOps).toBe(0);
});

test("an svg whose overflow was visible does not clip", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp("<svg/>", { clips: false })]);
  expect(f.node((await a.end()).rootId).children[0].clipsContent).toBe(false);
});

test("an svg shown at another size scales its vectors", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp("<svg/>", { w: 48, h: 12 })]);
  const v = f.node((await a.end()).rootId).children[0];
  expect(v.children[0].constraints).toEqual({ horizontal: "SCALE", vertical: "SCALE" });
  expect([v.children[0].width, v.children[0].height]).toEqual([48, 12]);
});

const SCALES = { horizontal: "SCALE", vertical: "SCALE" };

test("an svg whose size follows a variable scales its vectors, at its own size too", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    svgOp("<svg/>", { w: 24, h: 24, sizeKeys: { w: "theme:size/x", h: "theme:size/x" } }),
  ]);
  const v = f.node((await a.end()).rootId).children[0];
  expect(v.children[0].constraints).toEqual(SCALES);
});

test("an icon component's drawing scales with its instances", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const key = "icon:x";
  await a.applyBatch([
    frame(key, null, {
      name: "Arrow",
      w: 24,
      h: 24,
      childCount: 1,
      component: { key, name: "Arrow" },
    }),
    svgOp("<svg/>", { id: `${key}/v`, parent: key, x: 0, y: 0, w: 24, h: 24 }),
    frame("a"),
  ]);
  await a.end();
  const drawing = f.created.find((n) => n.name === "Svg") as FakeNode;
  // Measured in Figma: an icon instance sized by a variable keeps a 32 px drawing in a 24 px box
  // unless the drawing and its vectors scale with the component.
  expect(drawing.constraints).toEqual(SCALES);
  expect(drawing.children[0].constraints).toEqual(SCALES);
});

test("an svg already at its size keeps its default constraints", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp("<svg/>", { w: 24.3, h: 24 })]);
  const v = f.node((await a.end()).rootId).children[0];
  expect(v.children[0].constraints).toEqual({ horizontal: "MIN", vertical: "MIN" });
});

test("a rejected svg becomes a placeholder and the import continues", async () => {
  const f = fakeFigma({ svgThrows: true });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp(), textOp("t", "a", [run(0, 5, inter)])]);
  const r = await a.end();
  const kids = f.node(r.rootId).children;
  expect(kids.map((n: any) => n.type)).toEqual(["FRAME", "TEXT"]);
  expect(kids[0].name).toContain("SVG");
  expect([kids[0].x, kids[0].y, kids[0].width, kids[0].height]).toEqual([7, 8, 24, 16]);
  expect(r.failedOps).toBe(0);
});

test("svg markup over 256 KiB is not handed to Figma", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp(`<svg>${"x".repeat(256 * 1024)}</svg>`)]);
  const r = await a.end();
  expect(f.count("createNodeFromSvg")).toBe(0);
  expect(f.node(r.rootId).children[0].name).toContain("SVG");
  expect(r.failedOps).toBe(0);
});

test("a multi-byte svg is measured in bytes", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  // 100,000 characters but 300,000 bytes.
  await a.applyBatch([frame("a"), svgOp(`<svg>${"\u20ac".repeat(100_000)}</svg>`)]);
  expect(f.count("createNodeFromSvg")).toBe(0);
});

test("an svg with no parent fails like any other op", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp("<svg/>", { parent: "missing" })]);
  expect(f.count("createNodeFromSvg")).toBe(0);
  expect((await a.end()).failedOps).toBe(1);
});

test("an svg frame whose setup fails is removed and counted", async () => {
  const f = fakeFigma({ failOn: "Svg" });
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), svgOp()]);
  const r = await a.end();
  expect(r.failedOps).toBe(1);
  expect(f.node(r.rootId).children).toHaveLength(0);
});

const linkedRuns = (...parts: [number, number, string?][]) =>
  parts.map(([s, e, href]) => ({ ...run(s, e, inter), ...(href ? { href } : {}) }));

test("setRangeHyperlink is called per linked run, only over that range", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    textOp(
      "t",
      "a",
      linkedRuns([0, 2], [2, 4, "https://a.test/x"], [4, 5], [5, 99, "https://a.test/y"])
    ),
  ]);
  expect((await a.end()).failedOps).toBe(0);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  const links = t.ranges.filter((r: any) => r.m === "setRangeHyperlink");
  // The run at 5-99 starts at the end of the 5-character text, so it is empty and never linked.
  expect(links.map((r: any) => [r.s, r.e, r.v])).toEqual([
    [2, 4, { type: "URL", value: "https://a.test/x" }],
  ]);
});

test("a link is set after fonts and fills, and fills and decoration are reapplied", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", linkedRuns([0, 5, "https://a.test/x"]))]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  const order = t.ranges.map((r: any) => r.m);
  const at = order.indexOf("setRangeHyperlink");
  expect(at).toBeGreaterThan(order.indexOf("setRangeFontName"));
  expect(at).toBeGreaterThan(order.indexOf("setRangeFills"));
  expect(order.slice(at + 1)).toEqual(["setRangeFills", "setRangeTextDecoration"]);
});

test("a rejected URL drops only the link; the run keeps its style", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    textOp("t", "a", linkedRuns([0, 2, "not a url"], [2, 5, "https://a.test/ok"])),
  ]);
  expect((await a.end()).failedOps).toBe(0);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.ranges.filter((r: any) => r.m === "setRangeFontSize")).toHaveLength(2);
  expect(
    t.ranges.filter((r: any) => r.m === "setRangeHyperlink" && r.v).map((r: any) => r.v.value)
  ).toEqual(["https://a.test/ok"]);
});

test("runs with no href set no hyperlink", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", [run(0, 5, inter)])]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.ranges.some((r: any) => r.m === "setRangeHyperlink")).toBe(false);
});

test("a javascript: href that reaches the applier is not set", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), textOp("t", "a", linkedRuns([0, 5, "javascript:alert(1)"]))]);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(t.ranges.some((r: any) => r.m === "setRangeHyperlink")).toBe(false);
});

test("a link running past the text is clamped", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([
    frame("a"),
    textOp("t", "a", linkedRuns([0, 2], [2, 99, "https://a.test/x"])),
  ]);
  expect((await a.end()).failedOps).toBe(0);
  const t = f.created.find((n) => n.type === "TEXT") as any;
  expect(
    t.ranges.filter((r: any) => r.m === "setRangeHyperlink").map((r: any) => [r.s, r.e])
  ).toEqual([[2, 5]]);
});

test("gradient fills become gradient paints with their transform and stops", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  const transform: [[number, number, number], [number, number, number]] = [
    [1, 0, 0],
    [0, 1, 0],
  ];
  const stops = [
    { position: 0, color: { r: 1, g: 0, b: 0, a: 1 } },
    { position: 1, color: { r: 0, g: 0, b: 1, a: 0.5 } },
  ];
  await a.applyBatch([
    frame("a", null, {
      fills: [
        { type: "SOLID", color: { r: 0, g: 1, b: 0 }, opacity: 1 },
        { type: "GRADIENT_LINEAR", transform, stops },
      ],
    }),
  ]);
  expect((await a.end()).failedOps).toBe(0);
  expect(f.lastFrame().fills).toEqual([
    { type: "SOLID", color: { r: 0, g: 1, b: 0 }, opacity: 1 },
    { type: "GRADIENT_LINEAR", gradientTransform: transform, gradientStops: stops },
  ]);
});

/** Where the middle of a node's box is in its parent, which a turn must not move. */
function centreOf(n: FakeNode): [number, number] {
  const [[a, b, tx], [c, d, ty]] = n.relativeTransform as [
    [number, number, number],
    [number, number, number],
  ];
  return [tx + (a * n.width) / 2 + (b * n.height) / 2, ty + (c * n.width) / 2 + (d * n.height) / 2];
}

test("a rotated frame turns about the centre the capture had", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), frame("b", "a", { x: 20, y: 30, w: 80, h: 40, rotation: 30 })]);
  const r = await a.end();
  const b = f.node(r.rootId).children[0];
  const [cx, cy] = centreOf(b);
  expect(cx).toBeCloseTo(20 + 40, 6);
  expect(cy).toBeCloseTo(30 + 20, 6);
  // Clockwise on screen: Figma's `rotation` reads back as the negative angle.
  expect(b.rotation).toBeCloseTo(-30, 6);
  expect([b.width, b.height]).toEqual([80, 40]);
});

test("a frame without rotation never has its transform written", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.applyBatch([frame("a"), frame("b", "a")]);
  await a.end();
  expect(f.count("relativeTransform")).toBe(0);
});

test("image, svg and missing-image layers rotate too", async () => {
  const f = fakeFigma();
  const a = createApplier(f.figma);
  await a.begin(meta);
  await a.addImage("abc", png);
  await a.applyBatch([
    frame("a"),
    { ...imageOp("abc"), x: 10, y: 10, w: 40, h: 20, rotation: 90 } as PlanOp,
    svgOp("<svg/>", { rotation: -15 }),
    { ...imageOp("gone"), id: "gone", rotation: 45 } as PlanOp,
  ]);
  const r = await a.end();
  const [img, vec, gone] = f.node(r.rootId).children;
  expect(img.rotation).toBeCloseTo(-90, 6);
  expect(vec.rotation).toBeCloseTo(15, 6);
  expect(gone.rotation).toBeCloseTo(-45, 6);
  const [cx, cy] = centreOf(img);
  expect([cx, cy].map((n) => Math.round(n * 1e6) / 1e6)).toEqual([30, 20]);
});

describe("binding to the layered collections", () => {
  type Rgba = { r: number; g: number; b: number; a: number };
  const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
  const SHADE: Rgba = { r: 0, g: 0, b: 0, a: 0.5 };
  const BLACK = { r: 0, g: 0, b: 0 };
  const rawRadius: PlanVariable = {
    key: "radius:radius/lg",
    name: "radius/lg",
    collection: "radius",
    type: "FLOAT",
    values: [8],
    description: "From the site: --radius",
    scopes: ["CORNER_RADIUS"],
    cssVar: "--radius",
  };
  const paper: PlanVariable = {
    key: "palette:white",
    name: "white",
    collection: "palette",
    type: "COLOR",
    values: [WHITE],
    description: "From the site: --white",
    scopes: ["ALL_SCOPES"],
  };
  const shade: PlanVariable = { ...paper, key: "palette:shade", name: "shade", values: [SHADE] };
  // Opaque in Light, translucent in Dark: the variable carries the alpha.
  const modeCard: PlanVariable = {
    key: "colorMode:card",
    name: "card",
    collection: "colorMode",
    type: "COLOR",
    values: [{ alias: paper.key }, { alias: shade.key }],
    description: "From the site: --card",
    scopes: ["ALL_SCOPES"],
    cssVar: "--card",
  };
  const themeOf = (source: PlanVariable, name: string, from: string): PlanVariable => ({
    ...source,
    key: `theme:${name}`,
    name,
    collection: "theme",
    values: [{ alias: source.key }],
    description: `Final theme token; source: ${from}`,
  });
  // Layers bind only to Theme.
  const card = themeOf(modeCard, "color/card", "Color Mode");
  const radius = themeOf(rawRadius, "radius/lg", "Border radius");
  const shadow: PlanEffect = {
    type: "DROP_SHADOW",
    color: { r: 0, g: 0, b: 0, a: 0.25 },
    offset: { x: 0, y: 1 },
    radius: 2,
    spread: 0,
  };
  const gradientPaint = {
    type: "GRADIENT_LINEAR" as const,
    transform: [
      [1, 0, 0],
      [0, 1, 0],
    ] as [[number, number, number], [number, number, number]],
    stops: [
      { position: 0, color: WHITE },
      { position: 1, color: { ...BLACK, a: 1 } },
    ],
  };
  const layers: PlanLayers = {
    hostname: "example.com",
    modes: ["Light", "Dark"],
    themeSource: "site",
    collections: [
      { kind: "palette", name: "Palette", modes: ["Base"] },
      { kind: "radius", name: "Border radius", modes: ["Base"] },
      { kind: "colorMode", name: "Color Mode", modes: ["Light", "Dark"] },
      { kind: "theme", name: "Theme", modes: ["Default"] },
    ],
    variables: [paper, shade, rawRadius, modeCard, card, radius],
    effectStyles: [{ key: "shadow:sm", name: "shadow/sm", shadows: [shadow], colorKeys: [null] }],
    gradientStyles: [
      { key: "gradient:1", name: "gradient/1", paint: gradientPaint, stopKeys: [card.key, null] },
    ],
    notes: { twins: [], inferred: [], droppedPrimitives: 0 },
  };
  const plan: PlanTokens = { textStyles: [], colors: [], collection: "example.com", layers };

  async function layered(ops: PlanOp[], over: object = {}, tokens = true, with_ = plan) {
    const f = fakeFigma(over);
    const a = createApplier(f.figma);
    await a.begin(meta);
    await a.importTokens(with_, { ...DEFAULT_IMPORT_OPTIONS, tokens });
    await a.applyBatch(ops);
    const r = await a.end();
    return { f, r, root: f.node(r.rootId) };
  }
  const collectionNamed = (f: ReturnType<typeof fakeFigma>, name: string): any =>
    [...f.tokens.collections.values()].find((c) => c.name === name);
  /** A Theme variable by name: the only ones a layer binds to. */
  const variableNamed = (f: ReturnType<typeof fakeFigma>, name: string): any =>
    [...f.tokens.variables.values()].find(
      (v) => v.name === name && v.variableCollectionId === collectionNamed(f, "Theme")?.id
    );
  const allKeys = [radius.key, radius.key, radius.key, radius.key] as [
    string,
    string,
    string,
    string,
  ];

  test("a frame's four corners bind to their radius variables", async () => {
    const { f, root } = await layered([frame("a", null, { radiusKeys: allKeys })]);
    const id = variableNamed(f, "radius/lg").id;
    for (const corner of [
      "topLeftRadius",
      "topRightRadius",
      "bottomRightRadius",
      "bottomLeftRadius",
    ]) {
      expect(root.boundVariables?.[corner]?.id).toBe(id);
    }
    expect(root.topLeftRadius).toBe(1);
  });

  test("a corner without a key, or one Figma refuses, keeps its raw value", async () => {
    const keys = [radius.key, undefined, "theme:radius/none", radius.key];
    const { f, root, r } = await layered([frame("a", null, { radiusKeys: keys })], {
      failRadiusBinding: "bottomLeftRadius",
    });
    expect(Object.keys(root.boundVariables ?? {})).toEqual(["topLeftRadius"]);
    expect(root.bottomLeftRadius).toBe(4);
    expect(r.tokenFailures).toBe(1);
    expect(variableNamed(f, "radius/lg")).toBeDefined();
  });

  test("an image's corners bind to their radius variables, and a missing image's too", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.begin(meta);
    await a.importTokens(plan, { ...DEFAULT_IMPORT_OPTIONS, tokens: true });
    await a.addImage("abc", png);
    const rounded = (hash: string, id: string): PlanOp => ({
      ...(imageOp(hash) as Extract<PlanOp, { op: "image" }>),
      id,
      radius: [16, 16, 16, 16],
      radiusKeys: allKeys,
    });
    await a.applyBatch([frame("a"), rounded("abc", "img"), rounded("gone", "img2")]);
    await a.end();
    const id = variableNamed(f, "radius/lg").id;
    const picture = f.lastRectangle();
    const missing = f.lastFrame();
    expect(missing.name).toContain("Image (missing)");
    for (const node of [picture, missing]) {
      for (const corner of [
        "topLeftRadius",
        "topRightRadius",
        "bottomRightRadius",
        "bottomLeftRadius",
      ]) {
        expect(node.boundVariables?.[corner]?.id).toBe(id);
      }
    }
  });

  test("a translucent paint bound to a variable holding alpha takes opacity 1", async () => {
    const fills = [{ type: "SOLID", color: BLACK, opacity: 0.5, colorKey: card.key }];
    const stroke = {
      color: BLACK,
      opacity: 0.5,
      colorKey: card.key,
      weights: { top: 1, right: 1, bottom: 1, left: 1 },
    };
    const run_ = { ...run(0, 5, inter), opacity: 0.5, colorKey: card.key };
    const { f, root } = await layered([
      frame("a", null, { fills, strokes: stroke, childCount: 1 }),
      textOp("t", "a", [run_]),
    ]);
    const id = variableNamed(f, "color/card").id;
    const runFill = root.children[0].ranges.find((x: any) => x.m === "setRangeFills").v[0];
    for (const paint of [root.fills[0], root.strokes[0], runFill]) {
      expect(paint.boundVariables.color.id).toBe(id);
      expect(paint.opacity).toBe(1);
    }
  });

  test("a gradient's stops bind one by one, even where no style holds the gradient", async () => {
    const fills = [
      {
        ...gradientPaint,
        stops: [
          { position: 0, color: WHITE, colorKey: card.key },
          { position: 1, color: { ...BLACK, a: 1 } },
        ],
      },
    ];
    const { f, root } = await layered([frame("a", null, { fills })]);
    const [first, second] = root.fills[0].gradientStops;
    expect(first.boundVariables.color.id).toBe(variableNamed(f, "color/card").id);
    expect(second.boundVariables).toBeUndefined();
  });

  test("a paint whose binding fails keeps its captured opacity", async () => {
    const fills = [{ type: "SOLID", color: BLACK, opacity: 0.5, colorKey: card.key }];
    const { root, r } = await layered([frame("a", null, { fills })], {
      failTokens: ["setBoundVariableForPaint"],
    });
    expect(root.fills[0].boundVariables).toBeUndefined();
    expect(root.fills[0].opacity).toBe(0.5);
    expect(r.tokenFailures).toBe(1);
  });

  test("a frame whose shadows match an effect style links it and sets no loose effects", async () => {
    const { f, root } = await layered([
      frame("a", null, { effects: [shadow], effectStyleKey: "shadow:sm" }),
    ]);
    const [style] = [...f.tokens.effectStyles.values()];
    expect(root.effectStyleId).toBe(style.id);
    expect(root.effects).toBe(style.effects);
  });

  test("a frame whose effect style is missing keeps its effects loose", async () => {
    const { root } = await layered([
      frame("a", null, { effects: [shadow], effectStyleKey: "shadow:nothing" }),
    ]);
    expect(root.effectStyleId).toBeUndefined();
    expect(root.effects).toHaveLength(1);
    expect(root.effects[0].radius).toBe(2);
  });

  test("a frame whose effect style won't link keeps its effects loose", async () => {
    const { root, r } = await layered(
      [frame("a", null, { effects: [shadow], effectStyleKey: "shadow:sm" })],
      { failTokens: ["setEffectStyleIdAsync"] }
    );
    expect(root.effectStyleId).toBeUndefined();
    expect(root.effects).toHaveLength(1);
    expect(r.tokenFailures).toBe(1);
  });

  test("a gradient fill with a style links the paint style", async () => {
    const fills = [{ ...gradientPaint, gradientStyleKey: "gradient:1" }];
    const { f, root } = await layered([frame("a", null, { fills })]);
    const [style] = [...f.tokens.paintStyles.values()];
    expect(root.fillStyleId).toBe(style.id);
  });

  test("a raw color links to the user's matching paint style; a bound one stays bound", async () => {
    const INK = { r: 0.2, g: 0.4, b: 0.6 };
    const styled = {
      ...plan,
      layers: {
        ...layers,
        styleColors: [{ key: "paint:#336699", rgba: { ...INK, a: 1 }, uses: 3 }],
      },
    };
    const raw = [{ type: "SOLID", color: INK, opacity: 1, colorKey: "paint:#336699" }];
    const bound = [{ type: "SOLID", color: WHITE, opacity: 1, colorKey: card.key }];
    const run_ = { ...run(0, 5, inter), color: INK, colorKey: "paint:#336699" };
    const setup = (useLocalStyles: boolean) => {
      const f = fakeFigma();
      const ink = f.tokens.seedPaintStyle("Ink", [
        { type: "SOLID", color: INK, opacity: 1, blendMode: "NORMAL", visible: true },
      ]);
      // A paint style of the card's color too: the variable still wins.
      f.tokens.seedPaintStyle("Paper", [{ type: "SOLID", color: WHITE, opacity: 1 }]);
      return { f, ink, useLocalStyles };
    };
    for (const on of [true, false]) {
      const { f, ink } = setup(on);
      const a = createApplier(f.figma);
      await a.begin(meta);
      await a.importTokens(styled, { ...DEFAULT_IMPORT_OPTIONS, useLocalStyles: on });
      await a.applyBatch([
        frame("a", null, { fills: raw, childCount: 2 }),
        frame("b", "a", { fills: bound }),
        textOp("t", "a", [run_]),
      ]);
      const r = await a.end();
      const root = f.node(r.rootId);
      expect(root.fillStyleId).toBe(on ? ink.id : undefined);
      const text = root.children[1];
      const linked = (text.ranges ?? []).find((x: any) => x.m === "setRangeFillStyleIdAsync");
      expect(linked?.v).toBe(on ? ink.id : undefined);
      expect(root.children[0].fillStyleId).toBeUndefined();
      expect(root.children[0].fills[0].boundVariables.color.id).toBe(
        variableNamed(f, "color/card").id
      );
      expect(r.stylesReused).toBe(on ? 1 : 0);
    }
  });

  test("a page captured in Light, the collection's default, sets no mode, so the page's applies", async () => {
    const { f, root } = await layered([frame("a", null, { childCount: 1 }), frame("b", "a")]);
    const theme = collectionNamed(f, "Color Mode");
    const light = theme.modes.find((m: { name: string }) => m.name === "Light").modeId;
    expect(theme.defaultModeId).toBe(light);
    expect(root.explicitModes).toEqual({});
    expect(root.children[0].explicitModes).toEqual({});
  });

  test("a page captured in Dark opens on Color Mode's Dark mode", async () => {
    const dark = { ...plan, layers: { ...layers, activeMode: "Dark" } };
    const { f, root } = await layered([frame("a")], {}, true, dark);
    const theme = collectionNamed(f, "Color Mode");
    const mode = theme.modes.find((m: { name: string }) => m.name === "Dark").modeId;
    expect(root.explicitModes).toEqual({ [theme.id]: mode });
  });

  test("an active mode the file had no room for opens on Light, the default, so sets none", async () => {
    const sepia = { ...plan, layers: { ...layers, activeMode: "Sepia" } };
    const { root } = await layered([frame("a")], {}, true, sepia);
    expect(root.explicitModes).toEqual({});
  });

  test("a refused opening mode counts and the page still imports", async () => {
    const dark = { ...plan, layers: { ...layers, activeMode: "Dark" } };
    const { root, r } = await layered([frame("a")], { failExplicitMode: true }, true, dark);
    expect(root.explicitModes).toEqual({});
    expect(r.tokenFailures).toBe(1);
  });

  test("with tokens off nothing is bound", async () => {
    const fills = [{ type: "SOLID", color: BLACK, opacity: 0.5, colorKey: card.key }];
    const { f, root } = await layered(
      [
        frame("a", null, {
          fills,
          radiusKeys: allKeys,
          effects: [shadow],
          effectStyleKey: "shadow:sm",
        }),
      ],
      {},
      false
    );
    expect(f.tokens.variables.size).toBe(0);
    expect(root.boundVariables).toBeUndefined();
    expect(root.fills[0]).toEqual({ type: "SOLID", color: BLACK, opacity: 0.5 });
    expect(root.effectStyleId).toBeUndefined();
    expect(root.effects).toHaveLength(1);
    expect(root.explicitModes).toEqual({});
  });
});

describe("a device set", () => {
  type Rgba = { r: number; g: number; b: number; a: number };
  const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
  const NIGHT: Rgba = { r: 0.125, g: 0.125, b: 0.25, a: 1 };
  const base = { description: "", scopes: ["ALL_SCOPES"] };
  const paper: PlanVariable = {
    ...base,
    key: "palette:white",
    name: "white",
    collection: "palette",
    type: "COLOR",
    values: [WHITE],
  };
  const night: PlanVariable = { ...paper, key: "palette:night", name: "night", values: [NIGHT] };
  const deviceWidth: PlanVariable = {
    ...base,
    key: "device:device/width",
    name: "device/width",
    collection: "device",
    type: "FLOAT",
    values: [1440, 768, 390],
  };
  const minWidth: PlanVariable = {
    ...base,
    key: "breakpoint:breakpoint/min-width",
    name: "breakpoint/min-width",
    collection: "breakpoint",
    type: "FLOAT",
    values: [0, 768, 1024],
  };
  const gap: PlanVariable = {
    ...minWidth,
    key: "breakpoint:gap",
    name: "gap",
    values: [16, 24, 32],
  };
  const modeCard: PlanVariable = {
    ...base,
    key: "colorMode:card",
    name: "card",
    collection: "colorMode",
    type: "COLOR",
    values: [{ alias: paper.key }, { alias: night.key }],
  };
  const card: PlanVariable = {
    ...modeCard,
    key: "theme:color/card",
    name: "color/card",
    collection: "theme",
    values: [{ alias: modeCard.key }],
  };
  const themeGap: PlanVariable = {
    ...gap,
    key: "theme:spacing/gap",
    name: "spacing/gap",
    collection: "theme",
    values: [{ alias: gap.key }],
  };
  const layers: PlanLayers = {
    hostname: "example.com",
    modes: ["Light", "Dark"],
    themeSource: "site",
    collections: [
      { kind: "palette", name: "Palette", modes: ["Base"] },
      { kind: "device", name: "Device", modes: ["Desktop", "Tablet", "Phone"] },
      { kind: "breakpoint", name: "Breakpoint", modes: ["base", "md", "lg"] },
      { kind: "colorMode", name: "Color Mode", modes: ["Light", "Dark"] },
      { kind: "theme", name: "Theme", modes: ["Default"] },
    ],
    variables: [paper, night, deviceWidth, minWidth, gap, modeCard, card, themeGap],
    effectStyles: [],
    gradientStyles: [],
    notes: { twins: [], inferred: [], droppedPrimitives: 0 },
  };
  // As the mapper gives them, without breakpoints: no Breakpoint collection, and Theme reads raw.
  const flat: PlanLayers = {
    ...layers,
    collections: layers.collections.filter((c) => c.kind !== "breakpoint"),
    variables: [paper, night, deviceWidth, modeCard, card],
  };
  const DEVICES = [
    { device: "Desktop", breakpoint: "lg", w: 1440 },
    { device: "Tablet", breakpoint: "md", w: 768 },
    { device: "Phone", breakpoint: "base", w: 390 },
  ];
  const fills = [{ type: "SOLID", color: WHITE, opacity: 1, colorKey: card.key }];
  const TITLE = "Pricing | Acme";

  type Run = {
    placement?: "new-page" | "current-page" | "file-structure";
    plan?: PlanLayers;
    /** `label` names the frame's kind (its device page), when it isn't the Device mode's name. */
    devices?: { device: string; breakpoint: string | null; w: number; label?: string }[];
    /** Cancels after this many devices have begun, before that one ends. */
    cancelAt?: number;
    /** Per device, the site page it is of. */
    pages?: { index: number; name: string }[];
    /** Devices that begin but never end, as a frame whose import failed. */
    failing?: number[];
    /** Per device, the site page its inner layer links to. */
    links?: (number | undefined)[];
    /** Per device, ops to build after its own: mains first, then what uses them. */
    more?: (index: number) => PlanOp[];
    /** Shared mains every device brings, by key, made once on the widest frame's modes. */
    shared?: string[];
    /** Which of the shared mains are icons. */
    sharedIcons?: string[];
  };
  async function importDevices(f: ReturnType<typeof fakeFigma>, run_: Run = {}) {
    const plan = run_.plan ?? layers;
    const a = createApplier(f.figma);
    await a.beginDeviceSet({
      name: TITLE,
      layers: plan,
      options: DEFAULT_IMPORT_OPTIONS,
      placement: run_.placement ?? "current-page",
    });
    for (const [index, d] of (run_.devices ?? DEVICES).entries()) {
      const onPage = run_.pages?.[index];
      await a.begin({
        ...meta,
        name: onPage?.name ?? TITLE,
        version: { index, label: ("label" in d && d.label) || d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
        ...(onPage ? { page: onPage } : {}),
        ...(run_.shared
          ? {
              components: {
                keys: run_.shared,
                device: { mode: "Desktop", breakpoint: "lg" },
                ...(run_.sharedIcons ? { icons: run_.sharedIcons } : {}),
              },
            }
          : {}),
      });
      await a.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers: plan },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch([
        frame("a", null, { w: d.w, h: 800, fills, childCount: 1 }),
        frame("b", "a", {
          fills,
          layout: { mode: "NONE" },
          ...(run_.links?.[index] !== undefined ? { linkPage: run_.links[index] } : {}),
        }),
        ...(run_.more?.(index) ?? []),
      ]);
      if (run_.cancelAt === index) {
        await a.cancel();
        return { a, r: null };
      }
      if (run_.failing?.includes(index)) continue;
      await a.end();
    }
    return { a, r: await a.endSet() };
  }
  const collections = (f: ReturnType<typeof fakeFigma>): any[] => [
    ...f.tokens.collections.values(),
  ];
  const collectionNamed = (f: ReturnType<typeof fakeFigma>, name: string): any =>
    collections(f).find((c) => c.name === name);
  const modeIn = (c: any, name: string) =>
    c.modes.find((m: { name: string }) => m.name === name)?.modeId;
  const sectionOf = (f: ReturnType<typeof fakeFigma>): FakeNode =>
    f.created.find((n) => n.type === "SECTION" && n.name === TITLE) as FakeNode;
  const themeVariable = (f: ReturnType<typeof fakeFigma>, name: string): any =>
    [...f.tokens.variables.values()].find(
      (v) => v.name === name && v.variableCollectionId === collectionNamed(f, "Theme")?.id
    );

  test("puts one frame per device side by side in one section on the current page", async () => {
    const f = fakeFigma();
    const { r } = await importDevices(f);
    const section = sectionOf(f);
    expect(section.parent).toBe(f.page);
    const frames = section.children;
    expect(frames.map((n: FakeNode) => n.name)).toEqual([
      `${TITLE} — Desktop`,
      `${TITLE} — Tablet`,
      `${TITLE} — Phone`,
    ]);
    expect(r?.rootIds).toEqual(frames.map((n: FakeNode) => n.id));
    expect(r?.plainVersions).toEqual([]);
    for (const [i, n] of frames.entries()) {
      expect(n.width).toBe(DEVICES[i]?.w as number);
      expect(n.y).toBe(frames[0].y);
      if (i > 0) expect(n.x).toBe(frames[i - 1].x + frames[i - 1].width + 200);
    }
    const last = frames[2];
    expect(section.width).toBeGreaterThanOrEqual(last.x + last.width);
    expect(section.height).toBeGreaterThanOrEqual(last.y + last.height);
    expect(f.page.selection).toEqual([section]);
    expect(f.pages).toHaveLength(1);
  });

  describe("the File structure placement", () => {
    const HOME = { index: 0, name: "Home" };
    const PRICING = { index: 1, name: "Pricing" };
    const [DESKTOP, , PHONE] = DEVICES as [(typeof DEVICES)[0], unknown, (typeof DEVICES)[0]];
    const laptop = { ...DESKTOP, label: "Laptop" };
    const phone = { ...PHONE, label: "Phone portrait" };
    const responsive = { ...DESKTOP, label: "Responsive" };
    const SITE = {
      placement: "file-structure" as const,
      devices: [laptop, phone, responsive, laptop, phone, responsive],
      pages: [HOME, HOME, HOME, PRICING, PRICING, PRICING],
    };
    const pageNamed = (f: ReturnType<typeof fakeFigma>, name: string): FakeNode =>
      f.pages.find((p: FakeNode) => p.name === name) as FakeNode;
    /** A page the file already has, holding one frame 500 high and a flow of its own. */
    const existing = async (f: ReturnType<typeof fakeFigma>, name: string) => {
      const p = f.figma.createPage() as unknown as FakeNode;
      p.name = name;
      await p.loadAsync();
      const mine = f.figma.createFrame() as unknown as FakeNode;
      p.appendChild(mine);
      mine.resize(300, 500);
      p.flowStartingPoints = [{ nodeId: mine.id, name: "Mine" }];
      return { p, mine };
    };

    test("each frame goes on its device's page, a section per site page, with a flow per page", async () => {
      const f = fakeFigma();
      const { r } = await importDevices(f, { ...SITE, links: [1, undefined, undefined, 0] });
      expect(f.pages.map((p: FakeNode) => p.name)).toEqual([
        "Page 1",
        "PROTOTYPE",
        "↔️ Responsive",
        "💻 Laptop",
        "📱 Phone Portrait",
      ]);
      expect(f.page.children).toHaveLength(0);
      const onLaptop = pageNamed(f, "💻 Laptop").children as FakeNode[];
      const [home, pricing] = onLaptop.filter((n) => n.type === "SECTION");
      expect([home?.name, pricing?.name]).toEqual(["Home", "Pricing"]);
      expect(home.children.map((n: FakeNode) => n.name)).toEqual(["Home — Laptop"]);
      expect(pricing.x).toBe(home.x + home.width + 200);
      expect(pricing.y).toBe(home.y);
      for (const name of ["📱 Phone Portrait", "↔️ Responsive"]) {
        const boxes = (pageNamed(f, name).children as FakeNode[]).filter(
          (n) => n.type === "SECTION"
        );
        expect(boxes.map((b) => b.name)).toEqual(["Home", "Pricing"]);
      }
      // A link stays on its page: Laptop to Laptop.
      const homeFrame = home.children[0];
      expect(homeFrame.children[0].reactions[0].actions[0].destinationId).toBe(
        pricing.children[0].id
      );
      expect(r?.links).toEqual({ made: 2, failed: 0 });
      expect(pageNamed(f, "💻 Laptop").flowStartingPoints).toEqual([
        { nodeId: homeFrame.id, name: `${TITLE} — Laptop` },
      ]);
      expect(pageNamed(f, "↔️ Responsive").flowStartingPoints[0].name).toBe(`${TITLE} — Responsive`);
      // The user stays on the page they were on.
      expect(f.figma.currentPage as unknown).toBe(f.page);
      expect(r?.rootIds).toHaveLength(6);
    });

    test("on a page that already holds frames, the new row goes below; theirs and its flow stay", async () => {
      const f = fakeFigma();
      const { p, mine } = await existing(f, "Laptop");
      await importDevices(f, SITE);
      const boxes = (p.children as FakeNode[]).filter((n) => n.type === "SECTION");
      expect(boxes.map((b) => b.y)).toEqual([700, 700]);
      expect(mine.parent).toBe(p);
      expect([mine.x, mine.y, mine.height]).toEqual([0, 0, 500]);
      expect(p.flowStartingPoints[0]).toEqual({ nodeId: mine.id, name: "Mine" });
      expect(p.flowStartingPoints).toHaveLength(2);
      // Matched by name, emoji or not: no second Laptop page.
      expect(f.pages.filter((x: FakeNode) => /laptop/i.test(x.name))).toHaveLength(1);
    });

    test("a second import adds a row below the first on each page, and keeps its flows", async () => {
      const f = fakeFigma();
      await importDevices(f, SITE);
      const laptopPage = pageNamed(f, "💻 Laptop");
      const firstRow = (laptopPage.children as FakeNode[]).map((n) => n.y + n.height);
      await importDevices(f, SITE);
      const boxes = (laptopPage.children as FakeNode[]).filter((n) => n.type === "SECTION");
      expect(boxes).toHaveLength(4);
      expect(boxes[2]?.y).toBeGreaterThan(Math.max(...firstRow));
      expect(laptopPage.flowStartingPoints).toHaveLength(2);
      expect(f.pages.filter((x: FakeNode) => x.name === "💻 Laptop")).toHaveLength(1);
    });

    test("a cancel takes back what it made on every page, and the pages it made", async () => {
      const f = fakeFigma();
      const { p, mine } = await existing(f, "💻 Laptop");
      await importDevices(f, { ...SITE, cancelAt: 1 });
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1", "💻 Laptop"]);
      expect(p.children).toEqual([mine]);
      expect(p.flowStartingPoints).toEqual([{ nodeId: mine.id, name: "Mine" }]);
      expect(f.figma.currentPage as unknown).toBe(f.page);
    });

    test("a cancel while a page it makes is loading takes that page back too", async () => {
      const f = fakeFigma();
      let release: (() => void) | undefined;
      f.hold("page.loadAsync", (done) => {
        release = done;
      });
      const a = createApplier(f.figma);
      await a.beginDeviceSet({
        name: TITLE,
        layers,
        options: DEFAULT_IMPORT_OPTIONS,
        placement: "file-structure",
      });
      const begun = a.begin({
        ...meta,
        name: TITLE,
        version: { index: 0, label: "Laptop" },
        device: { mode: "Desktop", breakpoint: "lg" },
      });
      for (let i = 0; i < 50 && !release; i++) await new Promise((r) => setTimeout(r, 0));
      expect(release).toBeDefined();
      await a.cancel();
      f.hold("page.loadAsync", null);
      release?.();
      await begun.catch(() => {});
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1"]);
    });

    test("a device whose frame failed leaves no page of its own", async () => {
      const f = fakeFigma();
      await importDevices(f, {
        placement: "file-structure",
        devices: [laptop, phone],
        failing: [1],
      });
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1", "PROTOTYPE", "💻 Laptop"]);
    });

    test("when the first frame fails, the shared mains still reach the Components page", async () => {
      const f = fakeFigma();
      const { p, mine } = await existing(f, "💻 Laptop");
      const key = "component:Tile";
      const main = frame(`${key}/n`, null, {
        name: "Tile",
        w: 80,
        h: 80,
        component: { key, name: "Tile" },
      });
      await importDevices(f, {
        placement: "file-structure",
        devices: [laptop, phone],
        failing: [0],
        shared: [key],
        more: () => [main],
      });
      // Laptop's frame failed: its page keeps only what it held.
      expect(p.children).toEqual([mine]);
      const onComponents = (pageNamed(f, "🧩 Components")?.children ?? []) as FakeNode[];
      expect(onComponents.map((n) => n.name)).toEqual([`${TITLE} components`]);
      expect(onComponents[0]?.children.map((n: FakeNode) => n.name)).toEqual(["Tile"]);
    });

    const TILE = "component:Tile";
    const ICON = "component:Icon/arrow";
    const mainOp = (key: string, name: string) =>
      frame(`${key}/n`, null, { name, w: 80, h: 80, component: { key, name } });
    const useOf = (key: string, id: string): PlanOp =>
      ({
        op: "instance",
        id,
        parent: "a",
        name: id,
        x: 0,
        y: 0,
        w: 80,
        h: 80,
        key,
        resize: false,
        overrides: [],
      }) as unknown as PlanOp;
    const withMains = (keys: string[], icons: string[], devices = [laptop, phone]) => ({
      placement: "file-structure" as const,
      devices,
      shared: keys,
      sharedIcons: icons,
      more: () => [
        ...keys.map((k) => mainOp(k, k === ICON ? "Arrow" : "Tile")),
        ...keys.map((k, n) => useOf(k, `use${n}`)),
      ],
    });
    const sectionsOn = (f: ReturnType<typeof fakeFigma>, name: string) =>
      ((pageNamed(f, name)?.children ?? []) as FakeNode[]).filter((n) => n.type === "SECTION");

    test("shared mains go on the Components page and icons on the Icons page", async () => {
      const f = fakeFigma();
      await importDevices(f, withMains([TILE, ICON], [ICON]));
      expect(f.pages.map((p: FakeNode) => p.name)).toEqual([
        "Page 1",
        "PROTOTYPE",
        "💻 Laptop",
        "📱 Phone Portrait",
        "---",
        "ELEMENTS",
        "🧩 Components",
        "⚛️ Icons",
      ]);
      const [mains] = sectionsOn(f, "🧩 Components");
      const [icons] = sectionsOn(f, "⚛️ Icons");
      expect(mains?.name).toBe(`${TITLE} components`);
      expect(icons?.name).toBe(`${TITLE} icons`);
      expect(mains?.children.map((n: FakeNode) => n.name)).toEqual(["Tile"]);
      expect(icons?.children.map((n: FakeNode) => n.name)).toEqual(["Arrow"]);
      // The frames' instances use them, on every device page.
      const laptopFrame = sectionsOn(f, "💻 Laptop")[0]?.children[0] as FakeNode;
      const used = (laptopFrame.children as FakeNode[]).filter((n) => n.type === "INSTANCE");
      expect(used.map((n) => (n.main as FakeNode).name).sort()).toEqual(["Arrow", "Tile"]);
      expect(sectionsOn(f, "💻 Laptop")).toHaveLength(1);
    });

    test("a swap property still offers the import's icons, though they sit on the Icons page", async () => {
      const f = fakeFigma();
      const BTN = "component:Btn";
      const A = "icon:a";
      const btn = frame(`${BTN}/n`, null, {
        name: "Btn",
        w: 80,
        h: 30,
        childCount: 1,
        component: {
          key: BTN,
          name: "Btn",
          properties: [{ type: "INSTANCE_SWAP", name: "Icon", path: [0], default: A }],
        },
      });
      const inner = { ...(useOf(A, "btn-i") as object), parent: `${BTN}/n` } as PlanOp;
      await importDevices(f, {
        placement: "file-structure",
        devices: [laptop, phone],
        shared: [A, BTN],
        sharedIcons: [A],
        more: () => [mainOp(A, "Plus"), btn, inner, useOf(BTN, "use0")],
      });
      const [mains] = sectionsOn(f, "🧩 Components");
      const main = ((mains?.children ?? []) as FakeNode[]).find(
        (n) => n.name === "Btn"
      ) as FakeNode;
      const defs = Object.values(main.componentPropertyDefinitions ?? {}) as {
        type: string;
        preferredValues?: { key: string }[];
      }[];
      const swap = defs.find((d) => d.type === "INSTANCE_SWAP");
      expect(swap?.preferredValues?.map((v) => v.key)).toEqual([f.frame("Plus").key]);
    });

    test("a shared main's Hover variant is made on the Components page, though it isn't open", async () => {
      const f = fakeFigma();
      const hovered = frame(`${TILE}/n`, null, {
        name: "Tile",
        w: 80,
        h: 80,
        component: {
          key: TILE,
          name: "Tile",
          hover: [
            { path: [], fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 1 }, opacity: 1 }] },
          ],
        },
      });
      const { r } = await importDevices(f, {
        placement: "file-structure",
        devices: [laptop, phone],
        shared: [TILE],
        sharedIcons: [],
        more: () => [hovered, useOf(TILE, "use0")],
      });
      const [mains] = sectionsOn(f, "🧩 Components");
      const set = (mains?.children as FakeNode[] | undefined)?.find(
        (n) => n.type === "COMPONENT_SET"
      );
      expect(set?.children.map((n: FakeNode) => n.name)).toEqual(["State=Default", "State=Hover"]);
      expect(r?.components?.notes.some((n) => /couldn't/.test(n)) ?? false).toBe(false);
      // Nothing was left on the page that was open.
      expect(f.page.children).toHaveLength(0);
    });

    test("with only icons there is no Components page", async () => {
      const f = fakeFigma();
      await importDevices(f, withMains([ICON], [ICON]));
      expect(pageNamed(f, "🧩 Components")).toBeUndefined();
      expect(sectionsOn(f, "⚛️ Icons")).toHaveLength(1);
    });

    test("on a Components page with the user's own, the section goes below; theirs stay", async () => {
      const f = fakeFigma();
      const { p, mine } = await existing(f, "Components");
      await importDevices(f, withMains([TILE], []));
      const boxes = (p.children as FakeNode[]).filter((n) => n.type === "SECTION");
      expect(boxes).toHaveLength(1);
      expect(boxes[0]?.y).toBeGreaterThanOrEqual(700);
      expect(mine.parent).toBe(p);
      expect(f.pages.filter((x: FakeNode) => /components/i.test(x.name))).toHaveLength(1);
    });

    test("a cancel takes back the Components and Icons pages it made", async () => {
      const f = fakeFigma();
      await importDevices(f, { ...withMains([TILE, ICON], [ICON]), cancelAt: 1 });
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1"]);
    });

    test("a second import adds its section below the first on the one Components page", async () => {
      const f = fakeFigma();
      await importDevices(f, withMains([TILE], []));
      await importDevices(f, withMains([TILE], []));
      // Each import adds its own section, the second below the first, on the one page.
      const [first, second] = sectionsOn(f, "🧩 Components");
      expect(sectionsOn(f, "🧩 Components")).toHaveLength(2);
      expect(second?.y).toBeGreaterThan((first?.y ?? 0) + (first?.height ?? 0));
      expect(f.pages.filter((x: FakeNode) => x.name === "🧩 Components")).toHaveLength(1);
    });

    /** A lone import of one frame, with `filePage` when given. */
    const lone = async (f: ReturnType<typeof fakeFigma>, filePage?: string, cancel = false) => {
      const a = createApplier(f.figma);
      await a.begin({ ...meta, name: TITLE, ...(filePage ? { filePage } : {}) });
      await a.applyBatch([frame("a", null, { w: 300, h: 400, fills })]);
      if (cancel) {
        await a.cancel();
        for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
        return null;
      }
      return a.end();
    };

    test("a lone capture goes on its device's page, a second one below it", async () => {
      const f = fakeFigma();
      const r = await lone(f, "Laptop");
      const p = pageNamed(f, "💻 Laptop");
      expect(f.page.children).toHaveLength(0);
      expect(f.node(r?.rootId as string).parent).toBe(p);
      expect(f.node(r?.rootId as string).y).toBe(0);
      const second = await lone(f, "Laptop");
      expect(f.node(second?.rootId as string).y).toBe(400 + 200);
      expect(f.figma.currentPage as unknown).toBe(f.page);
    });

    test("a cancelled lone capture takes back the pages it made", async () => {
      const f = fakeFigma();
      await lone(f, "Laptop", true);
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1"]);
    });

    test("a cancel while a lone capture's page is loading takes that page back", async () => {
      const f = fakeFigma();
      let release: (() => void) | undefined;
      f.hold("page.loadAsync", (done) => {
        release = done;
      });
      const a = createApplier(f.figma);
      const begun = a.begin({ ...meta, name: TITLE, filePage: "Laptop" });
      for (let i = 0; i < 50 && !release; i++) await new Promise((r) => setTimeout(r, 0));
      expect(release).toBeDefined();
      await a.cancel();
      f.hold("page.loadAsync", null);
      release?.();
      await begun.catch(() => {});
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
      expect(f.pages.map((x: FakeNode) => x.name)).toEqual(["Page 1"]);
    });

    test("a lone capture of a device with no page, or with none named, stays on the open page", async () => {
      for (const filePage of ["Kiosk", undefined]) {
        const f = fakeFigma();
        const r = await lone(f, filePage);
        expect(f.node(r?.rootId as string).parent).toBe(f.page);
        expect(f.pages).toHaveLength(1);
      }
    });

    /** A File structure set: one Laptop frame, then the Palette page with a column on Dark. */
    async function withPalette(f: ReturnType<typeof fakeFigma>, cancel = false) {
      const a = createApplier(f.figma);
      await a.beginDeviceSet({
        name: TITLE,
        layers,
        options: DEFAULT_IMPORT_OPTIONS,
        placement: "file-structure",
      });
      const members = [
        { label: "Laptop", elementPage: undefined },
        { label: "🎨 Palette", elementPage: "🎨 Palette" },
      ];
      for (const [index, m] of members.entries()) {
        await a.begin({
          ...meta,
          name: TITLE,
          version: { index, label: m.label },
          device: { mode: "Desktop", breakpoint: "lg" },
          ...(m.elementPage ? { elementPage: m.elementPage } : {}),
        });
        await a.importTokens(
          { textStyles: [], colors: [], collection: "example.com", layers },
          DEFAULT_IMPORT_OPTIONS
        );
        await a.applyBatch([
          frame("a", null, { w: 300, h: 300, fills, childCount: 1 }),
          frame("b", "a", {
            fills,
            layout: { mode: "NONE" },
            ...(m.elementPage ? { modes: [{ collection: "colorMode", mode: "Dark" }] } : {}),
          }),
        ]);
        if (cancel && m.elementPage) {
          await a.cancel();
          for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
          return null;
        }
        await a.end();
      }
      return a.endSet();
    }

    test("an element page builds on its page, gets no flow, and a column takes its own mode", async () => {
      const f = fakeFigma();
      await withPalette(f);
      expect(f.pages.map((p: FakeNode) => p.name)).toEqual([
        "Page 1",
        "PROTOTYPE",
        "💻 Laptop",
        "---",
        "ELEMENTS",
        "🎨 Palette",
      ]);
      const palette = pageNamed(f, "🎨 Palette");
      const box = (palette.children as FakeNode[]).find((n) => n.type === "SECTION") as FakeNode;
      const column = (box.children[0] as FakeNode).children[0] as FakeNode;
      const colorMode = collectionNamed(f, "Color Mode");
      expect(column.explicitModes[colorMode.id]).toBe(modeIn(colorMode, "Dark"));
      expect(palette.flowStartingPoints).toEqual([]);
      expect(pageNamed(f, "💻 Laptop").flowStartingPoints).toHaveLength(1);
    });

    test("a cancel during an element page takes back its page and labels", async () => {
      const f = fakeFigma();
      await withPalette(f, true);
      expect(f.pages.map((p: FakeNode) => p.name)).toEqual(["Page 1"]);
    });

    test("a frame whose kind has no page of its own stays on the page that was open", async () => {
      const f = fakeFigma();
      await importDevices(f, {
        placement: "file-structure",
        devices: [{ ...DESKTOP, label: "Kiosk" }],
      });
      const boxes = (f.page.children as FakeNode[]).filter((n) => n.type === "SECTION");
      expect(boxes).toHaveLength(1);
      expect(f.pages).toHaveLength(1);
    });
  });

  describe("a site's pages", () => {
    const SITE_DEVICES = [DEVICES[0], DEVICES[2], DEVICES[0], DEVICES[2]] as typeof DEVICES;
    const HOME = { index: 0, name: "Home" };
    const PRICING = { index: 1, name: "Pricing" };
    const sections = (f: ReturnType<typeof fakeFigma>) =>
      f.created.filter((n) => n.type === "SECTION" && !n.removed && n.parent === f.page);

    test("each page gets a section of its own, side by side in the run's order", async () => {
      const f = fakeFigma();
      const { r } = await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
      });
      const [home, pricing] = sections(f);
      expect(sections(f).map((n) => n.name)).toEqual(["Home", "Pricing"]);
      expect(home.children.map((n: FakeNode) => n.name)).toEqual([
        "Home — Desktop",
        "Home — Phone",
      ]);
      expect(pricing.children.map((n: FakeNode) => n.name)).toEqual([
        "Pricing — Desktop",
        "Pricing — Phone",
      ]);
      expect(pricing.x).toBe(home.x + home.width + 200);
      expect(pricing.y).toBe(home.y);
      expect(pricing.children[0].x).toBe(home.children[0].x);
      const last = pricing.children[1];
      expect(pricing.width).toBeGreaterThanOrEqual(last.x + last.width);
      expect(r?.rootIds).toHaveLength(4);
      expect(f.page.selection).toEqual([home, pricing]);
      // Every section reads the set's Device and Breakpoint modes through its frames.
      const device = collectionNamed(f, "Device");
      expect(pricing.children[1].explicitModes[device.id]).toBe(modeIn(device, "Phone"));
    });

    test("a page whose frames all fail leaves no section; the others stay", async () => {
      const f = fakeFigma();
      const { r } = await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        failing: [0, 1],
      });
      expect(sections(f).map((n) => n.name)).toEqual(["Pricing"]);
      expect(r?.rootIds).toHaveLength(2);
    });

    test("a link navigates to the target page's frame of the same kind; pages are flows", async () => {
      const f = fakeFigma();
      // A flow the file had stays; the ones Figma gives the new frames for their clicks give way.
      f.page.flowStartingPoints = [{ nodeId: "old", name: "Mine" }];
      const { r } = await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        links: [1, undefined, undefined, 0],
      });
      const [home, pricing] = sections(f);
      const linkIn = (frame: FakeNode) => frame.children[0];
      const [homeDesktop, homePhone] = home.children;
      const [pricingDesktop, pricingPhone] = pricing.children;
      expect(linkIn(homeDesktop).reactions).toEqual([
        {
          trigger: { type: "ON_CLICK" },
          actions: [
            {
              type: "NODE",
              destinationId: pricingDesktop.id,
              navigation: "NAVIGATE",
              transition: null,
              preserveScrollPosition: false,
            },
          ],
        },
      ]);
      expect(linkIn(pricingPhone).reactions[0].actions[0].destinationId).toBe(homePhone.id);
      expect(linkIn(homePhone).reactions).toEqual([]);
      expect(r?.links).toEqual({ made: 2, failed: 0 });
      expect(f.page.flowStartingPoints).toEqual([
        { nodeId: "old", name: "Mine" },
        { nodeId: homeDesktop.id, name: "Home" },
        { nodeId: pricingDesktop.id, name: "Pricing" },
      ]);
    });

    test("a link whose target frame failed, or that Figma refuses, is counted", async () => {
      const missing = fakeFigma();
      const { r } = await importDevices(missing, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        links: [1, undefined, undefined, undefined],
        failing: [2],
      });
      const [missingHome] = sections(missing);
      const linkName = missingHome.children[0].children[0].name;
      expect(r?.links).toEqual({
        made: 0,
        failed: 1,
        failures: [
          {
            frame: missingHome.children[0].name,
            layer: linkName,
            page: "Pricing",
            reason: "no-frame",
          },
        ],
      });
      const refused = fakeFigma({ reactionsThrow: true });
      const second = await importDevices(refused, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        links: [1, undefined, undefined, 0],
      });
      const [home, pricing] = sections(refused);
      expect(second.r?.links).toEqual({
        made: 0,
        failed: 2,
        failures: [
          {
            frame: home.children[0].name,
            layer: home.children[0].children[0].name,
            page: "Pricing",
            reason: "refused",
          },
          {
            frame: pricing.children[1].name,
            layer: pricing.children[1].children[0].name,
            page: "Home",
            reason: "refused",
          },
        ],
      });
    });

    test("an instance link whose layer isn't there is counted, and the instance stays", async () => {
      const f = fakeFigma();
      const more = (index: number): PlanOp[] =>
        index === 0
          ? [
              frame("m/n", null, { fills, childCount: 1, component: { key: "m", name: "m" } }),
              frame("m/c", "m/n", { fills, layout: { mode: "NONE" } }),
              {
                op: "instance",
                id: "i",
                parent: "a",
                name: "i",
                x: 0,
                y: 0,
                w: 100,
                h: 100,
                key: "m",
                resize: false,
                overrides: [],
                links: [
                  { path: [3], url: "https://site.test/pricing", page: 1 },
                  { path: [0], url: "https://site.test/pricing", page: 1 },
                ],
              },
            ]
          : [];
      const { r } = await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        more,
      });
      const [home] = sections(f);
      const instance = home.children[0].children.find((n: FakeNode) => n.type === "INSTANCE");
      expect(instance).toBeDefined();
      expect(instance?.children[0].reactions).toHaveLength(1);
      expect(r?.links).toEqual({
        made: 1,
        failed: 1,
        failures: [
          {
            frame: home.children[0].name,
            layer: "a layer inside i",
            page: "Pricing",
            reason: "not-found",
          },
        ],
      });
    });

    test("an instance link survives Figma copying the instance's layers again", async () => {
      // Measured in Figma: a note or a mode set on a layer nested in an instance's content makes
      // Figma copy that content again, after the link's layer was found: the link goes on the copy.
      const f = fakeFigma({ recopiesNested: true });
      const more = (index: number): PlanOp[] =>
        index === 0
          ? [
              frame("n/n", null, { fills, childCount: 1, component: { key: "n", name: "n" } }),
              frame("n/c", "n/n", { fills, layout: { mode: "NONE" } }),
              frame("m/n", null, { fills, childCount: 1, component: { key: "m", name: "m" } }),
              {
                op: "instance",
                id: "m/i",
                parent: "m/n",
                name: "n",
                x: 0,
                y: 0,
                w: 100,
                h: 100,
                key: "n",
                resize: false,
                overrides: [],
              },
              {
                op: "instance",
                id: "i",
                parent: "a",
                name: "i",
                x: 0,
                y: 0,
                w: 100,
                h: 100,
                key: "m",
                resize: false,
                overrides: [],
                links: [{ path: [0, 0], url: "https://site.test/pricing", page: 1 }],
                a11yAt: [{ path: [0], notes: [{ category: "role", label: "Link: Pricing" }] }],
              },
            ]
          : [];
      const { r } = await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        more,
      });
      const [home] = sections(f);
      const instance = home.children[0].children.find((n: FakeNode) => n.type === "INSTANCE");
      expect(instance?.children[0].children[0].reactions).toHaveLength(1);
      expect(r?.links).toEqual({ made: 1, failed: 0 });
    });

    test("cancel on a later page takes back every section", async () => {
      const f = fakeFigma();
      await importDevices(f, {
        devices: SITE_DEVICES,
        pages: [HOME, HOME, PRICING, PRICING],
        cancelAt: 3,
      });
      expect(sections(f)).toEqual([]);
      expect(f.tokens.collections.size).toBe(0);
    });
  });

  test("each frame takes its Device and Breakpoint modes; a Light section stays on Auto", async () => {
    const f = fakeFigma();
    await importDevices(f);
    const device = collectionNamed(f, "Device");
    const breakpoint = collectionNamed(f, "Breakpoint");
    const colorMode = collectionNamed(f, "Color Mode");
    const section = sectionOf(f);
    for (const [i, n] of section.children.entries()) {
      const d = DEVICES[i] as (typeof DEVICES)[number];
      expect(n.explicitModes).toEqual({
        [device.id]: modeIn(device, d.device),
        [breakpoint.id]: modeIn(breakpoint, d.breakpoint),
      });
      expect(n.children[0].explicitModes).toEqual({});
    }
    // Light is Color Mode's default, so the section follows the page's mode.
    expect(colorMode.defaultModeId).toBe(modeIn(colorMode, "Light"));
    expect(section.explicitModes).toEqual({});
  });

  test("a page captured in Dark opens its section on Dark", async () => {
    const f = fakeFigma();
    await importDevices(f, { plan: { ...layers, activeMode: "Dark" } });
    const colorMode = collectionNamed(f, "Color Mode");
    expect(sectionOf(f).explicitModes).toEqual({ [colorMode.id]: modeIn(colorMode, "Dark") });
  });

  test("makes each collection once, and every frame binds to the same Theme variables", async () => {
    const f = fakeFigma();
    const { r } = await importDevices(f);
    expect(collections(f).map((c) => c.name)).toEqual([
      "Palette",
      "Device",
      "Breakpoint",
      "Color Mode",
      "Theme",
    ]);
    expect(f.tokens.variables.size).toBe(layers.variables.length);
    expect(r?.variablesCreated).toBe(layers.variables.length);
    expect(r?.variablesReused).toBe(0);
    const id = themeVariable(f, "color/card").id;
    for (const n of sectionOf(f).children) {
      expect(n.fills[0].boundVariables.color.id).toBe(id);
      expect(n.children[0].fills[0].boundVariables.color.id).toBe(id);
    }
  });

  test("the devices share their text styles: the first settles each, once", async () => {
    const f = fakeFigma();
    const body = {
      key: "body-key",
      name: "body/1",
      uses: 3,
      fontName: inter,
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: 0,
      decoration: "NONE" as const,
      textCase: "ORIGINAL" as const,
    };
    const a = createApplier(f.figma);
    await a.beginDeviceSet({
      name: TITLE,
      layers,
      options: DEFAULT_IMPORT_OPTIONS,
      placement: "current-page",
    });
    for (const [index, d] of DEVICES.entries()) {
      await a.begin({
        ...meta,
        version: { index, label: d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
      });
      await a.importTokens(
        { textStyles: [body], colors: [], collection: "example.com", layers },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch([frame("a", null, { fills })]);
      await a.end();
    }
    const r = await a.endSet();
    expect(f.tokens.textStyles.size).toBe(1);
    expect(r.stylesCreated).toBe(1);
    expect(r.stylesReused).toBe(0);
    expect(r.variablesCreated).toBe(layers.variables.length);
  });

  test("a set without breakpoints sets no Breakpoint mode", async () => {
    const f = fakeFigma();
    const devices = DEVICES.map((d) => ({ ...d, breakpoint: null }));
    await importDevices(f, { plan: flat, devices });
    expect(collectionNamed(f, "Breakpoint")).toBeUndefined();
    const device = collectionNamed(f, "Device");
    for (const [i, n] of sectionOf(f).children.entries()) {
      expect(n.explicitModes).toEqual({ [device.id]: modeIn(device, DEVICES[i]?.device) });
    }
  });

  test("new-page puts the section on a new page named after the site, and opens it", async () => {
    const f = fakeFigma();
    await importDevices(f, { placement: "new-page" });
    expect(f.pages).toHaveLength(2);
    const made = f.pages[1] as FakeNode;
    expect(made.name).toBe("example.com");
    expect(sectionOf(f).parent).toBe(made);
    expect(made.children).toEqual([sectionOf(f)]);
    expect(f.figma.currentPage).toBe(made as unknown as PageNode);
    expect(made.selection).toEqual([sectionOf(f)]);
    expect(f.page.children.some((n: FakeNode) => n.type === "FRAME")).toBe(false);
  });

  test("new-page numbers the page when one is named after the site already", async () => {
    const f = fakeFigma();
    const first = await importDevices(f, { placement: "new-page" });
    expect(first.r?.rootIds).toHaveLength(3);
    await importDevices(f, { placement: "new-page" });
    expect(f.pages.map((p: FakeNode) => p.name)).toEqual([
      "Page 1",
      "example.com",
      "example.com (2)",
    ]);
  });

  test("cancel mid-set removes the section, its frames and the collections it made", async () => {
    for (const placement of ["current-page", "new-page"] as const) {
      const f = fakeFigma();
      await importDevices(f, { placement, cancelAt: 1 });
      const section = sectionOf(f);
      expect(section.removed).toBe(true);
      expect(
        f.created.filter((n) => n.type === "FRAME" && !n.removed && !n.parent?.removed)
      ).toEqual([]);
      expect(f.page.children).toEqual([]);
      expect(f.tokens.collections.size).toBe(0);
      expect(f.tokens.variables.size).toBe(0);
      // Back on the page the user was on: Figma won't remove the open page.
      expect(f.pages).toEqual([f.page]);
      expect(f.figma.currentPage).toBe(f.page as unknown as PageNode);
    }
  });

  /** Nothing of an import is left: no section, frame, page, collection or variable. */
  const nothingLeft = (f: ReturnType<typeof fakeFigma>) => {
    expect(
      f.created.filter((n) => !n.removed && !n.parent?.removed && n.parent === f.page)
    ).toEqual([]);
    expect(f.pages).toEqual([f.page]);
    expect(f.figma.currentPage).toBe(f.page as unknown as PageNode);
    expect(f.tokens.collections.size).toBe(0);
    expect(f.tokens.variables.size).toBe(0);
  };
  const open = (placement: "new-page" | "current-page") => ({
    name: TITLE,
    layers,
    options: DEFAULT_IMPORT_OPTIONS,
    placement,
  });

  test("a cancel while an earlier import is being taken back stops the set opening", async () => {
    for (const placement of ["current-page", "new-page"] as const) {
      const f = fakeFigma();
      const a = createApplier(f.figma);
      await a.beginDeviceSet(open("current-page"));
      // Takes the first set's collections back, which it waits for before making anything.
      const second = a.beginDeviceSet(open(placement));
      await a.cancel();
      await second;
      expect(f.count("createPage")).toBe(0);
      expect(f.created.filter((n) => n.type === "SECTION")).toHaveLength(1);
      nothingLeft(f);
    }
  });

  test("a cancel while the new page loads removes it and makes nothing", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    f.hold("page.loadAsync", (done) => {
      void a.cancel().then(done);
    });
    await a.beginDeviceSet(open("new-page"));
    expect(f.count("createPage")).toBe(1);
    expect(f.count("createSection")).toBe(0);
    expect(f.tokens.log).not.toContain("createVariableCollection");
    nothingLeft(f);
  });

  test("a cancel while switching to the new page goes back and removes it", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    f.hold("setCurrentPageAsync", (done) => {
      f.hold("setCurrentPageAsync", null);
      void a.cancel().then(done);
    });
    await a.beginDeviceSet(open("new-page"));
    expect(f.count("createSection")).toBe(0);
    nothingLeft(f);
  });

  test("a device's mains sit under the section from the start, on its Color Mode", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.beginDeviceSet({ ...open("current-page"), layers: { ...layers, activeMode: "Dark" } });
    await a.begin({
      ...meta,
      version: { index: 0, label: "Desktop" },
      device: { mode: "Desktop", breakpoint: "lg" },
    });
    await a.applyBatch([
      frame("btn/n", null, {
        name: "btn",
        x: 0,
        y: 0,
        fills,
        component: { key: "btn", name: "btn" },
      }),
      frame("a", null, { w: 1440, h: 800, fills }),
    ]);
    await a.end();
    const section = sectionOf(f);
    const mains = f.created.find((n) => n.type === "SECTION" && n !== section) as FakeNode;
    // Before endSet: under the section, not near the page's origin over what is there.
    expect(mains.y).toBeGreaterThanOrEqual(section.y + section.height);
    expect(mains.x).toBe(section.x + section.children[0].x);
    const colorMode = collectionNamed(f, "Color Mode");
    expect(mains.explicitModes).toEqual({ [colorMode.id]: modeIn(colorMode, "Dark") });
    expect(section.explicitModes).toEqual(mains.explicitModes);
    await a.endSet();
    expect(mains.y).toBeGreaterThanOrEqual(section.y + section.height);
  });

  test("a layer's opacity binds to the token that holds its Light and Dark values", async () => {
    const pairOpacity: PlanVariable = {
      key: "colorMode:pair/1",
      name: "pair/1",
      collection: "colorMode",
      type: "FLOAT",
      values: [1, 0.5],
      description: "",
      scopes: [],
    };
    const opacity: PlanVariable = {
      key: "theme:opacity/card",
      name: "opacity/card",
      collection: "theme",
      type: "FLOAT",
      values: [{ alias: pairOpacity.key }],
      description: "",
      scopes: ["OPACITY"],
    };
    const plan: PlanLayers = { ...layers, variables: [...layers.variables, pairOpacity, opacity] };
    const f = fakeFigma();
    await importDevices(f, {
      plan,
      devices: [{ device: "Desktop", breakpoint: "lg", w: 1440 }],
      more: () => [frame("faded", "a", { opacityKey: opacity.key, layout: { mode: "NONE" } })],
    });
    const node = f.frame("faded");
    const bound = node.boundVariables?.opacity;
    const named = [...f.tokens.variables.values()].find((v) => v.id === bound?.id);
    expect(named?.name).toBe("opacity/card");
  });

  test("a frame the file had no Breakpoint mode for stays plain; no Device mode still binds", async () => {
    // Room for two modes: Phone has no Device mode, and lg (Desktop's range) no Breakpoint mode.
    const f = fakeFigma({ modeLimit: 2 });
    const { r } = await importDevices(f);
    const device = collectionNamed(f, "Device");
    const breakpoint = collectionNamed(f, "Breakpoint");
    const [desktop, tablet, phone] = sectionOf(f).children;
    expect(desktop.fills[0].boundVariables).toBeUndefined();
    expect(desktop.explicitModes).toEqual({});
    expect(tablet.fills[0].boundVariables).toBeDefined();
    expect(tablet.explicitModes).toEqual({
      [device.id]: modeIn(device, "Tablet"),
      [breakpoint.id]: modeIn(breakpoint, "md"),
    });
    expect(phone.fills[0].boundVariables).toBeDefined();
    expect(phone.explicitModes).toEqual({ [breakpoint.id]: modeIn(breakpoint, "base") });
    expect(f.storage.get("modeLimit")).toBe(2);
    expect(r?.plainVersions).toEqual([0]);
  });

  test("with Breakpoint modes in the mapper's order, a limit drops the extras' ranges first", async () => {
    // Frames' ranges first, widest device's first; `sm`, an extra's, last.
    const ordered: PlanLayers = {
      ...layers,
      collections: layers.collections.map((c) =>
        c.kind === "breakpoint" ? { ...c, modes: ["lg", "md", "base", "sm"] } : c
      ),
      variables: layers.variables.map((v) =>
        v.collection === "breakpoint" ? { ...v, values: [...[...v.values].reverse(), 0] } : v
      ),
    };
    const run = async (modeLimit: number) => {
      const f = fakeFigma({ modeLimit });
      const { r } = await importDevices(f, { plan: ordered });
      return { f, r, breakpoint: collectionNamed(f, "Breakpoint") };
    };
    const four = await run(4);
    expect(four.breakpoint.modes.map((m: { name: string }) => m.name)).toEqual([
      "lg",
      "md",
      "base",
      "sm",
    ]);
    expect(four.r?.plainVersions).toEqual([]);
    const three = await run(3);
    expect(three.breakpoint.modes.map((m: { name: string }) => m.name)).toEqual([
      "lg",
      "md",
      "base",
    ]);
    expect(three.r?.plainVersions).toEqual([]);
    const one = await run(1);
    const [desktop] = sectionOf(one.f).children;
    expect(desktop.explicitModes).toEqual({
      [collectionNamed(one.f, "Device").id]: modeIn(collectionNamed(one.f, "Device"), "Desktop"),
      [one.breakpoint.id]: modeIn(one.breakpoint, "lg"),
    });
    expect(one.r?.plainVersions).toEqual([1, 2]);
  });

  test("a refused Device mode leaves the frame plain and counts", async () => {
    // A Light section sets no mode, so Desktop's Device mode is the first explicit one.
    const f = fakeFigma({ failExplicitMode: 1 });
    const { r } = await importDevices(f, {
      plan: flat,
      devices: DEVICES.map((d) => ({ ...d, breakpoint: null })),
    });
    for (const n of sectionOf(f).children) {
      expect(n.fills[0].boundVariables).toBeUndefined();
      expect(n.explicitModes).toEqual({});
    }
    expect(r?.tokenFailures).toBe(3);
    expect(r?.plainVersions).toEqual([0, 1, 2]);
  });

  describe("languages", () => {
    const WORDS: Record<string, string> = {
      English: "Learn more",
      Svenska: "Läs mer",
      Deutsch: "Mehr erfahren",
    };
    const BUY: Record<string, string> = { English: "Buy", Svenska: "Köp", Deutsch: "Kaufen" };
    const PAGE = "Home";
    const textVar = (name: string, words: Record<string, string>, languages: string[]) => ({
      ...base,
      key: `language:${name}`,
      name,
      collection: "language" as const,
      type: "STRING" as const,
      values: languages.map((l) => words[l] as string),
      scopes: ["TEXT_CONTENT"],
    });
    /** `flat`'s layers with a Language collection of `languages`, before Theme. */
    const withLanguages = (languages = ["English", "Svenska"]): PlanLayers => ({
      ...flat,
      collections: [
        ...flat.collections.filter((c) => c.kind !== "theme"),
        { kind: "language", name: "Language", modes: languages },
        ...flat.collections.filter((c) => c.kind === "theme"),
      ],
      variables: [
        ...flat.variables,
        textVar("Main/Learn more", WORDS, languages),
        textVar("Main/Buy", BUY, languages),
      ],
    });
    const learnKey = "language:Main/Learn more";
    const buyKey = "language:Main/Buy";
    /** A page's frame: a label bound to Language, and a button whose label overrides its main's. */
    const pageOps = (): PlanOp[] => {
      const label = (chars: string, key: string) =>
        textOp("t", "a", [run(0, chars.length, inter)], false, { text: chars, textKey: key });
      return [
        frame("btn/n", null, { name: "btn", x: 0, y: 0, component: { key: "btn", name: "btn" } }),
        textOp("btn/t", "btn/n", [run(0, 4, inter)], false, {
          text: "Shop",
          textKey: "language:Main/Shop",
        }),
        frame("a", null, { w: 400, h: 800, fills, childCount: 2 }),
        label(WORDS.English, learnKey),
        {
          op: "instance",
          id: "i",
          parent: "a",
          name: "btn",
          x: 7,
          y: 8,
          w: 100,
          h: 50,
          key: "btn",
          resize: false,
          overrides: [
            {
              path: [0],
              kind: "text",
              text: BUY.English,
              runs: [run(0, BUY.English.length, inter)],
              textKey: buyKey,
            },
          ],
        },
      ];
    };
    const MAIN = [{ device: "Desktop" }, { device: "Phone" }];
    async function importLanguages(f: ReturnType<typeof fakeFigma>, plan = withLanguages()) {
      const a = createApplier(f.figma);
      await a.beginDeviceSet({
        name: PAGE,
        layers: plan,
        options: DEFAULT_IMPORT_OPTIONS,
        placement: "current-page",
      });
      for (const [index, d] of MAIN.entries()) {
        await a.begin({
          ...meta,
          name: PAGE,
          version: { index, label: d.device },
          device: { mode: d.device, breakpoint: null },
        });
        await a.importTokens(
          { textStyles: [], colors: [], collection: "example.com", layers: plan },
          DEFAULT_IMPORT_OPTIONS
        );
        await a.applyBatch(pageOps());
        await a.end();
      }
      return a.endSet();
    }
    const sectionNamed = (f: ReturnType<typeof fakeFigma>, name: string): FakeNode =>
      f.created.find((n) => n.type === "SECTION" && n.name === name && !n.removed) as FakeNode;
    const languageVariable = (f: ReturnType<typeof fakeFigma>, name: string) =>
      [...f.tokens.variables.values()].find(
        (v) => v.name === name && v.variableCollectionId === collectionNamed(f, "Language")?.id
      ) as FakeNode;
    const labelOf = (frameNode: FakeNode): FakeNode =>
      frameNode.children.find((n: FakeNode) => n.type === "TEXT") as FakeNode;
    const buttonTextOf = (frameNode: FakeNode): FakeNode =>
      (frameNode.children.find((n: FakeNode) => n.type === "INSTANCE") as FakeNode).children[0];

    test("makes the Language collection, a string variable per text holding each language", async () => {
      const f = fakeFigma();
      await importLanguages(f);
      const language = collectionNamed(f, "Language");
      expect(language.modes.map((m: { name: string }) => m.name)).toEqual(["English", "Svenska"]);
      const learn = languageVariable(f, "Main/Learn more");
      expect(learn.resolvedType).toBe("STRING");
      expect(learn.scopes).toEqual(["TEXT_CONTENT"]);
      expect(f.tokens.valueIn(learn, modeIn(language, "English"))).toBe("Learn more");
      expect(f.tokens.valueIn(learn, modeIn(language, "Svenska"))).toBe("Läs mer");
    });

    test("a text binds its characters to its Language variable, in every frame", async () => {
      const f = fakeFigma();
      await importLanguages(f);
      const learn = languageVariable(f, "Main/Learn more");
      const frames = sectionNamed(f, PAGE).children;
      expect(frames).toHaveLength(2);
      for (const n of frames) {
        expect(labelOf(n).characters).toBe("Learn more");
        expect(labelOf(n).boundVariables?.characters?.id).toBe(learn.id);
      }
    });

    test("an instance's text override binds to its own variable", async () => {
      const f = fakeFigma();
      await importLanguages(f);
      const buy = languageVariable(f, "Main/Buy");
      for (const n of sectionNamed(f, PAGE).children) {
        expect(buttonTextOf(n).characters).toBe("Buy");
        expect(buttonTextOf(n).boundVariables?.characters?.id).toBe(buy.id);
      }
    });

    test("an instance text the mapper left plain drops its main's Language binding", async () => {
      const f = fakeFigma();
      const SHOP = { English: "Shop", Svenska: "Handla" };
      const plan = withLanguages();
      plan.variables.push(textVar("Main/Shop", SHOP, ["English", "Svenska"]));
      // The main's text is bound; the override, a text of mixed styles, has no textKey.
      const ops = (): PlanOp[] =>
        pageOps().map((op) =>
          op.op === "instance"
            ? {
                ...op,
                overrides: op.overrides.map((o) =>
                  o.kind === "text" ? { ...o, text: "Buy it", textKey: undefined } : o
                ),
              }
            : op
        );
      const a = createApplier(f.figma);
      await a.beginDeviceSet({
        name: PAGE,
        layers: plan,
        options: DEFAULT_IMPORT_OPTIONS,
        placement: "current-page",
      });
      for (const [index, d] of MAIN.entries()) {
        await a.begin({
          ...meta,
          name: PAGE,
          version: { index, label: d.device },
          device: { mode: d.device, breakpoint: null },
        });
        await a.importTokens(
          { textStyles: [], colors: [], collection: "example.com", layers: plan },
          DEFAULT_IMPORT_OPTIONS
        );
        await a.applyBatch(ops());
        await a.end();
      }
      await a.endSet();
      const shop = languageVariable(f, "Main/Shop");
      const main = f.created.find((n) => n.type === "COMPONENT" && !n.removed) as FakeNode;
      expect(main.children[0].boundVariables?.characters?.id).toBe(shop.id);
      for (const n of sectionNamed(f, PAGE).children) {
        expect(buttonTextOf(n).characters).toBe("Buy it");
        expect(buttonTextOf(n).boundVariables?.characters).toBeUndefined();
      }
    });

    test("a section in the default Color Mode and language sets neither, so the page's apply", async () => {
      const f = fakeFigma();
      await importLanguages(f);
      expect(collectionNamed(f, "Language").defaultModeId).toBe(
        modeIn(collectionNamed(f, "Language"), "English")
      );
      expect(sectionNamed(f, PAGE).explicitModes).toEqual({});
    });

    test("a main opens on its frame's language, though the collection's default is another", async () => {
      const f = fakeFigma();
      // An earlier import from the Svenska page made Svenska the default mode.
      await importLanguages(f, withLanguages(["Svenska", "English"]));
      const language = collectionNamed(f, "Language");
      expect(language.defaultModeId).toBe(modeIn(language, "Svenska"));
      const made = f.created.length;
      await importLanguages(f);
      const mains = f.created.slice(made).filter((n) => n.type === "COMPONENT");
      expect(mains).toHaveLength(2);
      for (const main of mains) {
        expect(main.explicitModes[language.id]).toBe(modeIn(language, "English"));
      }
    });

    test("with room for one Language mode no text binds, and the language goes unmade", async () => {
      const f = fakeFigma({ modeLimit: 1 });
      const r = await importLanguages(f);
      expect(collectionNamed(f, "Language")).toBeUndefined();
      for (const n of sectionNamed(f, PAGE).children) {
        expect(labelOf(n).characters).toBe("Learn more");
        expect(labelOf(n).boundVariables?.characters).toBeUndefined();
        expect(buttonTextOf(n).boundVariables?.characters).toBeUndefined();
      }
      expect(r.layers?.modesDropped).toContain("Svenska");
      expect(r.layers?.modes.some((m) => m.kind === "language")).toBe(false);
      expect(r.tokenFailures).toBe(0);
    });

    test("a re-import with a new language adds its mode and keeps the rest", async () => {
      const f = fakeFigma();
      await importLanguages(f);
      const before = languageVariable(f, "Main/Learn more");
      const r = await importLanguages(f, withLanguages(["English", "Svenska", "Deutsch"]));
      const language = collectionNamed(f, "Language");
      expect(language.modes.map((m: { name: string }) => m.name)).toEqual([
        "English",
        "Svenska",
        "Deutsch",
      ]);
      const learn = languageVariable(f, "Main/Learn more");
      expect(learn.id).toBe(before.id);
      expect(f.tokens.valueIn(learn, modeIn(language, "Deutsch"))).toBe("Mehr erfahren");
      expect(f.tokens.valueIn(learn, modeIn(language, "Svenska"))).toBe("Läs mer");
      expect(r.layers?.modes.find((m) => m.kind === "language")).toEqual({
        kind: "language",
        collection: "Language",
        created: ["English", "Svenska", "Deutsch"],
        added: ["Deutsch"],
      });
    });

    test("a text that refuses its variable stays plain, and counts", async () => {
      const f = fakeFigma({ failTextBinding: true });
      const r = await importLanguages(f);
      for (const n of sectionNamed(f, PAGE).children) {
        expect(labelOf(n).characters).toBe("Learn more");
        expect(labelOf(n).boundVariables?.characters).toBeUndefined();
      }
      // Each frame's label and button text; the main's text has no variable in this plan.
      expect(r.tokenFailures).toBe(4);
    });
  });

  test("a Stage 3 set still lays its frames on the page, with no section", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.beginSet();
    for (const [index, label] of ["Light", "Dark"].entries()) {
      await a.begin({ ...meta, version: { index, label } });
      await a.applyBatch([frame("a")]);
      await a.end();
    }
    const r = await a.endSet();
    expect(r.rootIds).toHaveLength(2);
    expect(f.created.some((n) => n.type === "SECTION")).toBe(false);
    expect(r.rootIds.map((id) => f.node(id).parent)).toEqual([f.page, f.page]);
  });
  /** Two frames with an instance each of a shared Tile whose icon box may bind its size. */
  async function tiles(sizeKeys: PlanOp["sizeKeys"], nested = false) {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.beginDeviceSet(open("current-page"));
    const key = "component:Tile";
    const inner = "component:Inner";
    const tile = frame(`${key}/n`, null, {
      name: "Tile",
      w: 80,
      h: 80,
      childCount: 1,
      component: { key, name: "Tile" },
    });
    const components: PlanOp[] = nested
      ? [
          frame(`${inner}/n`, null, {
            name: "Inner",
            w: 32,
            h: 32,
            layout: { mode: "NONE" },
            component: { key: inner, name: "Inner" },
          }),
          tile,
          {
            op: "instance",
            id: `${key}/i`,
            parent: `${key}/n`,
            name: "Inner",
            x: 0,
            y: 0,
            w: 32,
            h: 32,
            key: inner,
            resize: false,
            overrides: [],
            ...(sizeKeys ? { sizeKeys } : {}),
          },
        ]
      : [
          tile,
          frame(`${key}/i`, `${key}/n`, {
            name: "Icon",
            w: 32,
            h: 32,
            layout: { mode: "NONE" },
            ...(sizeKeys ? { sizeKeys } : {}),
          }),
        ];
    const devices = [
      { device: "Desktop", breakpoint: "lg", w: 1440 },
      { device: "Phone", breakpoint: "base", w: 390 },
    ];
    let failures = 0;
    for (const [index, d] of devices.entries()) {
      await a.begin({
        ...meta,
        name: TITLE,
        version: { index, label: d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
        ...(index === 0
          ? {
              components: {
                keys: nested ? [inner, key] : [key],
                device: { mode: "Desktop", breakpoint: "lg" },
              },
            }
          : {}),
      });
      await a.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch([
        ...(index === 0 ? components : []),
        frame("a", null, { w: d.w, h: 800, fills, childCount: 1 }),
        {
          op: "instance",
          id: "t",
          parent: "a",
          name: "Tile",
          x: 0,
          y: 0,
          w: 80,
          h: 80,
          key,
          resize: false,
          overrides: [],
        },
      ]);
      const r = await a.end();
      failures += r.failedOps + r.tokenFailures;
    }
    await a.endSet();
    const icons = (sectionOf(f).children as FakeNode[]).map(
      (frameNode) => (frameNode.children[0] as FakeNode).children[0] as FakeNode
    );
    return { f, icons, failures };
  }

  test("a main's layer bound to a size by breakpoint shows each frame's size in its instances", async () => {
    const { f, icons, failures } = await tiles({ w: themeGap.key, h: themeGap.key });
    expect(failures).toBe(0);
    // Breakpoint `gap` is 16, 24, 32 in base, md, lg.
    expect(icons.map((icon) => f.sizeIn(icon))).toEqual([
      { width: 32, height: 32 },
      { width: 16, height: 16 },
    ]);
  });

  // Measured in Figma: a nested instance in a main takes the binding, and shows each mode's value.
  test("a nested instance in a main bound to a size by breakpoint shows each frame's size", async () => {
    const { f, icons, failures } = await tiles({ h: themeGap.key }, true);
    expect(failures).toBe(0);
    expect(icons.map((icon) => f.sizeIn(icon))).toEqual([
      { width: 32, height: 32 },
      { width: 32, height: 16 },
    ]);
  });

  test("a layer without size keys keeps its main's size in every frame", async () => {
    const { f, icons } = await tiles(undefined);
    expect(icons.map((icon) => f.sizeIn(icon))).toEqual([
      { width: 32, height: 32 },
      { width: 32, height: 32 },
    ]);
  });

  test("a page's shared components are built once, below its frames, on the widest device", async () => {
    const f = fakeFigma();
    const a = createApplier(f.figma);
    await a.beginDeviceSet(open("current-page"));
    const values = (v: string): [string, string][] => [["Variant", v]];
    const variantOps = (v: string): PlanOp[] => {
      const key = `set:Button|Variant=${v}`;
      return [
        frame(`${key}/n`, null, {
          name: `Variant=${v}`,
          w: 80,
          h: 30,
          childCount: 1,
          component: {
            key,
            name: `Variant=${v}`,
            set: { key: "set:Button", name: "Button", values: values(v) },
            properties: [{ type: "TEXT", name: "Label", path: [0], default: "hello" }],
          },
        }),
        textOp(`${key}/t`, `${key}/n`, [run(0, 5, inter)]),
      ];
    };
    const components = [...variantOps("default"), ...variantOps("outline")];
    const button = (id: string, v: string, label: string): PlanOp => ({
      op: "instance",
      id,
      parent: "a",
      name: id,
      x: 0,
      y: 0,
      w: 80,
      h: 30,
      key: `set:Button|Variant=${v}`,
      resize: false,
      overrides: [],
      properties: { Label: label },
    });
    // The Phone comes first; the mains still open on the Desktop's modes.
    const devices = [
      { device: "Phone", breakpoint: "base", w: 390, label: "Kort" },
      { device: "Desktop", breakpoint: "lg", w: 1440, label: "Long label" },
    ];
    for (const [index, d] of devices.entries()) {
      await a.begin({
        ...meta,
        name: TITLE,
        version: { index, label: d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
        ...(index === 0
          ? {
              components: {
                keys: ["set:Button|Variant=default", "set:Button|Variant=outline"],
                device: { mode: "Desktop", breakpoint: "lg" },
              },
            }
          : {}),
      });
      await a.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch([
        ...(index === 0 ? components : []),
        frame("a", null, { w: d.w, h: 800, fills, childCount: 2 }),
        button("b1", "default", d.label),
        button("b2", "outline", d.label),
      ]);
      const r = await a.end();
      expect(r.failedOps).toBe(0);
    }
    await a.endSet();
    const sets = f.created.filter((n) => n.type === "COMPONENT_SET" && !n.removed);
    expect(sets.map((n) => n.name)).toEqual(["Button"]);
    const [set] = sets as [FakeNode];
    const holder = set.parent as FakeNode;
    expect(holder.type).toBe("SECTION");
    expect(holder.name).toBe(`${TITLE} components`);
    const section = sectionOf(f);
    expect(holder.y).toBeGreaterThan(section.y + section.height);
    expect(holder.x).toBe(section.x);
    // One section of components for the set: none per frame.
    expect(f.created.filter((n) => n.type === "SECTION" && !n.removed)).toHaveLength(2);
    for (const [i, frameNode] of (section.children as FakeNode[]).entries()) {
      for (const b of frameNode.children as FakeNode[]) {
        expect(b.main.parent).toBe(set);
        expect(b.children[0].characters).toBe(devices[i]?.label);
      }
    }
    const device = collectionNamed(f, "Device");
    const breakpoint = collectionNamed(f, "Breakpoint");
    // The section holds the widest frame's modes; a main with its own would hold every instance
    // to them, so the mains and the instances have none and read where they sit.
    expect(holder.explicitModes).toMatchObject({
      [device.id]: modeIn(device, "Desktop"),
      [breakpoint.id]: modeIn(breakpoint, "lg"),
    });
    for (const v of set.children as FakeNode[]) {
      expect(Object.keys(v.explicitModes)).not.toContain(device.id);
      expect(Object.keys(v.explicitModes)).not.toContain(breakpoint.id);
      expect(f.modeOf(v, breakpoint.id)).toBe(modeIn(breakpoint, "lg"));
    }
    for (const [i, frameNode] of (section.children as FakeNode[]).entries()) {
      for (const b of frameNode.children as FakeNode[]) {
        expect(Object.keys(b.explicitModes ?? {})).not.toContain(breakpoint.id);
        expect(f.modeOf(b, breakpoint.id)).toBe(modeIn(breakpoint, devices[i]?.breakpoint ?? ""));
      }
    }
  });
  /** Button's two variants, with a Label, as a device merge shares them. */
  const sharedButtons = (extra: object = {}): PlanOp[] =>
    ["default", "outline"].flatMap((v): PlanOp[] => {
      const key = `set:Button|Variant=${v}`;
      return [
        frame(`${key}/n`, null, {
          name: `Variant=${v}`,
          w: 80,
          h: 30,
          fills,
          childCount: 1,
          component: {
            key,
            name: `Variant=${v}`,
            set: { key: "set:Button", name: "Button", values: [["Variant", v]] },
            properties: [{ type: "TEXT", name: "Label", path: [0], default: "hello" }],
            ...extra,
          },
        }),
        textOp(`${key}/t`, `${key}/n`, [run(0, 5, inter)]),
      ];
    });
  const SHARED_KEYS = ["set:Button|Variant=default", "set:Button|Variant=outline"];
  const buttonOn = (id: string, v: string): PlanOp => ({
    op: "instance",
    id,
    parent: "a",
    name: id,
    x: 0,
    y: 0,
    w: 80,
    h: 30,
    key: `set:Button|Variant=${v}`,
    resize: false,
    overrides: [],
    properties: { Label: id },
  });
  type SharedRun = {
    devices: { device: string; breakpoint: string; w: number }[];
    /** Per frame, the shared ops it brings, if any. */
    brings: (PlanOp[] | null)[];
    /** Frames that stop after their batch, as one that fails. */
    fails?: number[];
    f?: ReturnType<typeof fakeFigma>;
    /** The breakpoint the shared mains open on, the widest frame's. */
    sharedBreakpoint?: string;
    /** Shared keys beyond the Button's, and a frame's own ops in place of its two buttons. */
    moreKeys?: string[];
    ops?: (index: number) => PlanOp[];
  };
  async function importShared(run_: SharedRun) {
    const f = run_.f ?? fakeFigma();
    const a = createApplier(f.figma);
    await a.beginDeviceSet(open("current-page"));
    const ends = [];
    for (const [index, d] of run_.devices.entries()) {
      const brought = run_.brings[index];
      await a.begin({
        ...meta,
        name: TITLE,
        version: { index, label: d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
        ...(brought
          ? {
              components: {
                keys: [...SHARED_KEYS, ...(run_.moreKeys ?? [])],
                device: { mode: "Desktop", breakpoint: run_.sharedBreakpoint ?? "lg" },
              },
            }
          : {}),
      });
      await a.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch([
        ...(brought ?? []),
        ...(run_.ops?.(index) ?? [
          frame("a", null, { w: d.w, h: 800, fills, childCount: 2 }),
          buttonOn(`b1-${index}`, "default"),
          buttonOn(`b2-${index}`, "outline"),
        ]),
      ]);
      if (run_.fails?.includes(index)) continue;
      ends.push(await a.end());
    }
    return { f, ends, set: await a.endSet() };
  }
  const liveSets = (f: ReturnType<typeof fakeFigma>) =>
    f.created.filter((n) => n.type === "COMPONENT_SET" && !n.removed);

  test("a later frame's disabled instances show Disabled, in a set and on a plain main", async () => {
    const disabled = [{ path: [], opacity: 0.5 }];
    const card: PlanOp[] = [
      frame("x-card/n", null, {
        name: "x-card",
        w: 80,
        h: 30,
        fills,
        childCount: 1,
        component: { key: "x-card", name: "x-card", disabled },
      }),
      textOp("x-card/t", "x-card/n", [run(0, 5, inter)]),
    ];
    const { f } = await importShared({
      devices: [
        { device: "Desktop", breakpoint: "lg", w: 1440 },
        { device: "Phone", breakpoint: "base", w: 390 },
      ],
      brings: [[...sharedButtons({ disabled }), ...card], null],
      moreKeys: ["x-card"],
      ops: (index) => [
        frame("a", null, { w: 400, h: 800, fills, childCount: 2 }),
        { ...buttonOn(`b-${index}`, "outline"), state: "Disabled" } as PlanOp,
        {
          op: "instance",
          id: `c-${index}`,
          parent: "a",
          name: "x-card",
          x: 0,
          y: 40,
          w: 80,
          h: 30,
          key: "x-card",
          resize: false,
          overrides: [],
          state: "Disabled",
        },
      ],
    });
    const frames = sectionOf(f).children as FakeNode[];
    expect(frames).toHaveLength(2);
    for (const frameNode of frames) {
      const [button, cardNode] = frameNode.children as [FakeNode, FakeNode];
      expect(button.componentProperties.State.value).toBe("Disabled");
      expect(cardNode.componentProperties.State.value).toBe("Disabled");
    }
  });

  test("an instance asks for no Disabled variant that Figma refused to make", async () => {
    // The copy fails to paint (no such layer), so the set has no Disabled to switch to.
    const broken = [{ path: [7], opacity: 0.5 }];
    const { f, ends } = await importShared({
      devices: [{ device: "Desktop", breakpoint: "lg", w: 1440 }],
      brings: [sharedButtons({ disabled: broken })],
      ops: () => [
        frame("a", null, { w: 400, h: 800, fills, childCount: 1 }),
        { ...buttonOn("b", "outline"), state: "Disabled" } as PlanOp,
      ],
    });
    const [frameNode] = sectionOf(f).children as [FakeNode];
    expect((frameNode.children[0] as FakeNode).componentProperties.State?.value).toBe("Default");
    expect(ends[0]?.componentNotes ?? []).toEqual([]);
  });

  test("a frame after one that failed brings the shared definitions, made only once", async () => {
    // The first frame makes the default variant only, then fails; the next brings all again.
    const [half] = [sharedButtons().slice(0, 2)];
    const { f, ends } = await importShared({
      devices: [
        { device: "Phone", breakpoint: "base", w: 390 },
        { device: "Desktop", breakpoint: "lg", w: 1440 },
      ],
      brings: [half as PlanOp[], sharedButtons()],
      fails: [0],
    });
    expect(ends.map((r) => r.failedOps)).toEqual([0]);
    const [set] = liveSets(f) as [FakeNode];
    expect(liveSets(f)).toHaveLength(1);
    expect(set.children.map((v: FakeNode) => v.name)).toEqual([
      "Variant=default",
      "Variant=outline",
    ]);
    // Made once each: the Desktop passes over the default variant the Phone made.
    expect(f.count("createComponent")).toBe(2);
    const mains = f.created.filter((n) => n.type === "COMPONENT" && !n.removed);
    expect(mains.map((n) => n.name)).toEqual(["Variant=default", "Variant=outline"]);
    const frames = sectionOf(f).children as FakeNode[];
    expect(frames).toHaveLength(1);
    for (const b of (frames[0] as FakeNode).children) expect(b.main.parent).toBe(set);
  });

  test("the frame that brings the shared mains keeps its modes when theirs are refused", async () => {
    const { f, set } = await importShared({
      devices: [
        { device: "Phone", breakpoint: "base", w: 390 },
        { device: "Desktop", breakpoint: "lg", w: 1440 },
      ],
      brings: [sharedButtons(), null],
      // A breakpoint the file has no mode for: the mains stay plain, the Phone does not.
      sharedBreakpoint: "xl",
    });
    expect(set.plainVersions).toEqual([]);
    const [buttons] = liveSets(f) as [FakeNode];
    for (const v of buttons.children as FakeNode[])
      expect(v.fills[0].boundVariables).toBeUndefined();
    const id = themeVariable(f, "color/card").id;
    const [phone] = sectionOf(f).children as [FakeNode];
    expect(phone.fills[0].boundVariables.color.id).toBe(id);
  });

  test("the shared mains keep their modes and tokens when a frame's own are refused", async () => {
    const { f, set } = await importShared({
      // The Phone's breakpoint is not in the file: the Phone stays plain, the mains do not.
      devices: [
        { device: "Phone", breakpoint: "xs", w: 390 },
        { device: "Desktop", breakpoint: "lg", w: 1440 },
      ],
      brings: [sharedButtons(), null],
    });
    expect(set.plainVersions).toEqual([0]);
    const [buttons] = liveSets(f) as [FakeNode];
    const device = collectionNamed(f, "Device");
    const id = themeVariable(f, "color/card").id;
    for (const v of buttons.children as FakeNode[]) {
      // Read from their section, which carries the widest frame's modes.
      expect(f.modeOf(v, device.id)).toBe(modeIn(device, "Desktop"));
      expect(v.fills[0].boundVariables.color.id).toBe(id);
    }
    const [phone, desktop] = sectionOf(f).children as [FakeNode, FakeNode];
    expect(phone.fills[0].boundVariables).toBeUndefined();
    expect(desktop.fills[0].boundVariables.color.id).toBe(id);
  });

  test("a later frame's row of a shared main's instances verifies, though their text drifts", async () => {
    // Tablet's card is plain and holds the Laptop's Button: Figma's text is wider than captured.
    const row = {
      mode: "HORIZONTAL" as const,
      wrap: false,
      itemSpacing: 0,
      counterSpacing: null,
      padding: [0, 0, 0, 0] as [number, number, number, number],
      primaryAlign: "MIN" as const,
      counterAlign: "MIN" as const,
      sizingH: "HUG" as const,
      sizingV: "HUG" as const,
    };
    const hugs = { positioning: "AUTO" as const, sizingH: "HUG" as const, sizingV: "HUG" as const };
    const buttons = sharedButtons().map((op) =>
      op.op === "frame"
        ? { ...op, w: 25, h: 12, layout: row }
        : { ...op, x: 0, y: 0, w: 25, h: 12, childLayout: hugs }
    );
    const { ends } = await importShared({
      f: fakeFigma({ textWiderBy: 0.1 }),
      devices: [
        { device: "Laptop", breakpoint: "lg", w: 1440 },
        { device: "Tablet", breakpoint: "md", w: 834 },
      ],
      brings: [buttons, null],
      ops: (index) => [
        frame("a", null, { w: 25, h: 12, fills, layout: row, childCount: 1 }),
        { ...buttonOn(`b-${index}`, "default"), w: 25, h: 12, childLayout: hugs },
      ],
    });
    expect(ends.map((r) => r.fallbackFrames)).toEqual([0, 0]);
  });

  test("a frame's instances of the shared mains read its own Device and Breakpoint modes", async () => {
    const { f } = await importShared({
      devices: [
        { device: "Desktop", breakpoint: "lg", w: 1440 },
        { device: "Phone", breakpoint: "base", w: 390 },
      ],
      brings: [sharedButtons(), null],
    });
    const device = collectionNamed(f, "Device");
    const breakpoint = collectionNamed(f, "Breakpoint");
    const frames = sectionOf(f).children as FakeNode[];
    const expected = [
      ["Desktop", "lg"],
      ["Phone", "base"],
    ];
    for (const [i, frameNode] of frames.entries()) {
      const [d, b] = expected[i] as [string, string];
      for (const button of frameNode.children as FakeNode[]) {
        expect(f.modeOf(button, device.id)).toBe(modeIn(device, d));
        expect(f.modeOf(button, breakpoint.id)).toBe(modeIn(breakpoint, b));
      }
    }
    // The mains stay on the widest frame's modes, through their section.
    const [buttons] = liveSets(f) as [FakeNode];
    for (const v of buttons.children as FakeNode[])
      expect(f.modeOf(v, breakpoint.id)).toBe(modeIn(breakpoint, "lg"));
  });

  test("a shared main nested in another's instance reads its frame's modes, not its main's", async () => {
    // A Card holding a Button, both shared: on the Phone the Card's Button must read the Phone.
    const card: PlanOp[] = [
      frame("component:Card/n", null, {
        name: "Card",
        w: 200,
        h: 100,
        fills,
        childCount: 1,
        component: { key: "component:Card", name: "Card" },
      }),
      { ...buttonOn("component:Card/b", "default"), parent: "component:Card/n" },
    ];
    const { f } = await importShared({
      devices: [
        { device: "Desktop", breakpoint: "lg", w: 1440 },
        { device: "Phone", breakpoint: "base", w: 390 },
      ],
      brings: [[...sharedButtons(), ...card], null],
      moreKeys: ["component:Card"],
      ops: (index) => [
        frame("a", null, { w: 400, h: 800, fills, childCount: 1 }),
        {
          op: "instance",
          id: `card-${index}`,
          parent: "a",
          name: "Card",
          x: 0,
          y: 0,
          w: 200,
          h: 100,
          key: "component:Card",
          resize: false,
          overrides: [],
        },
      ],
    });
    const breakpoint = collectionNamed(f, "Breakpoint");
    const [, phone] = sectionOf(f).children as [FakeNode, FakeNode];
    const [cardOnPhone] = phone.children as [FakeNode];
    const [nested] = cardOnPhone.children as [FakeNode];
    expect(nested.type).toBe("INSTANCE");
    expect(f.modeOf(cardOnPhone, breakpoint.id)).toBe(modeIn(breakpoint, "base"));
    expect(f.modeOf(nested, breakpoint.id)).toBe(modeIn(breakpoint, "base"));
  });

  const TWO = [
    { device: "Desktop", breakpoint: "lg", w: 1440 },
    { device: "Phone", breakpoint: "base", w: 390 },
  ];
  const holderOf = (f: ReturnType<typeof fakeFigma>) => (liveSets(f)[0] as FakeNode).parent;
  const ownModes = (n: FakeNode, f: ReturnType<typeof fakeFigma>) => {
    const ids = [collectionNamed(f, "Device").id, collectionNamed(f, "Breakpoint").id];
    return ids.filter((id) => n.explicitModes?.[id] !== undefined).length;
  };

  test("a section that refuses its modes leaves mains and instances on their own", async () => {
    const { f } = await importShared({
      devices: TWO,
      brings: [sharedButtons(), null],
      f: fakeFigma({ failSectionMode: true }),
    });
    const breakpoint = collectionNamed(f, "Breakpoint");
    const [set] = liveSets(f) as [FakeNode];
    for (const v of set.children as FakeNode[]) expect(ownModes(v, f)).toBe(2);
    const [, phone] = sectionOf(f).children as [FakeNode, FakeNode];
    for (const b of phone.children as FakeNode[]) {
      expect(b.explicitModes[breakpoint.id]).toBe(modeIn(breakpoint, "base"));
    }
  });

  test("a hover variant of a shared main takes no modes of its own", async () => {
    const f = fakeFigma();
    const applier = createApplier(f.figma);
    await applier.beginDeviceSet({
      ...open("current-page"),
      options: { ...DEFAULT_IMPORT_OPTIONS, hoverComponents: true },
    });
    for (const [index, d] of TWO.entries()) {
      await applier.begin({
        ...meta,
        name: TITLE,
        version: { index, label: d.device },
        device: { mode: d.device, breakpoint: d.breakpoint },
        ...(index === 0
          ? { components: { keys: SHARED_KEYS, device: { mode: "Desktop", breakpoint: "lg" } } }
          : {}),
      });
      await applier.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers },
        { ...DEFAULT_IMPORT_OPTIONS, hoverComponents: true }
      );
      await applier.applyBatch([
        ...(index === 0 ? sharedButtons({ hover: [{ path: [], opacity: 0.5 }] }) : []),
        frame("a", null, { w: d.w, h: 800, fills, childCount: 2 }),
        buttonOn(`b1-${index}`, "default"),
        buttonOn(`b2-${index}`, "outline"),
      ]);
      await applier.end();
    }
    const done = await applier.endSet();
    expect(done.components?.hoverVariants).toBe(2);
    const mains = f.created.filter((n) => n.type === "COMPONENT" && !n.removed);
    expect(mains.length).toBeGreaterThanOrEqual(4);
    for (const main of mains) expect(ownModes(main, f)).toBe(0);
  });

  test("a reused set's section takes the modes and its variants lose theirs", async () => {
    const { f } = await importShared({ devices: TWO, brings: [sharedButtons(), null] });
    const device = collectionNamed(f, "Device");
    const breakpoint = collectionNamed(f, "Breakpoint");
    const [set] = liveSets(f) as [FakeNode];
    const holder = holderOf(f);
    // As an import before this change left it: modes on the variants, none on the section.
    for (const id of [device.id, breakpoint.id]) delete holder.explicitModes[id];
    for (const v of set.children as FakeNode[]) {
      v.explicitModes[device.id] = modeIn(device, "Desktop");
      v.explicitModes[breakpoint.id] = modeIn(breakpoint, "lg");
    }
    await importShared({ devices: TWO, brings: [sharedButtons(), null], f });
    expect(liveSets(f)).toEqual([set]);
    expect(ownModes(holder, f)).toBe(2);
    for (const v of set.children as FakeNode[]) expect(ownModes(v, f)).toBe(0);
  });

  describe("the responsive frame", () => {
    const width: PlanVariable = {
      ...minWidth,
      key: "breakpoint:breakpoint/width",
      name: "breakpoint/width",
      values: [390, 768, 1440],
    };
    const show = (name: string, values: boolean[]): PlanVariable => ({
      ...minWidth,
      key: `breakpoint:show/${name}`,
      name: `show/${name}`,
      type: "BOOLEAN",
      values,
      scopes: [],
    });
    const plan: PlanLayers = {
      ...layers,
      variables: [
        ...layers.variables,
        width,
        show("lg", [false, false, true]),
        show("base", [true, false, false]),
        {
          ...width,
          key: "breakpoint:layout/t/font-size",
          name: "layout/t/font-size",
          values: [16, 20, 30],
        },
        {
          ...width,
          key: "breakpoint:layout/t/line-height",
          name: "layout/t/line-height",
          values: [24, 28, 36],
        },
        {
          ...width,
          key: "breakpoint:layout/t/width",
          name: "layout/t/width",
          values: [200, 300, 600],
        },
        {
          ...width,
          key: "breakpoint:layout/t2/width",
          name: "layout/t2/width",
          values: [40, 60, 80],
        },
        {
          ...width,
          key: "breakpoint:layout/t3/width",
          name: "layout/t3/width",
          values: [4, 4, 4],
        },
      ],
    };
    /** A page whose navigation shows on lg and whose menu shows on base, around a shared main. */
    const page = (extra: PlanOp[] = []): PlanOp[] => [
      frame("r0/a", null, {
        w: 1440,
        h: 800,
        fills,
        childCount: 3 + extra.length,
        buildMode: "lg",
        keepLayout: true,
        sizeKeys: { w: width.key },
      }),
      frame("r0/nav", "r0/a", { name: "nav", buildMode: "lg", visibleKey: "breakpoint:show/lg" }),
      frame("r2/menu", "r0/a", {
        name: "menu",
        buildMode: "base",
        visibleKey: "breakpoint:show/base",
      }),
      frame("r0/main", "r0/a", { name: "main", buildMode: "lg", keepLayout: true }),
      ...extra,
    ];
    const main = (h: number) => ({ id: "r0/main", name: "main", x: 5, y: 6, w: 100, h });
    async function importResponsive(
      ops: PlanOp[],
      checks: { mode: string; sections: ReturnType<typeof main>[] }[],
      f = fakeFigma()
    ) {
      const a = createApplier(f.figma);
      await a.beginDeviceSet({ ...open("current-page"), layers: plan });
      await a.begin({
        ...meta,
        name: TITLE,
        version: { index: 0, label: "Responsive" },
        device: { mode: "", breakpoint: "lg" },
        responsive: { checks },
      });
      await a.importTokens(
        { textStyles: [], colors: [], collection: "example.com", layers: plan },
        DEFAULT_IMPORT_OPTIONS
      );
      await a.applyBatch(ops);
      const r = await a.end();
      const set = await a.endSet();
      const [frameNode] = sectionOf(f).children as [FakeNode];
      const breakpoint = collectionNamed(f, "Breakpoint");
      const on = (mode: string) => {
        frameNode.explicitModes[breakpoint.id] = modeIn(breakpoint, mode);
      };
      return { f, r, set, frameNode, breakpoint, on };
    }

    test("is named Responsive, ends on the widest mode, and shows each layer in its own", async () => {
      const { r, set, frameNode, breakpoint, on, f } = await importResponsive(page(), [
        { mode: "lg", sections: [main(50)] },
        { mode: "base", sections: [main(50)] },
      ]);
      // Measured in Figma: a boolean variable takes no scopes, and setting any throws.
      expect(set.tokenFailures).toBe(0);
      expect(frameNode.name).toBe(`${TITLE} — Responsive`);
      expect(r.failedOps).toBe(0);
      expect(r.responsive).toEqual({ off: [], unchecked: [], bindFailures: 0 });
      expect(frameNode.explicitModes[breakpoint.id]).toBe(modeIn(breakpoint, "lg"));
      // No Device mode: Device only holds reference sizes.
      expect(frameNode.explicitModes[collectionNamed(f, "Device").id]).toBeUndefined();
      const [nav, menu, shared] = frameNode.children as [FakeNode, FakeNode, FakeNode];
      expect([nav.visible, menu.visible, shared.visible]).toEqual([true, false, true]);
      on("base");
      expect([nav.visible, menu.visible, shared.visible]).toEqual([false, true, true]);
      expect(f.sizeIn(frameNode).width).toBe(390);
    });

    test("a top layer that is another size than the page in one mode is named with that mode", async () => {
      const { r } = await importResponsive(page(), [
        { mode: "lg", sections: [main(50)] },
        { mode: "base", sections: [main(64)] },
      ]);
      expect(r.responsive?.off).toEqual([
        { mode: "base", name: "main", dx: 0, dy: 0, dw: 0, dh: -14 },
      ]);
    });

    test("a layer the page shows in a mode and the frame hides there is reported", async () => {
      const nav = { id: "r0/nav", name: "nav", x: 5, y: 6, w: 100, h: 50 };
      const { r } = await importResponsive(page(), [
        { mode: "lg", sections: [nav] },
        { mode: "base", sections: [nav] },
      ]);
      expect(r.responsive?.off).toEqual([
        { mode: "base", name: "nav", dx: 0, dy: 0, dw: 0, dh: 0, hidden: true },
      ]);
    });

    test("a layer hidden by the frame that places it is reported too", async () => {
      // As a layer that moves is built: a frame that holds its place, and shows or hides it.
      const held: PlanOp[] = [
        frame("r0/badge~at", "r0/a", {
          name: "badge · position",
          buildMode: "lg",
          visibleKey: "breakpoint:show/lg",
          childCount: 1,
        }),
        frame("r0/badge", "r0/badge~at", { name: "badge", buildMode: "lg" }),
      ];
      const badge = { id: "r0/badge", name: "badge", x: 10, y: 12, w: 100, h: 50 };
      const { r } = await importResponsive(
        page(held).map((op) => (op.id === "r0/a" ? { ...op, childCount: 4 } : op)),
        [
          { mode: "lg", sections: [badge] },
          { mode: "base", sections: [badge] },
        ]
      );
      expect(r.responsive?.off).toEqual([
        { mode: "base", name: "badge", dx: 0, dy: 0, dw: 0, dh: 0, hidden: true },
      ]);
    });

    test("a text binds its size and line height by breakpoint, and keeps the width its variable gives", async () => {
      const shared = textOp(
        "r0/t",
        "r0/a",
        [
          {
            ...run(0, 5, inter),
            fontSize: 30,
            lineHeight: 36,
            fontSizeKey: "breakpoint:layout/t/font-size",
            lineHeightKey: "breakpoint:layout/t/line-height",
          },
        ],
        true,
        {
          name: "t",
          w: 600,
          lineCount: 1,
          buildMode: "lg",
          sizeKeys: { w: "breakpoint:layout/t/width" },
          childLayout: { positioning: "AUTO", sizingH: "FIXED", sizingV: "HUG" },
        }
      );
      const { r, frameNode, f } = await importResponsive(
        page([shared]).map((op) => (op.id === "r0/a" ? { ...op, childCount: 4 } : op)),
        [{ mode: "lg", sections: [main(50)] }]
      );
      expect(r.failedOps).toBe(0);
      const t = frameNode.children.find((n: FakeNode) => n.name === "t") as FakeNode;
      const bound = (t.ranges as { m: string; v: { field: string; id: string } }[])
        .filter((x) => x.m === "setRangeBoundVariable")
        .map((x) => [x.v.field, x.v.id]);
      const id = (name: string) =>
        [...f.tokens.variables.values()].find((v: any) => v.name === name)?.id;
      expect(bound).toEqual([
        ["fontSize", id("layout/t/font-size")],
        ["lineHeight", id("layout/t/line-height")],
      ]);
      // The width is the variable's in each mode: no widening to the captured lines first.
      expect(t.boundVariables?.width?.id).toBe(id("layout/t/width"));
      expect(t.width).toBe(600);
      expect(t.textAutoResize).toBe("HEIGHT");
    });

    test("a text at its bound width is widened in each breakpoint until it has the page's lines", async () => {
      // One line of these words is 85 px in the fake's font: at 80 it breaks, a few percent more fits.
      const label = textOp("r0/t2", "r0/a", [{ ...run(0, 5, inter), lineHeight: 20 }], true, {
        name: "t2",
        text: "a few short words",
        w: 80,
        lineCount: 1,
        buildMode: "lg",
        sizeKeys: { w: "breakpoint:layout/t2/width" },
        fitLines: { lg: 1, base: 3 },
        childLayout: { positioning: "AUTO", sizingH: "FIXED", sizingV: "HUG" },
      });
      const { r, f, breakpoint } = await importResponsive(
        page([label]).map((op) => (op.id === "r0/a" ? { ...op, childCount: 4 } : op)),
        [
          { mode: "lg", sections: [main(50)] },
          { mode: "base", sections: [main(50)] },
        ]
      );
      const variable = [...f.tokens.variables.values()].find(
        (v: any) => v.name === "layout/t2/width"
      );
      const wide = variable?.valuesByMode[modeIn(breakpoint, "lg")];
      // Widened in lg to one line, as the device frames widen; base already had its three lines.
      expect(wide).toBeGreaterThanOrEqual(85);
      expect(wide).toBeLessThan(80 * 1.09);
      expect(variable?.valuesByMode[modeIn(breakpoint, "base")]).toBe(40);
      expect(r.rewrappedTexts).toBe(0);
    });

    test("a text at its bound width that breaks onto more lines than the page counts as rewrapped", async () => {
      const narrow = textOp("r0/t", "r0/a", [{ ...run(0, 5, inter), lineHeight: 20 }], true, {
        name: "t",
        text: "a few short words",
        w: 4,
        lineCount: 1,
        fitLines: { lg: 1 },
        buildMode: "lg",
        sizeKeys: { w: "breakpoint:layout/t3/width" },
        childLayout: { positioning: "AUTO", sizingH: "FIXED", sizingV: "HUG" },
      });
      const { r } = await importResponsive(
        page([narrow]).map((op) => (op.id === "r0/a" ? { ...op, childCount: 4 } : op)),
        [{ mode: "lg", sections: [main(50)] }]
      );
      expect(r.rewrappedTexts).toBe(1);
    });

    test("a mode the file has not is reported unchecked, and its layers are still built", async () => {
      const lost = frame("r1/aside", "r0/a", {
        name: "aside",
        buildMode: "xl",
        visibleKey: "breakpoint:show/lg",
      });
      const { r, frameNode } = await importResponsive(page([lost]), [
        { mode: "lg", sections: [main(50)] },
        { mode: "xl", sections: [main(50)] },
      ]);
      expect(r.responsive?.unchecked).toEqual(["xl"]);
      expect(r.responsive?.off).toEqual([]);
      expect(frameNode.children).toHaveLength(4);
      expect(r.failedOps).toBe(0);
    });

    test("a layer that cannot bind whether it shows is counted", async () => {
      const { r } = await importResponsive(
        page(),
        [{ mode: "lg", sections: [main(50)] }],
        fakeFigma({ failVisibleBinding: true })
      );
      expect(r.responsive?.bindFailures).toBe(2);
    });

    test("a frame that is not the responsive one reports no check", async () => {
      const f = fakeFigma();
      const { r } = await importDevices(f);
      expect(r).not.toBeNull();
      const a = createApplier(fakeFigma().figma);
      await a.begin(meta);
      await a.applyBatch([frame("a")]);
      expect((await a.end()).responsive).toBeUndefined();
    });
  });

  test("the shared sets report with the set, not with the frame that made them", async () => {
    const { ends, set } = await importShared({
      devices: [
        { device: "Desktop", breakpoint: "lg", w: 1440 },
        { device: "Phone", breakpoint: "base", w: 390 },
      ],
      brings: [sharedButtons({ hover: [{ path: [], fills: [] }] }), null],
      f: fakeFigma({ combineThrows: true }),
    });
    expect(ends.map((r) => r.componentNotes)).toEqual([[], []]);
    expect(ends.map((r) => r.hoverVariants)).toEqual([0, 0]);
    expect(set.components).toEqual({
      notes: ["Button's variants couldn't be combined, so they stay separate components."],
      hoverVariants: 0,
      hoverFailures: 2,
    });
  });
});
