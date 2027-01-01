import type { Capture, CaptureNode, ElementNode, TextNode } from "@repo/capture-schema";
import { addA11y } from "./a11y";
import { extractComponents, MAX_HOVER_PATCHES } from "./components";
import { DARK_OPTIONS, keysOf, pairTheme } from "./dark";
import { mapFilters } from "./filters";
import { matchFont } from "./fonts";
import { type StatePatches, statePatches } from "./hover";
import {
  collapseTarget,
  inferChildLayout,
  inferLayout,
  repeatedItems,
  type Siblings,
  siblingsOf,
  textLeading,
  visualOrder,
} from "./layout";
import { layerName } from "./names";
import { DEFAULT_IMPORT_OPTIONS, type PlanOptions } from "./options";
import type {
  FontRef,
  ImportReport,
  LayerPlan,
  PlanChildLayout,
  PlanColor,
  PlanEffect,
  PlanLayout,
  PlanOp,
  PlanPaint,
  PlanRgb,
  PlanRun,
  PlanStroke,
  PlanTokens,
} from "./plan";
import { foldDisabled, settleDisabled, stateLines } from "./states";
import { extractTokens } from "./tokens";
import { readMotion } from "./transform";
import { unrotateTree } from "./unrotate";
import {
  type ComponentInput,
  componentLines,
  extractVariantSets,
  type FoundComponent,
} from "./variants";

type Fit = "FILL" | "FIT" | "CROP" | "TILE";
type Color = { r: number; g: number; b: number; a: number };

const rgb = (c: Color): PlanRgb => ({ r: c.r, g: c.g, b: c.b });

// Phase 3: CSS `object-fit: fill` stretches, while Figma's FILL crops to keep the aspect ratio.
function imageFit(fit: "cover" | "contain" | "fill" | "none" | "tile"): Fit {
  switch (fit) {
    case "contain":
      return "FIT";
    case "none":
      return "CROP";
    case "tile":
      return "TILE";
    default:
      return "FILL";
  }
}

// Cover and contain come first: `repeat` is the CSS default, so it only means tiling when the
// image does not already span the box. Phase 3 approximation: any other repeat (including
// repeat-x and repeat-y, which Figma cannot express as a paint) is treated as TILE.
function backgroundFit(size: string | undefined, repeat: string | undefined): Fit {
  const fit = size?.trim();
  if (fit === "cover") return "FILL";
  if (fit === "contain") return "FIT";
  if (repeat && repeat !== "no-repeat" && !/^no-repeat/.test(repeat)) return "TILE";
  return "FILL";
}

type Background = ElementNode["style"]["backgroundImages"][number];
type GradientPaint = Extract<PlanPaint, { transform: unknown }>;
type Transform = GradientPaint["transform"];

const GRADIENT_TYPES = {
  "linear-gradient": "GRADIENT_LINEAR",
  "radial-gradient": "GRADIENT_RADIAL",
  "conic-gradient": "GRADIENT_ANGULAR",
} as const;

