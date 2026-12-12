import { describe, expect, test } from "bun:test";
import type { Capture, CaptureNode, ElementNode, TextNode } from "@repo/capture-schema";
import { parseCssColor } from "@repo/capture-schema/css-values";
import { buildCatalogue, NO_DARK_NOTE } from "../catalogue";
import { alikeInTheme } from "../library";
import { mapCapture } from "../map";
import { DEFAULT_IMPORT_OPTIONS } from "../options";
import type { LayerPlan, PlanOp, PlanVarValue } from "../plan";
import { cap, el, inter, run, textNode } from "./fixtures";

type FrameOp = Extract<PlanOp, { op: "frame" }>;
type Theme = NonNullable<Capture["tokens"]["library"]>;
type Colour = Theme["colors"][number];

const rgba = (css: string) => parseCssColor(css) as NonNullable<ReturnType<typeof parseCssColor>>;

const LAYERED = { ...DEFAULT_IMPORT_OPTIONS, components: false, layers: true };

function filled(id: string, css: string, over: Partial<ElementNode> = {}): ElementNode {
  const base = el(id, [0, 0], [], over);
  return { ...base, style: { ...base.style, backgroundColor: rgba(css) } };
}

function text(id: string, css: string, n: number): TextNode {
  return textNode(id, { text: "x".repeat(n), runs: [run({ end: n, color: rgba(css) })] });
}

const antd = (colors: Colour[]): Theme => ({
  library: "antd",
  label: "Ant Design",
  colors,
});
const theme = (colors: Colour[]): Theme => ({ library: "mui", label: "MUI", colors });
const bootstrap = (colors: Colour[]): Theme => ({
  library: "bootstrap",
  label: "Bootstrap",
  colors,
});

function capture(
  children: CaptureNode[],
  colors: Colour[] | null,
  tokens: Partial<Capture["tokens"]> = {}
): Capture {
  const c = cap(filled("root", "#ffffff", { children }));
  c.tokens = {
    cssCustomProperties: {},
    ...tokens,
    ...(colors ? { library: theme(colors) } : {}),
  };
  return c;
}

const plan = (c: Capture, options = {}) => mapCapture(c, inter, { ...LAYERED, ...options });

const vars = (p: LayerPlan, collection: string) =>
  p.tokens.layers?.variables.filter((v) => v.collection === collection) ?? [];

const frame = (p: LayerPlan, id: string) =>
  p.ops.find((o): o is FrameOp => o.op === "frame" && o.id === id) as FrameOp;

const fillKey = (p: LayerPlan, id: string) =>
  (frame(p, id).fills[0] as { colorKey?: string }).colorKey;

function expectColour(value: PlanVarValue | undefined, css: string) {
  const want = rgba(css);
  const got = value as { r: number; g: number; b: number; a: number };
  expect(typeof got).toBe("object");
  for (const c of ["r", "g", "b", "a"] as const) expect(got[c]).toBeCloseTo(want[c], 4);
}

const main: Colour = { name: "primary/main", kind: "semantic", light: "#1976d2" };

