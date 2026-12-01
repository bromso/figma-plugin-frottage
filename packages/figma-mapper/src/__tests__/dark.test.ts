import { describe, expect, test } from "bun:test";
import type { Capture, CaptureNode, ElementNode } from "@repo/capture-schema";
import { mapCapture, mapCaptureParts } from "../map";
import { DEFAULT_IMPORT_OPTIONS } from "../options";
import type { LayerPlan, PlanOp } from "../plan";
import { cap, el, imageStyle, inter, run, textNode } from "./fixtures";

const white = { r: 1, g: 1, b: 1, a: 1 };
const black = { r: 0, g: 0, b: 0, a: 1 };
const grey = { r: 0x37 / 255, g: 0x41 / 255, b: 0x51 / 255, a: 1 };
const light = { r: 0xd1 / 255, g: 0xd5 / 255, b: 0xdb / 255, a: 1 };

type Look = { bg?: typeof white; ink?: typeof white; opacity?: number };

/** A page of keyed cards, each a box with a paragraph, in Light or Dark. */
function page(
  cards: { key: string; text: string; look: Look }[],
  extra: CaptureNode[] = []
): Capture {
  const children = cards.map(({ key, text, look }): CaptureNode => {
    const base = el(key, [0, 0], [], {}, [200, 40]);
    const para = textNode(`${key}-t`, {
      key: `${key}-t`,
      text,
      runs: [run({ end: text.length, color: look.ink ?? black })],
    });
    return {
      ...base,
      key,
      opacity: look.opacity ?? 1,
      style: { ...base.style, backgroundColor: look.bg ?? white },
      children: [para],
    } as ElementNode;
  });
  const root = el("root", [0, 0], [...children, ...extra], {}, [800, 600]);
  return cap({ ...root, key: "root" } as ElementNode);
}

const options = (dark?: Capture) => ({
  ...DEFAULT_IMPORT_OPTIONS,
  layers: true,
  ...(dark ? { darkPair: dark } : {}),
});
const plan = (lightPage: Capture, darkPage?: Capture): LayerPlan =>
  mapCapture(lightPage, inter, options(darkPage));
const textOf = (p: LayerPlan, start: string) =>
  p.ops.find(
    (o): o is Extract<PlanOp, { op: "text" }> => o.op === "text" && o.text.startsWith(start)
  );
const frameOf = (p: LayerPlan, id: string) =>
  p.ops.find((o): o is Extract<PlanOp, { op: "frame" }> => o.op === "frame" && o.id === id);
const variable = (p: LayerPlan, key: string | undefined) =>
  p.tokens.layers?.variables.find((v) => v.key === key);
/** The Color Mode variable a Theme token aliases. */
const aliased = (p: LayerPlan, key: string | undefined) => {
  const first = variable(p, key)?.values[0];
  return variable(
    p,
    first && typeof first === "object" && "alias" in first ? first.alias : undefined
  );
};