// CSS angles run clockwise from "up"; Figma's gradient space is the unit square, so the line's
// length is the box's extent along it (`L`), which makes 0% and 100% touch the corners.
function linearTransform(angle: number, w: number, h: number): Transform {
  const rad = (angle * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  const length = Math.abs(w * sin) + Math.abs(h * cos);
  if (!(length > 0)) {
    return [
      [1, 0, 0],
      [0, 1, 0],
    ];
  }
  const a = (w * sin) / length;
  const b = (-h * cos) / length;
  return [
    [a, b, 0.5 - a / 2 - b / 2],
    [-b, a, 0.5 + b / 2 - a / 2],
  ];
}

const RADIAL_FARTHEST_CORNER: Transform = (() => {
  const s = 1 / Math.SQRT2;
  return [
    [s, 0, 0.5 - s / 2],
    [0, s, 0.5 - s / 2],
  ];
})();

// Only a centred ellipse sized to the farthest corner, which is CSS's default, is exact.
function isDefaultRadial(css: string): boolean {
  const head = css.slice(css.indexOf("(") + 1).trimStart();
  // A color first means the browser wrote no shape, size or position.
  if (!/^(ellipse|circle|closest|farthest|at\b|[\d.])/i.test(head)) return true;
  const spec = head.split(/,(?![^(]*\))/)[0]?.trim() ?? "";
  return /^(ellipse|farthest-corner|ellipse farthest-corner)(\s+at\s+(center|50%\s+50%))?$/i.test(
    spec
  );
}

// Measured in Figma: an angular gradient starts at 3 o'clock and CSS starts at 12, so the start
// turns back a quarter. The transform is the inverse of that clockwise turn about the box centre.
function angularTransform(angle: number): Transform {
  const rad = ((angle - 90) * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  return [
    [cos, sin, 0.5 - 0.5 * cos - 0.5 * sin],
    [-sin, cos, 0.5 + 0.5 * sin - 0.5 * cos],
  ];
}

type Stop = GradientPaint["stops"][number];

/** The most stops a capture may hold, for captures that were not parsed. */
const MAX_STOPS = 256;

/** Whether a `background-size` makes the layer smaller than the box, so it is a pattern. */
function isPattern(size: string | undefined, w: number, h: number): boolean {
  const tokens = (size ?? "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens[0] === "cover" || tokens[0] === "contain") return false;
  return tokens.slice(0, 2).some((t, i) => {
    const n = Number.parseFloat(t);
    if (Number.isNaN(n)) return false; // auto
    if (t.endsWith("%")) return n < 100;
    return n < (i === 0 ? w : h) - 0.5;
  });
}

/**
 * CSS blends premultiplied and Figma straight, so a clear stop would fade through black. A clear
 * stop takes the color of its nearest visible neighbour; between two different colors it takes
 * the previous one and a twin at the same position takes the next.
 */
function unpremultiply(stops: Stop[]): Stop[] {
  const out: Stop[] = [];
  stops.forEach((stop, i) => {
    if (stop.color.a > 0) {
      out.push(stop);
      return;
    }
    const before = stops
      .slice(0, i)
      .reverse()
      .find((o) => o.color.a > 0);
    const after = stops.slice(i + 1).find((o) => o.color.a > 0);
    const from = before ?? after;
    if (!from) {
      out.push(stop);
      return;
    }
    out.push({ position: stop.position, color: { ...from.color, a: 0 } });
    const same =
      after &&
      after.color.r === from.color.r &&
      after.color.g === from.color.g &&
      after.color.b === from.color.b;
    if (before && after && !same) {
      out.push({ position: stop.position, color: { ...after.color, a: 0 } });
    }
  });
  return out;
}

function mapGradient(
  img: Background,
  w: number,
  h: number,
  warn: (message: string) => void
): GradientPaint | null {
  const kind = img.type as keyof typeof GRADIENT_TYPES;
  if (!img.stops || img.stops.length === 0) {
    warn(`A ${kind} with no readable color stops was left out.`);
    return null;
  }
  if (isPattern(img.size, w, h)) {
    warn(`A ${kind} sized as a repeating pattern (background-size) was left out.`);
    return null;
  }
  if (img.stops.length > MAX_STOPS) {
    warn(`A ${kind} had more than ${MAX_STOPS} color stops; the rest were left out.`);
  }
  let stops: Stop[] = img.stops
    .slice(0, MAX_STOPS)
    .map((s) => ({
      position: s.position,
      color: { r: s.color.r, g: s.color.g, b: s.color.b, a: s.color.a },
    }))
    .sort((p, q) => p.position - q.position);
  if (/^repeating-/.test(img.css)) {
    // Positions are 0 to 1 of the gradient line; the first cycle ends at the last stop.
    const end = stops[stops.length - 1]?.position ?? 0;
    if (end > 0) stops = stops.map((s) => ({ ...s, position: s.position / end }));
    warn(`A repeating ${kind} was imported as its first cycle only.`);
  }
  if (stops.some((s) => s.position < 0 || s.position > 1)) {
    warn(`A ${kind} had color stops outside 0% to 100%; they were moved to the edge.`);
    stops = stops.map((s) => ({ ...s, position: Math.min(1, Math.max(0, s.position)) }));
  }
  stops = unpremultiply(stops);
  let transform: Transform;
  if (kind === "linear-gradient") {
    transform = linearTransform(img.angle ?? 180, w, h);
  } else if (kind === "radial-gradient") {
    transform = RADIAL_FARTHEST_CORNER;
    if (!isDefaultRadial(img.css)) {
      warn(
        "A radial-gradient with its own shape, size or position was imported as approximate: centred, farthest corner."
      );
    }
  } else {
    transform = angularTransform(img.angle ?? 0);
  }
  return { type: GRADIENT_TYPES[kind], transform, stops };
}

/** `background-clip: text` paints the background through the glyphs, not on the box. */
const clipsToText = (style: ElementNode["style"]): boolean =>
  (style.backgroundClip ?? "").split(/[\s,]+/).includes("text");

/**
 * The one color clipped text takes, which is all Figma text can hold, and what the report says of
 * it: the first stop that shows, then the background color, then black for an image.
 */
function clippedTextColor(
  style: ElementNode["style"]
): { color: PlanRgb; warning: string } | undefined {
  for (const layer of style.backgroundImages) {
    const stop = layer.type === "image" ? undefined : layer.stops?.find((s) => s.color.a > 0);
    if (stop) {
      return {
        color: rgb(stop.color),
        warning: "Text with a background clip was imported with the first color of its gradient.",
      };
    }
  }
  if (style.backgroundColor.a > 0) {
    return {
      color: rgb(style.backgroundColor),
      warning: "Text with a background clip was imported with its background color.",
    };
  }
  if (!style.backgroundImages.some((layer) => layer.type === "image")) return undefined;
  return {
    color: { r: 0, g: 0, b: 0 },
    warning: "Text clipped to a background image was imported black.",
  };
}

function mapFills(
  style: ElementNode["style"],
  box: { w: number; h: number },
  hashes: Set<string>,
  warn: (message: string) => void
): PlanPaint[] {
  const fills: PlanPaint[] = [];
  if (clipsToText(style)) return fills;
  const bg = style.backgroundColor;
  if (bg.a > 0) fills.push({ type: "SOLID", color: rgb(bg), opacity: bg.a });
  // CSS lists the top layer first and Figma lists it last.
  for (let i = style.backgroundImages.length - 1; i >= 0; i--) {
    const img = style.backgroundImages[i];
    if (!img) continue;
    if (img.type === "image") {
      if (!img.assetHash) continue;
      hashes.add(img.assetHash);
      fills.push({
        type: "IMAGE",
        hash: img.assetHash,
        fit: backgroundFit(img.size, img.repeat),
      });
    } else {
      const paint = mapGradient(img, box.w, box.h, warn);
      if (paint) fills.push(paint);
    }
  }
  return fills;
}

function mapStroke(borders: ElementNode["style"]["borders"]): PlanStroke | null {
  const sides = ["top", "right", "bottom", "left"] as const;
  const weights = { top: 0, right: 0, bottom: 0, left: 0 };
  const tally = new Map<string, { color: Color; n: number }>();
  for (const s of sides) {
    const b = borders[s];
    if (b.width > 0 && b.style !== "none" && b.style !== "hidden" && b.color.a > 0) {
      weights[s] = b.width;
      const key = `${b.color.r},${b.color.g},${b.color.b},${b.color.a}`;
      const t = tally.get(key);
      if (t) t.n++;
      else tally.set(key, { color: b.color, n: 1 });
    }
  }
  let best: { color: Color; n: number } | undefined;
  for (const t of tally.values()) if (!best || t.n > best.n) best = t;
  if (!best) return null;
  return { color: rgb(best.color), opacity: best.color.a, weights };
}

/** Box shadows first, then filter effects. Filters with no Figma equivalent are counted in `ignored`. */
function mapEffects(style: ElementNode["style"], ignored: Map<string, number>): PlanEffect[] {
  const shadows = style.boxShadows.map(
    (s): PlanEffect => ({
      type: s.inset ? "INNER_SHADOW" : "DROP_SHADOW",
      color: { ...rgb(s.color), a: s.color.a },
      offset: { x: s.x, y: s.y },
      radius: s.blur,
      spread: s.spread,
    })
  );
  const filtered = mapFilters(style);
  for (const name of filtered.ignored) ignored.set(name, (ignored.get(name) ?? 0) + 1);
  return [...shadows, ...filtered.effects];
}

const ALIGN = {
  left: "LEFT",
  start: "LEFT",
  center: "CENTER",
  right: "RIGHT",
  end: "RIGHT",
  justify: "JUSTIFIED",
} as const;

function mapAlign(align: string | undefined): "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED" {
  return align !== undefined && Object.hasOwn(ALIGN, align)
    ? ALIGN[align as keyof typeof ALIGN]
    : "LEFT";
}

/** Only web pages get a Figma link; the capture has already dropped query, fragment and userinfo. */
function linkTarget(href: string | undefined): string | undefined {
  if (!href) return undefined;
  try {
    const u = new URL(href);
    if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
    if (u.username || u.password) return undefined;
    return href;
  } catch {
    return undefined;
  }
}

function mapDecoration(d: string): PlanRun["decoration"] {
  if (d.includes("underline")) return "UNDERLINE";
  if (d.includes("line-through")) return "STRIKETHROUGH";
  return "NONE";
}

function mapCase(t: string): PlanRun["textCase"] {
  if (t === "uppercase") return "UPPER";
  if (t === "lowercase") return "LOWER";
  if (t === "capitalize") return "TITLE";
  return "ORIGINAL";
}

function dominantAlign(runs: TextNode["runs"]): string | undefined {
  let best: TextNode["runs"][number] | undefined;
  for (const r of runs) {
    if (!best || r.end - r.start > best.end - best.start) best = r;
  }
  return best?.align;
}

/** A frame that fills its parent is not also hugging its content: Figma has one sizing per axis. */
function settle(layout: PlanLayout, childLayout: PlanChildLayout | undefined): PlanLayout {
  if (!childLayout || (layout.mode !== "HORIZONTAL" && layout.mode !== "VERTICAL")) return layout;
  return {
    ...layout,
    sizingH: childLayout.sizingH === "FILL" ? "FIXED" : layout.sizingH,
    sizingV: childLayout.sizingV === "FILL" ? "FIXED" : layout.sizingV,
  };
}

/** The component each element is the root of, by node id, as the probe found it. */
function namedOf(root: CaptureNode): Map<string, FoundComponent> {
  const named = new Map<string, FoundComponent>();
  const stack = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.kind !== "element") continue;
    if (node.component) named.set(node.id, node.component);
    stack.push(...node.children);
  }
  return named;
}

/**
 * The colours a state's background can bind to: the page's colour tokens, or with layers the Theme
 * tokens first, then the rest, each at its value in the mode the page was captured in.
 */
function stateColors(tokens: PlanTokens): PlanColor[] {
  const layers = tokens.layers;
  if (!layers) return tokens.colors;
  const byKey = new Map(layers.variables.map((v) => [v.key, v]));
  const modesOf = new Map(layers.collections.map((c) => [c.kind as string, c.modes]));
  const active = layers.activeMode ?? layers.modes[0] ?? "Light";
  const resolve = (key: string): PlanColor["rgba"] | null => {
    let variable = byKey.get(key);
    for (let depth = 0; variable && depth < 16; depth++) {
      const modes = modesOf.get(variable.collection) ?? [];
      const at = variable.collection === "colorMode" ? Math.max(0, modes.indexOf(active)) : 0;
      const value = variable.values[at] as unknown;
      if (value && typeof value === "object" && "alias" in value) {
        variable = byKey.get((value as { alias: string }).alias);
        continue;
      }
      if (value && typeof value === "object" && "r" in value) {
        const c = value as PlanColor["rgba"];
        return { r: c.r, g: c.g, b: c.b, a: c.a ?? 1 };
      }
      return null;
    }
    return null;
  };
  // Fills only: a text colour of the same value (foreground beside primary) is no background.
  const FILL_SCOPES = ["ALL_SCOPES", "ALL_FILLS", "FRAME_FILL", "SHAPE_FILL"];
  const colors = layers.variables.filter(
    (v) =>
      v.type === "COLOR" && (v.scopes.length === 0 || v.scopes.some((s) => FILL_SCOPES.includes(s)))
  );
  const ordered = [
    ...colors.filter((v) => v.collection === "theme"),
    ...colors.filter((v) => v.collection !== "theme"),
  ];
  return ordered.flatMap((v) => {
    const rgba = resolve(v.key);
    return rgba ? [{ key: v.key, name: v.name, rgba, uses: 0 }] : [];
  });
}

/** Each element's tag by node id; iterative, like the walk, so depth is no limit. */
function tagsOf(root: CaptureNode): Map<string, string> {
  const tags = new Map<string, string>();
  const stack = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    tags.set(node.id, node.semantic.tag);
    if (node.kind === "element") stack.push(...node.children);
  }
  return tags;
}