describe("a UI library's theme names page colours", () => {
  test("a page colour equal to primary/main binds to Color Mode color/primary/main, aliased by Theme color/primary/main", () => {
    const p = plan(capture([filled("a", "#1976d2")], [main]));
    expect(fillKey(p, "a")).toBe("theme:color/primary/main");
    const mode = vars(p, "colorMode").find((v) => v.name === "color/primary/main");
    expect(mode).toBeDefined();
    const token = vars(p, "theme").find((v) => v.name === "color/primary/main");
    expect(token?.values).toEqual([{ alias: "colorMode:color/primary/main" }]);
    expect(mode?.description).toBe("From MUI: primary/main");
  });

  test("primary/main equal to primary/400 aliases the Palette primitive primary/400", () => {
    const p = plan(
      capture(
        [filled("a", "#1976d2")],
        [main, { name: "primary/400", kind: "scale", light: "#1976d2" }]
      )
    );
    const mode = vars(p, "colorMode").find((v) => v.name === "color/primary/main");
    expect(mode?.values).toEqual([{ alias: "palette:primary/400" }]);
    const step = vars(p, "palette").find((v) => v.name === "primary/400");
    expect(step?.description).toBe("From MUI: primary/400");
    expectColour(step?.values[0], "#1976d2");
  });

  test("a theme colour the page doesn't use makes no variable", () => {
    const p = plan(
      capture(
        [filled("a", "#1976d2")],
        [
          main,
          { name: "secondary/main", kind: "semantic", light: "#9c27b0" },
          { name: "grey/500", kind: "scale", light: "#9e9e9e" },
        ]
      )
    );
    const names = p.tokens.layers?.variables.map((v) => v.name) ?? [];
    expect(names.some((n) => n.includes("secondary"))).toBe(false);
    expect(names.some((n) => n.includes("grey"))).toBe(false);
  });

  test("an unparsable theme colour is skipped", () => {
    const cat = buildCatalogue(
      capture([], [{ name: "primary/main", kind: "semantic", light: "var(--x)" }])
    );
    expect(cat.variables).toEqual([]);
    expect(cat.themeSource).toBe("none");
  });

  describe("first in order wins on equal values", () => {
    test("background/default, background/paper and common/white are all #fff", () => {
      const p = plan(
        capture(
          [],
          [
            { name: "background/default", kind: "semantic", light: "#fff" },
            { name: "background/paper", kind: "semantic", light: "#fff" },
            { name: "common/white", kind: "scale", light: "#fff" },
          ]
        )
      );
      expect(fillKey(p, "root")).toBe("theme:color/background/default");
      const aliasing = vars(p, "colorMode").filter((v) =>
        v.values.some(
          (x) => JSON.stringify(x) === JSON.stringify({ alias: "palette:common/white" })
        )
      );
      expect(aliasing.map((v) => v.name)).toEqual(["color/background/default"]);
    });

    test("semantics equal in Light only are ambiguous: the page's white binds to common/white", () => {
      // primary/main binds, so the theme is the site's and the white is a tie between its roles.
      const p = plan(
        capture(
          [filled("m", "#1976d2")],
          [
            main,
            {
              name: "primary/contrastText",
              kind: "semantic",
              light: "#fff",
              dark: "rgba(0, 0, 0, 0.87)",
            },
            { name: "background/default", kind: "semantic", light: "#fff", dark: "#121212" },
            { name: "common/white", kind: "scale", light: "#fff" },
          ]
        )
      );
      expect(fillKey(p, "root")).toBe("theme:color/common/white");
      expect(vars(p, "colorMode").map((v) => v.name)).toEqual(["color/primary/main"]);
    });

    test("semantics equal in every mode: the first listed binds", () => {
      const p = plan(
        capture(
          [],
          [
            { name: "background/default", kind: "semantic", light: "#fff", dark: "#121212" },
            { name: "background/paper", kind: "semantic", light: "#fff", dark: "#121212" },
            { name: "common/white", kind: "scale", light: "#fff" },
          ]
        )
      );
      expect(fillKey(p, "root")).toBe("theme:color/background/default");
      expect(vars(p, "colorMode").map((v) => v.name)).toEqual(["color/background/default"]);
    });
  });

  describe("white on a default theme is not contrastText", () => {
    // MUI's default theme: four whites, contrastText first in group order.
    const v5: Colour[] = [
      main,
      { name: "primary/contrastText", kind: "semantic", light: "#fff" },
      { name: "background/default", kind: "semantic", light: "#fff" },
      { name: "background/paper", kind: "semantic", light: "#fff" },
      { name: "common/white", kind: "scale", light: "#fff" },
    ];
    const withDark: Colour[] = [
      { ...main, dark: "#90caf9" },
      {
        name: "primary/contrastText",
        kind: "semantic",
        light: "#fff",
        dark: "rgba(0, 0, 0, 0.87)",
      },
      { name: "background/default", kind: "semantic", light: "#fff", dark: "#121212" },
      { name: "background/paper", kind: "semantic", light: "#fff", dark: "#121212" },
      { name: "common/white", kind: "scale", light: "#fff" },
    ];
    const lightOnly = { themes: { light: true, dark: false } };
    const both = { themes: { light: true, dark: true } };

    test("a theme with dark values, Light chosen alone: white binds common/white", () => {
      const p = plan(
        capture([filled("a", "#ffffff"), filled("m", "#1976d2")], withDark),
        lightOnly
      );
      expect(fillKey(p, "root")).toBe("theme:color/common/white");
      expect(fillKey(p, "a")).toBe("theme:color/common/white");
      const names = vars(p, "colorMode").map((v) => v.name);
      expect(names).not.toContain("color/primary/contrastText");
    });

    test("a theme with no dark values (v5): a tie across groups binds common/white", () => {
      for (const options of [{}, lightOnly, both]) {
        const p = plan(capture([filled("a", "#ffffff"), filled("m", "#1976d2")], v5), options);
        expect(fillKey(p, "root")).toBe("theme:color/common/white");
        const names = vars(p, "colorMode").map((v) => v.name);
        expect(names).not.toContain("color/primary/contrastText");
      }
    });

    test("Light and Dark: white still binds common/white, primary/main still switches", () => {
      const p = plan(capture([filled("a", "#1976d2")], withDark), both);
      expect(fillKey(p, "root")).toBe("theme:color/common/white");
      expect(fillKey(p, "a")).toBe("theme:color/primary/main");
      expect(p.tokens.layers?.modes).toEqual(["Light", "Dark"]);
    });

    test("a tie within one group goes to the first, in Light alone as in both", () => {
      const greys: Colour[] = [
        { name: "background/default", kind: "semantic", light: "#fafafa", dark: "#121212" },
        { name: "background/paper", kind: "semantic", light: "#fafafa", dark: "#121212" },
      ];
      for (const options of [lightOnly, both]) {
        const p = plan(capture([filled("a", "#fafafa")], greys), options);
        expect(fillKey(p, "a")).toBe("theme:color/background/default");
      }
    });
  });

  describe("binding picks among alike library semantics", () => {
    const greys: Colour[] = [
      { name: "background/default", kind: "semantic", light: "#fafafa", dark: "#121212" },
      { name: "background/paper", kind: "semantic", light: "#fafafa", dark: "#121212" },
    ];

    test("two semantics with the same light/dark pair both reach binding, and the first binds", () => {
      // Both staged, so the choice is binding's own, not the catalogue's.
      const cat = buildCatalogue(capture([], greys));
      const staged = cat.variables.filter((v) => v.collection === "theme").map((v) => v.name);
      expect(staged).toEqual(["background/default", "background/paper"]);
      const p = plan(capture([filled("a", "#fafafa")], greys));
      expect(fillKey(p, "a")).toBe("theme:color/background/default");
      const names = vars(p, "colorMode").map((v) => v.name);
      expect(names).toEqual(["color/background/default"]);
    });
  });

  describe("modes", () => {
    test("a dark value adds a Dark mode", () => {
      const p = plan(capture([filled("a", "#1976d2")], [{ ...main, dark: "#90caf9" }]));
      expect(p.tokens.layers?.modes).toEqual(["Light", "Dark"]);
      const mode = vars(p, "colorMode").find((v) => v.name === "color/primary/main");
      expect(mode?.values).toHaveLength(2);
      const darkKey = (mode?.values[1] as { alias: string } | undefined)?.alias;
      const dark = vars(p, "palette").find((v) => v.key === darkKey);
      expectColour(dark?.values[0], "#90caf9");
    });

    test("with a dark value, a site theme variable repeats its Light value in Dark", () => {
      const cat = buildCatalogue(
        capture([], [{ ...main, dark: "#90caf9" }], {
          cssCustomProperties: { "--card": "#eeeeee" },
          themes: [{ context: ".high", mode: "Contrast", properties: { "--card": "#000000" } }],
        })
      );
      expect(cat.modes).toEqual(["Light", "Contrast", "Dark"]);
      const card = cat.variables.find((v) => v.name === "card");
      expect(card?.values).toHaveLength(3);
      expectColour(card?.values[2], "#eeeeee");
      const pm = cat.variables.find((v) => v.name === "primary/main");
      expect(pm?.values).toHaveLength(3);
      expectColour(pm?.values[0], "#1976d2");
      expectColour(pm?.values[1], "#1976d2");
      expectColour(pm?.values[2], "#90caf9");
    });

    test("a Dark mode no kept colour switches in is dropped, and the note restored", () => {
      const both = { themes: { light: true, dark: true } };
      const p = plan(capture([], [{ ...main, dark: "#90caf9" }]), both);
      expect(p.tokens.layers?.modes).toEqual(["Light"]);
      expect(p.report.warnings).toContain(NO_DARK_NOTE);
      const unchosen = plan(capture([], [{ ...main, dark: "#90caf9" }]));
      expect(unchosen.tokens.layers?.modes).toEqual(["Light"]);
      expect(unchosen.report.warnings).not.toContain(NO_DARK_NOTE);
    });

    test("a bound semantic whose Dark value differs keeps Dark, without the note", () => {
      const both = { themes: { light: true, dark: true } };
      const p = plan(capture([filled("a", "#1976d2")], [{ ...main, dark: "#90caf9" }]), both);
      expect(p.tokens.layers?.modes).toEqual(["Light", "Dark"]);
      expect(p.report.warnings).not.toContain(NO_DARK_NOTE);
    });

    test("Light-only colours add no mode", () => {
      const p = plan(capture([filled("a", "#1976d2")], [main]));
      expect(p.tokens.layers?.modes).toEqual(["Light"]);
    });

    test("Light chosen alone adds no Dark mode", () => {
      const cat = buildCatalogue(capture([], [{ ...main, dark: "#90caf9" }]), {
        light: true,
        dark: false,
      });
      expect(cat.modes).toEqual(["Light"]);
      const pm = cat.variables.find((v) => v.name === "primary/main");
      expect(pm?.values).toHaveLength(1);
      expectColour(pm?.values[0], "#1976d2");
    });

    test("Dark-only uses dark values as its one mode", () => {
      const cat = buildCatalogue(
        capture(
          [],
          [
            { ...main, dark: "#90caf9" },
            { name: "text/primary", kind: "semantic", light: "#000" },
          ]
        ),
        { light: false, dark: true }
      );
      expect(cat.modes).toEqual(["Dark"]);
      expect(cat.activeMode).toBe("Dark");
      expect(cat.notes).not.toContain(NO_DARK_NOTE);
      const pm = cat.variables.find((v) => v.name === "primary/main");
      expect(pm?.values).toHaveLength(1);
      expectColour(pm?.values[0], "#90caf9");
      expectColour(cat.variables.find((v) => v.name === "text/primary")?.values[0], "#000");
    });
  });

  test("a site CSS variable --mui-palette-primary-main is renamed primary/main, keeping its site Dark value", () => {
    const c = capture([filled("a", "#1976d2")], [{ ...main, dark: "#42a5f5" }], {
      cssCustomProperties: { "--mui-palette-primary-main": "#1976d2" },
      themes: [
        {
          context: "[data-mui-color-scheme=dark]",
          mode: "Dark",
          properties: { "--mui-palette-primary-main": "#90caf9" },
        },
      ],
    });
    const cat = buildCatalogue(c);
    const pm = cat.variables.filter((v) => v.name === "primary/main");
    expect(pm).toHaveLength(1);
    expect(pm[0]?.library).toBe("MUI");
    expect(pm[0]?.cssVar).toBe("--mui-palette-primary-main");
    expect(pm[0]?.key).toBe("theme:primary/main");
    expectColour(pm[0]?.values[1], "#90caf9");

    const p = plan(c);
    expect(fillKey(p, "a")).toBe("theme:color/primary/main");
    const mode = vars(p, "colorMode").find((v) => v.name === "color/primary/main");
    expect(mode?.values).toHaveLength(2);
  });

  test("with a library theme, inferTheme adds nothing", () => {
    const button = (id: string) => filled(id, "#2563eb", { semantic: { tag: "button" } });
    const p = plan(
      capture(
        [text("t1", "#111111", 90), button("b1"), button("b2"), button("b3")],
        [{ name: "text/primary", kind: "semantic", light: "#111111" }]
      )
    );
    expect(p.tokens.layers?.themeSource).toBe("site");
    expect(p.tokens.layers?.notes.inferred).toEqual([]);
    const names = vars(p, "colorMode").map((v) => v.name);
    expect(names).toEqual(["color/text/primary"]);
  });

  test("a page whose colours the theme doesn't hold keeps the theme it would have without it", () => {
    const button = (id: string) => filled(id, "#2563eb", { semantic: { tag: "button" } });
    const page = () => [
      text("t1", "#111111", 90),
      text("t2", "#737373", 5),
      text("t3", "#a3a3a3", 5),
      button("b1"),
      button("b2"),
      button("b3"),
      filled("w1", "#1976d2"),
      filled("w2", "#1976d2"),
      filled("w3", "#1976d2"),
    ];
    const without = plan(capture(page(), null));
    expect(without.tokens.layers?.themeSource).toBe("inferred");
    const other: Colour[] = [
      { name: "secondary/main", kind: "semantic", light: "#9c27b0", dark: "#ce93d8" },
      { name: "grey/500", kind: "scale", light: "#9e9e9e" },
    ];
    const withLib = plan(capture(page(), other));
    expect(withLib.tokens).toEqual(without.tokens);
    expect(withLib.ops).toEqual(without.ops);
    expect(withLib.report.warnings).toEqual(without.report.warnings);
  });

  test("an embedded widget's plain white doesn't take a page's inferred theme", () => {
    const button = (id: string) => filled(id, "#2563eb", { semantic: { tag: "button" } });
    const page = () => [
      filled("bg", "#ffffff"),
      text("t1", "#111111", 90),
      text("t2", "#737373", 5),
      text("t3", "#a3a3a3", 5),
      button("b1"),
      button("b2"),
      button("b3"),
    ];
    const without = plan(capture(page(), null));
    expect(without.tokens.layers?.themeSource).toBe("inferred");
    const widget: Colour[] = [
      { name: "common/white", kind: "scale", light: "#ffffff" },
      { name: "secondary/main", kind: "semantic", light: "#9c27b0", dark: "#ce93d8" },
      {
        name: "primary/contrastText",
        kind: "semantic",
        light: "#fff",
        dark: "rgba(0, 0, 0, 0.87)",
      },
      { name: "background/default", kind: "semantic", light: "#fff", dark: "#121212" },
    ];
    const withLib = plan(capture(page(), widget));
    expect(withLib.tokens.layers?.themeSource).toBe("inferred");
    expect(withLib.tokens.layers?.notes.inferred).toEqual(without.tokens.layers?.notes.inferred);
    expect(fillKey(withLib, "bg")).toBe(fillKey(without, "bg") as string);
    expect(fillKey(without, "bg")).toBe("theme:color/background");
  });

  test("colours the theme doesn't cover are still named by family and step", () => {
    const green = ["g1", "g2", "g3"].map((id) => text(id, "#16a34a", 1));
    const p = plan(capture([filled("a", "#1976d2"), ...green], [main]));
    const t = p.ops.find((o) => o.op === "text" && o.id === "g1");
    expect(t?.op === "text" && t.runs[0]?.colorKey).toBe("theme:color/green/350");
    expect(fillKey(p, "a")).toBe("theme:color/primary/main");
  });
});