describe("pairing a capture with its dark twin", () => {
  test("texts that turn the same light grey in Dark share one new token, Light kept", () => {
    const cards = (ink: typeof white) => [
      { key: "a", text: "First paragraph", look: { ink } },
      { key: "b", text: "Second paragraph", look: { ink } },
    ];
    const p = plan(page(cards(grey)), page(cards(light)));
    const [a, b] = [textOf(p, "First"), textOf(p, "Second")];
    const key = a?.runs[0]?.colorKey;
    expect(key).toMatch(/^theme:color\//);
    expect(b?.runs[0]?.colorKey).toBe(key);
    const pair = aliased(p, key);
    const modes = p.tokens.layers?.collections.find((c) => c.kind === "colorMode")?.modes ?? [];
    const at = (mode: string): { r: number } => {
      let value = pair?.values[modes.indexOf(mode)] as { r: number } | { alias: string };
      // A Palette colour of that exact value is aliased, not repeated.
      while (value && "alias" in value) value = variable(p, value.alias)?.values[0] as typeof value;
      return value as { r: number };
    };
    expect(at("Light").r).toBeCloseTo(grey.r, 3);
    expect(at("Dark").r).toBeCloseTo(light.r, 3);
    expect(p.report.warnings).toContain("Dark mode: 2 layers follow it, 1 on new variables.");
  });

  test("a site without a Color Mode gets one, with Light and Dark", () => {
    const p = plan(
      page([{ key: "a", text: "Hi", look: {} }]),
      page([{ key: "a", text: "Hi", look: { bg: black } }])
    );
    const colorMode = p.tokens.layers?.collections.find((c) => c.kind === "colorMode");
    expect(colorMode?.modes).toEqual(["Light", "Dark"]);
    expect(p.tokens.layers?.modes).toEqual(["Light", "Dark"]);
    expect(frameOf(p, "a")?.fills[0]?.type === "SOLID" && frameOf(p, "a")?.fills[0]).toMatchObject({
      // Named by its values, so another device's same pair is the same token when merged.
      colorKey: "theme:color/dark/fill-ffffff-000000",
    });
  });

  test("what doesn't differ in Dark keeps its own value, and without a twin nothing changes", () => {
    const same = page([{ key: "a", text: "Hi", look: {} }]);
    const paired = plan(same, page([{ key: "a", text: "Hi", look: {} }]));
    const alone = plan(page([{ key: "a", text: "Hi", look: {} }]));
    expect(paired.ops.map((o) => ("fills" in o ? o.fills : o.op))).toEqual(
      alone.ops.map((o) => ("fills" in o ? o.fills : o.op))
    );
    expect(paired.report.warnings.some((w) => w.startsWith("Dark mode"))).toBe(false);
  });

  test("opacity and visibility follow the mode; a layer only in Dark is added, hidden in Light", () => {
    const moon = { ...el("moon", [0, 0], [], {}, [16, 16]), key: "moon" } as ElementNode;
    const lightPage = page([
      { key: "a", text: "Faded", look: { opacity: 1 } },
      { key: "sun", text: "Sun", look: {} },
    ]);
    const darkPage = page(
      [{ key: "a", text: "Faded", look: { opacity: 0.5 } }],
      [{ ...moon, style: { ...moon.style, backgroundColor: light } } as ElementNode]
    );
    const p = plan(lightPage, darkPage);
    const faded = frameOf(p, "a");
    // Measured in Figma: a number bound to a layer's opacity is read as a percentage.
    expect(aliased(p, faded?.opacityKey)?.values).toEqual([100, 50]);
    const sun = frameOf(p, "sun");
    const show = aliased(p, sun?.visibleKey);
    expect(show?.values).toEqual([true, false]);
    const added = p.ops.find((o) => o.id === "moon~dark");
    expect(added?.parent).toBe("root");
    const hidden = aliased(p, added?.visibleKey);
    expect(hidden?.values).toEqual([false, true]);
    expect(frameOf(p, "root")?.childCount).toBe(3);
    expect(p.report.warnings).toContain("1 layer only in Dark was added, hidden in Light.");
  });

  test("two cards that turn the same dark colour still join as one component", () => {
    const tagged = (c: Capture) => {
      for (const child of (c.root as ElementNode).children) {
        (child as ElementNode).semantic = { tag: "x-card" };
      }
      return c;
    };
    const cards = (bg: typeof white) => [
      { key: "a", text: "Same", look: { bg } },
      { key: "b", text: "Same", look: { bg } },
    ];
    const p = mapCapture(tagged(page(cards(white))), inter, {
      ...options(tagged(page(cards(black)))),
      components: true,
    });
    expect(p.ops.filter((o) => o.op === "instance")).toHaveLength(2);
  });

  test("inverted images in Dark are named", () => {
    const darkPage = page([{ key: "a", text: "Hi", look: {} }]);
    darkPage.warnings = [
      {
        code: "filter-on-leaf",
        detail: "A filter (invert) on an image, SVG or video was not imported (3 times)",
      },
    ];
    const p = plan(page([{ key: "a", text: "Hi", look: {} }]), darkPage);
    expect(p.report.warnings).toContain(
      "3 images are inverted in dark mode, which Figma can't switch by mode; they keep their Light look."
    );
  });

  test("a layer painted in one theme only gets one fill, transparent in the other", () => {
    const clear = { r: 0, g: 0, b: 0, a: 0 };
    const p = plan(
      page([{ key: "a", text: "Hi", look: { bg: clear } }]),
      page([{ key: "a", text: "Hi", look: { bg: black } }])
    );
    const fill = frameOf(p, "a")?.fills[0];
    expect(fill?.type === "SOLID" && fill.colorKey).toMatch(/^theme:color\//);
    const pair = aliased(p, fill?.type === "SOLID" ? fill.colorKey : undefined);
    const light = pair?.values[0];
    expect(light && typeof light === "object" && "a" in light ? light.a : -1).toBe(0);
  });

  test("two cards alike in Light but not in Dark stay apart", () => {
    const tagged = (c: Capture) => {
      for (const child of (c.root as ElementNode).children) {
        (child as ElementNode).semantic = { tag: "x-card" };
      }
      return c;
    };
    const lightPage = page([
      { key: "a", text: "Same", look: { bg: white } },
      { key: "b", text: "Same", look: { bg: white } },
      { key: "c", text: "Same", look: { bg: white } },
    ]);
    // a and b turn black; c stays white, as a card forced light would.
    const darkPage = page([
      { key: "a", text: "Same", look: { bg: black } },
      { key: "b", text: "Same", look: { bg: black } },
      { key: "c", text: "Same", look: { bg: white } },
    ]);
    const p = mapCapture(tagged(lightPage), inter, {
      ...options(tagged(darkPage)),
      components: true,
    });
    expect(p.ops.filter((o) => o.op === "instance")).toHaveLength(2);
    expect(frameOf(p, "c")?.fills[0]).toMatchObject({ type: "SOLID" });
    expect(p.ops.some((o) => "darkLook" in o)).toBe(false);
  });

  test("the same pair on two captures is the same Color Mode variable", () => {
    const cards = (bg: typeof white) => [{ key: "a", text: "Hi", look: { bg } }];
    const one = plan(page(cards(white)), page(cards(black)));
    const two = plan(
      page([{ key: "z", text: "Other", look: { bg: white } }]),
      page([{ key: "z", text: "Other", look: { bg: black } }])
    );
    const key = (p: LayerPlan) =>
      p.tokens.layers?.variables.find(
        (v) => v.collection === "colorMode" && v.key.startsWith("colorMode:pair/")
      )?.key;
    expect(key(one)).toBe("colorMode:pair/color/dark/fill-ffffff-000000");
    expect(key(two)).toBe(key(one));
  });

  test("a gradient's stops take their Dark pairs, and it leaves its paint style", () => {
    const gradient = (from: typeof white, to: typeof white) => ({
      type: "linear-gradient" as const,
      css: "linear-gradient(180deg, a, b)",
      angle: 180,
      stops: [
        { position: 0, color: from },
        { position: 1, color: to },
      ],
    });
    const withGradient = (from: typeof white, to: typeof white) => {
      const c = page([{ key: "a", text: "Hero", look: {} }]);
      const card = (c.root as ElementNode).children[0] as ElementNode;
      card.style = {
        ...card.style,
        backgroundImages: [gradient(from, to)],
      } as ElementNode["style"];
      return c;
    };
    const p = plan(withGradient(white, grey), withGradient(black, grey));
    const fill = frameOf(p, "a")?.fills.find((f) => f.type.startsWith("GRADIENT"));
    expect(fill && "stops" in fill ? fill.stops[0]?.colorKey : undefined).toMatch(
      /^theme:color\/dark\//
    );
    expect(fill && "gradientStyleKey" in fill ? fill.gradientStyleKey : undefined).toBeUndefined();
  });

  test("a hover colour that differs in Dark follows the mode, as the layer's own does", () => {
    const blue = { r: 0, g: 0, b: 1, a: 1 };
    const navy = { r: 0, g: 0, b: 0.25, a: 1 };
    // Each card hovers to a colour of its theme; in Dark, `dark:hover:` gives another.
    const hovered = (c: Capture, bg: typeof white, ink: typeof white) => {
      for (const child of (c.root as ElementNode).children) {
        const card = child as ElementNode;
        card.semantic = { tag: "x-card" };
        card.states = { hover: { backgroundColor: bg, color: ink, restingColor: black } };
      }
      return c;
    };
    const cards = (bg: typeof white) => [
      { key: "a", text: "Same", look: { bg } },
      { key: "b", text: "Same", look: { bg } },
    ];
    const p = mapCapture(hovered(page(cards(white)), blue, white), inter, {
      ...options(hovered(page(cards(black)), navy, light)),
      components: true,
      hoverComponents: true,
    });
    const main = p.ops.find(
      (o): o is Extract<PlanOp, { op: "frame" }> => o.op === "frame" && !!o.component?.hover
    );
    const patches = main?.component?.hover ?? [];
    const fill = patches.find((h) => h.fills)?.fills?.[0];
    const key = fill?.type === "SOLID" ? fill.colorKey : undefined;
    expect(key).toBe("theme:color/dark/fill-0000ff-000040");
    const text = patches.find((h) => h.textColor);
    expect(text?.textColorKey).toBe("theme:color/dark/text-ffffff-d1d5db");
    expect(p.report.warnings).toContain(
      "Dark mode: 4 state colours follow it (hover, focus or disabled)."
    );
  });

  test("a hover that clears the background in Dark binds to a pair clear in Dark; without a Dark look, Light stays", () => {
    const blue = { r: 0, g: 0, b: 1, a: 1 };
    const clear = { r: 0, g: 0, b: 0, a: 0 };
    const tag = (c: Capture, hover?: typeof white) => {
      for (const child of (c.root as ElementNode).children) {
        const card = child as ElementNode;
        card.semantic = { tag: "x-card" };
        if (hover) card.states = { hover: { backgroundColor: hover } };
      }
      return c;
    };
    const cards = (bg: typeof white) => [
      { key: "a", text: "Same", look: { bg } },
      { key: "b", text: "Same", look: { bg } },
    ];
    const hoverFill = (darkHover?: typeof white) => {
      const p = mapCapture(tag(page(cards(white)), blue), inter, {
        ...options(tag(page(cards(black)), darkHover)),
        components: true,
        hoverComponents: true,
      });
      const main = p.ops.find(
        (o): o is Extract<PlanOp, { op: "frame" }> => o.op === "frame" && !!o.component?.hover
      );
      const fill = main?.component?.hover?.find((h) => h.fills)?.fills?.[0];
      return fill?.type === "SOLID" ? fill.colorKey : "none";
    };
    expect(hoverFill(clear)).toBe("theme:color/dark/fill-0000ff-00000000");
    // The dark walk read no hover there: the Light look is kept, not Dark's resting one.
    expect(hoverFill()).toBeUndefined();
  });

  const tagged = (c: Capture, states?: ElementNode["states"]) => {
    for (const child of (c.root as ElementNode).children) {
      const card = child as ElementNode;
      card.semantic = { tag: "x-card" };
      if (states) card.states = states;
    }
    return c;
  };
  const twoCards = (bg: typeof white) => [
    { key: "a", text: "Same", look: { bg } },
    { key: "b", text: "Same", look: { bg } },
  ];
  const mainOf = (p: LayerPlan) =>
    p.ops.find(
      (o): o is Extract<PlanOp, { op: "frame" }> =>
        o.op === "frame" && !!(o.component?.hover || o.component?.focus)
    );

  test("a focus ring's colour follows Dark", () => {
    const ring = (color: typeof white) => ({
      focus: { outline: { color, width: 2, style: "solid", offset: 0 } },
    });
    const blue = { r: 0, g: 0, b: 1, a: 1 };
    const p = mapCapture(tagged(page(twoCards(white)), ring(blue)), inter, {
      ...options(tagged(page(twoCards(black)), ring(light))),
      components: true,
      hoverComponents: true,
    });
    const focus = mainOf(p)?.component?.focus?.find((h) => h.outline);
    expect(focus?.outlineColorKey).toBe("theme:color/dark/stroke-0000ff-d1d5db");
  });

  test("a hover only the dark page has rules for becomes a state, alike in Light", () => {
    const navy = { r: 0, g: 0, b: 0.25, a: 1 };
    const p = mapCapture(tagged(page(twoCards(white))), inter, {
      ...options(tagged(page(twoCards(black)), { hover: { backgroundColor: navy } })),
      components: true,
      hoverComponents: true,
    });
    const fill = mainOf(p)?.component?.hover?.find((h) => h.fills)?.fills?.[0];
    expect(fill?.type === "SOLID" && fill.colorKey).toBe("theme:color/dark/fill-ffffff-000040");
    // In Light it is the resting colour.
    expect(fill?.type === "SOLID" && fill.color).toEqual({ r: 1, g: 1, b: 1 });
  });

  const withImage = (hash: string, key = "pic") => {
    const c = page([{ key: "a", text: "Hi", look: {} }]);
    const card = (c.root as ElementNode).children[0] as ElementNode;
    const base = el(key, [0, 0], [], {}, [40, 40]);
    card.children = [
      ...card.children,
      {
        ...base,
        key,
        kind: "image",
        assetHash: hash,
        fit: "cover",
        objectPosition: "50% 50%",
        borders: imageStyle.borders,
        borderRadius: imageStyle.borderRadius,
      } as unknown as CaptureNode,
    ];
    return c;
  };

  test("an image the dark page swaps shows its dark version in Dark only", () => {
    const p = plan(withImage("aaa"), withImage("bbb"));
    const lightImage = p.ops.find((o) => o.id === "pic");
    const darkImage = p.ops.find((o) => o.id === "pic~dark");
    expect(darkImage?.op === "image" && darkImage.hash).toBe("bbb");
    expect(darkImage?.parent).toBe(lightImage?.parent);
    expect(aliased(p, lightImage?.visibleKey)?.values).toEqual([true, false]);
    expect(aliased(p, darkImage?.visibleKey)?.values).toEqual([false, true]);
    expect(p.assetHashes).toContain("bbb");
  });

  test("an image only the dark page shows is added, its bytes asked for", () => {
    const p = plan(page([{ key: "a", text: "Hi", look: {} }]), withImage("ccc", "only"));
    const added = p.ops.find((o) => o.id === "only~dark");
    expect(added?.op).toBe("image");
    expect(p.assetHashes).toContain("ccc");
    expect(p.report.warnings.some((w) => w.includes("weren't added"))).toBe(false);
  });

  test("a text hover only the dark page has reaches the main, coloured as it rests in Light", () => {
    const p = mapCapture(tagged(page(twoCards(white))), inter, {
      ...options(tagged(page(twoCards(white)), { hover: { color: light, restingColor: black } })),
      components: true,
      hoverComponents: true,
    });
    const text = mainOf(p)?.component?.hover?.find((h) => h.textColorKey);
    expect(text?.textColor).toEqual({ ...black });
    expect(text?.ranges).toEqual([[0, 4]]);
    expect(text?.textColorKey).toMatch(/^theme:color\/dark\/text-/);
  });

  test("a swapped image's dark copy carries its own key, so every width's copy is one layer", () => {
    const p = mapCaptureParts(withImage("aaa"), inter, options(withImage("bbb"))).plan;
    expect(p.ops.find((o) => o.id === "pic~dark")?.nodeKey).toBe("pic~dark");
  });
});