export function mapCapture(
  capture: Capture,
  available: FontRef[],
  options: PlanOptions = DEFAULT_IMPORT_OPTIONS,
  /** Missing family to the available family the user chose for it. */
  fontOverrides: Readonly<Record<string, string>> = {}
): LayerPlan {
  const { plan } = mapCaptureParts(capture, available, options, fontOverrides);
  // Keys pair layers across the captures of a merge; a plan on its own is finished.
  for (const op of plan.ops) delete op.nodeKey;
  return plan;
}

/**
 * A plan, and what its named components were made from, which a device merge takes beside the
 * plan to make them again across its frames (`DeviceEntry.components`). Null with components off
 * or none named. The input stays out of the plan, which crosses postMessage.
 */
/**
 * The page's root at its device's width, where only layers inside it reach past that width: a long
 * address that cannot wrap, a divider drawn wider. The walker gives the root the scrollable width,
 * which leaves the page at the device's width with an empty strip beside it. A page that is itself
 * laid out wider keeps its width.
 */
function deviceWide(
  root: CaptureNode,
  device: number,
  warn: (message: string) => void
): CaptureNode {
  const past = (node: CaptureNode) => node.box.x + node.box.w > device + 0.5;
  if (root.kind !== "element" || !(device > 0) || !past(root)) return root;
  const shown = root.children.filter((child) => child.visible);
  if (shown.length === 0 || shown.some(past)) return root;
  // The deepest layers that reach past and that nothing above them clips: what hangs over the edge.
  let count = 0;
  const stack: CaptureNode[] = [...shown];
  while (stack.length > 0) {
    const node = stack.pop() as CaptureNode;
    if (!node.visible) continue;
    const inside = node.kind === "element" ? node.children : [];
    if (past(node) && !inside.some((child) => child.visible && past(child))) count++;
    if (node.kind !== "element") continue;
    // What a layer clips does not widen the page.
    if (node.style.overflow.split(/\s+/).some((o) => o !== "" && o !== "visible")) continue;
    stack.push(...inside);
  }
  const wide = Math.round(root.box.w);
  warn(
    `The page is ${wide} px wide on the site, wider than its ${Math.round(device)} px device: ${count} ${
      count === 1 ? "layer reaches" : "layers reach"
    } past the frame.`
  );
  return { ...root, box: { ...root.box, w: device } };
}