describe("the report and the dark capture", () => {
  test("a dark capture's own value beats the theme's Dark value", () => {
    const keyed = (css: string) => filled("a", css, { key: "a" });
    const light = capture([keyed("#1976d2")], [{ ...main, dark: "#90caf9" }]);
    const dark = capture([keyed("#a0d0ff")], [{ ...main, dark: "#90caf9" }]);
    for (const c of [light, dark]) c.root.key = "root";
    const p = plan(light, { darkPair: dark });
    const layers = p.tokens.layers;
    expect(layers?.modes).toContain("Dark");
    const key = fillKey(p, "a") as string;
    const token = layers?.variables.find((v) => v.key === key);
    const first = token?.values[0] as { alias: string };
    let mode = layers?.variables.find((v) => v.key === first.alias);
    expect(mode).toBeDefined();
    const at = layers?.modes.indexOf("Dark") as number;
    let value = mode?.values[at];
    while (value && typeof value === "object" && "alias" in value) {
      const next: string = value.alias;
      mode = layers?.variables.find((v) => v.key === next);
      value = mode?.values[0];
    }
    expectColour(value, "#a0d0ff");
  });

  test("the colours the theme named are counted on the variables kept", () => {
    const p = plan(
      capture(
        [
          filled("a", "#1976d2"),
          filled("b", "#9c27b0"),
          filled("c", "#ff0000"),
          filled("u", "#abcdef"),
        ],
        [
          main,
          { name: "secondary/main", kind: "semantic", light: "#9c27b0" },
          { name: "error/main", kind: "semantic", light: "#ff0000" },
          { name: "info/main", kind: "semantic", light: "#0288d1" },
        ]
      )
    );
    expect(p.report.warnings).toContain("3 colours named from MUI's theme.");
  });

  test("a scale step a kept semantic aliases counts beside it", () => {
    const p = plan(
      capture(
        [filled("a", "#1976d2"), filled("b", "#9c27b0")],
        [
          main,
          { name: "primary/400", kind: "scale", light: "#1976d2" },
          { name: "secondary/main", kind: "semantic", light: "#9c27b0" },
        ]
      )
    );
    expect(p.report.warnings).toContain("3 colours named from MUI's theme.");
  });

  test("one colour is a colour", () => {
    const p = plan(capture([filled("a", "#1976d2")], [main]));
    expect(p.report.warnings).toContain("1 colour named from MUI's theme.");
  });

  test("a page without library colours says nothing of them", () => {
    const p = plan(capture([filled("a", "#1976d2")], null));
    expect(p.report.warnings.some((w) => w.includes("named from"))).toBe(false);
  });
});

