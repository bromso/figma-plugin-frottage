import { describe, expect, test } from "bun:test";
import type {
  Capture,
  CaptureNode,
  ElementNode,
  PageLanguage,
  TextNode,
  TokenRefs,
} from "@repo/capture-schema";
import { parseCssColor } from "@repo/capture-schema/css-values";
import {
  type DeviceEntry,
  type DeviceFrame,
  MAX_LANGUAGE_VARIABLES,
  mergeDevices,
  siteVariableBudget,
} from "../devices";
import { mapCapture, mapCaptureParts } from "../map";
import { DEFAULT_IMPORT_OPTIONS } from "../options";
import type { LayerPlan, PlanLayers, PlanOp, PlanVariable, PlanVarValue } from "../plan";
import { type ComponentInput, componentLines, shareVariantSets } from "../variants";
import { cap, el, imageStyle, inter, run, textNode } from "./fixtures";

const LAYERED = { ...DEFAULT_IMPORT_OPTIONS, components: false, layers: true };
const BOUNDARIES = [640, 768, 1024, 1280, 1400];
const HEADLINE = "Ship faster with Mainline";
const BODY = "Body copy that the page sets in its reading size";

const rgba = (css: string) => parseCssColor(css) as NonNullable<ReturnType<typeof parseCssColor>>;

function tokens(over: Record<string, string> = {}): Capture["tokens"] {
  return {
    cssCustomProperties: {
      "--radius": ".625rem",
      "--card": "oklch(1 0 0)",
      "--color-card": "oklch(1 0 0)",
      "--radius-lg": ".625rem",
      "--text-base": "1rem",
      ...over,
    },
    authored: { "--color-card": "var(--card)", "--radius-lg": "var(--radius)" },
    themes: [{ context: ".dark", mode: "Dark", properties: { "--card": "oklch(0.205 0 0)" } }],
  };
}

function card(id: string, refs: TokenRefs): ElementNode {
  const base = el(id, [0, 0]);
  return {
    ...base,
    style: { ...base.style, backgroundColor: rgba("oklch(1 0 0)"), borderRadius: [10, 10, 10, 10] },
    tokenRefs: refs,
  };
}

type Page = {
  width: number;
  heading: number;
  body?: number;
  version?: Capture["version"];
  boundaries?: number[] | null;
  props?: Record<string, string>;
  themeChoice?: { light: boolean; dark: boolean };
};

function page({
  width,
  heading,
  body = 16,
  version,
  boundaries = BOUNDARIES,
  props,
  themeChoice,
}: Page) {
  const children: CaptureNode[] = [
    card("card", { background: "--color-card", radius: "--radius-lg" }),
    ...[1, 2, 3].map((n) =>
      textNode(`h${n}`, {
        semantic: { tag: "h1", headingLevel: 1 },
        text: HEADLINE,
        runs: [
          run({ end: HEADLINE.length, size: heading, weight: 700, lineHeight: heading * 1.2 }),
        ],
      })
    ),
    ...[1, 2, 3].map((n) =>
      textNode(`p${n}`, {
        text: BODY,
        runs: [run({ end: BODY.length, size: body, lineHeight: 24 })],
        tokenRefs: { fontSize: "--text-base" },
      })
    ),
  ];
  const capture = cap(el("root", [0, 0], children));
  capture.source.url = "https://mainline.example.com/";
  capture.source.viewport.w = width;
  capture.tokens = tokens(props);
  if (boundaries) capture.breakpoints = { widths: boundaries, unreadable: 0 };
  if (version) capture.version = version;
  if (themeChoice) capture.themeChoice = themeChoice;
  return capture;
}

const device = (name: string, height: number): Capture["version"] => ({
  label: name,
  kind: "viewport",
  device: { id: name.toLowerCase().replaceAll(" ", "-"), name, height },
});
const extra = (breakpoint: string): Capture["version"] => ({
  label: breakpoint,
  kind: "viewport",
  breakpoint,
});

function entry(p: Page): DeviceEntry {
  const capture = page(p);
  return { capture, plan: mapCapture(capture, inter, LAYERED) };
}

/** Mainline's default devices plus the extra for `lg`. */
function mainline(over: Partial<Page> = {}): DeviceEntry[] {
  return [
    entry({ width: 1512, heading: 60, version: device("Laptop", 982), ...over }),
    entry({ width: 834, heading: 48, version: device("Tablet portrait", 1194), ...over }),
    entry({ width: 390, heading: 30, version: device("Phone portrait", 844), ...over }),
    entry({ width: 1024, heading: 36, version: extra("lg"), ...over }),
  ];
}

const BREAKPOINTS = ["base", "sm", "md", "lg", "xl", "min 1400"];
const order = (mode: string | undefined) => BREAKPOINTS.indexOf(mode ?? "");
const varOf = (layers: PlanLayers, key: string) => layers.variables.find((v) => v.key === key);
const aliasOf = (value: PlanVarValue | undefined) =>
  typeof value === "object" && value !== null && "alias" in value ? value.alias : undefined;
const modesOf = (layers: PlanLayers, name: string) =>
  layers.collections.find((c) => c.name === name)?.modes;
const priorityOf = (layers: PlanLayers, name: string) =>
  layers.collections.find((c) => c.name === name)?.priority;

/** Every key a plan binds by: variables, text styles and effect or gradient styles. */
function keysOf(plan: LayerPlan) {
  const vars: string[] = [];
  const styles: string[] = [];
  const effects: string[] = [];
  const gradients: string[] = [];
  const walk = (value: unknown, field?: string) => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, field);
      return;
    }
    if (typeof value === "string") {
      if (field === "colorKey" && !value.startsWith("paint:")) vars.push(value);
      if (field === "radiusKeys" || field === "spacingKeys") vars.push(value);
      if (field === "styleKey") styles.push(value);
      if (field === "effectStyleKey") effects.push(value);
      if (field === "gradientStyleKey") gradients.push(value);
      return;
    }
    if (typeof value !== "object" || value === null) return;
    for (const [key, inner] of Object.entries(value)) {
      walk(inner, field === "spacingKeys" ? field : key);
    }
  };
  walk(plan.ops);
  for (const style of plan.tokens.textStyles) vars.push(...Object.values(style.bind ?? {}));
  return { vars, styles, effects, gradients };
}

function expectResolves(layers: PlanLayers, plans: LayerPlan[]) {
  const byKey = new Map(layers.variables.map((v) => [v.key, v]));
  const modes = new Map(layers.collections.map((c) => [c.kind, c.modes.length]));
  for (const v of layers.variables) {
    expect(v.values).toHaveLength(modes.get(v.collection) ?? -1);
    for (const value of v.values) {
      const alias = aliasOf(value);
      if (alias) expect(byKey.has(alias)).toBe(true);
    }
  }
  for (const style of layers.effectStyles) {
    for (const key of style.colorKeys) if (key) expect(byKey.has(key)).toBe(true);
  }
  for (const style of layers.gradientStyles) {
    for (const key of style.stopKeys) if (key) expect(byKey.has(key)).toBe(true);
  }
  for (const plan of plans) {
    expect(plan.tokens.layers).toBe(layers);
    const keys = keysOf(plan);
    for (const key of keys.vars) expect(byKey.has(key)).toBe(true);
    const styleKeys = new Set(plan.tokens.textStyles.map((s) => s.key));
    for (const key of keys.styles) expect(styleKeys.has(key)).toBe(true);
    for (const key of keys.effects) {
      expect(layers.effectStyles.some((s) => s.key === key)).toBe(true);
    }
    for (const key of keys.gradients) {
      expect(layers.gradientStyles.some((s) => s.key === key)).toBe(true);
    }
  }
}

const headingRuns = (plan: LayerPlan) =>
  plan.ops.flatMap((op) =>
    op.op === "text" && op.text === HEADLINE ? (op as Extract<PlanOp, { op: "text" }>).runs : []
  );