export function mapCaptureParts(
  capture: Capture,
  available: FontRef[],
  options: PlanOptions = DEFAULT_IMPORT_OPTIONS,
  /** Missing family to the available family the user chose for it. */
  fontOverrides: Readonly<Record<string, string>> = {}
): { plan: LayerPlan; components: ComponentInput | null } {
  const ops: PlanOp[] = [];
  const fonts = new Map<string, FontRef>();
  const hashes = new Set<string>();
  const substituted = new Map<string, string>();
  const matches = new Map<string, ReturnType<typeof matchFont>>();
  const report: ImportReport = {
    nodes: 0,
    texts: 0,
    images: 0,
    placeholders: 0,
    downscaledImages: capture.assets.filter((a) => a.downscaledFrom).length,
    substitutedFonts: [] as { from: string; to: string }[],
    warnings: capture.warnings.map((w) => w.detail),
    components: 0,
    instances: 0,
  };

  const warned = new Set<string>();
  const warn = (message: string) => {
    if (warned.has(message)) return;
    warned.add(message);
    report.warnings.push(message);
  };

  const ignoredFilters = new Map<string, number>();
  // Boxes inside a rotated element are turned back first, so everything below reads local space.
  const pageRoot = deviceWide(unrotateTree(capture.root, warn), capture.source.viewport.w, warn);
  let scaledLayers = 0;
  let skewedLayers = 0;
  /** The rotation to apply to a layer, counting the scale and skew of its transform that are left out. */
  const rotationOf = (
    node: CaptureNode,
    keep = true
  ): { rotation: number } | Record<string, never> => {
    const motion = readMotion(node.transform);
    if (motion.scaled) scaledLayers++;
    if (motion.skewed) skewedLayers++;
    if (motion.rotation !== undefined && !keep) {
      warn("A rotation on the page's root layer was left out.");
      return {};
    }
    return motion.rotation === undefined ? {} : { rotation: motion.rotation };
  };

  const font = (family: string, weight: number, style: string): FontRef => {
    const italic = /italic|oblique/i.test(style);
    const key = `${family}\u0000${weight}\u0000${italic}`;
    let m = matches.get(key);
    if (!m) {
      m = matchFont(family, weight, italic, available);
      const chosen = Object.hasOwn(fontOverrides, family) ? fontOverrides[family] : undefined;
      if (m.substituted && chosen) {
        const o = matchFont(chosen, weight, italic, available);
        if (!o.substituted) m = o;
      }
      matches.set(key, m);
    }
    fonts.set(`${m.font.family}\u0000${m.font.style}`, m.font);
    const replaced = m.font.family.trim().toLowerCase() !== family.trim().toLowerCase();
    if ((m.substituted || replaced) && !substituted.has(family)) {
      substituted.set(family, `${m.font.family} ${m.font.style}`);
    }
    return m.font;
  };

  let fallbackFont: FontRef | undefined;
  const defaultFont = (): FontRef => {
    if (!fallbackFont) {
      const m = matchFont("Inter", 400, false, available);
      let chosen = m.font;
      if (m.substituted && available[0]) {
        chosen = { family: available[0].family, style: available[0].style };
        if (!substituted.has("Inter")) {
          substituted.set("Inter", `${chosen.family} ${chosen.style}`);
        }
      }
      fonts.set(`${chosen.family}\u0000${chosen.style}`, chosen);
      fallbackFont = chosen;
    }
    return fallbackFont;
  };

  // Token refs ride on ops and runs until the tokens are bound, then go.
  const layered = options.tokens && options.layers === true;

  const nameFor = (node: CaptureNode, peers: CaptureNode[]): string =>
    layerName(node, peers, { htmlNames: options.htmlNames });

  const mapText = (
    node: TextNode,
    parent: string,
    x: number,
    y: number,
    peers: CaptureNode[],
    clip?: PlanRgb
  ): PlanOp | null => {
    const len = node.text.length;
    if (len === 0) return null;
    const refs = layered ? node.tokenRefs : undefined;
    // Clipped text shows its background's color, not the one its color ref names.
    const clippedRefs = refs && clip ? { ...refs, color: undefined } : refs;
    const valid: PlanRun[] = [];
    for (const r of node.runs) {
      const start = Math.max(0, Math.min(r.start, len));
      const end = Math.max(0, Math.min(r.end, len));
      if (!(end > start)) continue;
      const href = options.hyperlinks ? linkTarget(r.href) : undefined;
      valid.push({
        start,
        end,
        fontName: font(r.family, r.weight, r.style),
        fontSize: r.size,
        lineHeight: r.lineHeight,
        letterSpacing: r.letterSpacing,
        // Text clipped to a background is transparent; it takes the background's one color.
        color: clip && r.color.a === 0 ? clip : rgb(r.color),
        opacity: clip && r.color.a === 0 ? 1 : r.color.a,
        decoration: mapDecoration(r.decoration),
        textCase: mapCase(r.transform),
        ...(href ? { href } : {}),
        ...(refs ? { refs: clip && r.color.a === 0 ? clippedRefs : refs } : {}),
      });
    }
    // Cover the whole string with no gaps or overlaps: the applier sets every
    // range, so uncovered text would have no listed font.
    valid.sort((a, b) => a.start - b.start);
    const seed = node.runs[0];
    const filler = (start: number, end: number): PlanRun => ({
      start,
      end,
      fontName: defaultFont(),
      fontSize: seed?.size ?? 16,
      lineHeight: seed?.lineHeight ?? null,
      letterSpacing: seed?.letterSpacing ?? 0,
      color: seed ? (clip && seed.color.a === 0 ? clip : rgb(seed.color)) : { r: 0, g: 0, b: 0 },
      opacity: seed ? (clip && seed.color.a === 0 ? 1 : seed.color.a) : 1,
      decoration: seed ? mapDecoration(seed.decoration) : "NONE",
      textCase: seed ? mapCase(seed.transform) : "ORIGINAL",
      ...(refs ? { refs: seed && clip && seed.color.a === 0 ? clippedRefs : refs } : {}),
    });
    const runs: PlanRun[] = [];
    let cursor = 0;
    for (const r of valid) {
      const start = Math.max(r.start, cursor);
      if (r.end <= start) continue;
      if (start > cursor) runs.push(filler(cursor, start));
      runs.push({ ...r, start });
      cursor = r.end;
    }
    if (cursor < len) runs.push(filler(cursor, len));
    report.texts++;
    // The captured box is the glyph box; a fixed Figma line height starts at the top of the line
    // box, half the leading higher, and the line box is what auto layout stacks.
    const leading = textLeading(node);
    return {
      op: "text",
      id: node.id,
      parent,
      name: nameFor(node, peers),
      x,
      y: y - leading,
      w: node.box.w,
      h: node.box.h + 2 * leading,
      text: node.text,
      runs,
      align: mapAlign(dominantAlign(node.runs)),
      wrap: node.lines.length > 1,
      lineCount: Math.max(node.lines.length, 1),
    };
  };

  const placeholder = (
    node: CaptureNode,
    parent: string,
    x: number,
    y: number,
    label: string,
    peers: CaptureNode[]
  ): PlanOp => {
    report.placeholders++;
    if (readMotion(node.transform).rotation !== undefined) {
      warn("A rotation on a placeholder was left out.");
    }
    return {
      op: "placeholder",
      id: node.id,
      parent,
      name: nameFor(node, peers),
      x,
      y,
      w: node.box.w,
      h: node.box.h,
      opacity: node.opacity,
      label,
    };
  };

  // Iterative pre-order walk: parents always come before their children, and
  // no recursion limit applies however deep the capture is.
  // `outer` differs from `node` when wrappers collapsed: it is what the parent laid out.
  type Item = {
    node: CaptureNode;
    outer: CaptureNode;
    parent: ElementNode | null;
    parentId: string | null;
    parentLayout: PlanLayout | null;
    siblings: Siblings | undefined;
    /** What the parent's children turned into, for numbering repeated items. */
    peers: CaptureNode[];
    /** The color for transparent text, from an ancestor with `background-clip: text`. */
    clip?: PlanRgb;
  };
  const stack: Item[] = [
    {
      node: pageRoot,
      outer: pageRoot,
      parent: null,
      parentId: null,
      parentLayout: null,
      siblings: undefined,
      peers: [],
    },
  ];
  while (stack.length > 0) {
    const { node, outer, parent, parentId, parentLayout, siblings, peers, clip } =
      stack.pop() as Item;
    // visibility:hidden on a parent does not hide visible children, so an
    // invisible element with children stays as an unpainted frame.
    const hidden = !node.visible;
    if (hidden && !(node.kind === "element" && node.children.length > 0)) continue;
    const x = node.box.x - (parent?.box.x ?? 0);
    const y = node.box.y - (parent?.box.y ?? 0);
    let op: PlanOp | null = null;
    const childLayout =
      parent && parentLayout && parentLayout.mode !== "NONE"
        ? inferChildLayout(outer, parentLayout, parent, node, siblings)
        : undefined;

    switch (node.kind) {
      case "element": {
        const s = node.style;
        let childClip = clip;
        if (clipsToText(s)) {
          const clipped = clippedTextColor(s);
          if (clipped) {
            childClip = clipped.color;
            warn(clipped.warning);
          }
        }
        const inferred = inferLayout(
          node,
          node.children,
          parentLayout ? { parent: parentLayout } : {}
        );
        const layout: PlanLayout = options.autoLayout
          ? settle(inferred, childLayout)
          : { mode: "NONE" };
        // The import root is not turned: Figma places the import.
        const turn = rotationOf(node, parent !== null);
        op = {
          op: "frame",
          id: node.id,
          parent: parentId,
          name: nameFor(node, peers),
          x,
          y,
          w: node.box.w,
          h: node.box.h,
          fills: hidden ? [] : mapFills(s, node.box, hashes, warn),
          strokes: hidden ? null : mapStroke(s.borders),
          // [topLeft, topRight, bottomRight, bottomLeft], as the walker emits.
          radius: [...s.borderRadius] as [number, number, number, number],
          opacity: node.opacity,
          effects: hidden ? [] : mapEffects(s, ignoredFilters),
          clips: s.overflow.split(/\s+/).some((o) => o !== "" && o !== "visible"),
          layout,
          ...turn,
          childCount: 0, // known once the walk has seen what the children turn into
          ...(layered && node.tokenRefs ? { refs: node.tokenRefs } : {}),
        };
        const children = visualOrder(node, node.children, layout);
        const repeated = repeatedItems(children);
        const around =
          layout.mode === "HORIZONTAL" || layout.mode === "VERTICAL"
            ? siblingsOf(node.children, layout.mode === "HORIZONTAL")
            : undefined;
        const targets = new Map(
          node.children.map((child) => [child, collapseTarget(child, repeated)])
        );
        // Numbered in document order, as paint order is no order a reader sees.
        const numbered = [...targets.values()];
        for (let i = children.length - 1; i >= 0; i--) {
          const child = children[i] as CaptureNode;
          stack.push({
            node: targets.get(child) as CaptureNode,
            outer: child,
            parent: node,
            parentId: node.id,
            parentLayout: layout,
            siblings: around,
            peers: numbered,
            clip: childClip,
          });
        }
        break;
      }
      case "text":
        op = mapText(node, parentId as string, x, y, peers, clip);
        break;
      case "image":
        if (node.assetHash) {
          hashes.add(node.assetHash);
          report.images++;
          op = {
            op: "image",
            id: node.id,
            parent: parentId as string,
            name: nameFor(node, peers),
            x,
            y,
            w: node.box.w,
            h: node.box.h,
            hash: node.assetHash,
            fit: imageFit(node.fit),
            opacity: node.opacity,
            radius: [...node.borderRadius] as [number, number, number, number],
            strokes: mapStroke(node.borders),
            ...rotationOf(node),
            ...(layered && node.tokenRefs ? { refs: node.tokenRefs } : {}),
          };
        } else {
          op = placeholder(
            node,
            parentId as string,
            x,
            y,
            node.sourceUrl ?? node.semantic.alt ?? "Image",
            peers
          );
        }
        break;
      case "svg":
        // Markup that was left out of the capture has nothing to rebuild.
        op =
          node.markup === ""
            ? placeholder(node, parentId as string, x, y, "SVG", peers)
            : {
                op: "svg",
                id: node.id,
                parent: parentId as string,
                name: nameFor(node, peers),
                x,
                y,
                w: node.box.w,
                h: node.box.h,
                markup: node.markup,
                opacity: node.opacity,
                clips:
                  node.overflow === undefined ||
                  node.overflow.split(/\s+/).some((o) => o !== "" && o !== "visible"),
                ...rotationOf(node),
              };
        break;
      case "placeholder":
        op = placeholder(
          node,
          parentId as string,
          x,
          y,
          node.sourceUrl ? `${node.placeholderKind}: ${node.sourceUrl}` : node.placeholderKind,
          peers
        );
        break;
    }
    if (op) ops.push(childLayout ? { ...op, childLayout } : op);
  }

  const childCounts = new Map<string, number>();
  for (const { parent } of ops) {
    if (parent !== null) childCounts.set(parent, (childCounts.get(parent) ?? 0) + 1);
  }
  for (const op of ops) {
    if (op.op === "frame") op.childCount = childCounts.get(op.id) ?? 0;
  }

  report.nodes = ops.length;
  report.substitutedFonts = [...substituted].map(([from, to]) => ({ from, to }));
  // The page in its other theme, planned once: binding reads it to break a Light tie between
  // theme roles, and the dark pass below lays it on the ops.
  const darkPair = options.darkPair;
  const darkPlan =
    darkPair && options.tokens && options.layers
      ? mapCaptureParts(darkPair, available, DARK_OPTIONS(options)).plan
      : undefined;
  let twins: Map<string, PlanOp> | undefined;
  if (darkPlan) {
    const darkByKey = new Map<string, PlanOp>();
    for (const op of darkPlan.ops) if (op.nodeKey !== undefined) darkByKey.set(op.nodeKey, op);
    const lightKeys = keysOf(capture.root);
    twins = new Map();
    for (const op of ops) {
      const key = lightKeys.get(op.id);
      const twin = key === undefined ? undefined : darkByKey.get(key);
      if (twin) twins.set(op.id, twin);
    }
  }
  const tokens = extractTokens(capture, ops, options, report, twins);
  for (const op of ops) {
    delete op.refs;
    if (op.op === "text") for (const r of op.runs) delete r.refs;
  }
  // The page in its other theme: what differs there becomes Color Mode values, before components
  // are found, so occurrences that differ alike still join.
  let pairStates: ((patches: Map<string, StatePatches>) => void) | undefined;
  if (options.darkPair && tokens.layers) {
    const {
      added,
      states,
      hashes: darkHashes,
    } = pairTheme(
      ops,
      capture,
      options.darkPair,
      tokens.layers,
      // With their element keys, which a finished plan drops.
      (dark) => darkPlan ?? mapCaptureParts(dark, available, DARK_OPTIONS(options)).plan,
      warn
    );
    pairStates = states;
    for (const hash of darkHashes) hashes.add(hash);
    for (const op of added) {
      if (op.op !== "text") continue;
      for (const r of op.runs)
        fonts.set(`${r.fontName.family}\u0000${r.fontName.style}`, r.fontName);
    }
  }
  if (tokens.spacingOver) {
    report.warnings.push(
      `Only 200 spacing values became variables; ${tokens.spacingOver} more stayed ${tokens.spacingOver === 1 ? "a plain value" : "plain values"}.`
    );
  }
  if (tokens.spacingRem) {
    report.warnings.push(
      "Spacing variables in rem assume a 16 px root font size; values on another root stay plain."
    );
  }
  if (ignoredFilters.size > 0) {
    const names = [...ignoredFilters].map(([name, n]) => `${name} (${n})`).join(", ");
    report.warnings.push(`These filters have no Figma equivalent and were left out: ${names}.`);
  }
  if (scaledLayers > 0) {
    warn(
      `Scale in a CSS transform was left out on ${scaledLayers} layer${scaledLayers === 1 ? "" : "s"}.`
    );
  }
  if (skewedLayers > 0) {
    warn(
      `Skew in a CSS transform was left out on ${skewedLayers} layer${skewedLayers === 1 ? "" : "s"}; any rotation was kept.`
    );
  }
  if (options.links) addLinks(pageRoot, ops);
  if (options.a11y) addA11y(pageRoot, ops, capture.source.url);
  let finished = ops;
  let input: ComponentInput | null = null;
  if (options.components) {
    let lostHovers = 0;
    const named = namedOf(pageRoot);
    // Before the patches: a disabled occurrence's own opacity comes off its layers first.
    if (options.hoverComponents) foldDisabled(pageRoot, ops, named);
    const hovers = options.hoverComponents
      ? statePatches(
          pageRoot,
          ops,
          () => {
            lostHovers++;
          },
          stateColors(tokens)
        )
      : undefined;
    // A state's colours follow Dark as the layers' own do.
    if (hovers && pairStates) pairStates(hovers);
    const sources = capture.language !== undefined;
    const tags = tagsOf(pageRoot);
    const sets = extractVariantSets(ops, named, hovers, sources);
    const found = extractComponents(sets.ops, tags, hovers, sources);
    finished = found.ops;
    if (options.links || options.a11y) dropMainLinks(finished);
    const variants = sets.ops.filter((op) => op.op === "frame" && op.component).length;
    report.components = found.components + variants;
    report.instances = found.instances;
    const lines = componentLines(sets);
    for (const line of lines) warn(line);
    if (options.hoverComponents) for (const line of stateLines(pageRoot, finished)) warn(line);
    // Whether an occurrence was disabled is on its instance now; a plain layer keeps its look.
    finished = settleDisabled(finished);
    if (named.size > 0) {
      const made = { sets: sets.sets, plain: sets.plain };
      input = { ops, named, tags, ...(hovers ? { hovers } : {}), sources, lines, ...made };
    }
    const hoverCapped = (sets.hoverCapped ?? 0) + (found.hoverCapped ?? 0);
    const hoverSwapped = (sets.hoverSwapped ?? 0) + (found.hoverSwapped ?? 0);
    if (hoverCapped > 0) {
      warn(
        `State changes on ${hoverCapped} component${hoverCapped === 1 ? "" : "s"} were cut off at ${MAX_HOVER_PATCHES} layers each.`
      );
    }
    if (lostHovers > 0) {
      warn(
        `State changes on ${lostHovers} layer${lostHovers === 1 ? "" : "s"} have no place in Figma and were left out.`
      );
    }
    if (hoverSwapped > 0) {
      warn(
        `State changes on ${hoverSwapped} layer${hoverSwapped === 1 ? "" : "s"} inside a swapped component were left out.`
      );
    }
  }
  const plan = {
    ops: finished,
    tokens,
    fonts: [...fonts.values()],
    assetHashes: [...hashes],
    report,
  };
  // Each op takes its node's key, for a device merge to pair layers across widths by.
  const keys = new Map<string, string>();
  const pending: CaptureNode[] = [capture.root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.key !== undefined) keys.set(node.id, node.key);
    if ("children" in node) pending.push(...node.children);
  }
  if (keys.size > 0) {
    for (const op of [...plan.ops, ...(input?.ops ?? [])]) {
      const key = keys.get(op.id);
      if (key !== undefined) op.nodeKey = key;
    }
  }
  return { plan, components: input };
}