describe("alikeInTheme: names without a slash are each their own group", () => {
  test("two colours of one light value and no dark values are not alike", () => {
    const colors: Colour[] = [
      { name: "ab1", kind: "semantic", light: "#f8f9fa" },
      { name: "ab2", kind: "semantic", light: "#f8f9fa" },
    ];
    const cat = buildCatalogue(capture([], colors));
    const staged = cat.variables.filter((v) => v.library && v.collection === "theme");
    expect(staged).toHaveLength(2);
    expect(alikeInTheme(cat, staged)).toBe(false);
  });
});

describe("Bootstrap", () => {
  const withBootstrap = (children: CaptureNode[], colors: Colour[], tokens: object) => {
    const c = capture(children, null, tokens);
    c.tokens.library = bootstrap(colors);
    return c;
  };

  test("5.0, Light only: a primary fill binds primary", () => {
    const c = withBootstrap(
      [filled("a", "#0d6efd")],
      [
        { name: "primary", kind: "semantic", light: "#0d6efd" },
        { name: "blue", kind: "scale", light: "#0d6efd" },
        { name: "white", kind: "scale", light: "#ffffff" },
      ],
      { cssCustomProperties: { "--bs-primary": "#0d6efd", "--bs-blue": "#0d6efd" } }
    );
    expect(fillKey(plan(c), "a")).toBe("theme:color/primary");
  });

  const props = { "--bs-body-bg": "#fff", "--bs-white": "#fff", "--bs-primary": "#0d6efd" };
  const colors: Colour[] = [
    { name: "body-bg", kind: "semantic", light: "#ffffff" },
    { name: "white", kind: "scale", light: "#ffffff" },
    { name: "primary", kind: "semantic", light: "#0d6efd" },
  ];
  const dark = [
    { context: "[data-bs-theme=dark]", mode: "Dark", properties: { "--bs-body-bg": "#212529" } },
  ];

  test("5.3, Light and Dark: body-bg switches with the site's dark theme", () => {
    const c = withBootstrap([filled("a", "#ffffff")], colors, {
      cssCustomProperties: props,
      themes: dark,
    });
    const p = plan(c, { themes: { light: true, dark: true } });
    expect(fillKey(p, "a")).toBe("theme:color/body-bg");
    const mode = vars(p, "colorMode").find((v) => v.name === "color/body-bg");
    const darkKey = (mode?.values[1] as { alias: string } | undefined)?.alias;
    const palette = vars(p, "palette").find((v) => v.key === darkKey);
    expectColour(palette?.values[0], "#212529");
  });

  test("Bootstrap's report lines", () => {
    const c = withBootstrap([filled("a", "#ffffff"), filled("b", "#0d6efd")], colors, {
      cssCustomProperties: props,
      themes: dark,
    });
    const p = plan(c, { themes: { light: true, dark: true } });
    expect(p.report.warnings.some((w) => w.includes("colours named from Bootstrap's theme."))).toBe(
      true
    );
  });
});