describe("mergeDevices", () => {
  test("Color Mode holds the themes the first device chose", () => {
    const dark = { light: false, dark: true };
    const set = mainline({ themeChoice: dark });
    const { layers } = mergeDevices(set);
    expect(modesOf(layers, "Color Mode")).toEqual(["Dark"]);
    expect(layers.modes).toEqual(["Dark"]);
    expect(layers.activeMode).toBe("Dark");
    // The first device's choice, though the widest one chose both.
    const mixed = [
      entry({ width: 390, heading: 30, version: device("Phone portrait", 844), themeChoice: dark }),
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
    ];
    expect(mergeDevices(mixed).layers.modes).toEqual(["Dark"]);
  });

  test("devices become Device modes with their width and nominal height", () => {
    const { layers } = mergeDevices(mainline());
    expect(modesOf(layers, "Device")).toEqual(["Laptop", "Tablet portrait", "Phone portrait"]);
    expect(varOf(layers, "device:device/width")?.values).toEqual([1512, 834, 390]);
    expect(varOf(layers, "device:device/height")?.values).toEqual([982, 1194, 844]);
  });

  test("collections are created in order, Device and Breakpoint before Color Mode", () => {
    const { layers } = mergeDevices(mainline());
    expect(layers.collections.map((c) => c.kind)).toEqual([
      "palette",
      "radius",
      "typography",
      "device",
      "breakpoint",
      "colorMode",
      "theme",
    ]);
    expect(layers.collections.map((c) => c.name)).toContain("Breakpoint");
  });

  test("breakpoints with a capture become modes; the ones without are dropped and reported", () => {
    const { layers, report } = mergeDevices(mainline());
    // Smallest to largest; the frames' ranges lead the priority, widest device's first.
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "md", "lg", "min 1400"]);
    expect(priorityOf(layers, "Breakpoint")).toEqual(["min 1400", "md", "base", "lg"]);
    expect(report).toContain("No capture for the sm breakpoint.");
    expect(report).toContain("No capture for the xl breakpoint.");
    expect(varOf(layers, "breakpoint:breakpoint/min-width")?.values).toEqual([0, 768, 1024, 1400]);
    // A range's end is where the next mode starts, so the ranges with no capture leave no gap.
    expect(varOf(layers, "breakpoint:breakpoint/max-width")?.values).toEqual([767, 1023, 1399, 0]);
  });

  test("Breakpoint priority puts the frames' ranges first, so a mode limit drops extras' ranges", () => {
    const { layers } = mergeDevices([
      entry({ width: 390, heading: 30, version: device("Phone portrait", 844) }),
      entry({ width: 1280, heading: 40, version: extra("xl") }),
      entry({ width: 834, heading: 48, version: device("Tablet portrait", 1194) }),
      entry({ width: 640, heading: 32, version: extra("sm") }),
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
    ]);
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "sm", "md", "xl", "min 1400"]);
    expect(priorityOf(layers, "Breakpoint")).toEqual(["min 1400", "md", "base", "xl", "sm"]);
    const size = "theme:type/heading/1/size";
    expect(valueIn(layers, size, "min 1400")).toBe(60);
    expect(valueIn(layers, size, "xl")).toBe(40);
    expect(valueIn(layers, size, "sm")).toBe(32);
  });

  test("Mainline's breakpoints are smallest to largest, each Typography group after the last", () => {
    const { layers } = mergeDevices([
      ...mainline(),
      entry({ width: 640, heading: 32, version: extra("sm") }),
      entry({ width: 1280, heading: 40, version: extra("xl") }),
    ]);
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "sm", "md", "lg", "xl", "min 1400"]);
    expect(priorityOf(layers, "Breakpoint")).toEqual(["min 1400", "md", "base", "xl", "lg", "sm"]);
    const groups = layers.variables
      .filter((v) => v.collection === "typography" && v.name.includes("/type/"))
      .map((v) => v.name.split("/")[0]);
    expect([...new Set(groups)]).toEqual(["base", "sm", "md", "lg", "xl", "min 1400"]);
    // Each group is whole: no mode's variables come back after the next mode's.
    expect(groups).toEqual([...groups].sort((a, b) => order(a) - order(b)));
  });

  test("a text size that differs by breakpoint aliases per-breakpoint raw values", () => {
    const { layers, plans } = mergeDevices(mainline());
    const token = varOf(layers, "theme:type/heading/1/size");
    expect(token?.values).toEqual([{ alias: "breakpoint:type/heading/1/size" }]);
    expect(token?.description).toBe("Final theme token; source: Breakpoint");
    expect(varOf(layers, "breakpoint:type/heading/1/size")?.values).toEqual([
      { alias: "typography:base/type/heading/1/size" },
      { alias: "typography:md/type/heading/1/size" },
      { alias: "typography:lg/type/heading/1/size" },
      { alias: "typography:min 1400/type/heading/1/size" },
    ]);
    const raw = (mode: string) => varOf(layers, `typography:${mode}/type/heading/1/size`)?.values;
    expect(raw("min 1400")).toEqual([60]);
    expect(raw("md")).toEqual([48]);
    expect(raw("lg")).toEqual([36]);
    expect(raw("base")).toEqual([30]);
    // Line height differs too; tracking is 0 everywhere and stays unbound.
    expect(varOf(layers, "theme:type/heading/1/line-height")).toBeDefined();
    expect(varOf(layers, "theme:type/heading/1/tracking")).toBeUndefined();

    // Every device's headings link one text style, bound through those tokens.
    const keys = new Set(plans.flatMap((p) => headingRuns(p).map((r) => r.styleKey)));
    expect(keys.size).toBe(1);
    const style = plans[0]?.tokens.textStyles.find((s) => s.key === [...keys][0]);
    expect(style?.name).toBe("heading/1");
    expect(style?.bind?.fontSize).toBe("theme:type/heading/1/size");
    expect(style?.bind?.lineHeight).toBe("theme:type/heading/1/line-height");
  });

  test("values equal across every capture stay single, with no Breakpoint variable", () => {
    const { layers } = mergeDevices(mainline());
    expect(varOf(layers, "theme:color/card")?.values).toEqual([{ alias: "colorMode:color/card" }]);
    expect(layers.variables.filter((v) => v.name.endsWith("color/card"))).toHaveLength(2);
    expect(varOf(layers, "breakpoint:color/card")).toBeUndefined();
    expect(varOf(layers, "theme:radius/lg")?.values).toEqual([{ alias: "radius:radius/lg" }]);
    expect(varOf(layers, "breakpoint:radius/lg")).toBeUndefined();
    expect(modesOf(layers, "Color Mode")).toEqual(["Light", "Dark"]);
    expect(layers.activeMode).toBe("Light");
  });

  test("a site token that differs by breakpoint gets per-breakpoint raw values", () => {
    const entries = [
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
      entry({
        width: 390,
        heading: 30,
        body: 14,
        version: device("Phone portrait", 844),
        props: { "--text-base": "0.875rem" },
      }),
    ];
    const { layers, plans } = mergeDevices(entries);
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "min 1400"]);
    expect(varOf(layers, "theme:text/base")?.values).toEqual([{ alias: "breakpoint:text/base" }]);
    expect(varOf(layers, "breakpoint:text/base")?.values).toEqual([
      { alias: "typography:base/text/base" },
      { alias: "typography:min 1400/text/base" },
    ]);
    expect(varOf(layers, "typography:base/text/base")?.values).toEqual([14]);
    expect(varOf(layers, "typography:min 1400/text/base")?.values).toEqual([16]);
    // The body style keeps its binding to the site's token.
    const body = plans[0]?.tokens.textStyles.find((s) => s.name === "body/1");
    expect(body?.bind?.fontSize).toBe("theme:text/base");
    expectResolves(layers, plans);
  });

  test("a Color Mode token that differs by breakpoint keeps the widest range's value", () => {
    const { layers, report } = mergeDevices([
      entry({
        width: 390,
        heading: 30,
        version: device("Phone portrait", 844),
        props: { "--card": "oklch(0.9 0 0)" },
      }),
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
    ]);
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "min 1400"]);
    expect(report).toContain(
      "color/card differs by breakpoint in Color Mode; kept the min 1400 value."
    );
    const card = aliasOf(varOf(layers, "theme:color/card")?.values[0]);
    expect(card && varOf(layers, card)?.values.length).toBe(2);
    expect(JSON.stringify(varOf(layers, card as string))).not.toContain("0.9");
  });

  test("says how many stylesheets' breakpoints couldn't be read, the most of any capture", () => {
    const unreadable = (n: number) => (e: DeviceEntry) => {
      e.capture.breakpoints = { widths: BOUNDARIES, unreadable: n };
      return e;
    };
    const [laptop, tablet, phone] = mainline();
    const { report } = mergeDevices([
      unreadable(2)(laptop as DeviceEntry),
      unreadable(3)(tablet as DeviceEntry),
      unreadable(0)(phone as DeviceEntry),
    ]);
    expect(report).toContain("Breakpoints from 3 stylesheets couldn't be read.");
    const one = mergeDevices(mainline().map(unreadable(1)));
    expect(one.report).toContain("Breakpoints from 1 stylesheet couldn't be read.");
    expect(mergeDevices(mainline()).report.some((l) => l.includes("stylesheet"))).toBe(false);
  });

  test("a breakpoint whose extra the user left out isn't reported as having no capture", () => {
    const { report } = mergeDevices(mainline().slice(0, 3), { leftOut: ["lg"] });
    expect(report).not.toContain("No capture for the lg breakpoint.");
    expect(report).toContain("No capture for the sm breakpoint.");
  });

  test("frames list the devices with their modes, and no extra", () => {
    const { frames } = mergeDevices(mainline());
    expect(frames).toEqual([
      { index: 0, device: "Laptop", breakpoint: "min 1400" },
      { index: 1, device: "Tablet portrait", breakpoint: "md" },
      { index: 2, device: "Phone portrait", breakpoint: "base" },
    ]);
  });

  test("two devices in one range both get it, and the range takes the wider one's values", () => {
    const { layers, frames, report } = mergeDevices([
      entry({ width: 1440, heading: 56, version: device("Desktop", 900) }),
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
      entry({ width: 390, heading: 30, version: device("Phone portrait", 844) }),
    ]);
    expect(frames.map((f) => f.breakpoint)).toEqual(["min 1400", "min 1400", "base"]);
    expect(varOf(layers, "typography:min 1400/type/heading/1/size")?.values).toEqual([60]);
    expect(report).toContain(
      "Desktop shares the min 1400 breakpoint with Laptop and uses its values."
    );
  });

  test("a device sharing a range with the same values is not reported", () => {
    const { report } = mergeDevices([
      entry({ width: 1440, heading: 60, version: device("Desktop", 900) }),
      entry({ width: 1512, heading: 60, version: device("Laptop", 982) }),
    ]);
    expect(report.some((line) => line.includes("shares"))).toBe(false);
  });

  /** The value a Theme token holds in a Breakpoint mode, following every alias. */
  const valueIn = (layers: PlanLayers, key: string, mode: string): PlanVarValue | undefined => {
    const modes = new Map(layers.collections.map((c) => [c.kind, c.modes]));
    let v = varOf(layers, key);
    for (let depth = 0; v && depth < 8; depth++) {
      const at = v.collection === "breakpoint" ? (modes.get("breakpoint")?.indexOf(mode) ?? 0) : 0;
      const value = v.values[at];
      const alias = aliasOf(value);
      if (!alias) return value;
      v = varOf(layers, alias);
    }
    return undefined;
  };

  test("no recorded boundaries: each device width but the narrowest becomes one", () => {
    const entries = mainline({ boundaries: null }).slice(0, 3);
    const { layers, frames, plans, report } = mergeDevices(entries);
    expect(report).toContain(
      "This page records no breakpoints, so each device width was used as one."
    );
    expect(modesOf(layers, "Breakpoint")).toEqual(["base", "min 834", "min 1512"]);
    expect(priorityOf(layers, "Breakpoint")).toEqual(["min 1512", "min 834", "base"]);
    expect(varOf(layers, "breakpoint:breakpoint/min-width")?.values).toEqual([0, 834, 1512]);
    expect(frames.map((f) => f.breakpoint)).toEqual(["min 1512", "min 834", "base"]);
    expect(modesOf(layers, "Device")).toEqual(["Laptop", "Tablet portrait", "Phone portrait"]);
    const size = "theme:type/heading/1/size";
    expect(valueIn(layers, size, "min 1512")).toBe(60);
    expect(valueIn(layers, size, "min 834")).toBe(48);
    expect(valueIn(layers, size, "base")).toBe(30);
    expect(report.some((line) => line.startsWith("No capture"))).toBe(false);
    expectResolves(layers, plans);
  });

  test("one device and no boundaries: no Breakpoint collection and no breakpoint", () => {
    const { layers, frames, plans, report } = mergeDevices(
      mainline({ boundaries: null }).slice(0, 1)
    );
    expect(layers.collections.map((c) => c.kind)).not.toContain("breakpoint");
    expect(frames).toEqual([{ index: 0, device: "Laptop", breakpoint: null }]);
    expect(report).toEqual([]);
    expectResolves(layers, plans);
  });

  test("older captures with only a width become Device modes named by it", () => {
    const entries = [
      entry({ width: 1512, heading: 60, boundaries: null }),
      entry({ width: 834, heading: 48, boundaries: null }),
      entry({ width: 390, heading: 30, boundaries: null }),
    ];
    for (const e of entries) {
      expect(e.capture.breakpoints).toBeUndefined();
      expect(e.capture.version).toBeUndefined();
    }
    const { layers, frames, plans } = mergeDevices(entries);
    expect(modesOf(layers, "Device")).toEqual(["1512", "834", "390"]);
    expect(varOf(layers, "device:device/height")?.values).toEqual([0, 0, 0]);
    expect(frames).toEqual([
      { index: 0, device: "1512", breakpoint: "min 1512" },
      { index: 1, device: "834", breakpoint: "min 834" },
      { index: 2, device: "390", breakpoint: "base" },
    ]);
    // The phone's heading reads the phone's size through its Breakpoint mode.
    expect(valueIn(layers, "theme:type/heading/1/size", "base")).toBe(30);
    expect(valueIn(layers, "theme:type/heading/1/size", "min 834")).toBe(48);
    expectResolves(layers, plans);
  });

  test("effect styles from different captures get unique names", () => {
    const shadowed = (id: string, blur: number): ElementNode => {
      const base = el(id, [0, 0]);
      const color = rgba("rgb(0 0 0 / 0.1)");
      return {
        ...base,
        style: {
          ...base.style,
          boxShadows: [{ inset: false, x: 0, y: 1, blur, spread: 0, color }],
        },
      };
    };
    const withShadows = (p: Page, blur: number): DeviceEntry => {
      const capture = page(p);
      if (capture.root.kind === "element") {
        capture.root.children.push(...["s1", "s2", "s3"].map((id) => shadowed(id, blur)));
      }
      return { capture, plan: mapCapture(capture, inter, LAYERED) };
    };
    const { layers, plans } = mergeDevices([
      withShadows({ width: 1512, heading: 60, version: device("Laptop", 982) }, 3),
      withShadows({ width: 390, heading: 30, version: device("Phone portrait", 844) }, 8),
    ]);
    expect(layers.effectStyles.map((s) => s.name)).toEqual(["shadow/1", "shadow/2"]);
    expectResolves(layers, plans);
  });

  test("every plan's keys resolve in the merged layers", () => {
    const { layers, plans } = mergeDevices(mainline());
    expect(plans).toHaveLength(4);
    expectResolves(layers, plans);
  });

  test("a split near the cap counts its Breakpoint variables", () => {
    const filled = (filler: number) => {
      const entries = mainline();
      const layers = entries[0]?.plan.tokens.layers as PlanLayers;
      layers.variables = [
        ...Array.from(
          { length: filler },
          (_, n): PlanVariable => ({
            key: `palette:filler/${n}`,
            name: `filler/${n}`,
            collection: "palette",
            type: "FLOAT",
            values: [n],
            description: "Filler",
            scopes: [],
          })
        ),
        ...layers.variables,
      ];
      return mergeDevices(entries);
    };
    // Each type split costs 4 raw values, a Breakpoint variable and a Theme token: 6.
    const before = filled(0).layers.variables.length - 12;
    // Room for 11 more: the size splits, and the line height no longer fits.
    const { layers, plans, report } = filled(1000 - 11 - before);
    expect(layers.variables.length).toBeLessThanOrEqual(1000);
    expect(varOf(layers, "theme:type/heading/1/size")).toBeDefined();
    expect(varOf(layers, "theme:type/heading/1/line-height")).toBeUndefined();
    expect(report).toContain(
      "heading/1 line-height differs by breakpoint; kept, at the variable limit."
    );
    expect(report.some((line) => line.includes("past the 1,000-variable limit"))).toBe(true);
    expectResolves(layers, plans);
  });

  test("the merged layers stay within the variable cap, and say what was left out", () => {
    const entries = mainline({ boundaries: null }).slice(0, 2);
    entries.forEach((e, at) => {
      const layers = e.plan.tokens.layers as PlanLayers;
      const filler = Array.from(
        { length: 900 },
        (_, n): PlanVariable => ({
          key: `palette:filler-${at}/${n}`,
          name: `filler-${at}/${n}`,
          collection: "palette",
          type: "FLOAT",
          values: [n],
          description: "Filler",
          scopes: [],
        })
      );
      layers.variables = [...filler, ...layers.variables];
    });
    const { layers, plans, report } = mergeDevices(entries);
    expect(layers.variables.length).toBeLessThanOrEqual(1000);
    expect(
      report.some((line) => /variables past the 1,000-variable limit were left out/.test(line))
    ).toBe(true);
    expectResolves(layers, plans);
  });

  test("captures go by the width they were laid out at, not their client width", () => {
    // A classic scrollbar takes 15 px off the client width; media queries match the full width.
    const at = (width: number, heading: number, version: Capture["version"]) =>
      entry({ width: width - 15, heading, version: { ...version, width } as Capture["version"] });
    const { layers, frames, report } = mergeDevices([
      at(1512, 60, device("Laptop", 982)),
      at(834, 48, device("Tablet portrait", 1194)),
      at(390, 30, device("Phone portrait", 844)),
      at(640, 32, extra("sm")),
      at(1024, 36, extra("lg")),
      at(1280, 40, extra("xl")),
    ]);
    expect([...(modesOf(layers, "Breakpoint") ?? [])].sort()).toEqual(
      ["base", "lg", "md", "min 1400", "sm", "xl"].sort()
    );
    expect(report.some((line) => line.startsWith("No capture"))).toBe(false);
    expect(report.some((line) => line.includes("shares"))).toBe(false);
    expect(varOf(layers, "device:device/width")?.values).toEqual([1512, 834, 390]);
    expect(frames.map((f) => f.breakpoint)).toEqual(["min 1400", "md", "base"]);
    const size = "theme:type/heading/1/size";
    expect(valueIn(layers, size, "md")).toBe(48);
    expect(valueIn(layers, size, "lg")).toBe(36);
    expect(valueIn(layers, size, "sm")).toBe(32);
    expect(valueIn(layers, size, "xl")).toBe(40);
  });

  test("an older extra goes in the range it was captured for, whatever its client width", () => {
    const { layers, report } = mergeDevices([
      entry({ width: 1497, heading: 60, version: device("Laptop", 982) }),
      entry({ width: 1009, heading: 36, version: extra("lg") }),
      entry({ width: 375, heading: 30, version: device("Phone portrait", 844) }),
    ]);
    expect(modesOf(layers, "Breakpoint")).toContain("lg");
    expect(modesOf(layers, "Breakpoint")).not.toContain("md");
    expect(valueIn(layers, "theme:type/heading/1/size", "lg")).toBe(36);
    expect(report).not.toContain("No capture for the lg breakpoint.");
  });

  test("a capture without device data goes by its numeric label, not its client width", () => {
    const widthOnly = (label: string, width: number): Capture["version"] => ({
      label,
      kind: "viewport",
    });
    // A classic scrollbar makes the client width 15 px narrower than the width chosen.
    const { layers, frames } = mergeDevices([
      entry({ width: 1497, heading: 60, version: widthOnly("1512", 1497) }),
      entry({ width: 819, heading: 48, version: widthOnly("834", 819) }),
      entry({ width: 390, heading: 30, version: widthOnly("Phone", 390) }),
    ]);
    expect(modesOf(layers, "Device")).toEqual(["1512", "834", "390"]);
    expect(varOf(layers, "device:device/width")?.values).toEqual([1512, 834, 390]);
    expect(frames.map((f) => f.device)).toEqual(["1512", "834", "390"]);
  });
});

