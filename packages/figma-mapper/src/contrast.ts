import type { A11yNote, PlanLayers, PlanOp, PlanPaint, PlanRgb, PlanRun } from "./plan";

type Rgba = PlanRgb & { a: number };
type InstanceOp = Extract<PlanOp, { op: "instance" }>;

const WHITE: PlanRgb = { r: 1, g: 1, b: 1 };
/** WCAG AA for normal text, and for large text: 24 px, or 18.66 px at weight 700. */
const AA = 4.5;
const AA_LARGE = 3;
/** The most backgrounds one text is rated against, as gradients multiply them. */
const MAX_BACKGROUNDS = 32;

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

/** What one layer behind a text paints, and how much shows through its and its parents' opacity. */
type Layer = { fills: PlanPaint[]; alpha: number };

/** A text left to a person; counted on the layer behind it rather than said on each. */
const OVER_GRADIENT = "Contrast: over a gradient, check by hand";
const OVER_IMAGE = "Contrast: over an image, check by hand";

/** A layer as it is painted: what it fills with, and where it sits on the frame. */
type Painted = {
  op: PlanOp;
  x: number;
  y: number;
  w: number;
  h: number;
  inside: Painted[];
  /** A page layer an instance's slot holds: noted on itself, not on the instance. */
  own?: true;
};

const boxOf = (op: PlanOp) => {
  const o = op as unknown as { x?: number; y?: number; w?: number; h?: number };
  return { x: o.x ?? 0, y: o.y ?? 0, w: o.w ?? 0, h: o.h ?? 0 };
};

/**
 * Rates each text of a device frame against everything painted behind it, in every Color Mode of
 * its layers: a colour bound to a variable takes each mode's value through its aliases; a colour
 * set directly is the same in every mode. Behind a text are its parents and whatever was painted
 * before it under them at its middle, siblings included. A gradient is rated stop by stop: a text
 * passes or fails when it does against every stop, and is left to a person otherwise, as it is over
 * an image. A text that fails in some mode gets a Contrast note and an issue. A text inside an
 * instance is rated through its main and noted on the instance by path. Gives how many texts pass
 * in every mode.
 */