describe("Ant Design", () => {
  const withAntd = (children: CaptureNode[], colors: Colour[], tokens: object = {}) => {
    const c = capture(children, null, tokens);
    c.tokens.library = antd(colors);
    return c;
  };
  const seed: Colour[] = [
    { name: "colorPrimary", kind: "semantic", light: "#00b96b" },
    { name: "colorSuccess", kind: "semantic", light: "#52c41a" },
    { name: "colorWarning", kind: "semantic", light: "#faad14" },
    { name: "colorError", kind: "semantic", light: "#ff4d4f" },
    { name: "colorInfo", kind: "semantic", light: "#1677ff" },
  ];

  test("v6: a container fill binds colorBgContainer", () => {
    const c = withAntd(
      [filled("a", "#ffffff")],
      [
        { name: "colorBgContainer", kind: "semantic", light: "#ffffff" },
        { name: "colorText", kind: "semantic", light: "rgba(0,0,0,0.88)" },
        { name: "blue10", kind: "scale", light: "#001d66" },
      ]
    );
    expect(fillKey(plan(c), "a")).toBe("theme:color/colorBgContainer");
  });

  test("v5 seed: a primary fill binds colorPrimary, a success fill colorSuccess", () => {
    const c = withAntd([filled("a", "#00b96b"), filled("b", "#52c41a")], seed);
    const p = plan(c);
    expect(fillKey(p, "a")).toBe("theme:color/colorPrimary");
    expect(fillKey(p, "b")).toBe("theme:color/colorSuccess");
  });

  test("Ant Design's colour report line", () => {
    const c = withAntd([filled("a", "#00b96b"), filled("b", "#52c41a")], seed);
    const p = plan(c);
    expect(
      p.report.warnings.some((w) => w.includes("colours named from Ant Design's theme."))
    ).toBe(true);
  });
});

