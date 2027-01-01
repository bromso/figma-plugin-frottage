import { describe, expect, test } from "bun:test";
import type { CaptureComponent, CaptureNode, ElementNode } from "@repo/capture-schema";
import { mapCapture, mapCaptureParts } from "../map";
import { DEFAULT_IMPORT_OPTIONS } from "../options";
import type { LayerPlan, PlanOp } from "../plan";
import { extractVariantSets, type FoundComponent } from "../variants";
import { cap, el, inter, run, textNode } from "./fixtures";

type FrameOp = Extract<PlanOp, { op: "frame" }>;
type InstanceOp = Extract<PlanOp, { op: "instance" }>;

const on = { ...DEFAULT_IMPORT_OPTIONS, components: true };

const white = { r: 1, g: 1, b: 1, a: 1 };
const black = { r: 0, g: 0, b: 0, a: 1 };
const red = { r: 1, g: 0, b: 0, a: 1 };

const row = (pad: number, padX = pad): Pick<ElementNode, "layout"> => ({
  layout: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "normal",
    alignItems: "flex-start",
    gap: [0, 0],
    position: "static",
    padding: [pad, padX, pad, padX],
    margin: [0, 0, 0, 0],
    order: 0,
    grow: 0,
    shrink: 1,
  },
});

const svg = (id: string, markup: string, x = 0, y = 0): CaptureNode => ({
  id,
  kind: "svg",
  box: { x, y, w: 16, h: 16 },
  paintOrder: 0,
  visible: true,
  opacity: 1,
  blendMode: "normal",
  semantic: { tag: "svg" },
  markup,
});

/** White fading out to the right, over whatever is behind it. */
const FADE = {
  type: "linear-gradient" as const,
  css: "linear-gradient(90deg, a, b)",
  angle: 90,
  stops: [
    { position: 0, color: { r: 1, g: 1, b: 1, a: 1 } },
    { position: 1, color: { r: 1, g: 1, b: 1, a: 0 } },
  ],
};

type ButtonOptions = {
  bg?: typeof white;
  /** Padding: an icon button has less. */
  pad?: number;
  /** Side padding, where it is not `pad`: a button holding an icon has less. */
  padX?: number;
  label?: string;
  icon?: string;
  /** The icon comes after the label. */
  trailing?: boolean;
  /** The alpha of a drop shadow of its own. */
  shadow?: number;
  /** A gradient drawn over the background. */
  gradient?: boolean;
  /** Clips what overflows it. */
  clip?: boolean;
  /** A height of its own, where its content does not give it. */
  height?: number;
  /** A width of its own, where its content does not give it. */
  width?: number;
  /** Its label's `text-align`: a `<button>` centres its text, a link styled as one does not. */
  align?: string;
  /** Its label's lines, each as high as one line of text. */
  lines?: number;
  found?: Partial<CaptureComponent>;
};

/** A button as the probe finds it: a code component with props, a label and maybe an icon. */
function button(
  id: string,
  props: CaptureComponent["props"],
  {
    bg = white,
    pad = 16,
    padX = pad,
    label,
    icon,
    trailing,
    shadow,
    gradient,
    clip,
    height,
    width,
    align = "left",
    lines = 1,
    found = {},
  }: ButtonOptions = {}
): ElementNode {
  const base = el(id, [0, 0]);
  const text = label ?? id;
  const at = icon && !trailing ? padX + 16 : padX;
  const glyph = icon ? [svg(`${id}-i`, icon, trailing ? padX + 40 : padX, pad)] : [];
  const children: CaptureNode[] = [
    ...(trailing ? [] : glyph),
    textNode(`${id}-t`, {
      text,
      box: { x: at, y: pad, w: 40, h: 16 * lines },
      lines: Array.from({ length: lines }, (_, i) => ({ x: at, y: pad + 16 * i, w: 40, h: 16 })),
      runs: [run({ end: text.length, align })],
    }),
    ...(trailing ? glyph : []),
  ];
  const boxShadows =
    shadow === undefined
      ? base.style.boxShadows
      : [{ inset: false, x: 0, y: 1, blur: 2, spread: 0, color: { ...black, a: shadow } }];
  return el(
    id,
    [0, 0],
    children,
    {
      semantic: { tag: "button" },
      ...row(pad, padX),
      style: {
        ...base.style,
        backgroundColor: bg,
        boxShadows,
        ...(gradient ? { backgroundImages: [FADE] } : {}),
        ...(clip ? { overflow: "hidden" } : {}),
      },
      component: { source: "react", name: "Button", props, ...found },
    },
    [width ?? padX + 40 + (icon ? 16 : 0) + padX, height ?? 16 * lines + 2 * pad]
  );
}

const plan = (children: CaptureNode[], options = on): LayerPlan =>
  mapCapture(cap(el("root", [0, 0], children)), inter, options);

const mains = (p: LayerPlan) =>
  p.ops.filter((o): o is FrameOp => o.op === "frame" && o.component !== undefined);
const variantNames = (p: LayerPlan, set: string) =>
  mains(p)
    .filter((m) => m.component?.set?.name === set)
    .map((m) => m.component?.name);
const instance = (p: LayerPlan, id: string) =>
  p.ops.find((o): o is InstanceOp => o.op === "instance" && o.id === id);
const main = (p: LayerPlan, key: string) => mains(p).find((m) => m.component?.key === key);
const below = (p: LayerPlan, id: string): PlanOp[] => {
  const kids = p.ops.filter((o) => o.parent === id);
  return [...kids, ...kids.flatMap((k) => below(p, k.id))];
};

/** The four Mainline-like buttons: outline/icon, outline, default, outline/icon. */
const mainline = () => [
  button("a", { variant: "outline", size: "icon" }, { bg: white, pad: 8, label: "A" }),
  button("b", { variant: "outline" }, { bg: white, label: "B" }),
  button("c", {}, { bg: black, label: "C" }),
  button("d", { variant: "outline", size: "icon" }, { bg: white, pad: 8, label: "D" }),
];