export function batchOps(ops: PlanOp[], size = 50): PlanOp[][] {
  const n = Number.isInteger(size) && size > 0 ? size : 50;
  const out: PlanOp[][] = [];
  for (let i = 0; i < ops.length; i += n) out.push(ops.slice(i, i + n));
  return out;
}

export type MissingFont = { family: string; nearest: string };

/** The families a plan had to replace, each with the family it was replaced by. */
export function missingFonts(report: ImportReport, available: FontRef[]): MissingFont[] {
  return report.substitutedFonts.map(({ from, to }) => ({
    family: from,
    nearest: available.find((f) => `${f.family} ${f.style}` === to)?.family ?? to,
  }));
}

/**
 * Puts each recorded link on the layer it became: an `<a href>` element's frame, and a text's first
 * linked run, unless the nearest linked layer above it links to the same address already.
 */
function addLinks(root: CaptureNode, ops: PlanOp[]): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  const linkOf = new Map<string, string>();
  // An element that became no layer of its own, such as an `<a>` collapsed into its only child,
  // passes its link down to the layers that stand for it.
  const pending: { node: CaptureNode; inherited?: string }[] = [{ node: root }];
  for (let at = pending.pop(); at; at = pending.pop()) {
    const { node, inherited } = at;
    if (node.kind === "element") {
      const href = node.semantic.href ?? inherited;
      if (href && byId.has(node.id)) linkOf.set(node.id, href);
      const down = byId.has(node.id) ? undefined : href;
      for (const child of node.children) pending.push({ node: child, inherited: down });
    } else if (node.kind === "text") {
      const href = node.runs.find((r) => r.href)?.href ?? inherited;
      if (href) linkOf.set(node.id, href);
    } else if (inherited) {
      linkOf.set(node.id, inherited);
    }
  }
  if (linkOf.size === 0) return;
  for (const op of ops) {
    const link = linkOf.get(op.id);
    if (!link) continue;
    let above = op.parent === null ? undefined : byId.get(op.parent);
    for (let depth = 0; above && !above.link && depth < 1024; depth++) {
      above = above.parent === null ? undefined : byId.get(above.parent);
    }
    if (above?.link !== link) op.link = link;
  }
}

/** A main is made once for every instance, so the links its layers came with are not its own. */
export function dropMainLinks(ops: PlanOp[]): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  const inMain = new Map<string, boolean>();
  const isIn = (op: PlanOp): boolean => {
    const known = inMain.get(op.id);
    if (known !== undefined) return known;
    const parent = op.parent === null ? undefined : byId.get(op.parent);
    const found =
      op.op === "frame" && op.component !== undefined ? true : parent ? isIn(parent) : false;
    inMain.set(op.id, found);
    return found;
  };
  for (const op of ops) {
    if (!isIn(op)) continue;
    delete op.link;
    delete op.a11y;
    if (op.op === "instance") {
      delete op.links;
      delete op.a11yAt;
    }
  }
}