describe("Chakra UI", () => {
  const chakra = (colors: Colour[]): Theme => ({ library: "chakra", label: "Chakra UI", colors });
  const button = (props: Record<string, string>): Partial<ElementNode> => ({
    component: {
      source: "library",
      name: "Button",
      props,
      library: { label: "Chakra UI", name: "Button" },
    },
  });
  const v3: Colour[] = [
    { name: "blue/solid", kind: "semantic", light: "#2563eb" },
    { name: "fg", kind: "semantic", light: "#09090b" },
    { name: "blue/500", kind: "scale", light: "#3b82f6" },
    { name: "blue/600", kind: "scale", light: "#2563eb" },
  ];

  test("v3, Light and Dark: a blue solid Button's fill binds blue/solid, Dark from the dark capture", () => {
    const make = (fill: string) => {
      const solid = { variant: "solid", color: "blue" };
      const c = cap(
        filled("root", "#ffffff", {
          children: [
            filled("a", fill, { key: "a", ...button(solid) }),
            filled("b", fill, { key: "b", ...button(solid) }),
          ],
        })
      );
      c.root.key = "root";
      c.tokens = {
        cssCustomProperties: {
          "--chakra-colors-blue-solid": "#2563eb",
          "--chakra-colors-blue-600": "#2563eb",
          "--chakra-colors-fg": "#09090b",
        },
        themes: [
          {
            context: ".dark",
            mode: "Dark",
            properties: {
              "--chakra-colors-blue-solid": "#3b82f6",
              "--chakra-colors-fg": "#fafafa",
            },
          },
        ],
        library: chakra(v3),
      };
      return c;
    };
    const p = plan(make("#2563eb"), {
      darkPair: make("#3b82f6"),
      themes: { light: true, dark: true },
    });
    expect(fillKey(p, "a")).toBe("theme:color/blue/solid");
    expect(fillKey(p, "b")).toBe("theme:color/blue/solid");
    const layers = p.tokens.layers;
    expect(layers?.modes).toEqual(["Light", "Dark"]);
    const mode = vars(p, "colorMode").find((v) => v.name === "color/blue/solid");
    const resolve = (at: number) => {
      let value = mode?.values[at];
      while (value && typeof value === "object" && "alias" in value) {
        const next: string = value.alias;
        value = layers?.variables.find((v) => v.key === next)?.values[0];
      }
      return value;
    };
    expectColour(resolve(0), "#2563eb");
    expectColour(resolve(layers?.modes.indexOf("Dark") as number), "#3b82f6");
  });

  test("a tie between roles goes to the one the Button's color names, with the fewest words", () => {
    const tied: Colour[] = [
      { name: "blue/focus-ring", kind: "semantic", light: "#2563eb" },
      { name: "fg/info", kind: "semantic", light: "#2563eb" },
      { name: "blue/solid", kind: "semantic", light: "#2563eb" },
      { name: "blue/600", kind: "scale", light: "#2563eb" },
    ];
    const c = capture(
      [
        filled("btn", "#2563eb", button({ variant: "solid", size: "md", color: "blue" })),
        filled("plain", "#2563eb"),
      ],
      null
    );
    c.tokens.library = chakra(tied);
    const p = plan(c);
    expect(fillKey(p, "btn")).toBe("theme:color/blue/solid");
    expect(fillKey(p, "plain")).toBe("theme:color/blue/600");
  });

  test("v2: a teal Button's fill binds teal/500", () => {
    const c = capture([filled("a", "#319795", button({ color: "teal" }))], null);
    c.tokens.library = chakra([
      { name: "chakra-body-bg", kind: "semantic", light: "#ffffff" },
      { name: "teal/500", kind: "scale", light: "#319795" },
      { name: "teal/600", kind: "scale", light: "#2c7a7b" },
    ]);
    expect(fillKey(plan(c), "a")).toBe("theme:color/teal/500");
  });

  test("Chakra UI's colour report line", () => {
    const c = capture([filled("a", "#2563eb", button({ color: "blue" }))], null);
    c.tokens.library = chakra(v3);
    expect(
      plan(c).report.warnings.some((w) => w.includes("colours named from Chakra UI's theme."))
    ).toBe(true);
  });
});

