import type { A11yNote, PlanLayers, PlanOp, PlanPaint, PlanRgb, PlanRun } from "./plan";

type Rgba = PlanRgb & { a: number };
type InstanceOp = Extract<PlanOp, { op: "instance" }>;
type TextOp = Extract<PlanOp, { op: "text" }>;

const WHITE: PlanRgb = { r: 1, g: 1, b: 1 };
/** WCAG AA for normal text, and for large text: 24 px, or 18.66 px at weight 700. */
const AA = 4.5;
const AA_LARGE = 3;

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ({ r, g, b }: PlanRgb) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** WCAG's contrast ratio of two opaque colours, 1 to 21. */
export function contrastRatio(a: PlanRgb, b: PlanRgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const over = (top: Rgba, under: PlanRgb): PlanRgb => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
});

/** A ratio as shown, never rounded up past what it is: 4.48 reads 4.4. */
const shown = (ratio: number) => {
  const down = Math.floor(ratio * 10) / 10;
  return Number.isInteger(down) ? String(down) : down.toFixed(1);
};

/**
 * Rates each text of a device frame against what is below it, in every Color Mode of its layers:
 * a colour bound to a variable takes each mode's value through its aliases; a colour set directly
 * is the same in every mode. A text that fails in some mode gets a Contrast note and an issue; one
 * over an image or a gradient is left to a person. A text inside an instance is rated through its
 * main and noted on the instance by path. Gives how many texts pass in every mode.
 */