export function rateContrast(
  ops: PlanOp[],
  mains: PlanOp[],
  layers: PlanLayers | undefined,
  /** The frame's own modes in collections other than Color Mode, as `{ device: "Phone" }`. */
  frameModes: Record<string, string | null> = {}
): { passes: number; passed: Set<string>; unthemed: Set<string> } {
  const modes = layers && layers.modes.length > 0 ? layers.modes : ["Light"];
  /** The mode the page was captured in: the only one a colour set directly is known in. */
  const captured =
    layers?.activeMode && modes.includes(layers.activeMode) ? layers.activeMode : modes[0];
  const variables = new Map((layers?.variables ?? []).map((v) => [v.key, v]));
  const modesOf = new Map((layers?.collections ?? []).map((c) => [c.kind as string, c.modes]));

  /** A colour in a mode: its variable's value there, through aliases, else its own. */
  const colorIn = (raw: PlanRgb, opacity: number, key: string | undefined, mode: string): Rgba => {
    let value: unknown = key ? variables.get(key) : undefined;
    for (let depth = 0; value && depth < 32; depth++) {
      const v = value as { collection: string; values: unknown[] };
      const list = modesOf.get(v.collection) ?? [];
      const at = list.indexOf(
        v.collection === "colorMode" ? mode : (frameModes[v.collection] ?? "")
      );
      const own = v.values[at >= 0 ? at : 0];
      if (own && typeof own === "object" && "alias" in own) {
        value = variables.get((own as { alias: string }).alias);
        continue;
      }
      if (own && typeof own === "object" && "r" in own) {
        // Figma binds the variable at full opacity and lets it carry the alpha: counted once.
        const c = own as Rgba;
        return { r: c.r, g: c.g, b: c.b, a: c.a ?? 1 };
      }
      break;
    }
    return { ...raw, a: opacity };
  };

  const all = [...ops, ...mains];
  const kids = new Map<string, PlanOp[]>();
  for (const op of all) {
    if (op.parent === null) continue;
    const list = kids.get(op.parent) ?? [];
    list.push(op);
    kids.set(op.parent, list);
  }
  const mainOf = new Map(
    all.flatMap((op): [string, PlanOp][] =>
      op.op === "frame" && op.component && op.parent === null ? [[op.component.key, op]] : []
    )
  );

  /**
   * The painted tree of a layer at (x, y), an instance standing for its main's layers. Each text
   * is noted with how it is reached: its op, and for one inside an instance the instance and path.
   */
  const paint = (
    op: PlanOp,
    x: number,
    y: number,
    depth = 0,
    /** Inside a page's instance: the layer's path in it, and the slots filled there by path. */
    within?: { path: number[]; slots: Map<string, { id: string; own: boolean }> }
  ): Painted => {
    const box = boxOf(op);
    const at = { x: x + box.x, y: y + box.y };
    const main = op.op === "instance" ? mainOf.get(op.key) : undefined;
    const source = main && depth < 16 ? main : op;
    const fills = op.op === "instance" ? (op.slots ?? []) : [];
    let scope = within;
    if (main && op.op === "instance" && !scope) {
      // A page's instance lists the slots it fills with the page's layers, its nested ones' too.
      scope = {
        path: [],
        slots: new Map(fills.map((s) => [s.path.join("/"), { id: s.id, own: true }])),
      };
    } else if (main && scope && fills.length > 0) {
      // An instance inside a main fills its slots with the main's layers, unless the page's
      // instance fills them with its own.
      const slots = new Map(scope.slots);
      for (const s of fills) {
        const key = [...scope.path, ...s.path].join("/");
        if (!slots.has(key)) slots.set(key, { id: s.id, own: false });
      }
      scope = { path: scope.path, slots };
    }
    const fill = scope?.slots.get(scope.path.join("/"));
    const childrenOf = fill ? fill.id : source.id;
    const inside = (kids.get(childrenOf) ?? []).map((child, i): Painted => {
      // The page's own layers are noted on themselves; a main's are reached by path from the
      // page's instance, as any layer of it.
      if (fill?.own) return { ...paint(child, at.x, at.y, depth + 1), own: true };
      return paint(
        child,
        at.x,
        at.y,
        depth + 1,
        scope ? { path: [...scope.path, i], slots: scope.slots } : undefined
      );
    });
    return {
      op: main && depth < 16 ? { ...main, ...pick(op) } : op,
      ...at,
      w: box.w,
      h: box.h,
      inside,
    };
  };
  /** An instance painted as its main: the main's fills, the instance's place and size. */
  const pick = (op: PlanOp) => {
    const box = boxOf(op);
    return { id: op.id, x: box.x, y: box.y, w: box.w, h: box.h };
  };

  const covers = (p: Painted, x: number, y: number) =>
    x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;

  /**
   * What is painted behind the point, bottom first, given the layers above it down to the text:
   * each ancestor's fills, then what it paints before the next one down that reaches the point.
   * Null when an image is among them.
   */
  const opacityOf = (p: Painted) => (p.op as { opacity?: number }).opacity ?? 1;
  const behind = (path: Painted[], x: number, y: number): Layer[] | null => {
    const out: Layer[] = [];
    const add = (p: Painted, alpha: number): boolean => {
      if (p.op.op === "image" || p.op.op === "svg" || p.op.op === "placeholder") return false;
      if (p.op.op === "text") return true;
      const fills = "fills" in p.op ? ((p.op.fills as PlanPaint[] | undefined) ?? []) : [];
      if (fills.some((f) => f.type === "IMAGE")) return false;
      out.push({ fills, alpha });
      return true;
    };
    const deep = (p: Painted, alpha: number): boolean => {
      const own = alpha * opacityOf(p);
      if (!add(p, own)) return false;
      for (const child of p.inside) if (covers(child, x, y) && !deep(child, own)) return false;
      return true;
    };
    let alpha = 1;
    for (let i = 0; i < path.length - 1; i++) {
      const layer = path[i] as Painted;
      const next = path[i + 1] as Painted;
      alpha *= opacityOf(layer);
      if (!add(layer, alpha)) return null;
      for (const sibling of layer.inside) {
        if (sibling === next) break;
        if (covers(sibling, x, y) && !deep(sibling, alpha)) return null;
      }
    }
    return out;
  };

  /** Every colour the background can be at the point, in a mode; a gradient gives one per stop. */
  const backgrounds = (layers: Layer[], mode: string): PlanRgb[] => {
    let colors = [WHITE];
    for (const { fills, alpha } of layers) {
      const faded = (c: Rgba): Rgba => ({ ...c, a: c.a * alpha });
      for (const fill of fills) {
        if (fill.type === "SOLID") {
          const top = faded(colorIn(fill.color, fill.opacity, fill.colorKey, mode));
          colors = colors.map((c) => over(top, c));
        } else if (fill.type !== "IMAGE") {
          const stops = fill.stops.map((st) =>
            faded(colorIn(st.color, st.color.a, st.colorKey, mode))
          );
          colors = colors.flatMap((c) => stops.map((st) => over(st, c))).slice(0, MAX_BACKGROUNDS);
        }
      }
    }
    return colors;
  };

  const bold = (run: PlanRun) =>
    /bold|black|heavy/i.test(run.fontName.style) && !/semi|demi/i.test(run.fontName.style);
  const large = (run: PlanRun) => run.fontSize >= 24 || (run.fontSize >= 18.66 && bold(run));

  let passes = 0;
  /** The texts that passed, by the element key their issue would have, to count them per page. */
  const passed = new Set<string>();
  /**
   * Texts rated in the captured mode only: their colour is set directly while what is behind them
   * changes by mode, so the page's colour for them there was never captured.
   */
  const unthemed = new Set<string>();
  /** Rates one text against what is behind it; gives its notes, or none when it passes. */
  const rate = (
    runs: PlanRun[],
    fills: Layer[] | null,
    text: string,
    /** The text's own opacity and its parents': the text fades with them. */
    textAlpha: number
  ): A11yNote[] => {
    if (runs.length === 0 || text.trim() === "") return [];
    if (fills === null) {
      return [{ category: "contrast", label: OVER_IMAGE }];
    }
    const needs = runs.every(large) ? AA_LARGE : AA;
    // A colour that stays the same over a background that changes by mode: the site may theme the
    // text another way (Tailwind's `dark:prose-invert` sets it through variables on the element),
    // seen only in the mode it was captured in. Every mode is rated, as the file shows them, but a
    // failure only in a mode the capture didn't see is the file's to check, not the site's issue.
    const inkOf = (mode: string) =>
      JSON.stringify(runs.map((run) => colorIn(run.color, run.opacity, run.colorKey, mode)));
    const themed = new Set(modes.map(inkOf)).size > 1;
    const changes =
      modes.length > 1 &&
      new Set(modes.map((mode) => JSON.stringify(backgrounds(fills, mode)))).size > 1;
    const unseen = !themed && changes;
    const rated = modes;
    const worst: number[] = [];
    let mixed = false;
    for (const mode of rated) {
      let low = Number.POSITIVE_INFINITY;
      let high = 0;
      for (const bg of backgrounds(fills, mode)) {
        let ratio = Number.POSITIVE_INFINITY;
        for (const run of runs) {
          const ink = colorIn(run.color, run.opacity, run.colorKey, mode);
          const fg = over({ ...ink, a: ink.a * textAlpha }, bg);
          ratio = Math.min(ratio, contrastRatio(fg, bg));
        }
        low = Math.min(low, ratio);
        high = Math.max(high, ratio);
      }
      if (low < needs && high >= needs) mixed = true;
      worst.push(low);
    }
    if (mixed) return [{ category: "contrast", label: OVER_GRADIENT }];
    const failing = rated.filter((_, i) => (worst[i] ?? 0) < needs);
    if (failing.length === 0) {
      passes++;
      passed.add(`contrast:${text}`);
      return [];
    }
    const values = rated.map((m, i) => `${m} ${shown(worst[i] ?? 0)}:1`).join(" · ");
    if (unseen && !failing.includes(captured as string)) {
      unthemed.add(`contrast:${text}`);
      const others = failing.join(" and ");
      return [
        {
          category: "contrast",
          label: `Contrast: ${values} in this file; the page's ${others} colour for this text wasn't captured, check by hand`,
        },
      ];
    }
    // Where the text's colour doesn't follow the mode, only the captured mode is the site's.
    const named = unseen ? [captured as string] : failing;
    const where = named.join(" and ");
    // Said once, as the issue, with its ratios.
    return [
      {
        category: "issue",
        label: `Text contrast fails AA in ${where} (${values}, needs ${needs}:1). Darken or lighten the text or its background.`,
        issue: "contrast",
        element: `contrast:${text}`,
      },
    ];
  };

  const pageOps = new Map(ops.map((op) => [op.id, op]));
  /** Texts left to a person, by the page layer that paints what is behind them: said once there. */
  const byHand = new Map<PlanOp, { gradient: number; image: number }>();
  /** Whether a page op sits inside a component's main: a note there would show on every instance. */
  const inMain = (op: PlanOp): boolean => {
    for (
      let at: PlanOp | undefined = op;
      at;
      at = at.parent === null ? undefined : pageOps.get(at.parent)
    ) {
      if (at.op === "frame" && at.component) return true;
    }
    return false;
  };
  /** The page layer in `path`, nearest the text, whose own fills hold what `wanted` asks for. */
  const painterOf = (path: Painted[], wanted: "GRADIENT" | "IMAGE"): PlanOp | undefined => {
    for (let i = path.length - 2; i >= 0; i--) {
      const op = (path[i] as Painted).op;
      const fills = "fills" in op ? ((op.fills as PlanPaint[] | undefined) ?? []) : [];
      const paints =
        wanted === "IMAGE"
          ? op.op === "image" || fills.some((f) => f.type === "IMAGE")
          : fills.some((f) => f.type.startsWith("GRADIENT"));
      if (paints) return pageOps.get(op.id) === op && !inMain(op) ? op : undefined;
    }
    // A sibling painted it: the layer that holds both.
    const parent = path[path.length - 2]?.op;
    return parent && pageOps.get(parent.id) === parent && !inMain(parent) ? parent : undefined;
  };
  const roots = ops.filter((op) => op.parent === null && !(op.op === "frame" && op.component));
  for (const root of roots) {
    const tree = paint(root, -boxOf(root).x, -boxOf(root).y);
    /** Walks the painted tree; `holder` and `path` say where a text inside an instance is noted. */
    const walk = (p: Painted, path: Painted[], outer: InstanceOp | null, at: number[]) => {
      // What fills an instance's slot is the page's own: noted on itself.
      const holder = p.own ? null : outer;
      const here = [...path, p];
      const original = pageOps.get(p.op.id);
      // Only a page's own instance holds notes; one inside it is reached by path from it.
      const isInstance = holder === null && original?.op === "instance";
      const nextHolder = isInstance ? (original as InstanceOp) : holder;
      if (p.op.op === "text") {
        const x = p.x + p.w / 2;
        const y = p.y + p.h / 2;
        const textOp = p.op;
        const override =
          holder && at.length > 0
            ? (holder.overrides.find(
                (o) => o.kind === "text" && o.path.join("/") === at.join("/")
              ) as { runs: PlanRun[]; text: string } | undefined)
            : undefined;
        const alpha = here.reduce((a, layer) => a * opacityOf(layer), 1);
        const found = rate(
          override?.runs ?? textOp.runs,
          behind(here, x, y),
          override?.text ?? textOp.text,
          alpha
        );
        if (found.length === 0) return;
        // Over a gradient or an image: counted on the layer that paints it, said once there.
        const left = found[0]?.label;
        if (!holder && found.length === 1 && (left === OVER_GRADIENT || left === OVER_IMAGE)) {
          const painter = painterOf(here, left === OVER_GRADIENT ? "GRADIENT" : "IMAGE");
          if (painter) {
            const seen = byHand.get(painter) ?? { gradient: 0, image: 0 };
            if (left === OVER_GRADIENT) seen.gradient++;
            else seen.image++;
            byHand.set(painter, seen);
            return;
          }
        }
        if (holder) {
          const list = holder.a11yAt ?? [];
          const entry = list.find((e) => e.path.join("/") === at.join("/"));
          if (entry) entry.notes = [...entry.notes, ...found];
          else list.push({ path: at, notes: found });
          holder.a11yAt = list;
        } else {
          textOp.a11y = [...(textOp.a11y ?? []), ...found];
        }
        return;
      }
      p.inside.forEach((child, i) => {
        walk(child, here, nextHolder, isInstance ? [i] : holder ? [...at, i] : []);
      });
    };
    walk(tree, [], null, []);
  }
  for (const [op, { gradient, image }] of byHand) {
    const said: A11yNote[] = [];
    const texts = (n: number) => `${n} text${n === 1 ? "" : "s"}`;
    if (gradient > 0) {
      said.push({
        category: "contrast",
        label: `Contrast: ${texts(gradient)} over this gradient, check by hand`,
      });
    }
    if (image > 0) {
      said.push({
        category: "contrast",
        label: `Contrast: ${texts(image)} over this image, check by hand`,
      });
    }
    op.a11y = [...(op.a11y ?? []), ...said];
  }
  return { passes, passed, unthemed };
}