describe("a tie between library roles goes to the one its component names", () => {
  const tied: Colour[] = [
    { name: "colorPrimary", kind: "semantic", light: "#1677ff" },
    { name: "colorInfo", kind: "semantic", light: "#1677ff" },
    { name: "blue6", kind: "scale", light: "#1677ff" },
  ];
  const withAntd = (children: CaptureNode[]) => {
    const c = capture(children, null);
    c.tokens.library = antd(tied);
    return c;
  };
  const button = (props: Record<string, string>): Partial<ElementNode> => ({
    component: {
      source: "library",
      name: "Button",
      props,
      library: { label: "Ant Design", name: "Button" },
    },
  });

  test("a primary button's fill binds colorPrimary over colorInfo", () => {
    const c = withAntd([filled("btn", "#1677ff", button({ variant: "solid", color: "primary" }))]);
    expect(fillKey(plan(c), "btn")).toBe("theme:color/colorPrimary");
  });

  test("a child layer takes its component's role", () => {
    const inner = filled("inner", "#1677ff");
    const c = withAntd([
      el("btn", [0, 0], [inner], button({ variant: "solid", color: "primary" }), [200, 100]),
    ]);
    expect(fillKey(plan(c), "inner")).toBe("theme:color/colorPrimary");
  });

  test("among matching roles the one with the fewest words wins", () => {
    const six: Colour[] = [
      { name: "colorInfoText", kind: "semantic", light: "#1677ff" },
      { name: "colorInfo", kind: "semantic", light: "#1677ff" },
      { name: "colorLink", kind: "semantic", light: "#1677ff" },
      { name: "colorPrimaryText", kind: "semantic", light: "#1677ff" },
      { name: "colorPrimary", kind: "semantic", light: "#1677ff" },
      { name: "blue6", kind: "scale", light: "#1677ff" },
    ];
    const c = capture(
      [filled("btn", "#1677ff", button({ variant: "solid", color: "primary" }))],
      null
    );
    c.tokens.library = antd(six);
    expect(fillKey(plan(c), "btn")).toBe("theme:color/colorPrimary");
  });

  test("MUI: a contained primary Button's white label binds primary/contrastText", () => {
    const v5: Colour[] = [
      main,
      { name: "primary/contrastText", kind: "semantic", light: "#fff" },
      { name: "background/default", kind: "semantic", light: "#fff" },
      { name: "background/paper", kind: "semantic", light: "#fff" },
      { name: "common/white", kind: "scale", light: "#fff" },
    ];
    const label = text("label", "#ffffff", 6);
    const btn = filled("btn", "#1976d2", {
      children: [label],
      component: {
        source: "library",
        name: "Button",
        props: { variant: "contained", color: "primary" },
        library: { label: "MUI", name: "Button" },
      },
    });
    const p = plan(capture([btn], v5));
    const t = p.ops.find((o) => o.id === "label");
    expect(t?.op === "text" && t.runs[0]?.colorKey).toBe("theme:color/primary/contrastText");
    expect(fillKey(p, "root")).toBe("theme:color/common/white");
  });

  test("Bootstrap: a primary Button's fill binds primary over link-color", () => {
    const c = capture(
      [
        filled("btn", "#0d6efd", {
          component: {
            source: "library",
            name: "Button",
            props: { variant: "solid", color: "primary" },
            library: { label: "Bootstrap", name: "Button" },
          },
        }),
      ],
      null
    );
    c.tokens.library = bootstrap([
      { name: "primary", kind: "semantic", light: "#0d6efd" },
      { name: "link-color", kind: "semantic", light: "#0d6efd" },
      { name: "blue", kind: "scale", light: "#0d6efd" },
    ]);
    expect(fillKey(plan(c), "btn")).toBe("theme:color/primary");
  });

  test("one embedded component's role does not make the library's theme the site's", () => {
    const c = withAntd([filled("btn", "#1677ff", button({ variant: "solid", color: "primary" }))]);
    expect(plan(c).tokens.layers?.themeSource).not.toBe("site");
  });

  test("outside a component the tie stands", () => {
    const c = withAntd([filled("a", "#1677ff")]);
    expect(fillKey(plan(c), "a")).toBe("theme:color/blue6");
  });

  test("a component whose values name two tied roles leaves the tie", () => {
    const c = withAntd([filled("btn", "#1677ff", button({ color: "primary", status: "info" }))]);
    expect(fillKey(plan(c), "btn")).toBe("theme:color/blue6");
  });
});