test("a radius name with different values is reported once for the set, not per device", () => {
  const rounded = (id: string, px: number): ElementNode => {
    const base = el(id, [0, 0]);
    return {
      ...base,
      style: { ...base.style, borderRadius: [px, px, px, px] },
      tokenRefs: { radiusClass: ["md", "md", "md", "md"] },
    };
  };
  const entries = mainline().map(({ capture }) => {
    const root = capture.root as ElementNode;
    capture.root = { ...root, children: [...root.children, rounded("m1", 6), rounded("m2", 7)] };
    return { capture, plan: mapCapture(capture, inter, LAYERED) };
  });
  const line = "radius/md has different values on this page.";
  for (const { plan } of entries) expect(plan.report.warnings).toContain(line);
  const { report, plans } = mergeDevices(entries);
  expect(report.filter((l) => l === line)).toHaveLength(1);
  for (const plan of plans) expect(plan.report.warnings).not.toContain(line);
});

test("theme notes are reported once for the set, not per device", () => {
  const line = "This page has no dark theme, so only Light was made.";
  const entries = mainline({ themeChoice: { light: false, dark: true } }).map(({ capture }) => {
    capture.tokens.themes = [];
    return { capture, plan: mapCapture(capture, inter, LAYERED) };
  });
  for (const { plan } of entries) expect(plan.report.warnings).toContain(line);
  const { report, plans } = mergeDevices(entries);
  expect(report.filter((l) => l === line)).toHaveLength(1);
  for (const plan of plans) expect(plan.report.warnings).not.toContain(line);
});

test("a set with no language merges as before", () => {
  const { layers, plans, frames, report } = mergeDevices(mainline());
  // Recorded before languages were added: a set without them must merge exactly so.
  expect({
    collections: layers.collections,
    variables: layers.variables.map((v) => `${v.key} ${JSON.stringify(v.values)}`),
    frames,
    report,
    textStyles: plans[0]?.tokens.textStyles.map((s) => `${s.key} ${JSON.stringify(s.bind ?? {})}`),
    texts: plans.map((plan) =>
      plan.ops.flatMap((op) =>
        op.op === "text" ? [`${op.id} ${op.runs.map((r) => r.styleKey).join(",")}`] : []
      )
    ),
  }).toMatchSnapshot();
});

describe("languages", () => {
  const LANGUAGES: Record<string, PageLanguage> = {
    en: { code: "en", name: "English", url: "https://lang.example.com/en", current: true },
    sv: { code: "sv", name: "Svenska", url: "https://lang.example.com/sv", current: false },
  };
  const EN = {
    header: ["Tracer", "Import any page"],
    main: ["Learn more", "Learn more", "Learn more", "Learn more", "Learn more", "Learn more"],
  };
  const SV = {
    header: ["Tracer", "Importera vilken sida som helst"],
    main: ["Läs mer", "Läs mer", "Läs mer", "Mer info", "Mer info", "Mer info"],
  };
  type Copy = { header: string[]; main: (string | TextNode)[] };
  const DEVICES = { Laptop: [1512, 982], Phone: [390, 844] } as const;

  const text = (id: string, copy: string | TextNode) =>
    typeof copy === "string"
      ? textNode(id, { text: copy, runs: [run({ end: copy.length })] })
      : copy;

  function langEntry(code: string, name: keyof typeof DEVICES, copy: Copy): DeviceEntry {
    const [width, height] = DEVICES[name];
    const capture = cap(
      el(
        "root",
        [0, 0],
        [
          el(
            "header",
            [0, 0],
            copy.header.map((c, i) => text(`h${i}`, c)),
            { semantic: { tag: "header", landmark: "banner" } }
          ),
          el(
            "main",
            [0, 100],
            copy.main.map((c, i) => text(`m${i}`, c)),
            { semantic: { tag: "main", landmark: "main" } }
          ),
        ],
        { semantic: { tag: "body" } }
      )
    );
    capture.source.url = (LANGUAGES[code] as PageLanguage).url;
    capture.source.viewport.w = width;
    capture.version = device(name, height);
    capture.language = LANGUAGES[code];
    return { capture, plan: mapCapture(capture, inter, LAYERED) };
  }

  const textOps = (plan: LayerPlan) =>
    plan.ops.filter((op): op is Extract<PlanOp, { op: "text" }> => op.op === "text");
  const languageVars = (layers: PlanLayers) =>
    layers.variables.filter((v) => v.collection === "language");

  test("paired texts bind to Language variables shared across devices", () => {
    const entries = [
      langEntry("en", "Laptop", EN),
      langEntry("en", "Phone", EN),
      langEntry("sv", "Laptop", SV),
      langEntry("sv", "Phone", SV),
    ];
    const { layers, plans, frames } = mergeDevices(entries);
    expect(modesOf(layers, "Language")).toEqual(["English", "Svenska"]);
    const kinds = layers.collections.map((c) => c.kind);
    expect(kinds.indexOf("language")).toBe(kinds.indexOf("theme") - 1);
    expect(frames.map((f) => f.index)).toEqual([0, 1]);

    const vars = languageVars(layers);
    expect(vars.map((v) => v.values)).toEqual([
      ["Tracer", "Tracer"],
      ["Import any page", "Importera vilken sida som helst"],
      ["Learn more", "Läs mer"],
      ["Learn more", "Mer info"],
    ]);
    expect(vars.map((v) => v.name)).toEqual([
      "Header/Tracer",
      "Header/Import any page",
      "Main/Learn more",
      "Main/Learn more-2",
    ]);
    for (const v of vars) {
      expect(v.type).toBe("STRING");
      expect(v.scopes).toEqual(["TEXT_CONTENT"]);
      expect(v.description).toBe("From the page in English, Svenska");
    }
    const keysOn = (plan: LayerPlan) => textOps(plan).map((op) => op.textKey);
    expect(keysOn(plans[0] as LayerPlan)).toEqual([
      "language:Header/Tracer",
      "language:Header/Import any page",
      ...Array(3).fill("language:Main/Learn more"),
      ...Array(3).fill("language:Main/Learn more-2"),
    ]);
    expect(keysOn(plans[1] as LayerPlan)).toEqual(keysOn(plans[0] as LayerPlan));
    expectResolves(layers, plans);
  });

  test("a device whose language page pairs under 80% still binds its paired texts", () => {
    const longer = { header: EN.header, main: [...EN.main, "Learn more", "Learn more"] };
    const few = { header: SV.header, main: SV.main.slice(0, 4) };
    const entries = [
      langEntry("en", "Laptop", EN),
      langEntry("en", "Phone", longer),
      langEntry("sv", "Laptop", SV),
      langEntry("sv", "Phone", few),
    ];
    const merge = mergeDevices(entries);
    const { layers, plans, report } = merge;
    expect("languageFrames" in merge).toBe(false);
    expect(modesOf(layers, "Language")).toEqual(["English", "Svenska"]);
    expect(textOps(plans[0] as LayerPlan).every((op) => op.textKey !== undefined)).toBe(true);
    // Six of the Phone's ten texts pair; the other four stay in English.
    expect(textOps(plans[1] as LayerPlan).map((op) => op.textKey !== undefined)).toEqual([
      ...Array(6).fill(true),
      ...Array(4).fill(false),
    ]);
    expect(report).toContain("Only 60% of the English page matches Svenska on Phone.");
    expect(report).toContain("4 texts have no Svenska version and stay in English.");
    expect(report.some((line) => line.startsWith("Only") && line.endsWith("on Laptop."))).toBe(
      false
    );
    expect(report.some((line) => line.includes("differs too much"))).toBe(false);
  });

  /** An entry whose elements `tags` are sections instead: their texts pair by place with none. */
  const elsewhere = (entry: DeviceEntry, ...tags: string[]): DeviceEntry => {
    const root = entry.capture.root as ElementNode;
    entry.capture.root = {
      ...root,
      children: root.children.map((c) =>
        c.kind === "element" && tags.includes(c.semantic.tag)
          ? { ...c, semantic: { ...c.semantic, tag: "section" } }
          : c
      ),
    };
    return entry;
  };

  test("a page that pairs no text makes no Language collection, and says why", () => {
    const unrelated = { header: ["Nyheter", "Kalender"], main: ["Om oss", "Kontakt"] };
    const { layers, plans, report } = mergeDevices([
      langEntry("en", "Laptop", EN),
      elsewhere(langEntry("sv", "Laptop", unrelated), "header", "main"),
    ]);
    expect(layers.collections.map((c) => c.kind)).not.toContain("language");
    expect(languageVars(layers)).toEqual([]);
    expect(textOps(plans[0] as LayerPlan).some((op) => op.textKey !== undefined)).toBe(false);
    expect(report).toContain("Only 0% of the English page matches Svenska on Laptop.");
    expect(report).toContain("8 texts have no Svenska version and stay in English.");
    expect(report).toContain("4 texts exist only in Svenska and weren't added.");
  });

  test("a page whose other language shares only its header binds the header", () => {
    // Like kth.se: the Svenska start page and the English one share the header, little else.
    const own = { ...LANGUAGES.sv, current: true } as PageLanguage;
    const other = { ...LANGUAGES.en, current: false } as PageLanguage;
    const header = ["KTH", "Utbildning", "Forskning", "Samverkan", "Om KTH", "Sök", "Meny"];
    const sv = { header, main: Array.from({ length: 13 }, (_, i) => `Nyhet ${i + 1}`) };
    const en = {
      header: ["KTH", "Education", "Research", "Collaboration", "About KTH", "Search", "Menu"],
      main: ["Welcome to KTH", "Study with us", "Find a programme"],
    };
    const entry = (code: "sv" | "en", name: keyof typeof DEVICES) => {
      const made = langEntry(code, name, code === "sv" ? sv : en);
      made.capture.language = code === "sv" ? own : other;
      return code === "en" ? elsewhere(made, "main") : made;
    };
    const { layers, plans, report } = mergeDevices([
      entry("sv", "Laptop"),
      entry("sv", "Phone"),
      entry("en", "Laptop"),
      entry("en", "Phone"),
    ]);
    expect(modesOf(layers, "Language")).toEqual(["Svenska", "English"]);
    for (const plan of plans.slice(0, 2)) {
      const bound = textOps(plan as LayerPlan).map((op) => op.textKey !== undefined);
      expect(bound).toEqual([...Array(7).fill(true), ...Array(13).fill(false)]);
    }
    expect(languageVars(layers).map((v) => v.values[1])).toEqual(en.header);
    expect(report).toContain("Only 35% of the Svenska page matches English on Laptop.");
    expect(report).toContain("Only 35% of the Svenska page matches English on Phone.");
    expect(report).toContain("26 texts have no English version and stay in Svenska.");
    expect(report).toContain("6 texts exist only in English and weren't added.");
  });

  test("with three languages, one that pairs nothing on a device keeps English there", () => {
    const de = { code: "de", name: "Deutsch", url: "https://lang.example.com/de", current: false };
    const DE = {
      header: ["Tracer", "Importiere jede Seite"],
      main: ["Mehr", "Mehr", "Mehr", "Weiter", "Weiter", "Weiter"],
    };
    const german = (name: keyof typeof DEVICES, copy: Copy) => {
      const made = langEntry("sv", name, copy);
      made.capture.language = de;
      return made;
    };
    const phoneEn = { header: ["Tracer", "Open menu"], main: EN.main };
    const phoneSv = { header: ["Tracer", "Öppna meny"], main: SV.main };
    const unrelated = { header: ["Neuigkeiten", "Kalender"], main: ["Über uns", "Kontakt"] };
    const { layers, plans, report } = mergeDevices([
      langEntry("en", "Laptop", EN),
      langEntry("en", "Phone", phoneEn),
      langEntry("sv", "Laptop", SV),
      langEntry("sv", "Phone", phoneSv),
      german("Laptop", DE),
      elsewhere(
        german("Phone", { ...unrelated, main: [...unrelated.main, ...DE.main] }),
        "header",
        "main"
      ),
    ]);
    expect(modesOf(layers, "Language")).toEqual(["English", "Svenska", "Deutsch"]);
    const laptopKeys = new Set(textOps(plans[0] as LayerPlan).map((op) => op.textKey));
    expect(textOps(plans[1] as LayerPlan).every((op) => op.textKey !== undefined)).toBe(true);
    const phoneOnly = languageVars(layers).filter((v) => !laptopKeys.has(v.key));
    expect(phoneOnly.length).toBeGreaterThan(0);
    for (const v of phoneOnly) expect(v.values[2]).toBe(v.values[0]);
    expect(phoneOnly.map((v) => v.values[1])).toContain("Öppna meny");
    expect(report).toContain("Only 0% of the English page matches Deutsch on Phone.");
    expect(report).toContain("8 texts have no Deutsch version and stay in English.");
    expect(report).toContain("10 texts exist only in Deutsch and weren't added.");
    expect(report.some((line) => line.includes("Svenska"))).toBe(false);
  });

  test("unpaired and mixed texts stay plain and are reported", () => {
    const mixed = textNode("m0", {
      text: "Läs mer",
      runs: [run({ end: 3 }), run({ start: 3, end: 7, weight: 700 })],
    });
    const sv = {
      header: [...SV.header, "Bara på svenska", "Också bara på svenska"],
      main: [mixed, ...SV.main.slice(1, 5)],
    };
    const entries = [langEntry("en", "Laptop", EN), langEntry("sv", "Laptop", sv)];
    const { plans, report } = mergeDevices(entries);
    expect(report).toContain("2 texts exist only in Svenska and weren't added.");
    expect(report).toContain("1 text has no Svenska version and stays in English.");
    expect(report).toContain("1 text with mixed styles stays in English.");
    const ops = textOps(plans[0] as LayerPlan);
    expect(ops[2]?.textKey).toBeUndefined();
    expect(ops[7]?.textKey).toBeUndefined();
    expect(ops.filter((op) => op.textKey !== undefined)).toHaveLength(6);
  });

  test("counts in the report lines are summed across devices", () => {
    const sv = { header: SV.header, main: SV.main.slice(0, 5) };
    const { report } = mergeDevices([
      langEntry("en", "Laptop", EN),
      langEntry("en", "Phone", EN),
      langEntry("sv", "Laptop", sv),
      langEntry("sv", "Phone", sv),
    ]);
    expect(report).toContain("2 texts have no Svenska version and stay in English.");
  });

  test("a set with no capture in the page's own language merges without languages", () => {
    const entries = [langEntry("en", "Laptop", EN), langEntry("sv", "Phone", SV)];
    for (const e of entries)
      e.capture.language = { ...(e.capture.language as PageLanguage), current: false };
    const { layers, report } = mergeDevices(entries);
    expect(layers.collections.map((c) => c.kind)).not.toContain("language");
    expect(report).toContain("No capture in the page's own language, so languages were left out.");
  });

  describe("in repeated parts", () => {
    const COMPONENTS = { ...LAYERED, components: true };
    /** Three `x-card`s in main, each holding one text: a component with three instances. */
    function cards(code: string, words: string[]): DeviceEntry {
      const row = {
        ...el("main", [0, 0]).layout,
        display: "flex",
        flexDirection: "row",
        alignItems: "flex-start",
      } as ElementNode["layout"];
      const capture = cap(
        el(
          "root",
          [0, 0],
          [
            el(
              "main",
              [0, 0],
              words.map((w, i) =>
                el(
                  `card${i}`,
                  [i * 120, 0],
                  [{ ...text(`t${i}`, w), box: { x: i * 120, y: 0, w: 100, h: 20 } }],
                  { semantic: { tag: "x-card" } }
                )
              ),
              { semantic: { tag: "main", landmark: "main" }, layout: row }
            ),
          ],
          { semantic: { tag: "body" } }
        )
      );
      capture.source.viewport.w = 1512;
      capture.version = device("Laptop", 982);
      capture.language = LANGUAGES[code];
      return { capture, plan: mapCapture(capture, inter, COMPONENTS) };
    }
    const instances = (plan: LayerPlan) =>
      plan.ops.filter((op): op is Extract<PlanOp, { op: "instance" }> => op.op === "instance");
    const overrideKeys = (plan: LayerPlan) =>
      instances(plan).map((op) =>
        op.overrides.map((o) => (o.kind === "text" ? o.textKey : o.kind))
      );

    test("each instance's text binds, and the main binds its first occurrence's", () => {
      const en = cards("en", ["Learn more", "Learn more", "Learn more"]);
      expect(en.plan.report.components).toBe(1);
      const { layers, plans, report } = mergeDevices([
        en,
        cards("sv", ["Läs mer", "Mer info", "Läs mer"]),
      ]);
      const vars = languageVars(layers);
      expect(vars.map((v) => v.values)).toEqual([
        ["Learn more", "Läs mer"],
        ["Learn more", "Mer info"],
      ]);
      const [first, second] = vars.map((v) => v.key);
      const plan = plans[0] as LayerPlan;
      expect(textOps(plan).map((op) => op.textKey)).toEqual([first]);
      // The first occurrence is the main, so its instance shows the main's binding.
      expect(overrideKeys(plan)).toEqual([[], [second], [first]]);
      expect(vars.map((v) => v.name)).toEqual(["Main/Learn more", "Main/Learn more-2"]);
      expect(JSON.stringify(plan.ops)).not.toContain('"source"');
      expect(report.some((line) => line.includes("repeated"))).toBe(false);
      expectResolves(layers, plans);
    });

    test("a paired text no layer shows on its own is reported", () => {
      const en = cards("en", ["Learn more", "Learn more", "Learn more"]);
      for (const op of instances(en.plan)) op.overrides = [];
      const { layers, report } = mergeDevices([en, cards("sv", ["Läs mer", "Läs mer", "Läs mer"])]);
      expect(languageVars(layers)).toHaveLength(1);
      expect(report).toContain("2 texts in repeated parts stay in English.");
    });
  });

  test("texts past the Language cap stay plain and are reported once", () => {
    const many = (prefix: string) =>
      Array.from({ length: MAX_LANGUAGE_VARIABLES + 3 }, (_, i) => `${prefix} ${i}`);
    const entries = [
      langEntry("en", "Laptop", { header: [], main: many("Item") }),
      langEntry("sv", "Laptop", { header: [], main: many("Sak") }),
    ];
    const { layers, report } = mergeDevices(entries);
    expect(languageVars(layers)).toHaveLength(MAX_LANGUAGE_VARIABLES);
    expect(report).toContain("3 texts stay in English: the Language collection is full.");
  });
});

