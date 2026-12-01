import type {
  FontRef,
  PlanCollectionKind,
  PlanLayers,
  PlanOp,
  PlanRgb,
  PlanTextStyle,
  PlanVariable,
  PlanVarValue,
} from "./plan";

/** One element page of the File structure: its name and the layers that show it. */
export type ElementPage = { page: string; ops: PlanOp[]; fonts: FontRef[] };

type FrameOp = Extract<PlanOp, { op: "frame" }>;
type Rgba = PlanRgb & { a: number };

const LABEL_FONT: FontRef = { family: "Inter", style: "Regular" };
const LABEL_SIZE = 11;
const SAMPLE = "The quick brown fox jumps over the lazy dog";
const GREY: Rgba = { r: 0.85, g: 0.85, b: 0.85, a: 1 };
const INK: Rgba = { r: 0.2, g: 0.2, b: 0.2, a: 1 };
const HAIRLINE: FrameOp["strokes"] = {
  color: { r: 0.2, g: 0.2, b: 0.2 },
  opacity: 1,
  weights: { top: 1, right: 1, bottom: 1, left: 1 },
};

/** A colour as `#rrggbb`, with `aa` when not opaque. */
const hex = ({ r, g, b, a }: Rgba) => {
  const two = (n: number) =>
    Math.round(Math.max(0, Math.min(1, n)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${two(r)}${two(g)}${two(b)}${a < 1 ? two(a) : ""}`;
};

/**
 * Plans the File structure's element pages: Palette (each colour in every Color Mode), Typography,
 * Spacing, Border radius and Device. Each is one frame named after the site whose layers bind to
 * the variables and styles the import made, so the page shows them as they are and follows them.
 * A page with nothing to show is left out.
 */
export function planElementPages(
  layers: PlanLayers,
  textStyles: PlanTextStyle[],
  site: string
): ElementPage[] {
  const byKey = new Map(layers.variables.map((v) => [v.key, v]));
  const modesOf = new Map(layers.collections.map((c) => [c.kind as string, c.modes]));
  const colorModes = modesOf.get("colorMode") ?? [];

  /** A variable's value in a Color Mode mode, through its aliases. */
  const resolve = (key: string, mode: string | null): PlanVarValue | undefined => {
    let variable = byKey.get(key);
    for (let depth = 0; variable && depth < 16; depth++) {
      const at =
        variable.collection === "colorMode" && mode !== null
          ? Math.max(0, colorModes.indexOf(mode))
          : 0;
      const value = variable.values[at];
      if (value && typeof value === "object" && "alias" in value) {
        variable = byKey.get(value.alias);
        continue;
      }
      return value;
    }
    return undefined;
  };
  const rgba = (value: PlanVarValue | undefined): Rgba | null =>
    value && typeof value === "object" && "r" in value
      ? { r: value.r, g: value.g, b: value.b, a: (value as Rgba).a ?? 1 }
      : null;
  /** Whether a colour reads Color Mode, directly or through its aliases. */
  const readsColorMode = (key: string): boolean => {
    let variable = byKey.get(key);
    for (let depth = 0; variable && depth < 16; depth++) {
      if (variable.collection === "colorMode") return true;
      const value = variable.values[0];
      if (!(value && typeof value === "object" && "alias" in value)) return false;
      variable = byKey.get(value.alias);
    }
    return false;
  };

  const pages: ElementPage[] = [];
  const page = (name: string, build: (b: Builder) => boolean) => {
    const b = builder(site);
    if (build(b)) pages.push({ page: name, ...b.done() });
  };

  page("🎨 Palette", (b) => {
    let any = false;
    for (const collection of layers.collections) {
      const colours = layers.variables.filter(
        (v) => v.collection === collection.kind && v.type === "COLOR"
      );
      if (colours.length === 0) continue;
      any = true;
      const group = b.stack(b.root, collection.name, "VERTICAL", 12);
      b.label(group, collection.name, 13);
      for (const variable of colours) {
        const row = b.stack(group, variable.name, "HORIZONTAL", 16);
        b.label(row, variable.name);
        const columns = colorModes.length > 1 && readsColorMode(variable.key) ? colorModes : [null];
        for (const mode of columns) {
          const column = b.stack(row, mode ?? "Value", "VERTICAL", 4);
          if (mode !== null) column.modes = [{ collection: "colorMode", mode }];
          const value = rgba(resolve(variable.key, mode)) ?? GREY;
          const swatch = b.box(column, "Swatch", 48, 48);
          swatch.fills = [
            {
              type: "SOLID",
              color: { r: value.r, g: value.g, b: value.b },
              opacity: value.a,
              colorKey: variable.key,
            },
          ];
          swatch.radius = [6, 6, 6, 6];
          b.label(column, hex(value));
        }
      }
    }
    return any;
  });

  page("🔠 Typography", (b) => {
    for (const style of textStyles) {
      const row = b.stack(b.root, style.name, "VERTICAL", 4);
      b.text(row, SAMPLE, style.fontName, style.fontSize, style.lineHeight, style.key);
      const lead = style.lineHeight === null ? "auto" : `${style.lineHeight}`;
      b.label(
        row,
        `${style.name} · ${style.fontName.family} ${style.fontName.style} ${style.fontSize}/${lead}`
      );
    }
    return textStyles.length > 0;
  });

  const lengths = (kind: PlanCollectionKind) =>
    layers.variables.filter((v) => v.collection === kind && v.type === "FLOAT");
  const numberOf = (v: PlanVariable) => (typeof v.values[0] === "number" ? v.values[0] : 0);

  page("📏 Spacing", (b) => {
    for (const variable of lengths("spacing")) {
      const row = b.stack(b.root, variable.name, "HORIZONTAL", 16);
      const bar = b.box(row, "Bar", Math.max(1, numberOf(variable)), 16);
      bar.fills = [{ type: "SOLID", color: GREY, opacity: 1 }];
      // A length of 0 bound would leave nothing to see.
      if (numberOf(variable) > 0) bar.sizeKeys = { w: variable.key };
      b.label(row, `${variable.name} · ${numberOf(variable)}`);
    }
    return lengths("spacing").length > 0;
  });

  page("⬜ Border radius", (b) => {
    for (const variable of lengths("radius")) {
      const row = b.stack(b.root, variable.name, "HORIZONTAL", 16);
      const square = b.box(row, "Square", 64, 64);
      const r = numberOf(variable);
      square.fills = [{ type: "SOLID", color: GREY, opacity: 1 }];
      square.strokes = HAIRLINE;
      square.radius = [r, r, r, r];
      square.radiusKeys = [variable.key, variable.key, variable.key, variable.key];
      b.label(row, `${variable.name} · ${r}`);
    }
    return lengths("radius").length > 0;
  });

  page("📐 Device", (b) => {
    const modes = modesOf.get("device") ?? [];
    const width = byKey.get("device:device/width");
    const height = byKey.get("device:device/height");
    if (modes.length === 0 || !width) return false;
    const row = b.stack(b.root, "Devices", "HORIZONTAL", 48);
    for (const [at, mode] of modes.entries()) {
      const w = Number(width.values[at] ?? 0);
      const h = Number(height?.values[at] ?? 0);
      const column = b.stack(row, mode, "VERTICAL", 8);
      b.label(column, h > 0 ? `${mode} · ${w}×${h}` : `${mode} · ${w}`);
      // A device captured with no nominal height shows a screen of a usual shape, unbound.
      const device = b.box(
        column,
        mode,
        Math.max(1, w),
        h > 0 ? h : Math.max(1, Math.round(w * 0.65))
      );
      device.modes = [{ collection: "device", mode }];
      device.strokes = HAIRLINE;
      device.sizeKeys = { w: width.key, ...(height && h > 0 ? { h: height.key } : {}) };
    }
    return true;
  });

  return pages;
}

type Builder = ReturnType<typeof builder>;

/** Makes one page's ops: a root frame, stacks in auto layout, boxes and labels. */
function builder(site: string) {
  const ops: PlanOp[] = [];
  const fonts = new Map<string, FontRef>();
  let n = 0;
  const id = (what: string) => `element:${++n}:${what}`;
  const frame = (parent: string | null, name: string, w: number, h: number): FrameOp => {
    const op: FrameOp = {
      op: "frame",
      id: id(name),
      parent,
      name,
      x: 0,
      y: 0,
      w,
      h,
      fills: [],
      strokes: null,
      radius: [0, 0, 0, 0],
      opacity: 1,
      effects: [],
      clips: false,
      layout: { mode: "NONE" },
      childCount: 0,
    };
    ops.push(op);
    return op;
  };
  const font = (f: FontRef) => fonts.set(`${f.family}\u0000${f.style}`, f);
  const root = frame(null, site, 0, 0);
  root.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 1 }];
  root.layout = layoutOf("VERTICAL", 24, 32);
  // Nothing was captured to check these frames' layout against: Figma's is the one.
  root.keepLayout = true;

  const text = (
    parent: FrameOp,
    content: string,
    fontName: FontRef,
    size: number,
    lineHeight: number | null,
    styleKey?: string
  ) => {
    font(fontName);
    ops.push({
      op: "text",
      id: id("text"),
      parent: parent.id,
      name: content.slice(0, 40),
      x: 0,
      y: 0,
      w: Math.ceil(content.length * size * 0.6),
      h: Math.ceil(lineHeight ?? size * 1.2),
      text: content,
      runs: [
        {
          start: 0,
          end: content.length,
          fontName,
          fontSize: size,
          lineHeight,
          letterSpacing: 0,
          color: INK,
          opacity: 1,
          decoration: "NONE",
          textCase: "ORIGINAL",
          ...(styleKey ? { styleKey } : {}),
        },
      ],
      align: "LEFT",
      wrap: false,
      lineCount: 1,
    });
  };
  return {
    root,
    stack(parent: FrameOp, name: string, mode: "HORIZONTAL" | "VERTICAL", gap: number) {
      const op = frame(parent.id, name, 0, 0);
      op.layout = layoutOf(mode, gap, 0);
      op.keepLayout = true;
      return op;
    },
    box: (parent: FrameOp, name: string, w: number, h: number) => frame(parent.id, name, w, h),
    label: (parent: FrameOp, content: string, size = LABEL_SIZE) =>
      text(parent, content, LABEL_FONT, size, null),
    text,
    done(): { ops: PlanOp[]; fonts: FontRef[] } {
      for (const op of ops) {
        if (op.op === "frame") op.childCount = ops.filter((o) => o.parent === op.id).length;
      }
      return { ops, fonts: [...fonts.values()] };
    },
  };
}

function layoutOf(mode: "HORIZONTAL" | "VERTICAL", gap: number, pad: number): FrameOp["layout"] {
  return {
    mode,
    wrap: false,
    itemSpacing: gap,
    counterSpacing: null,
    padding: [pad, pad, pad, pad],
    primaryAlign: "MIN",
    counterAlign: mode === "HORIZONTAL" ? "CENTER" : "MIN",
    sizingH: "HUG",
    sizingV: "HUG",
  };
}
