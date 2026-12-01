import { describe, expect, test } from "bun:test";
import { planElementPages } from "../elements";
import type { PlanLayers, PlanOp, PlanTextStyle, PlanVariable } from "../plan";

const color = (r: number, g: number, b: number) => ({ r, g, b, a: 1 });
const v = (
  collection: PlanVariable["collection"],
  name: string,
  type: PlanVariable["type"],
  values: PlanVariable["values"]
): PlanVariable => ({
  key: `${collection}:${name}`,
  name,
  collection,
  type,
  values,
  description: "",
  scopes: [],
});

function layers(extra: PlanVariable[] = []): PlanLayers {
  return {
    hostname: "example.com",
    modes: ["Light", "Dark"],
    themeSource: "site",
    collections: [
      { kind: "palette", name: "Palette", modes: ["Base"] },
      { kind: "colorMode", name: "Color Mode", modes: ["Light", "Dark"] },
      { kind: "theme", name: "Theme", modes: ["Default"] },
      { kind: "device", name: "Device", modes: ["Laptop", "Phone"] },
    ] as PlanLayers["collections"],
    variables: [
      v("palette", "gray/100", "COLOR", [color(0.9, 0.9, 0.9)]),
      v("colorMode", "color/background", "COLOR", [{ alias: "palette:gray/100" }, color(0, 0, 0)]),
      v("theme", "color/background", "COLOR", [{ alias: "colorMode:color/background" }]),
      v("device", "device/width", "FLOAT", [1512, 390]),
      v("device", "device/height", "FLOAT", [982, 844]),
      ...extra,
    ],
    effectStyles: [],
    gradientStyles: [],
    notes: { twins: [], inferred: [], droppedPrimitives: 0 },
  };
}
const h1: PlanTextStyle = {
  key: "style:h1",
  name: "Heading 1",
  fontName: { family: "Inter", style: "Bold" },
  fontSize: 32,
  lineHeight: 40,
  letterSpacing: 0,
  decoration: "NONE",
  textCase: "ORIGINAL",
  uses: 3,
};

const pageOf = (pages: ReturnType<typeof planElementPages>, name: string) =>
  pages.find((p) => p.page === name);
const frames = (ops: PlanOp[]) =>
  ops.filter((o): o is Extract<PlanOp, { op: "frame" }> => o.op === "frame");
const texts = (ops: PlanOp[]) =>
  ops.filter((o): o is Extract<PlanOp, { op: "text" }> => o.op === "text");

describe("planElementPages", () => {
  test("a Theme colour gets a column per Color Mode, each on its mode, its hex resolved", () => {
    const palette = pageOf(planElementPages(layers(), [], "Example"), "🎨 Palette");
    const ops = palette?.ops ?? [];
    expect(ops.filter((o) => o.parent === null)).toHaveLength(1);
    const swatches = frames(ops).filter(
      (f) => f.fills[0]?.type === "SOLID" && f.fills[0].colorKey === "theme:color/background"
    );
    expect(swatches).toHaveLength(2);
    const columns = swatches.map((s) => frames(ops).find((f) => f.id === s.parent));
    expect(columns.map((c) => c?.modes)).toEqual([
      [{ collection: "colorMode", mode: "Light" }],
      [{ collection: "colorMode", mode: "Dark" }],
    ]);
    const hexes = texts(ops).map((t) => t.text);
    expect(hexes).toContain("#e6e6e6");
    expect(hexes).toContain("#000000");
    const gray = frames(ops).filter(
      (f) => f.fills[0]?.type === "SOLID" && f.fills[0].colorKey === "palette:gray/100"
    );
    expect(gray).toHaveLength(1);
    expect(frames(ops).find((f) => f.id === gray[0]?.parent)?.modes).toBeUndefined();
  });

  test("a text style's sample is linked to it", () => {
    const typo = pageOf(planElementPages(layers(), [h1], "Example"), "🔠 Typography");
    const sample = texts(typo?.ops ?? []).find((t) => t.runs[0]?.styleKey === "style:h1");
    expect(sample?.runs[0]?.fontSize).toBe(32);
    expect(typo?.fonts).toContainEqual({ family: "Inter", style: "Bold" });
  });

  test("spacing bars, radius squares and device frames bind their variables", () => {
    const pages = planElementPages(
      layers([v("spacing", "spacing/4", "FLOAT", [16]), v("radius", "radius/lg", "FLOAT", [8])]),
      [],
      "Example"
    );
    const bar = frames(pageOf(pages, "📏 Spacing")?.ops ?? []).find(
      (f) => f.sizeKeys?.w === "spacing:spacing/4"
    );
    expect(bar?.w).toBe(16);
    const square = frames(pageOf(pages, "⬜ Border radius")?.ops ?? []).find(
      (f) => f.radiusKeys?.[0] === "radius:radius/lg"
    );
    expect(square?.radiusKeys).toEqual([
      "radius:radius/lg",
      "radius:radius/lg",
      "radius:radius/lg",
      "radius:radius/lg",
    ]);
    const devices = frames(pageOf(pages, "📐 Device")?.ops ?? []).filter(
      (f) => f.sizeKeys?.w === "device:device/width"
    );
    expect(devices.map((d) => [d.w, d.h, d.modes])).toEqual([
      [1512, 982, [{ collection: "device", mode: "Laptop" }]],
      [390, 844, [{ collection: "device", mode: "Phone" }]],
    ]);
  });

  test("a page with nothing to show is left out, and every op's parent comes before it", () => {
    const pages = planElementPages(layers(), [], "Example");
    expect(pages.map((p) => p.page)).toEqual(["🎨 Palette", "📐 Device"]);
    for (const { ops } of pages) {
      const seen = new Set<string>();
      for (const op of ops) {
        if (op.parent !== null) expect(seen.has(op.parent)).toBe(true);
        seen.add(op.id);
      }
      for (const f of frames(ops)) {
        expect(f.childCount).toBe(ops.filter((o) => o.parent === f.id).length);
      }
    }
  });

  test("every auto-layout frame keeps its layout: nothing captured to check it against", () => {
    const pages = planElementPages(
      layers([v("spacing", "spacing/4", "FLOAT", [16])]),
      [h1],
      "Example"
    );
    for (const { ops } of pages) {
      for (const f of frames(ops).filter((x) => x.layout.mode !== "NONE")) {
        expect(f.keepLayout).toBe(true);
      }
    }
  });

  test("a device with no nominal height, or a zero length, is shown but not bound to nothing", () => {
    const flat = layers([v("spacing", "spacing/0", "FLOAT", [0])]);
    const height = flat.variables.find((x) => x.name === "device/height");
    if (height) height.values = [0, 0];
    const pages = planElementPages(flat, [], "Example");
    const devices = frames(pageOf(pages, "📐 Device")?.ops ?? []).filter(
      (f) => f.sizeKeys?.w === "device:device/width"
    );
    expect(devices.every((d) => d.sizeKeys?.h === undefined && d.h > 1)).toBe(true);
    expect(texts(pageOf(pages, "📐 Device")?.ops ?? []).map((t) => t.text)).toContain(
      "Laptop · 1512"
    );
    const bar = frames(pageOf(pages, "📏 Spacing")?.ops ?? []).find((f) => f.name === "Bar");
    expect(bar?.sizeKeys).toBeUndefined();
  });
});