describe("a set from the page's components", () => {
  test("one variant per combination, a missing prop as default", () => {
    const p = plan(mainline());
    expect(variantNames(p, "Button")).toEqual([
      "Variant=outline, Size=icon",
      "Variant=outline, Size=default",
      "Variant=default, Size=default",
    ]);
    const first = main(p, "set:Button|Variant=outline, Size=icon");
    expect(first?.component?.set).toEqual({
      key: "set:Button",
      name: "Button",
      values: [
        ["Variant", "outline"],
        ["Size", "icon"],
      ],
    });
    expect(first?.name).toBe("Variant=outline, Size=icon");
  });

  test("every occurrence is an instance with its label", () => {
    const p = plan(mainline());
    const keys = ["a", "b", "c", "d"].map((id) => instance(p, id)?.key);
    expect(keys).toEqual([
      "set:Button|Variant=outline, Size=icon",
      "set:Button|Variant=outline, Size=default",
      "set:Button|Variant=default, Size=default",
      "set:Button|Variant=outline, Size=icon",
    ]);
    expect(["a", "b", "c", "d"].map((id) => instance(p, id)?.properties?.Label)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
    // The label is a property, so no text override says it again.
    expect(instance(p, "d")?.overrides).toEqual([]);
    expect(main(p, "set:Button|Variant=outline, Size=icon")?.component?.properties).toEqual([
      // A text property has one default for the whole set, which every variant shows: its name.
      { type: "TEXT", name: "Label", path: [0], default: "Button" },
    ]);
  });

  test("the report names the set and its properties", () => {
    const { report } = plan(mainline());
    expect(report.warnings).toContain("Button: 3 variants from the page's code (Variant, Size).");
    expect(report.components).toBe(3);
    expect(report.instances).toBe(4);
  });

  test("a button with the same props and another background stays as it is", () => {
    const p = plan([...mainline(), button("e", { variant: "outline" }, { bg: red, label: "E" })]);
    expect(instance(p, "e")).toBeUndefined();
    expect(p.ops.find((o) => o.id === "e")?.op).toBe("frame");
    expect(p.report.warnings).toContain(
      "1 button looks different from its Button variant and stays as it is."
    );
  });

  test("two that look different are counted together", () => {
    // As many as the variant's own look has, which was met first.
    const p = plan([
      ...mainline(),
      button("g", { variant: "outline" }, { bg: white, label: "G" }),
      button("e", { variant: "outline" }, { bg: red }),
      button("f", { variant: "outline" }, { bg: red }),
    ]);
    expect(p.report.warnings).toContain(
      "2 buttons look different from their Button variant and stay as they are."
    );
  });

  test("a component that occurs once stays plain layers", () => {
    const card = el("card", [0, 0], [textNode("t")], {
      component: { source: "react", name: "Card", props: {} },
    });
    const p = plan([card]);
    expect(mains(p)).toEqual([]);
    expect(p.ops.find((o) => o.id === "card")?.op).toBe("frame");
  });

  test("a static button with only its data-slot joins the variant it looks like", () => {
    const p = plan([
      ...mainline(),
      button("s", {}, { bg: white, label: "S", found: { source: "marker" } }),
    ]);
    expect(instance(p, "s")?.key).toBe("set:Button|Variant=outline, Size=default");
    expect(instance(p, "s")?.properties?.Label).toBe("S");
  });

  test("a static button that looks like none stays as it is", () => {
    const p = plan([...mainline(), button("s", {}, { bg: red, found: { source: "marker" } })]);
    expect(instance(p, "s")).toBeUndefined();
    expect(p.report.warnings).toContain(
      "1 button looks different from its Button variant and stays as it is."
    );
  });

  describe("a static button with its own padding and shadow", () => {
    const ARROW = '<svg viewBox="0 0 16 16"><path d="M0 8h16"/></svg>';
    const stories = (extra: ButtonOptions = {}) =>
      button(
        "s",
        {},
        {
          bg: white,
          padX: 12,
          label: "S",
          icon: ARROW,
          trailing: true,
          shadow: 0.1,
          found: { source: "marker" },
          ...extra,
        }
      );
    /** Two variants that differ in more than their padding. */
    const pair = () => [
      button("b", { variant: "outline" }, { bg: white, label: "B" }),
      button("c", {}, { bg: black, label: "C" }),
    ];
    const outline = "set:Button|Variant=outline";

    test("joins the one variant it otherwise looks like, with both as an override", () => {
      const p = plan([...pair(), stories()]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(instance(p, "s")?.overrides).toEqual([
        {
          path: [],
          kind: "root",
          padding: [16, 12, 16, 12],
          effects: [expect.objectContaining({ type: "DROP_SHADOW" })],
        },
      ]);
      expect(p.report.warnings.filter((w) => w.includes("looks different"))).toEqual([]);
    });

    test("the main keeps the padding and shadow of the button the code names", () => {
      const p = plan([...pair(), stories()]);
      const root = main(p, outline);
      expect(root?.layout).toMatchObject({ padding: [16, 16, 16, 16] });
      expect(root?.effects).toEqual([]);
      // It hugs: 16 + label 40 + icon 16 + 16, where the static button's own is 8 narrower.
      expect(root?.w).toBe(88);
      expect(instance(p, "s")?.w).toBe(80);
    });

    test("named in the code and met first, it still joins the look most of its variant share", () => {
      const own = button(
        "s",
        { variant: "outline" },
        { bg: white, padX: 12, label: "S", icon: ARROW, trailing: true, shadow: 0.1 }
      );
      const p = plan([
        own,
        button("b", { variant: "outline" }, { bg: white, label: "B" }),
        button("b2", { variant: "outline" }, { bg: white, label: "B2" }),
        button("c", {}, { bg: black, label: "C" }),
      ]);
      expect(main(p, outline)?.layout).toMatchObject({ padding: [16, 16, 16, 16] });
      expect(main(p, outline)?.effects).toEqual([]);
      expect(instance(p, "b")?.key).toBe(outline);
      expect(instance(p, "b")?.overrides).toEqual([]);
      expect(instance(p, "b2")?.overrides).toEqual([]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(instance(p, "s")?.overrides).toEqual([
        expect.objectContaining({ kind: "root", padding: [16, 12, 16, 12] }),
      ]);
      expect(p.report.warnings.filter((w) => w.includes("different"))).toEqual([]);
    });

    test("one of another colour met first stays as it is, and the others are the variant", () => {
      const p = plan([
        button("r", { variant: "outline" }, { bg: red, label: "R" }),
        button("b", { variant: "outline" }, { bg: white, label: "B" }),
        button("b2", { variant: "outline" }, { bg: white, label: "B2" }),
        button("c", {}, { bg: black, label: "C" }),
      ]);
      expect(instance(p, "b")?.key).toBe(outline);
      expect(instance(p, "b2")?.key).toBe(outline);
      expect(instance(p, "r")).toBeUndefined();
      expect(p.report.warnings.filter((w) => w.includes("different"))).toEqual([
        "1 button looks different from its Button variant and stays as it is.",
      ]);
    });

    test("its icon is the variant's, shown or not", () => {
      const p = plan([...pair(), stories()]);
      expect(main(p, outline)?.component?.properties).toContainEqual({
        type: "BOOLEAN",
        name: "Show icon",
        path: [1],
        default: true,
      });
      expect(instance(p, "s")?.properties).toMatchObject({ Label: "S", "Show icon": true });
      expect(instance(p, "b")?.properties).toMatchObject({ Label: "B", "Show icon": false });
      expect(instance(p, "b")?.overrides).toEqual([]);
    });

    test("without an icon it joins the same way", () => {
      const p = plan([...pair(), stories({ icon: undefined, trailing: false })]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(instance(p, "s")?.overrides).toEqual([
        expect.objectContaining({ kind: "root", padding: [16, 12, 16, 12] }),
      ]);
      expect(main(p, outline)?.layout).toMatchObject({ padding: [16, 16, 16, 16] });
    });

    test("another background as well keeps it as it is", () => {
      const p = plan([...pair(), stories({ bg: red })]);
      expect(instance(p, "s")).toBeUndefined();
      expect(p.report.warnings).toContain(
        "1 button looks different from its Button variant and stays as it is."
      );
    });

    test("one that fits two variants this way joins neither", () => {
      // Outline at size icon and at size default differ in their padding alone.
      const p = plan([
        ...mainline(),
        button("s", {}, { bg: white, pad: 12, label: "S", found: { source: "marker" } }),
      ]);
      expect(instance(p, "s")).toBeUndefined();
      expect(p.report.warnings).toContain(
        "1 button looks different from its Button variant and stays as it is."
      );
    });

    test("a button the code gives props to joins its variant the same way", () => {
      const p = plan([
        ...mainline(),
        button("e", { variant: "outline" }, { bg: white, padX: 12, label: "E" }),
      ]);
      expect(instance(p, "e")?.key).toBe("set:Button|Variant=outline, Size=default");
      expect(instance(p, "e")?.overrides).toEqual([
        expect.objectContaining({ kind: "root", padding: [16, 12, 16, 12] }),
      ]);
      expect(instance(p, "b")?.overrides).toEqual([]);
      expect(p.report.warnings.filter((w) => w.includes("different"))).toEqual([]);
    });

    test("one the code gives props to, of another colour, stays as it is", () => {
      const p = plan([
        ...mainline(),
        button("e", { variant: "outline" }, { bg: red, padX: 12, label: "E" }),
      ]);
      expect(instance(p, "e")).toBeUndefined();
      expect(p.report.warnings).toContain(
        "1 button looks different from its Button variant and stays as it is."
      );
    });
  });

  describe("a static button with a fill on top, clipping or a height it hugs", () => {
    /** Two variants that differ in more than their padding; the outline one has a fixed height. */
    const pair = (over: ButtonOptions = {}) => [
      button("b", { variant: "outline" }, { bg: white, label: "B", ...over }),
      button("c", {}, { bg: black, label: "C" }),
    ];
    const built = (extra: ButtonOptions = {}) =>
      button("s", {}, { bg: white, label: "S", found: { source: "marker" }, ...extra });
    const outline = "set:Button|Variant=outline";
    const root = (p: LayerPlan) => instance(p, "s")?.overrides.find((o) => o.kind === "root");

    test("a gradient over its variant's own fill is the instance's", () => {
      const p = plan([...pair(), built({ gradient: true })]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(root(p)).toMatchObject({
        fills: [{ type: "SOLID" }, { type: "GRADIENT_LINEAR" }],
      });
      expect(main(p, outline)?.fills).toMatchObject([{ type: "SOLID" }]);
      expect(main(p, outline)?.fills).toHaveLength(1);
      expect(p.report.warnings.filter((w) => w.includes("looks different"))).toEqual([]);
    });

    test("a gradient over another background keeps it as it is", () => {
      const p = plan([...pair(), built({ gradient: true, bg: red })]);
      expect(instance(p, "s")).toBeUndefined();
      expect(p.report.warnings).toContain(
        "1 button looks different from its Button variant and stays as it is."
      );
    });

    test("a variant with a gradient does not take a button without it", () => {
      const p = plan([...pair({ gradient: true }), built()]);
      expect(instance(p, "s")).toBeUndefined();
    });

    test("clipping its content is the instance's", () => {
      const p = plan([...pair(), built({ clip: true })]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(root(p)).toMatchObject({ clips: true });
      expect(main(p, outline)?.clips).toBe(false);
    });

    test("a height it hugs, where its variant's is fixed, is the instance's", () => {
      // The variant is 2 px shorter than its content, as a fixed-height button with a border is.
      const p = plan([...pair({ height: 46 }), built()]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(root(p)).toMatchObject({ hugs: ["h"] });
      expect(main(p, outline)?.layout).toMatchObject({ sizingV: "FIXED" });
      expect(main(p, outline)?.h).toBe(46);
      expect(instance(p, "s")?.h).toBe(48);
    });

    test("a fixed height of its own keeps it as it is", () => {
      const p = plan([...pair({ height: 46 }), built({ height: 60 })]);
      expect(instance(p, "s")).toBeUndefined();
    });

    test("a width of its own, where its variant hugs, is the instance's", () => {
      // Narrower than its content, as a button its container squeezes is.
      const p = plan([...pair(), built({ width: 60, clip: true })]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(root(p)).toMatchObject({ ownWidth: true, clips: true });
      expect(instance(p, "s")).toMatchObject({ w: 60, resize: true });
      expect(main(p, outline)?.layout).toMatchObject({ sizingH: "HUG" });
      expect(main(p, outline)?.w).toBe(72);
    });

    test("one that differs in its label's alignment alone joins with nothing overridden", () => {
      const p = plan([...pair({ align: "center" }), built()]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(instance(p, "s")?.overrides).toEqual([]);
    });

    test("a height of its own, where its variant hugs, is another size: it stays as it is", () => {
      const p = plan([...pair(), built({ height: 60 })]);
      expect(instance(p, "s")).toBeUndefined();
      expect(p.report.warnings).toContain(
        "1 button looks different from its Button variant and stays as it is."
      );
    });

    test("a one-line label takes its variant's alignment, which draws the same", () => {
      // A link styled as a button: its text is not centred as a `<button>`'s is.
      const p = plan([...pair({ align: "center" }), built({ gradient: true })]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(instance(p, "s")?.properties?.Label).toBe("S");
    });

    test("a label on two lines keeps its own alignment, so the button stays as it is", () => {
      const p = plan([...pair({ align: "center" }), built({ gradient: true, lines: 2 })]);
      expect(instance(p, "s")).toBeUndefined();
    });

    test("all of them at once, with its own padding and shadow", () => {
      const p = plan([
        ...pair({ height: 46 }),
        built({ gradient: true, clip: true, padX: 12, shadow: 0.1 }),
      ]);
      expect(instance(p, "s")?.key).toBe(outline);
      expect(root(p)).toEqual({
        path: [],
        kind: "root",
        padding: [16, 12, 16, 12],
        effects: [expect.objectContaining({ type: "DROP_SHADOW" })],
        fills: [
          expect.objectContaining({ type: "SOLID" }),
          expect.objectContaining({ type: "GRADIENT_LINEAR" }),
        ],
        clips: true,
        hugs: ["h"],
      });
    });
  });

  test("a prop that changes nothing in the look is no variant property", () => {
    const items = [0, 1, 2].map((i) =>
      el(`i${i}`, [0, 0], [textNode(`i${i}-t`, { text: `Item ${i}` })], {
        component: { source: "react", name: "CarouselItem", props: { index: i } },
      })
    );
    const p = plan(items);
    // No variant property leaves nothing to choose: a plain component, and no set line.
    const made = main(p, "component:CarouselItem");
    expect(made?.name).toBe("CarouselItem");
    expect(made?.component?.set).toBeUndefined();
    expect(["i0", "i1", "i2"].map((id) => instance(p, id)?.key)).toEqual([
      "component:CarouselItem",
      "component:CarouselItem",
      "component:CarouselItem",
    ]);
    expect(p.report.warnings.some((w) => w.startsWith("CarouselItem:"))).toBe(false);
  });

  test("a boolean prop missing elsewhere is false", () => {
    const p = plan([
      button("a", { variant: "outline" }),
      button("b", { variant: "outline", disabled: true }, { bg: red }),
    ]);
    // Variant is outline everywhere, so it is no property.
    expect(variantNames(p, "Button")).toEqual(["Disabled=false", "Disabled=true"]);
  });
});

describe("names from markers", () => {
  test("a set named by a data-slot is counted, and a replaced code name said once", () => {
    const found = { codeName: "d" };
    const p = plan([
      button("a", { variant: "outline" }, { found }),
      button("b", { variant: "outline" }, { found }),
    ]);
    expect(p.report.warnings).toContain("1 component named by shadcn markers.");
    expect(
      p.report.warnings.filter(
        (w) => w === 'A component named "d" in the code was named Button from its data-slot.'
      )
    ).toHaveLength(1);
  });

  test("a readable code name says neither", () => {
    const p = plan([button("a", { variant: "outline" }), button("b", { variant: "outline" })]);
    expect(p.report.warnings.some((w) => w.includes("shadcn"))).toBe(false);
    expect(p.report.warnings.some((w) => w.includes("data-slot"))).toBe(false);
  });
});

describe("names from a UI library", () => {
  const lib = (name: string) => ({
    source: "library" as const,
    name,
    codeName: "q",
    library: { label: "MUI", name },
  });

  test("sets named by the library's classes are counted once per library, apart from shadcn", () => {
    const p = plan([
      button("a", { variant: "outline" }, { found: lib("Button") }),
      button("b", { variant: "outline" }, { found: lib("Button") }),
      button("c", { variant: "outline" }, { found: lib("Chip") }),
      button("d", { variant: "outline" }, { found: lib("Chip") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by MUI.");
    expect(p.report.warnings.some((w) => w.includes("shadcn"))).toBe(false);
    expect(p.report.warnings.some((w) => w.includes("data-slot"))).toBe(false);
  });

  test("Bootstrap's components are counted under Bootstrap's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Bootstrap", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Chip") }),
      button("d", { variant: "outline" }, { found: named("Chip") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Bootstrap.");
  });

  test("Ant Design's components are counted under Ant Design's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Ant Design", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Tag") }),
      button("d", { variant: "outline" }, { found: named("Tag") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Ant Design.");
  });

  test("Chakra UI's components are counted under Chakra UI's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Chakra UI", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Badge") }),
      button("d", { variant: "outline" }, { found: named("Badge") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Chakra UI.");
  });

  test("Base UI's components are counted under Base UI's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Base UI", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Checkbox") }),
      button("b", { variant: "outline" }, { found: named("Checkbox") }),
      button("c", { variant: "outline" }, { found: named("Switch") }),
      button("d", { variant: "outline" }, { found: named("Switch") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Base UI.");
  });

  test("Radix's components are counted under Radix's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Radix", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Checkbox") }),
      button("b", { variant: "outline" }, { found: named("Checkbox") }),
      button("c", { variant: "outline" }, { found: named("Switch") }),
      button("d", { variant: "outline" }, { found: named("Switch") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Radix.");
  });

  test("Radix Themes' components are counted under Radix Themes' name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Radix Themes", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Badge") }),
      button("d", { variant: "outline" }, { found: named("Badge") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Radix Themes.");
  });

  test("Mantine's components are counted under Mantine's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      codeName: "q",
      library: { label: "Mantine", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Badge") }),
      button("d", { variant: "outline" }, { found: named("Badge") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by Mantine.");
  });

  test("HeroUI's components are counted under HeroUI's name", () => {
    const named = (name: string) => ({
      source: "react" as const,
      name,
      library: { label: "HeroUI", name },
    });
    const p = plan([
      button("a", { variant: "flat" }, { found: named("Button") }),
      button("b", { variant: "flat" }, { found: named("Button") }),
      button("c", { variant: "flat" }, { found: named("Chip") }),
      button("d", { variant: "flat" }, { found: named("Chip") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by HeroUI.");
  });

  test("DaisyUI's components are counted under DaisyUI's name", () => {
    const named = (name: string) => ({
      source: "library" as const,
      name,
      library: { label: "DaisyUI", name },
    });
    const p = plan([
      button("a", { variant: "outline" }, { found: named("Button") }),
      button("b", { variant: "outline" }, { found: named("Button") }),
      button("c", { variant: "outline" }, { found: named("Badge") }),
      button("d", { variant: "outline" }, { found: named("Badge") }),
    ]);
    expect(p.report.warnings).toContain("2 components named by DaisyUI.");
  });

  test("a Radix Toggle's pressed state is a Pressed property of the Toggle set", () => {
    const found = (pressed: boolean) => ({
      source: "library" as const,
      name: "Toggle",
      codeName: "q",
      library: { label: "Radix", name: "Toggle" },
      props: { pressed },
    });
    const p = plan([
      button("a", { pressed: true }, { found: found(true) }),
      button("b", { pressed: false }, { found: found(false), bg: red }),
    ]);
    expect(variantNames(p, "Toggle")).toEqual(["Pressed=true", "Pressed=false"]);
    expect(p.report.warnings).toContain("1 component named by Radix.");
  });

  test("a Radix Tab set from the probe's shape has Selected and Orientation only", () => {
    // As the probe writes a Radix part on a React page: the code's source, Radix's name and states.
    const found = (name: string) => ({
      source: "react" as const,
      name,
      library: { label: "Radix", name },
    });
    const p = plan([
      button("a", { selected: true, orientation: "horizontal" }, { found: found("Tab") }),
      button("b", { orientation: "vertical" }, { found: found("Tab"), bg: red }),
      button("c", { open: true, orientation: "vertical" }, { found: found("AccordionItem") }),
      button("d", { orientation: "vertical" }, { found: found("AccordionItem") }),
    ]);
    const keys = new Set(
      mains(p)
        .filter((m) => m.component?.set?.name === "Tab")
        .flatMap((m) => m.component?.set?.values.map(([key]) => key) ?? [])
    );
    expect([...keys]).toEqual(["Selected", "Orientation"]);
    expect(variantNames(p, "Tab")).toEqual([
      "Selected=true, Orientation=horizontal",
      "Selected=false, Orientation=vertical",
    ]);
    expect(p.report.warnings).toContain("2 components named by Radix.");
  });

  test("a Base UI Checkbox's checked state is a Checked property of the Checkbox set", () => {
    const found = (checked: boolean) => ({
      source: "library" as const,
      name: "Checkbox",
      codeName: "q",
      library: { label: "Base UI", name: "Checkbox" },
      props: { checked },
    });
    const p = plan([
      button("a", { checked: true }, { found: found(true) }),
      button("b", { checked: false }, { found: found(false), bg: red }),
    ]);
    expect(variantNames(p, "Checkbox")).toEqual(["Checked=true", "Checked=false"]);
    expect(p.report.warnings).toContain("1 component named by Base UI.");
  });

  test("a Chakra UI Button set's variant properties are Variant, Size and Color", () => {
    const library = { source: "library" as const, library: { label: "Chakra UI", name: "Button" } };
    const p = plan([
      button("a", { variant: "solid", size: "md", color: "gray" }, { found: library }),
      button("b", { variant: "outline", size: "sm", color: "blue" }, { found: library, bg: red }),
    ]);
    expect(variantNames(p, "Button")).toEqual([
      "Variant=solid, Size=md, Color=gray",
      "Variant=outline, Size=sm, Color=blue",
    ]);
  });

  test("one set is a component, not components", () => {
    const p = plan([
      button("a", { variant: "outline" }, { found: lib("Button") }),
      button("b", { variant: "outline" }, { found: lib("Button") }),
    ]);
    expect(p.report.warnings).toContain("1 component named by MUI.");
  });

  test("a readable code name the library names differently is said once", () => {
    const found = {
      source: "library" as const,
      name: "PrimaryButton",
      library: { label: "MUI", name: "Button" },
    };
    const p = plan([
      button("a", { variant: "outline" }, { found }),
      button("b", { variant: "outline" }, { found }),
    ]);
    expect(
      p.report.warnings.filter(
        (w) => w === 'A component named "PrimaryButton" in the code is MUI\'s Button.'
      )
    ).toHaveLength(1);
    expect(p.report.warnings.some((w) => w.includes("named by MUI"))).toBe(false);
  });
});

const arrow = '<svg data-icon="arrow-right"><path d="M0 0L1 1"/></svg>';
const plus = '<svg class="lucide lucide-plus size-4"><path d="M0 1L1 0"/></svg>';

describe("icons", () => {
  test("two icon buttons with different svgs give an Icon swap and two icon components", () => {
    const p = plan([
      button("a", { size: "icon" }, { icon: arrow }),
      button("b", { size: "icon" }, { icon: plus }),
    ]);
    const icons = mains(p).filter((m) => m.component?.key.startsWith("icon:"));
    expect(icons.map((m) => m.component?.name)).toEqual(["arrow-right", "lucide-plus"]);
    const [first, second] = icons.map((m) => m.component?.key as string);
    expect(first).toMatch(/^icon:[0-9a-f]{8}$/);
    expect(second).toMatch(/^icon:[0-9a-f]{8}$/);
    expect(first).not.toBe(second);
    const variant = main(p, "component:Button") as FrameOp;
    expect(variant.component?.properties).toContainEqual({
      type: "INSTANCE_SWAP",
      name: "Icon",
      path: [0],
      default: first,
    });
    // The main shows its icon as an instance of the icon component.
    expect(below(p, variant.id).find((o) => o.op === "instance")).toMatchObject({ key: first });
    expect(instance(p, "a")?.properties?.Icon).toBe(first);
    expect(instance(p, "b")?.properties?.Icon).toBe(second);
  });

  test("an icon's key is its markup's, whatever else the page holds", () => {
    const alone = plan([
      button("a", { size: "icon" }, { icon: plus }),
      button("b", { size: "icon" }, { icon: arrow }),
    ]);
    const before = plan([
      button("x", { size: "icon" }, { icon: arrow }),
      button("y", { size: "icon" }, { icon: plus }),
    ]);
    expect(instance(alone, "a")?.properties?.Icon).toBe(
      instance(before, "y")?.properties?.Icon as string
    );
  });

  test("the same svg everywhere is no Icon property", () => {
    const p = plan([
      button("a", { size: "icon" }, { icon: arrow }),
      button("b", { size: "icon" }, { icon: arrow }),
    ]);
    expect(mains(p).some((m) => m.component?.key.startsWith("icon:"))).toBe(false);
    expect(instance(p, "b")?.properties?.Icon).toBeUndefined();
  });

  test("an icon some buttons have and others don't is Show icon, the main holding it", () => {
    const p = plan([
      button("a", { variant: "outline" }, { label: "A" }),
      button("b", { variant: "outline" }, { label: "B", icon: arrow }),
    ]);
    const variant = main(p, "component:Button") as FrameOp;
    expect(variant.component?.properties).toEqual([
      { type: "TEXT", name: "Label", path: [1], default: "Button" },
      { type: "BOOLEAN", name: "Show icon", path: [0], default: true },
    ]);
    expect(below(p, variant.id).filter((o) => o.parent === variant.id)).toHaveLength(2);
    expect(instance(p, "a")?.properties).toEqual({ Label: "A", "Show icon": false });
    expect(instance(p, "b")?.properties).toEqual({ Label: "B", "Show icon": true });
  });
});

describe("an occurrence without the main's icon", () => {
  const pair = () => [
    button("a", { variant: "outline" }, { label: "A" }),
    button("b", { variant: "outline" }, { label: "B", icon: arrow }),
  ];

  test("names its text by the main's path, past the hidden icon", () => {
    const capture = cap(el("root", [0, 0], pair()));
    const language = { code: "en", name: "English", url: "https://example.com", current: true };
    const p = mapCapture({ ...capture, language }, inter, on);
    expect(instance(p, "a")?.overrides).toEqual([
      expect.objectContaining({ path: [1], kind: "text", text: "A", source: "a-t" }),
    ]);
  });

  test("gives its hover to the main at the main's paths", () => {
    const [a, b] = pair() as [ElementNode, ElementNode];
    const hovered = {
      ...a,
      hover: { backgroundColor: red },
    };
    const p = mapCapture(cap(el("root", [0, 0], [hovered, b])), inter, {
      ...on,
      hoverComponents: true,
    });
    const variant = main(p, "component:Button") as FrameOp;
    expect(variant.component?.hover).toEqual([
      { path: [], fills: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 }, opacity: 1 }] },
    ]);
  });
});

describe("a component inside another (Review Focus 5)", () => {
  const card = (id: string, inner: ElementNode) =>
    el(id, [0, 0], [inner], {
      semantic: { tag: "div" },
      component: { source: "react", name: "Card", props: {} },
    });

  test("the Card main holds a Button instance; each Card keeps its own button", () => {
    const p = plan([
      card("c1", button("b1", { variant: "outline" }, { bg: white, label: "One" })),
      card("c2", button("b2", {}, { bg: black, label: "Two" })),
    ]);
    const cardMain = main(p, "component:Card") as FrameOp;
    expect(cardMain).toBeDefined();
    const inside = below(p, cardMain.id).find((o): o is InstanceOp => o.op === "instance");
    expect(inside?.key).toBe("set:Button|Variant=outline");
    expect(inside?.properties?.Label).toBe("One");
    const second = instance(p, "c2");
    expect(second?.key).toBe("component:Card");
    expect(second?.overrides).toContainEqual({
      path: [0],
      kind: "swap",
      key: "set:Button|Variant=default",
    });
    expect(second?.overrides).toContainEqual({
      path: [0],
      kind: "properties",
      properties: { Label: "Two" },
    });
    // Two Cards, and a Button in the Card main and in each of its two copies.
    expect(p.report.instances).toBe(5);
    // The Button mains come before the Card main that uses them.
    const order = mains(p).map((m) => m.component?.key);
    expect(order.indexOf("component:Card")).toBeGreaterThan(
      order.indexOf("set:Button|Variant=default")
    );
  });
});

describe("options", () => {
  test("components off makes no sets", () => {
    const p = plan(mainline(), { ...on, components: false });
    expect(mains(p)).toEqual([]);
  });

  test("with a language every instance text stays an override naming its text", () => {
    const capture = cap(el("root", [0, 0], mainline()));
    const language = { code: "en", name: "English", url: "https://example.com", current: true };
    const p = mapCapture({ ...capture, language }, inter, on);
    expect(instance(p, "d")?.overrides).toEqual([
      expect.objectContaining({ path: [0], kind: "text", text: "D", source: "d-t" }),
    ]);
    expect(instance(p, "d")?.properties?.Label).toBe("D");
  });
});

describe("extractVariantSets", () => {
  const frame = (id: string, parent: string | null, childCount: number): FrameOp => ({
    op: "frame",
    id,
    parent,
    name: id,
    x: 0,
    y: 0,
    w: 300,
    h: 100,
    fills: [],
    strokes: null,
    radius: [0, 0, 0, 0],
    opacity: 1,
    effects: [],
    clips: false,
    layout: {
      mode: "VERTICAL",
      wrap: false,
      itemSpacing: 0,
      counterSpacing: null,
      padding: [0, 0, 0, 0],
      primaryAlign: "MIN",
      counterAlign: "MIN",
      sizingH: "FIXED",
      sizingV: "HUG",
    },
    childCount,
  });
  const quote = (id: string, parent: string, w: number, text: string): PlanOp => ({
    op: "text",
    id,
    parent,
    name: text,
    x: 0,
    y: 0,
    w,
    h: 40,
    text,
    runs: [],
    align: "LEFT",
    wrap: true,
    lineCount: 2,
    childLayout: { positioning: "AUTO", sizingH: "FILL", sizingV: "HUG" },
  });
  const item: FoundComponent = { source: "react", name: "CarouselItem", props: {} };

  test("text that fills its item compares no width: the instance lays it out again", () => {
    const ops = [
      frame("root", null, 2),
      frame("a", "root", 1),
      quote("a-t", "a", 247.36, "We're misusing it as a CRM"),
      frame("b", "root", 1),
      quote("b-t", "b", 232.38, "I replaced my team with bots"),
    ];
    const named = new Map([
      ["a", item],
      ["b", item],
    ]);
    const found = extractVariantSets(ops, named);
    expect(found.sets).toEqual([]);
    expect(found.plain).toEqual(["CarouselItem"]);
    expect(found.notJoined.size).toBe(0);
    expect(found.ops.filter((o) => o.op === "instance").map((o) => o.id)).toEqual(["a", "b"]);
  });

  test("text that hugs its lines compares neither height nor line count", () => {
    const hugging = (id: string, parent: string, lines: number): PlanOp => ({
      ...(quote(id, parent, 300, "Quote") as Extract<PlanOp, { op: "text" }>),
      h: 20 * lines,
      lineCount: lines,
    });
    const ops = [
      frame("root", null, 2),
      frame("a", "root", 1),
      hugging("a-t", "a", 2),
      frame("b", "root", 1),
      hugging("b-t", "b", 3),
    ];
    const named = new Map([
      ["a", item],
      ["b", item],
    ]);
    expect(extractVariantSets(ops, named).notJoined.size).toBe(0);
  });

  test("a card its grid row stretches is its hugging variant, resized by its parent", () => {
    const card: FoundComponent = { source: "react", name: "Card", props: {} };
    const hugging = (id: string): FrameOp => ({
      ...frame(id, "root", 1),
      childLayout: { positioning: "AUTO", sizingH: "FILL", sizingV: "HUG" },
    });
    const stretched = (id: string, h: number): FrameOp => ({
      ...frame(id, "root", 1),
      h,
      layout: { ...(frame(id, "root", 1).layout as object), sizingV: "FIXED" } as FrameOp["layout"],
      childLayout: { positioning: "AUTO", sizingH: "FILL", sizingV: "FILL" },
    });
    const ops = [
      frame("root", null, 3),
      hugging("a"),
      quote("a-t", "a", 300, "One"),
      stretched("b", 180),
      quote("b-t", "b", 300, "Two"),
      stretched("c", 240),
      quote("c-t", "c", 300, "Three"),
    ];
    const named = new Map([
      ["a", card],
      ["b", card],
      ["c", card],
    ]);
    const found = extractVariantSets(ops, named);
    expect(found.notJoined.size).toBe(0);
    const instances = found.ops.filter((o): o is InstanceOp => o.op === "instance");
    expect(instances.map((o) => o.id)).toEqual(["a", "b", "c"]);
    // The parent's FILL sizes it; the main hugs, so no resize is needed.
    expect(instances.map((o) => o.childLayout?.sizingV)).toEqual(["HUG", "FILL", "FILL"]);
  });

  test("a root fixed at its own size is still another look from a hugging one", () => {
    const card: FoundComponent = { source: "react", name: "Card", props: {} };
    const fixed = (id: string): FrameOp => ({
      ...frame(id, "root", 1),
      layout: { ...(frame(id, "root", 1).layout as object), sizingV: "FIXED" } as FrameOp["layout"],
    });
    const ops = [
      frame("root", null, 3),
      frame("a", "root", 1),
      quote("a-t", "a", 300, "One"),
      frame("b", "root", 1),
      quote("b-t", "b", 300, "Two"),
      fixed("c"),
      quote("c-t", "c", 300, "Three"),
    ];
    const named = new Map([
      ["a", card],
      ["b", card],
      ["c", card],
    ]);
    expect(extractVariantSets(ops, named).notJoined.get("Card")).toBe(1);
  });

  test("markup with only a data-slot joins only at its variant's own size", () => {
    const fixed = (id: string, w: number): FrameOp => ({
      ...frame(id, "root", 0),
      w,
      layout: { ...(frame(id, "root", 0).layout as object), sizingV: "FIXED" } as FrameOp["layout"],
    });
    const ops = [frame("root", null, 3), fixed("a", 300), fixed("b", 300), fixed("s", 200)];
    const coded: FoundComponent = { source: "react", name: "Item", props: { variant: "x" } };
    const named = new Map([
      ["a", coded],
      ["b", coded],
      ["s", { source: "marker", name: "Item", props: {} } as FoundComponent],
    ]);
    expect(extractVariantSets(ops, named).notJoined.get("Item")).toBe(1);
  });

  test("nothing named leaves the ops as they are", () => {
    const ops = [frame("root", null, 1), frame("a", "root", 0)];
    expect(extractVariantSets(ops, new Map()).ops).toBe(ops);
  });
});

describe("fix round 1", () => {
  test("props that change the look together are both properties", () => {
    const p = plan([
      button("a", { variant: "destructive", size: "sm" }, { bg: red, label: "A" }),
      button("b", {}, { bg: white, label: "B" }),
    ]);
    expect(variantNames(p, "Button")).toEqual([
      "Variant=destructive, Size=sm",
      "Variant=default, Size=default",
    ]);
    expect(p.report.warnings).toContain("Button: 2 variants from the page's code (Variant, Size).");
  });

  test("a custom element holding differently labelled buttons is a structural component again", () => {
    const xcard = (id: string, inner: ElementNode) =>
      el(id, [0, 0], [inner], { semantic: { tag: "x-card" } });
    const p = plan([
      xcard("c1", button("b1", { variant: "outline" }, { label: "One" })),
      xcard("c2", button("b2", { variant: "outline" }, { label: "Two" })),
    ]);
    expect(instance(p, "c1")?.key).toBe("x-card#1");
    expect(instance(p, "c2")?.key).toBe("x-card#1");
    const held = below(p, "x-card#1/c1").find((o): o is InstanceOp => o.op === "instance");
    expect(held?.properties?.Label).toBe("One");
    expect(instance(p, "c2")?.overrides).toContainEqual({
      path: [0],
      kind: "properties",
      properties: { Label: "Two" },
    });
  });

  test("a component that looks different is named in words", () => {
    const item = (id: string, bg: typeof white) => {
      const base = el(id, [0, 0]);
      return el(id, [0, 0], [], {
        style: { ...base.style, backgroundColor: bg },
        component: { source: "react", name: "CarouselItem", props: {} },
      });
    };
    const p = plan([item("a", white), item("b", red)]);
    expect(p.report.warnings).toContain(
      "1 carousel item looks different from its CarouselItem component and stays as it is."
    );
  });

  test("two props that read as one property name keep the first seen", () => {
    const p = plan([
      button("a", { size: "sm", Size: "x" }, { bg: white }),
      button("b", { size: "lg", Size: "y" }, { bg: red }),
    ]);
    expect(variantNames(p, "Button")).toEqual(["Size=sm", "Size=lg"]);
    expect(p.report.warnings).toContain("Button: 2 variants from the page's code (Size).");
  });

  test("a set only markers name says so", () => {
    const marked = (id: string, variant: string, bg: typeof white) =>
      button(id, { variant }, { bg, found: { source: "marker" } });
    const p = plan([marked("a", "outline", white), marked("b", "default", red)]);
    expect(p.report.warnings).toContain("Button: 2 variants from the page's markers (Variant).");
  });
});

describe("fix round 2", () => {
  test("a prop the others already decide the look by is no property", () => {
    const p = plan([
      button("a", { variant: "outline", index: 0 }, { bg: white }),
      button("b", { variant: "default", index: 1 }, { bg: red }),
      button("c", { variant: "outline", index: 2 }, { bg: white }),
    ]);
    expect(p.report.warnings).toContain("Button: 2 variants from the page's code (Variant).");
  });

  test("text that wraps in auto layout compares no width", () => {
    const wrapping = (id: string, parent: string, w: number): PlanOp => ({
      op: "text",
      id,
      parent,
      name: "Question",
      x: 0,
      y: 0,
      w,
      h: 40,
      text: "Question",
      runs: [],
      align: "LEFT",
      wrap: true,
      lineCount: 2,
      childLayout: { positioning: "AUTO", sizingH: "FIXED", sizingV: "FIXED" },
    });
    const frame = (id: string, parent: string | null, childCount: number): PlanOp => ({
      op: "frame",
      id,
      parent,
      name: id,
      x: 0,
      y: 0,
      w: 300,
      h: 40,
      fills: [],
      strokes: null,
      radius: [0, 0, 0, 0],
      opacity: 1,
      effects: [],
      clips: false,
      layout: {
        mode: "HORIZONTAL",
        wrap: false,
        itemSpacing: 0,
        counterSpacing: null,
        padding: [0, 0, 0, 0],
        primaryAlign: "MIN",
        counterAlign: "MIN",
        sizingH: "FIXED",
        sizingV: "HUG",
      },
      childCount,
    });
    const ops = [
      frame("root", null, 2),
      frame("a", "root", 1),
      wrapping("a-t", "a", 253.58),
      frame("b", "root", 1),
      wrapping("b-t", "b", 244.53),
    ];
    const trigger: FoundComponent = { source: "react", name: "CollapsibleTrigger", props: {} };
    const named = new Map([
      ["a", trigger],
      ["b", trigger],
    ]);
    expect(extractVariantSets(ops, named).notJoined.size).toBe(0);
  });
});

describe("states as variants", () => {
  const states = { ...on, hoverComponents: true };
  const ring = { r: 0.6, g: 0.6, b: 0.6, a: 0.5 };
  /** A button with the Mainline rules: hover, a focus ring and a disabled opacity. */
  const stated = (
    id: string,
    props: CaptureComponent["props"],
    { disabled = false, bg = white }: { disabled?: boolean; bg?: typeof white } = {}
  ): ElementNode => {
    const b = button(id, props, { bg, label: id.toUpperCase() });
    return {
      ...b,
      opacity: disabled ? 0.5 : 1,
      semantic: { ...b.semantic, ...(disabled ? { a11y: { states: { disabled: true } } } : {}) },
      states: {
        hover: { backgroundColor: red },
        focus: {
          boxShadows: [{ inset: false, x: 0, y: 0, blur: 0, spread: 3, color: ring }],
          outline: { color: ring, width: 2, style: "solid", offset: 2 },
        },
        disabled: { opacity: 0.5 },
      },
    };
  };

  test("each definition carries hover, focus and disabled patches, outline included", () => {
    const p = plan(
      [stated("a", { variant: "outline" }), stated("b", { variant: "outline" })],
      states
    );
    const component = mains(p)[0]?.component;
    expect(component?.hover).toEqual([
      { path: [], fills: [{ type: "SOLID", color: { r: 1, g: 0, b: 0 }, opacity: 1 }] },
    ]);
    expect(component?.focus?.[0]).toMatchObject({
      path: [],
      effects: [expect.objectContaining({ type: "DROP_SHADOW", spread: 3 })],
      outline: { color: ring, width: 2, offset: 2 },
    });
    expect(component?.disabled).toEqual([{ path: [], opacity: 0.5 }]);
  });

  test("a disabled occurrence joins its combination; its instance is set Disabled", () => {
    const p = plan(
      [
        stated("a", { variant: "outline" }),
        stated("b", { variant: "outline", disabled: true }, { disabled: true }),
        stated("c", {}, { bg: black }),
      ],
      states
    );
    // No Disabled property: Variant alone.
    expect(variantNames(p, "Button").sort()).toEqual(["Variant=default", "Variant=outline"]);
    expect(instance(p, "b")?.state).toBe("Disabled");
    expect(instance(p, "a")?.state).toBeUndefined();
    expect(p.ops.some((o) => "disabledState" in o)).toBe(false);
  });

  test("a combination seen only disabled still gets an enabled Default and a Disabled patch", () => {
    const p = plan(
      [
        stated("a", { variant: "outline" }),
        stated("c", { disabled: true }, { disabled: true, bg: black }),
        stated("d", { disabled: true }, { disabled: true, bg: black }),
      ],
      states
    );
    const dark = mains(p).find((m) => m.component?.name === "Variant=default");
    expect(dark?.opacity).toBe(1);
    expect(dark?.component?.disabled).toEqual([{ path: [], opacity: 0.5 }]);
    expect(instance(p, "c")?.state).toBe("Disabled");
  });

  test("a disabled look beyond opacity keeps the occurrence apart", () => {
    const off = stated("b", { variant: "outline" }, { disabled: true, bg: black });
    const p = plan(
      [stated("a", { variant: "outline" }), stated("x", { variant: "outline" }), off],
      states
    );
    expect(instance(p, "b")).toBeUndefined();
  });

  test("without disabled rules, Disabled stays a variant property", () => {
    const plain = (id: string, props: CaptureComponent["props"], bg = white) =>
      button(id, props, { bg, label: id });
    const p = plan(
      [plain("a", { disabled: false }), plain("b", { disabled: true }, black)],
      states
    );
    expect(variantNames(p, "Button").sort()).toEqual(["Disabled=false", "Disabled=true"]);
  });

  test("with the option off nothing of the states is planned", () => {
    const p = plan(
      [
        stated("a", { variant: "outline" }),
        stated("b", { variant: "outline", disabled: true }, { disabled: true }),
      ],
      { ...states, hoverComponents: false }
    );
    expect(
      mains(p).some((m) => m.component?.hover || m.component?.focus || m.component?.disabled)
    ).toBe(false);
    expect(p.ops.some((o) => o.op === "instance" && o.state)).toBe(false);
  });

  test("the report counts components per state, and names interactive ones without rules", () => {
    const p = plan(
      [
        stated("a", { variant: "outline" }),
        stated("b", { variant: "outline" }),
        {
          ...button("t1", {}, { found: { name: "Tab" } }),
          semantic: { tag: "button", role: "tab" },
        },
        {
          ...button("t2", {}, { found: { name: "Tab" } }),
          semantic: { tag: "button", role: "tab" },
        },
      ],
      states
    );
    expect(p.report.warnings).toContain(
      "States: 1 component with Hover, 1 with Focus, 1 with Disabled."
    );
    expect(p.report.warnings).toContain(
      "No state rules were found for Tab; their states may be drawn by script."
    );
  });

  test("a component holding a stated one doesn't take its Focus or Disabled", () => {
    const card = (id: string, inner: ElementNode): ElementNode =>
      el(
        id,
        [0, 0],
        [inner],
        {
          semantic: { tag: "div" },
          component: { source: "react", name: "Card", props: {} },
        },
        [200, 100]
      );
    const p = plan(
      [
        card("k1", stated("a", { variant: "outline" })),
        card("k2", stated("b", { variant: "outline" })),
      ],
      states
    );
    const cardMain = mains(p).find((m) => m.component?.name === "Card");
    expect(cardMain?.component?.focus).toBeUndefined();
    expect(cardMain?.component?.disabled).toBeUndefined();
    expect(mains(p).find((m) => m.component?.name === "Button")?.component?.focus).toBeDefined();
    // Hovering reaches in, as it does on the page.
    expect(cardMain?.component?.hover).toBeDefined();
  });

  test("a disabled button that stays a plain layer keeps its dimming", () => {
    const lone = plan([stated("a", { variant: "outline" }, { disabled: true })], states);
    expect(lone.ops.find((o) => o.id === "a")).toMatchObject({ op: "frame", opacity: 0.5 });
    const apart = plan(
      [
        stated("a", { variant: "outline" }),
        stated("x", { variant: "outline" }),
        stated("b", { variant: "outline" }, { disabled: true, bg: black }),
      ],
      states
    );
    expect(apart.ops.find((o) => o.id === "b")).toMatchObject({ opacity: 0.5 });
    expect(apart.ops.some((o) => "disabledFrom" in o || "disabledState" in o)).toBe(false);
  });

  test("a disabled button inside a repeated card is neither lost nor spread to every card", () => {
    const card = (id: string, inner: ElementNode): ElementNode =>
      el(
        id,
        [0, 0],
        [inner],
        { semantic: { tag: "div" }, component: { source: "react", name: "Card", props: {} } },
        [200, 100]
      );
    const p = plan(
      [
        card("k1", stated("a", { variant: "outline" })),
        card("k2", stated("b", { variant: "outline" }, { disabled: true })),
      ],
      states
    );
    const dimmed = p.ops.find((o) => o.id === "b");
    expect(dimmed).toMatchObject({ opacity: 0.5 });
    expect(p.ops.some((o) => o.op === "instance" && o.state)).toBe(false);
  });

  test("an element disabled beside the one the rules sit on doesn't disable the component", () => {
    const field = (id: string, submitDisabled: boolean): ElementNode => {
      const base = stated(id, { variant: "outline" });
      const submit = el(`${id}-s`, [0, 0], [], {
        semantic: {
          tag: "button",
          ...(submitDisabled ? { a11y: { states: { disabled: true } } } : {}),
        },
      });
      return { ...base, children: [...base.children, submit] };
    };
    const p = plan([field("a", false), field("b", true)], states);
    expect(p.ops.some((o) => o.op === "instance" && o.state)).toBe(false);
  });

  test("the device merge's input keeps which occurrences were disabled", () => {
    const capture = cap(
      el(
        "root",
        [0, 0],
        [
          stated("a", { variant: "outline" }),
          stated("b", { variant: "outline" }, { disabled: true }),
        ]
      )
    );
    const parts = mapCaptureParts(capture, inter, states);
    expect(parts.components?.ops.find((o) => o.id === "b")?.disabledState).toBe(true);
  });
});