describe("components across devices", () => {
  const ON = { ...DEFAULT_IMPORT_OPTIONS, components: true, layers: true };
  const white = { r: 1, g: 1, b: 1, a: 1 };
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const red = { r: 1, g: 0, b: 0, a: 1 };
  const clear = { r: 0, g: 0, b: 0, a: 0 };
  const SIZES = { Laptop: [1512, 982], Phone: [390, 844] } as const;

  type Btn = {
    bg?: typeof white;
    pad?: number;
    label?: string;
    padRef?: string;
    /** An icon before the label: its markup and size. */
    icon?: { markup: string; size: number };
  };

  /** A coded Button: a row with padding, a background and a label. */
  function btn(
    id: string,
    props: Record<string, string>,
    { bg = white, pad = 16, label = id, padRef, icon }: Btn = {}
  ): ElementNode {
    const base = el(id, [0, 0]);
    const at = pad + (icon?.size ?? 0);
    return el(
      id,
      [0, 0],
      [
        ...(icon
          ? [
              {
                id: `${id}-i`,
                kind: "svg",
                box: { x: pad, y: pad, w: icon.size, h: icon.size },
                paintOrder: 0,
                visible: true,
                opacity: 1,
                blendMode: "normal",
                semantic: { tag: "svg" },
                markup: icon.markup,
              } as CaptureNode,
            ]
          : []),
        textNode(`${id}-t`, {
          text: label,
          box: { x: at, y: pad, w: 40, h: 16 },
          lines: [{ x: at, y: pad, w: 40, h: 16 }],
          runs: [run({ end: label.length })],
        }),
      ],
      {
        semantic: { tag: "button" },
        layout: {
          display: "flex",
          flexDirection: "row",
          flexWrap: "nowrap",
          justifyContent: "normal",
          alignItems: "flex-start",
          gap: [0, 0],
          position: "static",
          padding: [pad, pad, pad, pad],
          margin: [0, 0, 0, 0],
          order: 0,
          grow: 0,
          shrink: 1,
        },
        style: { ...base.style, backgroundColor: bg },
        component: { source: "react", name: "Button", props },
        ...(padRef ? { tokenRefs: { padding: [padRef, padRef, padRef, padRef] } } : {}),
      },
      [at + 40 + pad, Math.max(16, icon?.size ?? 0) + 2 * pad]
    );
  }

  /** The entry as captured in a language: English is the page's own. */
  const inLanguage = (entry: DeviceEntry, code: "en" | "sv"): DeviceEntry => {
    const url = `https://a.example/${code}`;
    entry.capture.language = {
      code,
      name: code === "en" ? "English" : "Svenska",
      url,
      current: code === "en",
    };
    entry.capture.source.url = url;
    return { ...entry, ...mapCaptureParts(entry.capture, inter, ON) };
  };

  function on(
    name: keyof typeof SIZES,
    children: CaptureNode[],
    props: Record<string, string> = {},
    options = ON
  ): DeviceEntry {
    const [width, height] = SIZES[name];
    const capture = cap(el("root", [0, 0], children, { semantic: { tag: "body" } }));
    capture.source.url = "https://mainline.example.com/";
    capture.source.viewport.w = width;
    capture.version = device(name, height);
    capture.breakpoints = { widths: BOUNDARIES, unreadable: 0 };
    capture.tokens = { cssCustomProperties: props };
    return { capture, ...mapCaptureParts(capture, inter, options) };
  }

  const pair = (prefix: string, over: Btn = {}) => [
    btn(`${prefix}a`, { variant: "outline", size: "icon" }, { pad: 8, ...over }),
    btn(`${prefix}b`, { variant: "outline", size: "icon" }, { pad: 8, ...over }),
    btn(`${prefix}c`, {}, { bg: black, ...over }),
    btn(`${prefix}d`, {}, { bg: black, ...over }),
  ];

  type FrameOp = Extract<PlanOp, { op: "frame" }>;
  type InstanceOp = Extract<PlanOp, { op: "instance" }>;
  const named = (key: string | undefined) => /^(set|component|icon):/.test(key ?? "");
  const mainsOf = (ops: PlanOp[]) =>
    ops.filter((o): o is FrameOp => o.op === "frame" && o.parent === null && !!o.component);
  const instancesOf = (plan: LayerPlan) =>
    plan.ops.filter((o): o is InstanceOp => o.op === "instance");
  const variantsOf = (ops: PlanOp[], set: string) =>
    mainsOf(ops)
      .filter((m) => m.component?.set?.name === set)
      .map((m) => m.component?.name);

  test("one Button set for both frames, its definitions in the merge only", () => {
    const merge = mergeDevices([on("Laptop", pair("l")), on("Phone", pair("p"))]);
    expect(variantsOf(merge.components, "Button")).toEqual([
      "Variant=outline, Size=icon",
      "Variant=default, Size=default",
    ]);
    for (const plan of merge.plans) {
      expect(mainsOf(plan.ops).filter((m) => named(m.component?.key))).toEqual([]);
    }
    const keys = merge.plans.map((plan) => instancesOf(plan).map((o) => o.key));
    expect(keys[0]).toEqual([
      "set:Button|Variant=outline, Size=icon",
      "set:Button|Variant=outline, Size=icon",
      "set:Button|Variant=default, Size=default",
      "set:Button|Variant=default, Size=default",
    ]);
    expect(keys[1]).toEqual(keys[0]);
    // Built from the widest frame.
    const main = mainsOf(merge.components)[0] as FrameOp;
    expect(main.id).toBe("set:Button|Variant=outline, Size=icon/la");
    expect(merge.report).toContain("Button: 2 variants from the page's code (Variant, Size).");
    for (const plan of merge.plans) {
      expect(plan.report.warnings.some((w) => w.startsWith("Button:"))).toBe(false);
    }
  });

  test("a variant only the Phone shows joins the set, built from the Phone", () => {
    const ghost = (id: string) => btn(id, { variant: "ghost" }, { bg: clear });
    const merge = mergeDevices([
      on("Laptop", pair("l")),
      on("Phone", [...pair("p"), ghost("pg1"), ghost("pg2")]),
    ]);
    expect(variantsOf(merge.components, "Button")).toEqual([
      "Variant=outline, Size=icon",
      "Variant=default, Size=default",
      "Variant=ghost, Size=default",
    ]);
    const ghostMain = mainsOf(merge.components).find(
      (m) => m.component?.name === "Variant=ghost, Size=default"
    );
    expect(ghostMain?.id).toBe("set:Button|Variant=ghost, Size=default/pg1");
    expect(merge.report).toContain("Button: 3 variants from the page's code (Variant, Size).");
  });

  test("a prop kept on one device is kept on every device, so the keys agree", () => {
    // The Laptop's buttons all look alike, so alone it would keep no prop.
    const laptop = [
      btn("la", { variant: "outline" }, { bg: white }),
      btn("lb", { variant: "outline" }, { bg: white }),
    ];
    const phone = [
      btn("pa", { variant: "outline" }, { bg: white }),
      btn("pb", { variant: "default" }, { bg: black }),
    ];
    const merge = mergeDevices([on("Laptop", laptop), on("Phone", phone)]);
    const keys = merge.plans.map((plan) => instancesOf(plan).map((o) => o.key));
    expect(keys).toEqual([
      ["set:Button|Variant=outline", "set:Button|Variant=outline"],
      ["set:Button|Variant=outline", "set:Button|Variant=default"],
    ]);
    expect(variantsOf(merge.components, "Button")).toEqual(["Variant=outline", "Variant=default"]);
    expect(merge.report).toContain("Button: 2 variants from the page's code (Variant).");
    expect(merge.report.some((line) => line.includes("different"))).toBe(false);
  });

  test("padding from a token that varies by breakpoint is the same variant (Review Focus 3)", () => {
    const merge = mergeDevices([
      on("Laptop", pair("l", { padRef: "--btn-padding" }), { "--btn-padding": "16px" }),
      on(
        "Phone",
        pair("p", { pad: 12, padRef: "--btn-padding" }).map((b, i) =>
          i < 2 ? btn(b.id, { variant: "outline", size: "icon" }, { pad: 12 }) : b
        ),
        { "--btn-padding": "12px" }
      ),
    ]);
    // Phone's icon buttons have 12 px unbound, where the Laptop's 8: a real difference.
    const keys = merge.plans.map((plan) => instancesOf(plan).map((o) => o.key));
    expect(keys[1]).toEqual([
      "set:Button|Variant=default, Size=default",
      "set:Button|Variant=default, Size=default",
    ]);
    const frame = merge.plans[1]?.ops.find((o) => o.id === "pc");
    expect(frame?.op).toBe("instance");
    expect(merge.report).toContain(
      "2 buttons look different from their Button variant and stay as they are."
    );
  });

  test("buttons that differ only by a breakpoint token are instances, with no look line", () => {
    const merge = mergeDevices([
      on("Laptop", pair("l", { pad: 16, padRef: "--btn-padding" }), { "--btn-padding": "16px" }),
      on("Phone", pair("p", { pad: 12, padRef: "--btn-padding" }), { "--btn-padding": "12px" }),
    ]);
    const layout = (mainsOf(merge.components)[1] as FrameOp).layout;
    const key = "spacingKeys" in layout ? layout.spacingKeys?.padding?.[0] : undefined;
    expect(key).toBeDefined();
    const token = merge.layers.variables.find((v) => v.key === key);
    expect(aliasOf(token?.values[0])?.startsWith("breakpoint:")).toBe(true);
    for (const plan of merge.plans) {
      expect(instancesOf(plan).map((o) => o.key)).toHaveLength(4);
    }
    expect(merge.report.some((line) => line.includes("look different"))).toBe(false);
    expect(merge.report.some((line) => line.includes("looks different"))).toBe(false);
  });

  test("another background on the Phone is counted, not joined", () => {
    const merge = mergeDevices([
      on("Laptop", pair("l")),
      on(
        "Phone",
        pair("p").map((b, i) =>
          i < 2 ? btn(b.id, { variant: "outline", size: "icon" }, { pad: 8, bg: red }) : b
        )
      ),
    ]);
    expect(instancesOf(merge.plans[1] as LayerPlan).map((o) => o.id)).toEqual(["pc", "pd"]);
    expect(merge.report).toContain(
      "2 buttons look different from their Button variant and stay as they are."
    );
  });

  test("another language's variant adds none: its buttons stay as they are, uncounted", () => {
    const ghost = (id: string) => btn(id, { variant: "ghost" }, { bg: clear });
    const merge = mergeDevices([
      inLanguage(on("Laptop", pair("l")), "en"),
      inLanguage(on("Laptop", [...pair("s"), ghost("sg1"), ghost("sg2")]), "sv"),
    ]);
    expect(variantsOf(merge.components, "Button")).toEqual([
      "Variant=outline, Size=icon",
      "Variant=default, Size=default",
    ]);
    const sv = merge.plans[1] as LayerPlan;
    expect(instancesOf(sv).map((o) => o.id)).toEqual(["sa", "sb", "sc", "sd"]);
    expect(merge.report.some((line) => line.includes("different"))).toBe(false);
  });

  test("a variant's main is the own language's, even where another's has the icon", () => {
    const arrow = { markup: '<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>', size: 16 };
    const merge = mergeDevices([
      inLanguage(on("Laptop", pair("l")), "en"),
      inLanguage(
        on(
          "Laptop",
          pair("s").map((b, i) =>
            i < 2 ? btn(b.id, { variant: "outline", size: "icon" }, { pad: 8, icon: arrow }) : b
          )
        ),
        "sv"
      ),
    ]);
    const main = mainsOf(merge.components).find(
      (m) => m.component?.name === "Variant=outline, Size=icon"
    );
    expect(main?.id).toBe("set:Button|Variant=outline, Size=icon/la");
    expect(instancesOf(merge.plans[1] as LayerPlan).map((o) => o.id)).toEqual(["sc", "sd"]);
  });

  test("an icon at another size on the Phone is the same icon, sized by the breakpoint", () => {
    const left = '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M15 18l-6-6"/></svg>';
    const right = '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M9 18l6-6"/></svg>';
    const small = (markup: string) => markup.replaceAll('"32"', '"24"');
    const arrows = (prefix: string, size: number, fit: (m: string) => string) => [
      btn(
        `${prefix}a`,
        { variant: "outline", size: "icon" },
        {
          pad: 4,
          icon: { markup: fit(left), size },
        }
      ),
      btn(
        `${prefix}b`,
        { variant: "outline", size: "icon" },
        {
          pad: 4,
          icon: { markup: fit(right), size },
        }
      ),
      btn(`${prefix}c`, {}, { bg: black }),
      btn(`${prefix}d`, {}, { bg: black }),
    ];
    const merge = mergeDevices([
      on(
        "Laptop",
        arrows("l", 32, (m) => m)
      ),
      on("Phone", arrows("p", 24, small)),
    ]);
    const icons = mainsOf(merge.components).filter((m) => m.component?.key.startsWith("icon:"));
    expect(icons).toHaveLength(2);
    const [laptop, phone] = merge.plans.map((plan) => instancesOf(plan));
    // Figma cannot resize the icon inside an instance, so the main's icon binds its size.
    expect(laptop?.filter((o) => o.properties?.Icon)).toHaveLength(2);
    expect(phone?.filter((o) => o.properties?.Icon)).toHaveLength(2);
    expect(merge.report.some((line) => line.includes("look different"))).toBe(false);
    const icon = merge.components.find((o) => o.op === "instance" && o.sizeKeys);
    expect(icon?.sizeKeys).toEqual({
      w: "theme:size/button/icon/size",
      h: "theme:size/button/icon/size",
    });
  });

  /** A coded Card: a column with a fixed-size picture above its title. */
  function card(id: string, picture: number, framed = false): ElementNode {
    const base = el(id, [0, 0]);
    const image = {
      id: `${id}-img`,
      kind: "image",
      box: { x: 0, y: 0, w: 300, h: picture },
      paintOrder: 0,
      visible: true,
      opacity: 1,
      blendMode: "normal",
      semantic: { tag: "img" },
      assetHash: `hash-${id}`,
      fit: "cover",
      objectPosition: "50% 50%",
      ...imageStyle,
    } as CaptureNode;
    // A carousel item's picture sits in a box of its own size, which clips it.
    const shown = framed
      ? el(
          `${id}-box`,
          [0, 0],
          // As a Next.js image that fills its box.
          [{ ...image, position: "absolute" } as CaptureNode],
          {
            style: { ...base.style, overflow: "hidden" },
            layout: { ...base.layout, position: "relative" },
          },
          [300, picture]
        )
      : image;
    const title = textNode(`${id}-t`, {
      text: id,
      box: { x: 0, y: picture, w: 40, h: 16 },
      lines: [{ x: 0, y: picture, w: 40, h: 16 }],
      runs: [run({ end: id.length })],
    });
    return el(
      id,
      [0, 0],
      [shown, title],
      {
        layout: {
          display: "flex",
          flexDirection: "column",
          flexWrap: "nowrap",
          justifyContent: "normal",
          alignItems: "flex-start",
          gap: [0, 0],
          position: "static",
          padding: [0, 0, 0, 0],
          margin: [0, 0, 0, 0],
          order: 0,
          grow: 0,
          shrink: 1,
        },
        style: { ...base.style, backgroundColor: white },
        component: { source: "react", name: "Card", props: {} },
      },
      [300, picture + 16]
    );
  }

  // Figma cannot resize a layer inside an instance, so the main's picture binds its height to a
  // variable that holds each breakpoint's.
  test("a card whose picture is another fixed size on the Phone follows the breakpoint", () => {
    const merge = mergeDevices([
      on("Laptop", [card("la", 328), card("lb", 328)]),
      on("Phone", [card("pa", 288), card("pb", 288)]),
    ]);
    const [laptop, phone] = merge.plans.map((plan) => instancesOf(plan));
    expect(laptop?.map((o) => o.key)).toEqual(["component:Card", "component:Card"]);
    expect(phone?.map((o) => o.key)).toEqual(["component:Card", "component:Card"]);
    const name = "size/card/image/height";
    expect(merge.components.find((o) => o.id === "component:Card/la-img")?.sizeKeys).toEqual({
      h: `theme:${name}`,
    });
    expect(varOf(merge.layers, `breakpoint:${name}`)?.values).toEqual([
      { alias: `spacing:base/${name}` },
      { alias: `spacing:min 1400/${name}` },
    ]);
    expect(varOf(merge.layers, `spacing:base/${name}`)?.values).toEqual([288]);
    expect(merge.report).toContain("Card: 1 size follows the breakpoint.");
  });

  test("a card whose picture is another fixed size on one frame stays as it is", () => {
    const merge = mergeDevices([on("Laptop", [card("la", 328), card("lb", 328), card("lc", 200)])]);
    const laptop = instancesOf(merge.plans[0] as LayerPlan);
    expect(laptop.map((o) => o.id)).toEqual(["la", "lb"]);
  });

  test("a card whose picture's box is another fixed size follows the breakpoint too", () => {
    const merge = mergeDevices([
      on("Laptop", [card("la", 328, true), card("lb", 328, true)]),
      on("Phone", [card("pa", 288, true), card("pb", 288, true)]),
    ]);
    expect(instancesOf(merge.plans[1] as LayerPlan).map((o) => o.id)).toEqual(["pa", "pb"]);
    expect(merge.report).toContain("Card: 2 sizes follow the breakpoint.");
  });

  /** A coded Quote: a column that hugs a nested Quote body of a fixed height, taller than its text. */
  function quote(id: string, height: number): ElementNode {
    const base = el(id, [0, 0]);
    const column: ElementNode["layout"] = {
      ...base.layout,
      display: "flex",
      flexDirection: "column",
      flexWrap: "nowrap",
      justifyContent: "normal",
      alignItems: "flex-start",
      gap: [0, 0],
      position: "static",
      padding: [0, 0, 0, 0],
      margin: [0, 0, 0, 0],
      order: 0,
      grow: 0,
      shrink: 1,
    };
    const text = textNode(`${id}-t`, {
      text: "Said",
      box: { x: 0, y: 0, w: 40, h: 16 },
      lines: [{ x: 0, y: 0, w: 40, h: 16 }],
      runs: [run({ end: 4 })],
    });
    const body = el(
      `${id}-body`,
      [0, 0],
      [text],
      {
        layout: column,
        style: { ...base.style, backgroundColor: white },
        component: { source: "react", name: "QuoteBody", props: {} },
      },
      [300, height]
    );
    return el(
      id,
      [0, 0],
      [body],
      {
        layout: column,
        style: { ...base.style, backgroundColor: white },
        component: { source: "react", name: "Quote", props: {} },
      },
      [300, height]
    );
  }

  // Measured in Figma: a nested instance in a main takes a height variable, and shows each
  // Breakpoint mode's value inside the outer component's instances.
  test("a card whose nested component is another fixed height on the Phone follows the breakpoint", () => {
    const merge = mergeDevices([
      on("Laptop", [quote("la", 534), quote("lb", 534)]),
      on("Phone", [quote("pa", 476), quote("pb", 476)]),
    ]);
    const outer = (plan: LayerPlan) =>
      instancesOf(plan)
        .filter((o) => o.key === "component:Quote")
        .map((o) => o.id);
    expect(outer(merge.plans[0] as LayerPlan)).toEqual(["la", "lb"]);
    expect(outer(merge.plans[1] as LayerPlan)).toEqual(["pa", "pb"]);
    expect(merge.report.some((line) => line.includes("look different"))).toBe(false);
    const nested = merge.components.find((o) => o.op === "instance" && o.sizeKeys);
    expect(nested?.sizeKeys).toEqual({ h: "theme:size/quote/quotebody/height" });
    expect(merge.report).toContain("Quote: 1 size follows the breakpoint.");
  });

  test("a card whose nested component is another fixed height on one frame stays as it is", () => {
    const merge = mergeDevices([
      on("Laptop", [quote("la", 534), quote("lb", 534), quote("lc", 400)]),
    ]);
    const laptop = instancesOf(merge.plans[0] as LayerPlan).filter(
      (o) => o.key === "component:Quote"
    );
    expect(laptop.map((o) => o.id)).toEqual(["la", "lb"]);
  });

  test("an extra makes no frame, so its buttons neither count nor make a variant", () => {
    const lg = on("Laptop", [
      ...pair("x").map((b) => btn(b.id, { variant: "outline", size: "icon" }, { pad: 8, bg: red })),
      btn("xg", { variant: "ghost" }, { bg: clear }),
      btn("xh", { variant: "ghost" }, { bg: clear }),
    ]);
    lg.capture.version = extra("lg");
    lg.capture.source.viewport.w = 1024;
    Object.assign(lg, mapCaptureParts(lg.capture, inter, ON));
    const merge = mergeDevices([on("Laptop", pair("l")), on("Phone", pair("p")), lg]);
    expect(merge.frames).toHaveLength(2);
    expect(variantsOf(merge.components, "Button")).toEqual([
      "Variant=outline, Size=icon",
      "Variant=default, Size=default",
    ]);
    expect(merge.report.some((line) => line.includes("different"))).toBe(false);
  });

  test("a capture that names components without its input is refused, not merged plainly", () => {
    const entries = [on("Laptop", pair("l")), on("Phone", pair("p"))];
    const bare = entries.map(({ capture, plan }) => ({ capture, plan }));
    expect(() => mergeDevices(bare)).toThrow("needs its component input");
    // Components off: the input is null, and the plans keep what each capture made.
    const off = [on("Laptop", pair("l"), {}, { ...ON, components: false })];
    expect(off[0]?.components).toBeNull();
    expect(mergeDevices(off).components).toEqual([]);
  });

  test("a set of captures without named components merges as before", () => {
    const xcards = (prefix: string) =>
      [0, 1].map((i) =>
        el(`${prefix}${i}`, [0, i * 120], [textNode(`${prefix}t${i}`, { text: `Card ${i}` })], {
          semantic: { tag: "x-card" },
        })
      );
    const entries = [on("Laptop", xcards("l")), on("Phone", xcards("p"))];
    expect(entries.map((e) => e.components)).toEqual([null, null]);
    const merge = mergeDevices(entries);
    expect(merge.components).toEqual([]);
    // Each frame keeps the instances its own capture made.
    expect(merge.plans.map((p) => instancesOf(p).length)).toEqual(
      entries.map((e) => instancesOf(e.plan).length)
    );
    expect(merge.report.some((line) => /variant|component/.test(line))).toBe(false);
  });

  test("another language's frame uses the own language's keys", () => {
    const merge = mergeDevices([
      inLanguage(on("Laptop", pair("l")), "en"),
      inLanguage(on("Laptop", pair("s")), "sv"),
    ]);
    expect(variantsOf(merge.components, "Button")).toHaveLength(2);
    const keys = merge.plans.map((plan) => instancesOf(plan).map((o) => o.key));
    expect(keys[1]).toEqual(keys[0]);
    expect(merge.report.filter((l) => l.startsWith("Button:"))).toEqual([
      "Button: 2 variants from the page's code (Variant, Size).",
    ]);
  });

  /** The entry with a key on every node, as a capture run gives them, in document `doc`. */
  const withKeys = (
    entry: DeviceEntry,
    keyOf: (id: string) => string = (id) => id.slice(1),
    doc = "doc1"
  ): DeviceEntry => {
    const stamp = (node: CaptureNode) => {
      node.key = keyOf(node.id);
      if ("children" in node) for (const child of node.children) stamp(child);
    };
    stamp(entry.capture.root);
    entry.capture.keys = { document: doc };
    return { ...entry, ...mapCaptureParts(entry.capture, inter, ON) };
  };

  describe("keys while plans merge", () => {
    test("a capture's keys are on its plan's layers and its component input's", () => {
      const entry = withKeys(on("Laptop", pair("l")));
      const byId = new Map(entry.plan.ops.map((o) => [o.id, o.nodeKey]));
      // In the plan the button is an instance, which keeps its occurrence's key.
      expect(byId.get("la")).toBe("a");
      const input = new Map(entry.components?.ops.map((o) => [o.id, o.nodeKey]));
      expect(input.get("lb")).toBe("b");
      expect(input.get("la-t")).toBe("a-t");
    });

    test("layers with different keys still join one component, and a merge's plans carry none", () => {
      const plain = mergeDevices([on("Laptop", pair("l")), on("Phone", pair("p"))]);
      const keyed = mergeDevices([
        withKeys(on("Laptop", pair("l"))),
        withKeys(on("Phone", pair("p"))),
      ]);
      expect(keyed.plans.map((p) => instancesOf(p).length)).toEqual(
        plain.plans.map((p) => instancesOf(p).length)
      );
      expect(keyed.report).toEqual(plain.report);
      const all = [...keyed.plans.flatMap((p) => p.ops), ...keyed.components];
      expect(all.some((o) => o.nodeKey !== undefined)).toBe(false);
      expect(keyed.plans).toEqual(plain.plans);
    });
  });

  describe("the responsive frame", () => {
    const both = () => [withKeys(on("Laptop", pair("l"))), withKeys(on("Phone", pair("p")))];

    test("captures that share keys give one more plan, with its width and visibility variables", () => {
      const merge = mergeDevices(both(), { responsive: true });
      const made = merge.responsive;
      expect(made?.breakpoint).toBe("min 1400");
      expect(varOf(merge.layers, "breakpoint:breakpoint/width")?.values).toEqual([390, 1512]);
      const root = made?.plan.ops[0];
      expect(root?.sizeKeys).toEqual({ w: "breakpoint:breakpoint/width" });
      expect(root?.buildMode).toBe("min 1400");
      // The buttons' labels differ by device, so each is kept per breakpoint, as an instance.
      const buttons = (made?.plan.ops ?? []).filter((o): o is InstanceOp => o.op === "instance");
      expect(buttons).toHaveLength(8);
      expect(new Set(buttons.map((o) => o.visibleKey))).toEqual(
        new Set(["breakpoint:show/min 1400", "breakpoint:show/base"])
      );
      expect(varOf(merge.layers, "breakpoint:show/base")).toMatchObject({
        type: "BOOLEAN",
        values: [true, false],
      });
      expect(made?.plan.ops.some((o) => o.nodeKey !== undefined)).toBe(false);
      // Its layers are the devices' own again: counted there, not twice.
      expect(merge.plans[0]?.report.raw).toBeDefined();
      expect(made?.plan.report.raw).toBeUndefined();
      expect(made?.checks.map((c) => c.mode)).toEqual(["min 1400", "base"]);
      expect(merge.report).toContain(
        "Responsive frame: 1 of 5 layers shared across 2 breakpoints."
      );
      expectResolves(merge.layers, merge.plans);
    });

    test("the device frames are the same with it and without", () => {
      const withFrame = mergeDevices(both(), { responsive: true });
      const without = mergeDevices(both());
      expect(without.responsive).toBeUndefined();
      expect(withFrame.plans.map((p) => p.ops)).toEqual(without.plans.map((p) => p.ops));
      expect(withFrame.plans.map((p) => p.report)).toEqual(without.plans.map((p) => p.report));
      expect(withFrame.components).toEqual(without.components);
      expect(without.report.some((line) => line.includes("Responsive"))).toBe(false);
    });

    /** An extra capture for `lg`, keyed in the same document. */
    const extraOf = (children: CaptureNode[]) => {
      const lg = on("Laptop", children);
      lg.capture.version = extra("lg");
      lg.capture.source.viewport.w = 1024;
      return withKeys(lg);
    };
    const svg = (size: number) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="M1 1"/></svg>`;
    const iconButtons = (prefix: string, size: number) =>
      ["a", "b"].map((n) =>
        btn(
          `${prefix}${n}`,
          { variant: "outline", size: "icon" },
          {
            pad: 4,
            icon: { markup: svg(size), size },
          }
        )
      );

    test("the responsive frame changes nothing the device frames have: no variable, no line, no main", () => {
      const devices = () => [
        withKeys(on("Laptop", iconButtons("l", 32))),
        withKeys(on("Phone", iconButtons("p", 32))),
      ];
      const off = mergeDevices([...devices(), extraOf(iconButtons("x", 24))]);
      const onIt = mergeDevices([...devices(), extraOf(iconButtons("x", 24))], {
        responsive: true,
      });
      expect(onIt.responsive).toBeDefined();
      expect(onIt.components).toEqual(off.components);
      expect(onIt.plans.map((p) => p.ops)).toEqual(off.plans.map((p) => p.ops));
      const own = /^(Responsive frame|Kept per breakpoint|\d+ (text|image)s? differ)/;
      const lines = (m: typeof off) => m.report.filter((l) => !own.test(l));
      expect(lines(onIt)).toEqual(lines(off));
      const added = onIt.layers.variables.filter(
        (v) => !off.layers.variables.some((o) => o.key === v.key)
      );
      expect(added.every((v) => v.name === "breakpoint/width" || v.name.startsWith("show/"))).toBe(
        true
      );
    });

    const builtIn = (merge: ReturnType<typeof mergeDevices>, mode: string) =>
      (merge.responsive?.plan.ops ?? []).filter((o) => o.buildMode === mode || o.keepLayout);
    const instancesIn = (merge: ReturnType<typeof mergeDevices>, mode: string) =>
      builtIn(merge, mode).filter((o) => o.op === "instance").length;
    const withExtra = (extraButtons: CaptureNode[], deviceButtons = () => pair("l")) => {
      const devices = () => [
        withKeys(on("Laptop", deviceButtons())),
        withKeys(
          on(
            "Phone",
            deviceButtons().map((b) => ({ ...b }))
          )
        ),
      ];
      const off = mergeDevices([...devices(), extraOf(extraButtons)]);
      const onIt = mergeDevices([...devices(), extraOf(extraButtons)], { responsive: true });
      return { off, onIt };
    };

    test("an extra capture's buttons that are the devices' Button are instances in its mode too", () => {
      const { off, onIt } = withExtra(pair("l"));
      // Every mode shows the same four instances: nothing is kept per breakpoint for them.
      const buttons = (onIt.responsive?.plan.ops ?? []).filter((o) => o.op === "instance");
      expect(buttons).toHaveLength(4);
      expect(buttons.every((o) => o.visibleKey === undefined)).toBe(true);
      expect(onIt.responsive?.checks.map((c) => c.mode)).toEqual(["min 1400", "lg", "base"]);
      // And the device frames are what they are without the frame.
      expect(onIt.components).toEqual(off.components);
      expect(onIt.plans.map((p) => p.ops)).toEqual(off.plans.map((p) => p.ops));
    });

    test("an extra capture gives a size variable its own breakpoint's value, and its buttons are instances", () => {
      const devices = () => [
        withKeys(on("Laptop", iconButtons("l", 32))),
        withKeys(on("Phone", iconButtons("p", 24))),
      ];
      const NAME = "size/button/icon/size";
      const without = mergeDevices(devices());
      // No extra: the lg range has no capture, and no mode.
      expect(modesOf(without.layers, "Breakpoint")).toEqual(["base", "min 1400"]);
      const off = mergeDevices([...devices(), extraOf(iconButtons("x", 28))]);
      const onIt = mergeDevices([...devices(), extraOf(iconButtons("x", 28))], {
        responsive: true,
      });
      for (const merge of [off, onIt]) {
        expect(modesOf(merge.layers, "Breakpoint")).toEqual(["base", "lg", "min 1400"]);
        // What the page measured at lg, not the Laptop's 32.
        expect(varOf(merge.layers, `spacing:lg/${NAME}`)?.values).toEqual([28]);
        expect(varOf(merge.layers, `spacing:base/${NAME}`)?.values).toEqual([24]);
        expect(varOf(merge.layers, `spacing:min 1400/${NAME}`)?.values).toEqual([32]);
      }
      // The same with the responsive frame and without: the extra's say does not hang on it.
      expect(onIt.components).toEqual(off.components);
      expect(onIt.plans.map((p) => p.ops)).toEqual(off.plans.map((p) => p.ops));
      const inLg = (onIt.responsive?.plan.ops ?? []).filter(
        (o) => o.op === "instance" && (o.buildMode === "lg" || o.keepLayout)
      );
      expect(inLg).toHaveLength(2);
      expect(onIt.responsive?.plan.ops.some((o) => o.op === "svg")).toBe(false);
    });

    test("a size that differs only in an extra's breakpoint gets a variable, and its buttons are instances", () => {
      const { off, onIt } = withExtra(iconButtons("l", 24), () => iconButtons("l", 32));
      const NAME = "size/button/icon/size";
      for (const merge of [off, onIt]) {
        // Every device has 32; only the page at lg has 24.
        expect(varOf(merge.layers, `spacing:base/${NAME}`)?.values).toEqual([32]);
        expect(varOf(merge.layers, `spacing:lg/${NAME}`)?.values).toEqual([24]);
        expect(varOf(merge.layers, `spacing:min 1400/${NAME}`)?.values).toEqual([32]);
        expect(merge.report).toContain("Button: 1 size follows the breakpoint.");
        const icon = merge.components.find((o) => o.sizeKeys);
        expect(icon?.sizeKeys).toEqual({ w: `theme:${NAME}`, h: `theme:${NAME}` });
        // Each device frame's buttons are instances as before.
        expect(merge.plans.slice(0, 2).map((p) => instancesOf(p).length)).toEqual([2, 2]);
      }
      expect(onIt.components).toEqual(off.components);
      expect(onIt.plans.map((p) => p.ops)).toEqual(off.plans.map((p) => p.ops));
      const all = onIt.responsive?.plan.ops ?? [];
      expect(all.filter((o) => o.op === "instance")).toHaveLength(2);
      expect(all.some((o) => o.op === "svg")).toBe(false);
    });

    test("without the extra the same devices bind no size", () => {
      const merge = mergeDevices([
        withKeys(on("Laptop", iconButtons("l", 32))),
        withKeys(on("Phone", iconButtons("p", 32))),
      ]);
      expect(merge.layers.variables.some((v) => v.name.includes("size/"))).toBe(false);
      expect(merge.components.some((o) => o.sizeKeys)).toBe(false);
    });

    test("an extra's button with an icon the devices never show stays plain: the Button has no Icon to swap", () => {
      const other = iconButtons("l", 32).map((b) => ({
        ...b,
        children: b.children.map((c) =>
          c.kind === "svg" ? { ...c, markup: c.markup.replace("M1 1", "M9 9") } : c
        ),
      }));
      const { off, onIt } = withExtra(other, () => iconButtons("l", 32));
      const inLg = (onIt.responsive?.plan.ops ?? []).filter((o) => o.buildMode === "lg");
      expect(inLg.some((o) => o.op === "instance")).toBe(false);
      expect(onIt.components).toEqual(off.components);
      expect(instancesIn(onIt, "min 1400")).toBeGreaterThan(0);
    });

    test("a mode whose buttons did not join is not left out: its keys are counted before components", () => {
      // In lg each button has one more child, so none joins the shared Button and its page holds
      // many layers the widest page shows as four instances.
      const wide = (prefix: string) =>
        pair(prefix).map((b) => ({
          ...b,
          children: [...b.children, { ...(b.children[0] as CaptureNode), id: `${b.id}-x` }],
        }));
      const merge = mergeDevices(
        [withKeys(on("Laptop", pair("l"))), withKeys(on("Phone", pair("p"))), extraOf(wide("x"))],
        { responsive: true }
      );
      expect(merge.report.some((line) => line.includes("differs too much"))).toBe(false);
      expect(merge.responsive?.checks.map((c) => c.mode)).toEqual(["min 1400", "lg", "base"]);
    });

    test("a layer whose fixed size differs by breakpoint is one layer, its size a Breakpoint variable", () => {
      const banner = (id: string, h: number) => el(id, [0, 0], [], {}, [300, h]);
      const merge = mergeDevices(
        [
          withKeys(on("Laptop", [banner("lx", 120), ...pair("l")])),
          withKeys(on("Phone", [banner("px", 80), ...pair("p")])),
        ],
        { responsive: true }
      );
      const layer = merge.responsive?.plan.ops.find((o) => o.id === "r0/lx");
      const key = layer?.sizeKeys?.h ?? "";
      expect(key.startsWith("breakpoint:layout/")).toBe(true);
      // One value per Breakpoint mode, narrowest first, and no raw value or Theme token for it.
      expect(varOf(merge.layers, key)).toMatchObject({
        collection: "breakpoint",
        type: "FLOAT",
        values: [80, 120],
      });
      expect(merge.layers.variables.filter((v) => v.name.includes("layout/"))).toHaveLength(1);
      expect(merge.report).toContain("Responsive frame: 1 size or spacing follows the breakpoint.");
      expect(merge.plans.flatMap((p) => p.ops).some((o) => o.sizeKeys?.h === key)).toBe(false);
      expectResolves(merge.layers, merge.plans);
    });

    test("a heading set smaller on the Phone is one text, its size on a Breakpoint variable", () => {
      const heading = (id: string, size: number, w: number) =>
        textNode(id, {
          text: "Ship faster",
          box: { x: 0, y: 0, w, h: size },
          lines: [{ x: 0, y: 0, w, h: size }],
          runs: [run({ end: 11, size, lineHeight: size })],
        });
      const merge = mergeDevices(
        [
          withKeys(on("Laptop", [heading("lh", 48, 300), ...pair("l")])),
          withKeys(on("Phone", [heading("ph", 30, 190), ...pair("p")])),
        ],
        { responsive: true }
      );
      const t = merge.responsive?.plan.ops.find(
        (o): o is Extract<PlanOp, { op: "text" }> => o.op === "text" && o.text === "Ship faster"
      );
      expect(
        merge.responsive?.plan.ops.filter((o) => o.op === "text" && o.text === "Ship faster")
      ).toHaveLength(1);
      const key = t?.runs[0]?.fontSizeKey ?? "";
      expect(varOf(merge.layers, key)).toMatchObject({
        collection: "breakpoint",
        values: [30, 48],
        scopes: ["FONT_SIZE"],
      });
      expectResolves(merge.layers, merge.plans);
    });

    test("captures without keys make none, and the report says to capture again", () => {
      const merge = mergeDevices([on("Laptop", pair("l")), on("Phone", pair("p"))], {
        responsive: true,
      });
      expect(merge.responsive).toBeUndefined();
      expect(merge.report).toContain(
        "This file was captured before responsive frames existed, so none was made. Capture the page again to get one."
      );
      expect(varOf(merge.layers, "breakpoint:breakpoint/width")).toBeUndefined();
    });

    test("captures of two documents make none: their keys are not one element's", () => {
      const merge = mergeDevices(
        [withKeys(on("Laptop", pair("l"))), withKeys(on("Phone", pair("p")), undefined, "doc2")],
        { responsive: true }
      );
      expect(merge.responsive).toBeUndefined();
      expect(merge.report.filter((line) => line.includes("captured before"))).toHaveLength(1);
    });

    test("one device alone makes none, and says nothing", () => {
      const merge = mergeDevices([withKeys(on("Laptop", pair("l")))], { responsive: true });
      expect(merge.responsive).toBeUndefined();
      expect(merge.report.some((line) => /[Rr]esponsive/.test(line))).toBe(false);
    });
  });

  describe("sizes by breakpoint", () => {
    const svg = (d: string, size: number) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
    /** Two icon buttons whose icon is `size`, and two plain ones. */
    const arrows = (prefix: string, size: number, label = 40) =>
      [
        ["a", "M15 18l-6-6"],
        ["b", "M9 18l6-6"],
      ]
        .map(([n, d]) => {
          const b = btn(
            `${prefix}${n}`,
            { variant: "outline", size: "icon" },
            { pad: 4, icon: { markup: svg(d as string, size), size } }
          );
          const text = b.children[1] as TextNode;
          text.box.w = label;
          return b;
        })
        .concat([btn(`${prefix}c`, {}, { bg: black }), btn(`${prefix}d`, {}, { bg: black })]);
    const inputs = (a: number, b: number, label = 40) =>
      [on("Laptop", arrows("l", a)), on("Phone", arrows("p", b, label))].map(
        (e) => e.components as ComponentInput
      );
    const joined = (ops: PlanOp[] | undefined) =>
      (ops ?? []).filter((o) => o.op === "instance" && o.key.includes("Size=icon")).length;

    test("an icon at another size in another breakpoint joins, and its size is named", () => {
      const shared = shareVariantSets(inputs(32, 24), undefined, { rangeAt: [1, 0], room: 10 });
      expect(shared?.notJoined.size).toBe(0);
      expect(joined(shared?.pages[1])).toBe(2);
      const id = expect.stringContaining("set:Button|Variant=outline, Size=icon/");
      expect(shared?.sizes).toEqual([
        { component: "Button", layer: expect.any(String), id, field: "w", values: [32, 24] },
        { component: "Button", layer: expect.any(String), id, field: "h", values: [32, 24] },
      ]);
    });

    test("in the same breakpoint the smaller icon's buttons stay as they are", () => {
      const shared = shareVariantSets(inputs(32, 24), undefined, { rangeAt: [0, 0], room: 10 });
      expect(shared?.notJoined.get("Button")).toBe(2);
      expect(joined(shared?.pages[1])).toBe(0);
      expect(shared?.sizes).toEqual([]);
    });

    test("a later device like the main, in a breakpoint that already has another size, stays plain", () => {
      const three = [
        on("Laptop", arrows("l", 32)),
        on("Phone", arrows("t", 24)),
        on("Phone", arrows("p", 32)),
      ].map((e) => e.components as ComponentInput);
      const shared = shareVariantSets(three, undefined, { rangeAt: [1, 0, 0], room: 10 });
      expect(joined(shared?.pages[1])).toBe(2);
      expect(joined(shared?.pages[2])).toBe(0);
      expect(shared?.notJoined.get("Button")).toBe(2);
      expect(shared?.sizes.map((need) => need.values)).toEqual([
        [32, 24, undefined],
        [32, 24, undefined],
      ]);
    });

    test("without room for the variables they stay as they are", () => {
      const shared = shareVariantSets(inputs(32, 24), undefined, { rangeAt: [1, 0], room: 1 });
      expect(shared?.notJoined.get("Button")).toBe(2);
      expect(shared?.sizes).toEqual([]);
    });

    test("without sizing nothing changes", () => {
      const shared = shareVariantSets(inputs(32, 24));
      expect(shared?.notJoined.get("Button")).toBe(2);
      expect(shared?.sizes).toEqual([]);
    });

    const NAME = "size/button/icon/size";
    const iconOfMain = (merge: ReturnType<typeof mergeDevices>) =>
      merge.components.find((o) => o.id === "set:Button|Variant=outline, Size=icon/la-i");

    test("an icon sized by breakpoint binds its size in the main, and both frames get instances", () => {
      const merge = mergeDevices([on("Laptop", arrows("l", 32)), on("Phone", arrows("p", 24))]);
      const { layers } = merge;
      expect(modesOf(layers, "Breakpoint")).toEqual(["base", "min 1400"]);
      expect(varOf(layers, `spacing:base/${NAME}`)?.values).toEqual([24]);
      expect(varOf(layers, `spacing:min 1400/${NAME}`)?.values).toEqual([32]);
      expect(varOf(layers, `breakpoint:${NAME}`)?.values).toEqual([
        { alias: `spacing:base/${NAME}` },
        { alias: `spacing:min 1400/${NAME}` },
      ]);
      expect(aliasOf(varOf(layers, `theme:${NAME}`)?.values[0])).toBe(`breakpoint:${NAME}`);
      expect(iconOfMain(merge)?.sizeKeys).toEqual({ w: `theme:${NAME}`, h: `theme:${NAME}` });
      for (const plan of merge.plans) expect(joined(plan.ops)).toBe(2);
      expect(merge.report.some((line) => line.includes("look different"))).toBe(false);
      expect(merge.report).toContain("Button: 1 size follows the breakpoint.");
      expectResolves(layers, merge.plans);
    });

    test("a breakpoint with no such button takes the next wider one's size", () => {
      const md = on("Laptop", []);
      md.capture.version = extra("md");
      md.capture.source.viewport.w = 800;
      Object.assign(md, mapCaptureParts(md.capture, inter, ON));
      const merge = mergeDevices([on("Laptop", arrows("l", 32)), on("Phone", arrows("p", 24)), md]);
      expect(modesOf(merge.layers, "Breakpoint")).toEqual(["base", "md", "min 1400"]);
      expect(varOf(merge.layers, `spacing:md/${NAME}`)?.values).toEqual([32]);
    });

    test("with one device nothing is bound", () => {
      const merge = mergeDevices([on("Laptop", arrows("l", 32))]);
      expect(merge.layers.variables.some((v) => v.name.includes("size/"))).toBe(false);
      expect(merge.components.some((o) => o.sizeKeys)).toBe(false);
      expect(merge.report.some((line) => line.includes("follows"))).toBe(false);
    });

    test("the same size everywhere names no size", () => {
      const shared = shareVariantSets(inputs(32, 32), undefined, { rangeAt: [1, 0], room: 10 });
      expect(joined(shared?.pages[1])).toBe(2);
      expect(shared?.sizes).toEqual([]);
    });
  });

  describe("a site's pages", () => {
    /** A page of the site at Laptop and Phone, in its own document, its buttons named by prefix. */
    const sitePage = (path: string, doc: string) =>
      (["Laptop", "Phone"] as const).map((name) => {
        const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
        const made = withKeys(on(name, pair(prefix)), (id) => id.slice(prefix.length), doc);
        made.capture.source.url = `https://mainline.example.com${path}`;
        return made;
      });
    const site = () => [...sitePage("/", "home"), ...sitePage("/pricing", "pricing")];
    const PAGES = [0, 0, 1, 1];

    /** A header of five boxes, a sixth on Phone when `extra`, the same on every page. */
    const headerOf = (prefix: string, extra = false): ElementNode =>
      el(
        `${prefix}hd`,
        [0, 0],
        Array.from({ length: extra ? 6 : 5 }, (_, i) =>
          el(`${prefix}hd${i}`, [i * 20, 0], [], {}, [16, 16])
        ),
        { semantic: { tag: "header" } },
        [800, 64]
      );
    /** A page with that header, its own body width, and its buttons. */
    const headerPage = (path: string, doc: string, body: number, phoneExtra = false) =>
      (["Laptop", "Phone"] as const).map((name) => {
        const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
        const made = withKeys(
          on(name, [
            headerOf(prefix, phoneExtra && name === "Phone"),
            el(`${prefix}body`, [0, 100], [], {}, [body, 50]),
            ...pair(prefix),
          ]),
          (id) => id.slice(prefix.length),
          doc
        );
        made.capture.source.url = `https://mainline.example.com${path}`;
        return made;
      });
    const headerKeyIn = (plan: LayerPlan) =>
      instancesOf(plan)
        .filter((i) => i.key.includes("Header"))
        .map((i) => i.key);

    test("a header every page repeats is one component, with an instance in every frame", () => {
      const merge = mergeDevices(
        [...headerPage("/", "home", 300), ...headerPage("/pricing", "pricing", 400)],
        { pages: PAGES }
      );
      const headers = mainsOf(merge.components).filter((m) =>
        m.component?.name.startsWith("Header")
      );
      expect(headers).toHaveLength(1);
      for (const plan of merge.plans) expect(headerKeyIn(plan)).toHaveLength(1);
      expect(merge.report).toContain("Site components: Header (2 pages).");
      expect(merge.siteParts).toEqual(["Header"]);
      // The buttons stay their own set's instances.
      expect(variantsOf(merge.components, "Button").length).toBeGreaterThan(0);
    });

    /** A header of five link texts; on `current`'s page that link is grey, as Mainline's is. */
    const linkHeaderOf = (prefix: string, current?: number, red = false): ElementNode =>
      el(
        `${prefix}hd`,
        [0, 0],
        Array.from({ length: 5 }, (_, i) =>
          textNode(`${prefix}hd${i}`, {
            box: { x: i * 60, y: 0, w: 50, h: 20 },
            lines: [{ x: i * 60, y: 0, w: 50, h: 20 }],
            text: `Link${i}`,
            runs: [
              run({
                end: 5,
                color:
                  i === current ? { r: 0.45, g: 0.45, b: 0.45, a: 1 } : { r: 0, g: 0, b: 0, a: 1 },
              }),
            ],
          })
        ),
        {
          semantic: { tag: "header" },
          ...(red
            ? { style: { ...el("x", [0, 0]).style, backgroundColor: { r: 1, g: 0, b: 0, a: 1 } } }
            : {}),
        },
        [800, 64]
      );
    const linkPage = (path: string, doc: string, body: number, current?: number, red = false) =>
      (["Laptop", "Phone"] as const).map((name) => {
        const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
        const made = withKeys(
          on(name, [
            linkHeaderOf(prefix, current, red),
            el(`${prefix}body`, [0, 100], [], {}, [body, 50]),
            ...pair(prefix),
          ]),
          (id) => id.slice(prefix.length),
          doc
        );
        made.capture.source.url = `https://mainline.example.com${path}`;
        return made;
      });

    test("a header whose current-page link is another colour is one component, the colour an override", () => {
      const merge = mergeDevices(
        [...linkPage("/", "home", 300), ...linkPage("/pricing", "pricing", 400, 2)],
        { pages: PAGES }
      );
      const headers = mainsOf(merge.components).filter((m) =>
        m.component?.name.startsWith("Header")
      );
      expect(headers).toHaveLength(1);
      for (const plan of merge.plans) expect(headerKeyIn(plan)).toHaveLength(1);
      expect(merge.report).toContain("Site components: Header (2 pages).");
      expect(merge.report.some((l) => l.includes("look different from their Header"))).toBe(false);
      // The pricing page's instance turns its own link grey; the home page's changes nothing.
      const header = (plan: LayerPlan) =>
        instancesOf(plan).find((i) => i.key.includes("Header")) as InstanceOp;
      const greys = (plan: LayerPlan) =>
        header(plan).overrides.filter(
          (o) => o.kind === "text" && o.runs.some((r) => r.color.r > 0.4 && r.color.r < 0.5)
        );
      const [home, homePhone, pricing, pricingPhone] = merge.plans as LayerPlan[];
      expect(greys(home as LayerPlan)).toEqual([]);
      expect(greys(homePhone as LayerPlan)).toEqual([]);
      expect(greys(pricing as LayerPlan).map((o) => o.path)).toEqual([[2]]);
      expect(greys(pricingPhone as LayerPlan).map((o) => o.path)).toEqual([[2]]);
    });

    test("a site part's first text that differs in wording and colour keeps its colour", () => {
      const relabel = (made: ReturnType<typeof linkPage>, text: string) =>
        made.map((entry) => {
          const header =
            entry.capture.root.kind === "element" ? entry.capture.root.children[0] : undefined;
          const first = header?.kind === "element" ? header.children[0] : undefined;
          if (first?.kind === "text") {
            first.text = text;
            first.runs = first.runs.map((r) => ({ ...r, end: text.length }));
          }
          return { ...entry, ...mapCaptureParts(entry.capture, inter, ON) };
        });
      const merge = mergeDevices(
        [
          ...relabel(linkPage("/", "home", 300), "Homes"),
          ...relabel(linkPage("/pricing", "pricing", 400, 0), "Prici"),
        ],
        { pages: PAGES }
      );
      const pricing = merge.plans[2] as LayerPlan;
      const header = instancesOf(pricing).find((i) => i.key.includes("Header")) as InstanceOp;
      expect(header).toBeDefined();
      const at0 = header.overrides.find((o) => o.kind === "text" && o.path.join() === "0");
      expect(at0?.kind === "text" && at0.text).toBe("Prici");
      expect(at0?.kind === "text" && at0.runs[0]?.color.r).toBeCloseTo(0.45, 2);
    });

    test("a header of named links, one another colour, is no site part, and the report says so", () => {
      const namedPage = (path: string, doc: string, body: number, current?: number) =>
        (["Laptop", "Phone"] as const).map((name) => {
          const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
          const links = Array.from({ length: 5 }, (_, i) => {
            const link = btn(`${prefix}hd${i}`, { variant: "ghost" }, { label: `Link${i}` });
            const label = link.children[0];
            if (i === current && label?.kind === "text") {
              label.runs = label.runs.map((r) => ({
                ...r,
                color: { r: 0.45, g: 0.45, b: 0.45, a: 1 },
              }));
            }
            return link;
          });
          const made = withKeys(
            on(name, [
              el(`${prefix}hd`, [0, 0], links, { semantic: { tag: "header" } }, [800, 64]),
              el(`${prefix}body`, [0, 100], [], {}, [body, 50]),
            ]),
            (id) => id.slice(prefix.length),
            doc
          );
          made.capture.source.url = `https://mainline.example.com${path}`;
          return made;
        });
      const merge = mergeDevices(
        [...namedPage("/", "home", 300), ...namedPage("/pricing", "pricing", 400, 2)],
        { pages: PAGES }
      );
      const keys = merge.plans.map((plan) => headerKeyIn(plan).length);
      const line = merge.report.find((l) => l.startsWith("Site components"));
      // Every frame holds the header, or none does and no line claims one.
      if (line?.includes("Header")) expect(keys).toEqual([1, 1, 1, 1]);
      else expect(keys).toEqual([0, 0, 0, 0]);
      expect(merge.report.some((l) => l.includes("look different from their Header"))).toBe(false);
    });

    test("a header that differs by more than a text colour stays as it is", () => {
      // The pricing page's current link is grey, and its header red as well.
      const merge = mergeDevices(
        [...linkPage("/", "home", 300), ...linkPage("/pricing", "pricing", 400, 2, true)],
        { pages: PAGES }
      );
      for (const plan of merge.plans) expect(headerKeyIn(plan)).toEqual([]);
      expect(merge.report.some((l) => l.startsWith("Site components"))).toBe(false);
    });

    test("a header whose shape differs on Phone gets a variant per device", () => {
      const merge = mergeDevices(
        [...headerPage("/", "home", 300, true), ...headerPage("/pricing", "pricing", 400, true)],
        { pages: PAGES }
      );
      const names = mainsOf(merge.components)
        .filter((m) => m.component?.set?.name === "Header")
        .map((m) => m.component?.name);
      expect(names.sort()).toEqual(["Device=Laptop", "Device=Phone"]);
      const [laptop, phone] = [merge.plans[0], merge.plans[1]] as LayerPlan[];
      expect(headerKeyIn(laptop)[0]).toContain("Device=Laptop");
      expect(headerKeyIn(phone)[0]).toContain("Device=Phone");
      expect(merge.report).toContain(
        "Header: a variant per device (its layout changes between them)."
      );
      // A site part is no code's or marker's: the site's own lines report it.
      expect(merge.report.some((l) => l.startsWith("Header: 2 variants from"))).toBe(false);
      expect(merge.report.some((l) => l.includes("named by shadcn markers"))).toBe(false);
    });

    test("the responsive frame keeps plain layers where the device frames hold a site component", () => {
      const merge = mergeDevices(
        [...headerPage("/", "home", 300), ...headerPage("/pricing", "pricing", 400)],
        { pages: PAGES, responsive: true }
      );
      for (const plan of merge.plans) expect(headerKeyIn(plan)).toHaveLength(1);
      for (const made of merge.responsivePages ?? []) {
        expect(headerKeyIn(made?.plan as LayerPlan)).toEqual([]);
      }
    });

    test("a name of several words is counted as copies, not with a plural s", () => {
      const lines = componentLines({
        sets: [],
        fromMarkers: 0,
        fromLibrary: new Map(),
        renamed: [],
        notJoined: new Map([["Section - Trusted by product builders", 2]]),
      });
      expect(lines).toContain(
        "2 copies of Section - Trusted by product builders look different from their Section - Trusted by product builders component and stay as they are."
      );
    });

    test("a part that repeats a custom element inside it leaves no main without an instance", () => {
      /** An `x-col` holding one box. */
      const col = (id: string, x: number, y: number): ElementNode =>
        el(
          id,
          [x, y],
          [el(`${id}a`, [x, y], [], {}, [16, 16])],
          { semantic: { tag: "x-col" } },
          [100, 40]
        );
      /** A footer of three columns, and the same column once more outside it. */
      const footerPage = (path: string, doc: string, body: number) =>
        (["Laptop", "Phone"] as const).map((name) => {
          const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
          const footer = el(
            `${prefix}ft`,
            [0, 0],
            [0, 1, 2].map((i) => col(`${prefix}ft${i}`, i * 120, 0)),
            { semantic: { tag: "footer" } },
            [800, 64]
          );
          const made = withKeys(
            on(name, [
              footer,
              el(`${prefix}body`, [0, 100], [], {}, [body, 50]),
              col(`${prefix}xo`, 0, 200),
              ...pair(prefix),
            ]),
            (id) => id.slice(prefix.length),
            doc
          );
          made.capture.source.url = `https://mainline.example.com${path}`;
          return made;
        });
      const merge = mergeDevices(
        [...footerPage("/", "home", 300), ...footerPage("/pricing", "pricing", 400)],
        { pages: PAGES }
      );
      expect(merge.siteParts).toEqual(["Footer"]);
      const used = new Set(
        [merge.components, ...merge.plans.map((p) => p.ops)].flatMap((ops) =>
          ops.flatMap((op) => (op.op === "instance" ? [op.key] : []))
        )
      );
      for (const main of mainsOf(merge.components)) {
        expect(used.has(main.component?.key ?? "")).toBe(true);
      }
      // The columns belong to the shared footer: no frame makes a component of its own from them.
      for (const plan of merge.plans) expect(mainsOf(plan.ops)).toEqual([]);
    });

    /** A header of four boxes and a title, 40 px on Laptop and 20 px on Phone. */
    const titledHeader = (prefix: string, name: "Laptop" | "Phone"): ElementNode => {
      const size = name === "Laptop" ? 40 : 20;
      return el(
        `${prefix}hd`,
        [0, 0],
        [
          ...Array.from({ length: 4 }, (_, i) =>
            el(`${prefix}hd${i}`, [i * 20, 0], [], {}, [16, 16])
          ),
          textNode(`${prefix}hdt`, {
            box: { x: 100, y: 0, w: 200, h: size },
            lines: [{ x: 100, y: 0, w: 200, h: size }],
            text: "Title",
            semantic: { tag: "h2" },
            runs: [run({ end: 5, size, lineHeight: size })],
          }),
        ],
        { semantic: { tag: "header" } },
        [800, 64]
      );
    };
    /** A page with that header and two more texts of its title's look. */
    const titledPage = (path: string, doc: string, body: number) =>
      (["Laptop", "Phone"] as const).map((name) => {
        const prefix = `${path.replace(/\W/g, "") || "h"}${name[0]}`;
        const made = withKeys(
          on(name, [
            titledHeader(prefix, name),
            el(`${prefix}body`, [0, 100], [], {}, [body, 50]),
            // Two more texts of the title's look: a text style needs three uses.
            ...[0, 1].map((i) => {
              const size = name === "Laptop" ? 40 : 20;
              const box = { x: 0, y: 200 + i * 50, w: 200, h: size };
              return textNode(`${prefix}more${i}`, {
                box,
                lines: [box],
                text: "Title",
                semantic: { tag: "h2" },
                runs: [run({ end: 5, size, lineHeight: size })],
              });
            }),
            ...pair(prefix),
          ]),
          (id) => id.slice(prefix.length),
          doc
        );
        made.capture.source.url = `https://mainline.example.com${path}`;
        return made;
      });

    test("a header joins on a page that binds its title to a text style of its own", () => {
      // Each page makes its own text style of the title's look, so the pricing page's header
      // binds another style than the home page's, while each frame shows the same header.
      const merge = mergeDevices(
        [...titledPage("/", "home", 300), ...titledPage("/pricing", "pricing", 400)],
        { pages: PAGES }
      );
      expect(merge.siteParts).toEqual(["Header"]);
      for (const plan of merge.plans) expect(headerKeyIn(plan)).toHaveLength(1);
      expect(merge.report.some((l) => l.includes("look different from their Header"))).toBe(false);
    });

    test("pages that share nothing get no site components", () => {
      const merge = mergeDevices(site(), { pages: PAGES });
      expect(merge.report.some((l) => l.startsWith("Site components"))).toBe(false);
    });

    test("one Device mode per device, and each frame knows its page", () => {
      const merge = mergeDevices(site(), { pages: PAGES });
      expect(merge.frames.map((f) => [f.page, f.device])).toEqual([
        [0, "Laptop"],
        [0, "Phone"],
        [1, "Laptop"],
        [1, "Phone"],
      ]);
      expect(modesOf(merge.layers, "Device")).toEqual(["Laptop", "Phone"]);
      expect(varOf(merge.layers, "device:device/width")?.values).toEqual([1512, 390]);
      expectResolves(merge.layers, merge.plans);
    });

    test("a component on both pages is one main, with instances on every page", () => {
      const merge = mergeDevices(site(), { pages: PAGES });
      const alone = mergeDevices(sitePage("/", "home"));
      expect(mainsOf(merge.components).length).toBe(mainsOf(alone.components).length);
      for (const plan of merge.plans) expect(instancesOf(plan).length).toBe(4);
      expect(merge.sets.map((s) => s.name)).toEqual(alone.sets.map((s) => s.name));
    });

    test("a page's frames are as that page imported alone", () => {
      const merge = mergeDevices(site(), { pages: PAGES });
      const alone = mergeDevices(sitePage("/pricing", "pricing"));
      const shape = (plan: LayerPlan) =>
        plan.ops.map((o) => [o.op, o.name, "x" in o ? o.x : 0, "w" in o ? o.w : 0]);
      expect(merge.plans.slice(2).map(shape)).toEqual(alone.plans.map(shape));
      expect(merge.report.some((line) => line.includes("shares the"))).toBe(false);
    });

    test("each page gets its own responsive frame, sharing the width variable", () => {
      const merge = mergeDevices(site(), { pages: PAGES, responsive: true });
      expect(merge.responsive).toBeUndefined();
      expect(merge.responsivePages).toHaveLength(2);
      for (const made of merge.responsivePages ?? []) {
        expect(made?.plan.ops[0]?.sizeKeys).toEqual({ w: "breakpoint:breakpoint/width" });
      }
      const keys = merge.layers.variables.map((v) => v.key);
      expect(keys.filter((k) => k === "breakpoint:breakpoint/width")).toHaveLength(1);
      expect(new Set(keys).size).toBe(keys.length);
      expect(merge.report.filter((l) => l.startsWith("Responsive frame:")).length).toBe(1);
      expect(merge.report).toContain(
        "/pricing: Responsive frame: 1 of 5 layers shared across 2 breakpoints."
      );
      const all = [...(merge.responsivePages ?? []).flatMap((r) => r?.plan.ops ?? [])];
      expect(all.some((o) => o.nodeKey !== undefined)).toBe(false);
    });

    test("without pages the merge is today's", () => {
      const once = mergeDevices(sitePage("/", "home"), { responsive: true });
      const tagged = mergeDevices(sitePage("/", "home"), { responsive: true, pages: [0, 0] });
      expect(tagged.plans).toEqual(once.plans);
      expect(tagged.responsivePages?.[0]?.plan).toEqual(once.responsive?.plan);
    });
  });
});