export function rateContrast(
  ops: PlanOp[],
  mains: PlanOp[],
  layers: PlanLayers | undefined
): { passes: number } {
  const modes = layers && layers.modes.length > 0 ? layers.modes : ["Light"];
  const variables = new Map((layers?.variables ?? []).map((v) => [v.key, v]));
  const modesOf = new Map((layers?.collections ?? []).map((c) => [c.kind as string, c.modes]));

  /** A colour in a mode: its variable's value there, through aliases, else its own. */
  const colorIn = (raw: PlanRgb, opacity: number, key: string | undefined, mode: string): Rgba => {
    let value: unknown = key ? variables.get(key) : undefined;
    for (let depth = 0; value && depth < 32; depth++) {
      const v = value as { collection: string; values: unknown[] };
      const list = modesOf.get(v.collection) ?? [];
      const at = list.indexOf(mode);
      const own = v.values[at >= 0 ? at : 0];
      if (own && typeof own === "object" && "alias" in own) {
        value = variables.get((own as { alias: string }).alias);
        continue;
      }
      if (own && typeof own === "object" && "r" in own) {
        const c = own as Rgba;
        return { r: c.r, g: c.g, b: c.b, a: (c.a ?? 1) * opacity };
      }
      break;
    }
    return { ...raw, a: opacity };
  };

  const byId = new Map([...ops, ...mains].map((op) => [op.id, op]));
  const kids = new Map<string, PlanOp[]>();
  for (const op of [...ops, ...mains]) {
    if (op.parent === null) continue;
    const list = kids.get(op.parent) ?? [];
    list.push(op);
    kids.set(op.parent, list);
  }
  const mainOf = new Map(
    mains
      .concat(ops)
      .flatMap((op): [string, PlanOp][] =>
        op.op === "frame" && op.component && op.parent === null ? [[op.component.key, op]] : []
      )
  );

  /** The fills a layer paints, bottom first; null when one is an image or a gradient. */
  const fillsOf = (op: PlanOp): PlanPaint[] | null => {
    const fills = "fills" in op ? ((op.fills as PlanPaint[] | undefined) ?? []) : [];
    if (op.op === "image") return null;
    return fills.some((f) => f.type !== "SOLID") ? null : fills;
  };

  /** What is behind a text in a mode, from the outermost layer in; null over an image. */
  const background = (chain: PlanOp[], mode: string): PlanRgb | null => {
    let bg = WHITE;
    for (const layer of chain) {
      const fills = fillsOf(layer);
      if (fills === null) return null;
      for (const fill of fills) {
        if (fill.type !== "SOLID") continue;
        bg = over(colorIn(fill.color, fill.opacity, fill.colorKey, mode), bg);
      }
    }
    return bg;
  };

  /** Bold is weight 700 or more: Bold, Extra Bold, Black; Semi Bold is 600. */
  const bold = (run: PlanRun) =>
    /bold|black|heavy/i.test(run.fontName.style) && !/semi|demi/i.test(run.fontName.style);
  const large = (run: PlanRun) => run.fontSize >= 24 || (run.fontSize >= 18.66 && bold(run));

  let passes = 0;
  /** Rates one text; gives its notes, or none when it passes. */
  const rate = (runs: PlanRun[], chain: PlanOp[], label: string): A11yNote[] => {
    if (runs.length === 0) return [];
    const ratios: number[] = [];
    let needs = AA_LARGE;
    for (const mode of modes) {
      const bg = background(chain, mode);
      if (bg === null) {
        return [{ category: "contrast", label: "Contrast: over an image, check by hand" }];
      }
      let worst = Number.POSITIVE_INFINITY;
      for (const run of runs) {
        const fg = over(colorIn(run.color, run.opacity, run.colorKey, mode), bg);
        worst = Math.min(worst, contrastRatio(fg, bg));
        if (!large(run)) needs = AA;
      }
      ratios.push(worst);
    }
    const failing = modes.filter((_, i) => (ratios[i] ?? 0) < needs);
    if (failing.length === 0) {
      passes++;
      return [];
    }
    const values = modes.map((m, i) => `${m} ${shown(ratios[i] ?? 0)}:1`).join(" · ");
    const where = failing.join(" and ");
    return [
      {
        category: "contrast",
        label: `Contrast: ${values}, fails AA in ${where} (needs ${needs}:1)`,
      },
      {
        category: "issue",
        label: `Text contrast fails AA in ${where}. Darken or lighten the text or its background.`,
        issue: "contrast",
        element: `contrast:${label}`,
      },
    ];
  };

  const ancestors = (op: PlanOp): PlanOp[] => {
    const chain: PlanOp[] = [];
    for (let at = op.parent === null ? undefined : byId.get(op.parent); at; ) {
      chain.unshift(at);
      at = at.parent === null ? undefined : byId.get(at.parent);
    }
    return chain;
  };

  /** Rates the texts inside an instance's main, noting them on the instance by path. */
  const rateInstance = (
    instance: InstanceOp,
    outer: PlanOp[],
    prefix: number[],
    holder: InstanceOp,
    depth = 0
  ) => {
    const main = mainOf.get(instance.key);
    if (!main || depth > 16) return;
    const runsAt = new Map(
      instance.overrides.flatMap((o): [string, PlanRun[]][] =>
        o.kind === "text" ? [[o.path.join("/"), o.runs]] : []
      )
    );
    const walk = (op: PlanOp, chain: PlanOp[], path: number[]) => {
      if (op.op === "text") {
        const runs = runsAt.get(path.slice(prefix.length).join("/")) ?? op.runs;
        const found = rate(runs, chain, (op as TextOp).text);
        if (found.length > 0) {
          const list = holder.a11yAt ?? [];
          const entry = list.find((e) => e.path.join("/") === path.join("/"));
          if (entry) entry.notes = [...entry.notes, ...found];
          else list.push({ path, notes: found });
          holder.a11yAt = list;
        }
        return;
      }
      if (op.op === "instance" && op !== instance) {
        rateInstance(op, chain, path, holder, depth + 1);
        return;
      }
      const inner = [...chain, op];
      (kids.get(op.id) ?? []).forEach((child, i) => {
        walk(child, inner, [...path, i]);
      });
    };
    const inner = [...outer, main];
    (kids.get(main.id) ?? []).forEach((child, i) => {
      walk(child, inner, [...prefix, i]);
    });
  };

  const inMain = (op: PlanOp) => ancestors(op).some((a) => a.op === "frame" && a.component);
  for (const op of ops) {
    if (op.op === "frame" && op.component) continue;
    if (inMain(op)) continue;
    if (op.op === "text") {
      const found = rate(op.runs, ancestors(op), op.text);
      if (found.length > 0) op.a11y = [...(op.a11y ?? []), ...found];
    } else if (op.op === "instance") {
      rateInstance(op, ancestors(op), [], op);
    }
  }
  return { passes };
}
