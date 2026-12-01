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
    const rated = rateContrast(ops, [], undefined);
    expect(rated.passes).toBe(1);
    // Keyed as its issue would be, so a page counts a text once over its frames.
    expect([...rated.passed]).toEqual([`contrast:${(ops[1] as { text: string }).text}`]);
    expect(notes(ops[1])).toEqual([]);
    // Said once, as the issue, with its ratio.
    expect(notes(ops[2])).toEqual([
      "Text contrast fails AA in Light (Light 2.8:1, needs 4.5:1). Darken or lighten the text or its background.",
    ]);
    expect(ops[2]?.a11y?.[0]?.issue).toBe("contrast");
  });

  test("large text needs 3:1", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      text("big", "root", "#888888", 24),
      text("bold", "root", "#888888", 19, undefined, 700),
    ];
    expect(rateContrast(ops, [], undefined).passes).toBe(2);
  });

  test("a text that passes in Light and fails in Dark is rated in both, through its tokens", () => {
    const ops = [
      frame("root", null, [solid("#ffffff", "theme:color/background")]),
      text("t", "root", "#000000", 16, "theme:color/foreground"),
    ];
    rateContrast(ops, [], LAYERS);
    expect(notes(ops[1])[0]).toBe(
      "Text contrast fails AA in Dark (Light 21:1 · Dark 1.6:1, needs 4.5:1). Darken or lighten the text or its background."
    );
  });

  test("a text over an image is left to a person", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      frame("hero", "root", [{ type: "IMAGE", hash: "h", fit: "FILL" }]),
      text("t", "hero", "#ffffff"),
    ];
    expect(rateContrast(ops, [], undefined).passes).toBe(0);
    // Said once, on the layer the image paints.
    expect(notes(ops[2])).toEqual([]);
    expect(notes(ops[1])).toEqual(["Contrast: 1 text over this image, check by hand"]);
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
    expect(at?.[0]?.notes[0]?.label).toBe(
      "Text contrast fails AA in Light (Light 2:1, needs 4.5:1). Darken or lighten the text or its background."
    );
  });

  test("a text whose colour doesn't follow the mode is the file's to check where only an unseen mode fails", () => {
    // The text stays #333333 in Dark while its background turns dark: the page may theme it some
    // way the capture didn't see. Dark fails in the file, so it's said, but it is no issue.
    const ops = [
      frame("root", null, [solid("#ffffff", "theme:color/background")]),
      text("t", "root", "#333333"),
    ];
    const rated = rateContrast(ops, [], LAYERS);
    expect(notes(ops[1])).toEqual([
      "Contrast: Light 12.6:1 · Dark 1:1 in this file; the page's Dark colour for this text wasn't captured, check by hand",
    ]);
    expect(ops[1]?.a11y?.some((n) => n.issue)).toBe(false);
    expect([...rated.unthemed]).toEqual([`contrast:${(ops[1] as { text: string }).text}`]);
  });

  test("such a text that fails where it was captured is the site's issue, for that mode", () => {
    const ops = [
      frame("root", null, [solid("#ffffff", "theme:color/background")]),
      text("t", "root", "#eeeeee"),
    ];
    rateContrast(ops, [], LAYERS);
    expect(notes(ops[1])[0]).toMatch(/^Text contrast fails AA in Light \(Light 1\.\d:1/);
  });

  test("an instance's slot shows its own layers: they are rated and noted on themselves", () => {
    // The main's slot holds its first occurrence's text; this instance fills it with its own.
    const mains = [
      frame("nav/n", null, [solid("#ffffff")], { component: { key: "nav", name: "Nav" } }),
      frame("nav/slot", "nav/n"),
      text("nav/t", "nav/slot", "#000000"),
    ];
    const instance = {
      op: "instance",
      id: "i",
      parent: "root",
      name: "i",
      key: "nav",
      overrides: [],
      slots: [{ path: [0], id: "i#slot0" }],
    } as unknown as PlanOp;
    const own = text("own", "i#slot0", "#cccccc");
    const ops = [frame("root", null, [solid("#ffffff")]), instance, own];
    rateContrast(ops, mains, undefined);
    expect((instance as Extract<PlanOp, { op: "instance" }>).a11yAt).toBeUndefined();
    expect(notes(own)[0]).toMatch(/^Text contrast fails AA in Light \(Light 1\.6:1/);
  });

  test("a page text over a main's gradient keeps its own note: a main's note would show on every instance", () => {
    const g = {
      type: "GRADIENT_LINEAR",
      transform: [
        [1, 0, 0],
        [0, 1, 0],
      ],
      stops: [
        { position: 0, color: { ...rgb("#ffffff"), a: 1 } },
        { position: 1, color: { ...rgb("#000000"), a: 1 } },
      ],
    };
    // The main is in the page's own ops, as a page imported on its own has its mains.
    const main = frame("nav/n", null, [g], { component: { key: "nav", name: "Nav" } });
    const mains = [main, frame("nav/slot", "nav/n"), text("nav/t", "nav/slot", "#777777")];
    const instance = {
      op: "instance",
      id: "i",
      parent: "root",
      name: "i",
      key: "nav",
      overrides: [],
      slots: [{ path: [0], id: "i#slot0" }],
    } as unknown as PlanOp;
    const own = text("own", "i#slot0", "#777777");
    const ops = [...mains, frame("root", null, [solid("#ffffff")]), instance, own];
    rateContrast(ops, mains, undefined);
    expect(notes(main)).toEqual([]);
    expect(notes(own)).toEqual(["Contrast: over a gradient, check by hand"]);
  });

  test("a nested instance's slot in a main shows the main's layers, reached by path", () => {
    // Menu's main holds an Item instance whose slot the main fills with its own text.
    const mains = [
      frame("item/n", null, [solid("#ffffff")], { component: { key: "item", name: "Item" } }),
      frame("item/slot", "item/n"),
      text("item/t", "item/slot", "#000000"),
      frame("menu/n", null, [solid("#ffffff")], { component: { key: "menu", name: "Menu" } }),
      {
        op: "instance",
        id: "menu/i",
        parent: "menu/n",
        name: "Item",
        key: "item",
        overrides: [],
        slots: [{ path: [0], id: "menu/i#slot0" }],
      } as unknown as PlanOp,
      text("menu/own", "menu/i#slot0", "#cccccc"),
    ];
    const page = {
      op: "instance",
      id: "p",
      parent: "root",
      name: "Menu",
      key: "menu",
      overrides: [],
    } as unknown as PlanOp;
    rateContrast([frame("root", null, [solid("#ffffff")]), page], mains, undefined);
    const at = (page as Extract<PlanOp, { op: "instance" }>).a11yAt;
    // The main's own text, the light one, at Item's slot: not Item's first occurrence's black.
    expect(at?.map((a) => a.path)).toEqual([[0, 0, 0]]);
    expect(at?.[0]?.notes[0]?.label).toMatch(/^Text contrast fails AA in Light \(Light 1\.6:1/);
  });

  test("an image painted behind a text as a sibling, not a parent, is found", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      {
        op: "image",
        id: "photo",
        parent: "root",
        name: "photo",
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        hash: "h",
      } as unknown as PlanOp,
      { ...text("t", "root", "#f0e4c7"), x: 10, y: 10, w: 50, h: 20 } as unknown as PlanOp,
    ];
    rateContrast(ops, [], undefined);
    // A sibling painted it: said on the layer holding both.
    expect(notes(ops[2])).toEqual([]);
    expect(notes(ops[0])).toEqual(["Contrast: 1 text over this image, check by hand"]);
  });

  test("a sibling that doesn't reach under the text doesn't count", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")], { w: 400, h: 100 }),
      frame("dark", "root", [solid("#000000")], { x: 200, y: 0, w: 100, h: 100 }),
      { ...text("t", "root", "#000000"), x: 10, y: 10, w: 50, h: 20 } as unknown as PlanOp,
    ];
    expect(rateContrast(ops, [], undefined).passes).toBe(1);
  });

  test("a gradient is rated against every stop: all pass, all fail, or left to a person", () => {
    const gradient = (a: string, b: string) => ({
      type: "GRADIENT_LINEAR",
      transform: [
        [1, 0, 0],
        [0, 1, 0],
      ],
      stops: [
        { position: 0, color: { ...rgb(a), a: 1 } },
        { position: 1, color: { ...rgb(b), a: 1 } },
      ],
    });
    const on = (a: string, b: string, fg: string) => {
      const ops = [frame("root", null, [gradient(a, b)]), text("t", "root", fg)];
      return { passes: rateContrast(ops, [], undefined).passes, notes: notes(ops[1]) };
    };
    expect(on("#ffffff", "#eeeeee", "#000000")).toEqual({ passes: 1, notes: [] });
    expect(on("#ffffff", "#eeeeee", "#dddddd").notes[0]).toMatch(
      /^Text contrast fails AA in Light \(Light 1\.\d:1/
    );
    // Left to a person: said once, on the layer the gradient paints, for every text over it.
    expect(on("#ffffff", "#000000", "#777777").notes).toEqual([]);
    const ops = [
      frame("root", null, [gradient("#ffffff", "#000000")]),
      text("t1", "root", "#777777"),
      text("t2", "root", "#777777"),
    ];
    rateContrast(ops, [], undefined);
    expect(notes(ops[0])).toEqual(["Contrast: 2 texts over this gradient, check by hand"]);
    expect([...notes(ops[1]), ...notes(ops[2])]).toEqual([]);
  });

  test("a colour bound to a variable takes its alpha once, as Figma shows it", () => {
    const layers = {
      modes: ["Light"],
      collections: [{ kind: "colorMode", name: "Color Mode", modes: ["Light"] }],
      variables: [
        {
          key: "colorMode:ink",
          name: "ink",
          collection: "colorMode",
          type: "COLOR",
          values: [{ ...rgb("#000000"), a: 0.6 }],
        },
      ],
    } as unknown as PlanLayers;
    const t = text("t", "root", "#000000", 16, "colorMode:ink");
    (t as unknown as { runs: { opacity: number }[] }).runs[0]!.opacity = 0.6;
    const ops = [frame("root", null, [solid("#ffffff")]), t];
    expect(rateContrast(ops, [], layers).passes).toBe(1);
  });

  test("a layer's opacity fades the text inside it", () => {
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      frame("faded", "root", [], { opacity: 0.25 }),
      text("t", "faded", "#000000"),
    ];
    expect(rateContrast(ops, [], undefined).passes).toBe(0);
    expect(notes(ops[2])[0]).toMatch(/^Text contrast fails AA in Light \(Light 1\.\d:1/);
  });

  test("a nested instance's text is noted on the page's instance, never on a main", () => {
    const inner = [
      frame("in/n", null, [solid("#ffffff")], { component: { key: "inner", name: "Inner" } }),
      text("in/t", "in/n", "#dddddd"),
    ];
    const outer = [
      frame("out/n", null, [], { component: { key: "outer", name: "Outer" } }),
      {
        op: "instance",
        id: "out/i",
        parent: "out/n",
        name: "i",
        key: "inner",
        overrides: [],
      } as unknown as PlanOp,
    ];
    const page = {
      op: "instance",
      id: "p",
      parent: "root",
      name: "p",
      key: "outer",
      overrides: [],
    } as unknown as PlanOp;
    const ops = [frame("root", null, [solid("#ffffff")]), ...inner, ...outer, page];
    rateContrast(ops, [], undefined);
    const nested = ops.find((o) => o.id === "out/i") as Extract<PlanOp, { op: "instance" }>;
    expect(nested.a11yAt).toBeUndefined();
    const at = (page as Extract<PlanOp, { op: "instance" }>).a11yAt;
    expect(at?.map((a) => a.path)).toEqual([[0, 0]]);
  });

  test("a colour that differs by device takes the frame's own device", () => {
    const layers = {
      modes: ["Light"],
      collections: [
        { kind: "device", name: "Device", modes: ["Laptop", "Phone"] },
        { kind: "colorMode", name: "Color Mode", modes: ["Light"] },
      ],
      variables: [
        {
          key: "device:ink",
          name: "ink",
          collection: "device",
          type: "COLOR",
          values: [
            { ...rgb("#000000"), a: 1 },
            { ...rgb("#eeeeee"), a: 1 },
          ],
        },
      ],
    } as unknown as PlanLayers;
    const ops = [
      frame("root", null, [solid("#ffffff")]),
      text("t", "root", "#000000", 16, "device:ink"),
    ];
    expect(rateContrast(ops, [], layers, { device: "Phone" }).passes).toBe(0);
  });
});