describe("a site", () => {
  /** A page at Laptop and Phone with its own heading sizes and card colour. */
  const sitePage = (path: string, heading: [number, number], card: string) =>
    (
      [
        [1512, heading[0], device("Laptop", 982)],
        [390, heading[1], device("Phone", 844)],
      ] as const
    ).map(([width, size, version]) => {
      const made = entry({ width, heading: size, version, props: { "--color-card": card } });
      made.capture.source.url = `https://mainline.example.com${path}`;
      return made;
    });

  /**
   * A frame's ops with every variable and text style key replaced by what it resolves to in the
   * frame's modes, so two merges compare by value whatever their names.
   */
  const resolvedOps = (plan: LayerPlan, frame: { device: string; breakpoint: string | null }) => {
    const layers = plan.tokens.layers as PlanLayers;
    const byKey = new Map(layers.variables.map((v) => [v.key, v]));
    const modeOf = (kind: string) =>
      kind === "device" ? frame.device : kind === "breakpoint" ? frame.breakpoint : null;
    const value = (key: string, depth = 0): unknown => {
      const v = byKey.get(key);
      if (!v || depth > 32) return key;
      const modes = layers.collections.find((c) => c.kind === v.collection)?.modes ?? [];
      const at = modes.indexOf(modeOf(v.collection) ?? modes[0] ?? "");
      const raw = v.values[at >= 0 ? at : 0];
      return raw && typeof raw === "object" && "alias" in raw ? value(raw.alias, depth + 1) : raw;
    };
    const styles = new Map(plan.tokens.textStyles.map((st) => [st.key, st]));
    const walk = (x: unknown): unknown => {
      if (typeof x === "string") {
        if (byKey.has(x)) return { value: value(x) };
        const style = styles.get(x);
        if (style) {
          const { key: _k, name: _n, ...look } = style;
          return walk(look);
        }
        return x;
      }
      if (Array.isArray(x)) return x.map(walk);
      if (x && typeof x === "object") {
        return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]));
      }
      return x;
    };
    return walk(plan.ops);
  };

  test("each page's frames hold its own values, as that page merged alone", () => {
    const home = sitePage("/", [60, 30], "#ff0000");
    const pricing = sitePage("/pricing", [40, 20], "#00ff00");
    const site = mergeDevices([...home, ...pricing], { pages: [0, 0, 1, 1] });
    const alone = mergeDevices(sitePage("/pricing", [40, 20], "#00ff00"));
    for (const [k, frame] of alone.frames.entries()) {
      const siteFrame = site.frames.find((f) => f.page === 1 && f.device === frame.device);
      expect(siteFrame).toBeDefined();
      const ours = resolvedOps(
        site.plans[siteFrame?.index ?? -1] as LayerPlan,
        siteFrame as DeviceFrame
      );
      const theirs = resolvedOps(alone.plans[k] as LayerPlan, frame);
      expect(ours).toEqual(theirs);
    }
    const homeAlone = mergeDevices(sitePage("/", [60, 30], "#ff0000"));
    for (const [k, frame] of homeAlone.frames.entries()) {
      const siteFrame = site.frames.find((f) => f.page === 0 && f.device === frame.device);
      const ours = resolvedOps(
        site.plans[siteFrame?.index ?? -1] as LayerPlan,
        siteFrame as DeviceFrame
      );
      expect(ours).toEqual(resolvedOps(homeAlone.plans[k] as LayerPlan, frame));
    }
    expectResolves(site.layers, site.plans);
  });

  test("a site has room for a thousand variables a page, under Figma's limit", () => {
    expect(siteVariableBudget(1)).toBe(1000);
    expect(siteVariableBudget(3)).toBe(3000);
    expect(siteVariableBudget(10)).toBe(4000);
  });

  test("a value both pages share is one variable", () => {
    const site = mergeDevices(
      [...sitePage("/", [60, 30], "#ff0000"), ...sitePage("/pricing", [60, 30], "#ff0000")],
      { pages: [0, 0, 1, 1] }
    );
    const alone = mergeDevices(sitePage("/", [60, 30], "#ff0000"));
    expect(site.layers.variables.map((v) => v.key)).toEqual(
      alone.layers.variables.map((v) => v.key)
    );
    expect(site.plans[0]?.tokens.textStyles.length).toBe(alone.plans[0]?.tokens.textStyles.length);
  });
});