describe("a Light tie between theme roles, broken by the dark capture", () => {
  const acme = (colors: Colour[]): Theme => ({ library: "acme", label: "Acme", colors });
  /** A light capture and its dark twin, a fill and a text keyed alike in both. */
  function pair(
    colors: Colour[],
    light: [string, string],
    dark: [string, string],
    tokens: Partial<Capture["tokens"]> = {}
  ) {
    const make = ([fill, ink]: [string, string]) => {
      const t = text("t", ink, 4);
      t.key = "t";
      const c = cap(filled("root", "#ffffff", { children: [filled("f", fill, { key: "f" }), t] }));
      c.root.key = "root";
      c.tokens = { cssCustomProperties: {}, ...tokens, library: acme(colors) };
      return c;
    };
    return plan(make(light), { darkPair: make(dark) });
  }
  const textKey = (p: LayerPlan) => {
    const t = p.ops.find((o) => o.op === "text" && o.id === "t");
    return t?.op === "text" ? t.runs[0]?.colorKey : undefined;
  };
  const scale: Colour = { name: "blue", kind: "scale", light: "#336699" };

  test("the role whose Dark value is the dark capture's binds", () => {
    const p = pair(
      [
        scale,
        { name: "brand", kind: "semantic", light: "#336699", dark: "#336699" },
        { name: "link", kind: "semantic", light: "#336699", dark: "#88aadd" },
      ],
      ["#336699", "#336699"],
      ["#336699", "#88aadd"]
    );
    expect(fillKey(p, "f")).toBe("theme:color/brand");
    expect(textKey(p)).toBe("theme:color/link");
  });

  test("a site variable equal in both modes doesn't keep the role from binding", () => {
    // The site's own `--site-azure`, a theme variable that holds the same colour in Dark.
    const p = pair(
      [
        scale,
        { name: "brand", kind: "semantic", light: "#336699", dark: "#336699" },
        { name: "link", kind: "semantic", light: "#336699", dark: "#88aadd" },
      ],
      ["#336699", "#336699"],
      ["#336699", "#88aadd"],
      {
        cssCustomProperties: { "--site-azure": "#336699" },
        themes: [{ context: ".dark", mode: "Dark", properties: { "--site-azure": "#336699" } }],
      }
    );
    expect(fillKey(p, "f")).toBe("theme:color/brand");
    expect(textKey(p)).toBe("theme:color/link");
  });

  test("a role whose Dark value is the site's own binds, when the theme lists no dark values", () => {
    // The site sets every colour in its Light theme and only the link's in Dark.
    const site = { "--x-azure": "#336699", "--x-brand": "#336699", "--x-link": "#336699" };
    const p = pair(
      [
        scale,
        { name: "brand", kind: "semantic", light: "#336699" },
        { name: "link", kind: "semantic", light: "#336699" },
      ],
      ["#336699", "#336699"],
      ["#336699", "#88aadd"],
      {
        cssCustomProperties: { ...site },
        themes: [
          { context: ".light", mode: "Light", properties: { ...site } },
          { context: ".dark", mode: "Dark", properties: { "--x-link": "#88aadd" } },
        ],
      }
    );
    expect(fillKey(p, "f")).toBe("theme:color/brand");
    expect(textKey(p)).toBe("theme:color/link");
  });

  test("roles alike in Dark too keep the first", () => {
    const p = pair(
      [
        scale,
        { name: "brand", kind: "semantic", light: "#336699", dark: "#88aadd" },
        { name: "link", kind: "semantic", light: "#336699", dark: "#88aadd" },
      ],
      ["#336699", "#336699"],
      ["#88aadd", "#88aadd"]
    );
    expect(fillKey(p, "f")).toBe("theme:color/brand");
    expect(textKey(p)).toBe("theme:color/brand");
  });
});

describe("a role adopted from the site", () => {
  test("aliases its library's equal scale step, as a role the theme adds does", () => {
    const colors: Colour[] = [
      { name: "blue", kind: "scale", light: "#336699" },
      { name: "brand", kind: "semantic", light: "#336699" },
    ];
    // The site's theme sets `--x-brand` to the role's Light value, so it takes the role's name.
    const site = { "--x-brand": "#336699" };
    const p = plan(
      capture([filled("a", "#336699")], null, {
        cssCustomProperties: site,
        themes: [{ context: ".light", mode: "Light", properties: site }],
        library: { library: "acme", label: "Acme", colors },
      })
    );
    expect(fillKey(p, "a")).toBe("theme:color/brand");
    const mode = vars(p, "colorMode").find((v) => v.name === "color/brand");
    expect(mode?.values).toEqual([{ alias: "palette:blue" }]);
    const step = vars(p, "palette").find((v) => v.name === "blue");
    expect(step?.description).toBe("From Acme: blue");
    expectColour(step?.values[0], "#336699");
  });
});
