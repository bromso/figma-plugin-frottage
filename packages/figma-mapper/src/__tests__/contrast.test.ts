import { describe, expect, test } from "bun:test";
import { contrastRatio, rateContrast } from "../contrast";
import type { PlanLayers, PlanOp, PlanRgb } from "../plan";

const rgb = (hex: string): PlanRgb => ({
  r: Number.parseInt(hex.slice(1, 3), 16) / 255,
  g: Number.parseInt(hex.slice(3, 5), 16) / 255,
  b: Number.parseInt(hex.slice(5, 7), 16) / 255,
});
const solid = (hex: string, colorKey?: string) => ({
  type: "SOLID" as const,
  color: rgb(hex),
  opacity: 1,
  ...(colorKey ? { colorKey } : {}),
});
const frame = (id: string, parent: string | null, fills: unknown[] = [], extra = {}): PlanOp =>
  ({
    op: "frame",
    id,
    parent,
    name: id,
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    fills,
    ...extra,
  }) as unknown as PlanOp;
const text = (
  id: string,
  parent: string,
  hex: string,
  size = 16,
  colorKey?: string,
  weight = 400
): PlanOp =>
  ({
    op: "text",
    id,
    parent,
    name: id,
    text: "Hello",
    runs: [
      {
        start: 0,
        end: 5,
        fontSize: size,
        fontName: { family: "Inter", style: weight >= 700 ? "Bold" : "Regular" },
        color: rgb(hex),
        opacity: 1,
        ...(colorKey ? { colorKey } : {}),
      },
    ],
  }) as unknown as PlanOp;
const notes = (op: PlanOp | undefined) => op?.a11y?.map((n) => n.label) ?? [];

/** Color Mode Light and Dark; the text and background tokens swap between them. */
const LAYERS = {
  modes: ["Light", "Dark"],
  collections: [
    { kind: "colorMode", name: "Color Mode", modes: ["Light", "Dark"] },
    { kind: "theme", name: "Theme", modes: ["Default"] },
  ],
  variables: [
    {
      key: "colorMode:fg",
      name: "fg",
      collection: "colorMode",
      type: "COLOR",
      values: [
        { ...rgb("#000000"), a: 1 },
        { ...rgb("#555555"), a: 1 },
      ],
    },
    {
      key: "colorMode:bg",
      name: "bg",
      collection: "colorMode",
      type: "COLOR",
      values: [
        { ...rgb("#ffffff"), a: 1 },
        { ...rgb("#333333"), a: 1 },
      ],
    },
    {
      key: "theme:color/foreground",
      name: "color/foreground",
      collection: "theme",
      type: "COLOR",
      values: [{ alias: "colorMode:fg" }],
    },
    {
      key: "theme:color/background",
      name: "color/background",
      collection: "theme",
      type: "COLOR",
      values: [{ alias: "colorMode:bg" }],
    },
  ],
} as unknown as PlanLayers;

describe("contrastRatio", () => {
  test("is WCAG's", () => {
    expect(contrastRatio(rgb("#000000"), rgb("#ffffff"))).toBeCloseTo(21, 5);
    expect(contrastRatio(rgb("#777777"), rgb("#ffffff"))).toBeCloseTo(4.48, 2);
  });
});

describe("rateContrast", () => {
  test("a pass gets no note and is counted; a fail gets a note and an issue", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      text("ok", "root", "#000000"),
      text("grey", "root", "#999999"),
    ];
    expect(rateContrast(ops, [], undefined)).toEqual({ passes: 1 });
    expect(notes(ops[1])).toEqual([]);
    expect(notes(ops[2])).toEqual([
      "Contrast: Light 2.8:1, fails AA in Light (needs 4.5:1)",
      "Text contrast fails AA in Light. Darken or lighten the text or its background.",
    ]);
    expect(ops[2]?.a11y?.[1]?.issue).toBe("contrast");
  });

  test("large text needs 3:1", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      text("big", "root", "#888888", 24),
      text("bold", "root", "#888888", 19, undefined, 700),
    ];
    expect(rateContrast(ops, [], undefined)).toEqual({ passes: 2 });
  });

  test("a text that passes in Light and fails in Dark is rated in both, through its tokens", () => {
    const ops = [
      frame("root", null, [solid("#ffffff", "theme:color/background")]),
      text("t", "root", "#000000", 16, "theme:color/foreground"),
    ];
    rateContrast(ops, [], LAYERS);
    expect(notes(ops[1])[0]).toBe(
      "Contrast: Light 21:1 · Dark 1.6:1, fails AA in Dark (needs 4.5:1)"
    );
  });

  test("a text over an image is left to a person", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      frame("hero", "root", [{ type: "IMAGE", hash: "h", fit: "FILL" }]),
      text("t", "hero", "#ffffff"),
    ];
    expect(rateContrast(ops, [], undefined)).toEqual({ passes: 0 });
    expect(notes(ops[2])).toEqual(["Contrast: over an image, check by hand"]);
  });

  test("a text inside an instance is rated through its main, and noted by path", () => {
    const mains = [
      frame("btn/n", null, [solid("#eeeeee")], { component: { key: "btn", name: "Button" } }),
      text("btn/t", "btn/n", "#aaaaaa"),
    ];
    const instance = {
      op: "instance",
      id: "i",
      parent: "root",
      name: "i",
      key: "btn",
      overrides: [],
    } as unknown as PlanOp;
    const ops = [frame("root", null, [solid("#ffffff")]), instance];
    rateContrast(ops, mains, undefined);
    const at = (instance as Extract<PlanOp, { op: "instance" }>).a11yAt;
    expect(at?.[0]?.path).toEqual([0]);
    expect(at?.[0]?.notes[0]?.label).toBe("Contrast: Light 2:1, fails AA in Light (needs 4.5:1)");
  });
});
