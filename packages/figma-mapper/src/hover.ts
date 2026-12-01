import type { CaptureNode, ElementNode } from "@repo/capture-schema";
import type { PlanColor, PlanEffect, PlanOp, PlanPaint, PlanRgb, PlanRun } from "./plan";

type Color = { r: number; g: number; b: number; a: number };
/** What one state changes on an element, as the capture gives it. */
type Look = NonNullable<NonNullable<ElementNode["states"]>["focus"]>;
/** The states a component variant can have beside Default. */
export type State = "hover" | "focus" | "disabled";
export const STATES: State[] = ["hover", "focus", "disabled"];

/** A patch before it has a place in a definition. */
export type HoverPatch = {
  fills?: PlanPaint[];
  strokeColor?: Color;
  /** The token `strokeColor` binds to, where it follows the mode (the dark pass). */
  strokeColorKey?: string;
  opacity?: number;
  effects?: PlanEffect[];
  textColor?: Color;
  /** The token `textColor` binds to, where it follows the mode. */
  textColorKey?: string;
  ranges?: [number, number][];
  /** The color text inherits at rest, so `ranges` can be found again in another text. */
  resting?: Color;
  decoration?: PlanRun["decoration"];
  /** A ring drawn with `outline`; its offset can't be shown. */
  outline?: { color: Color; width: number; offset: number };
  /** The token the outline's colour binds to, where it follows the mode. */
  outlineColorKey?: string;
};

/** What each state changes on one layer. */
export type StatePatches = Partial<Record<State, HoverPatch>>;

const rgb = (c: Color): PlanRgb => ({ r: c.r, g: c.g, b: c.b });
const sameColor = (p: Color, q: Color) => p.r === q.r && p.g === q.g && p.b === q.b && p.a === q.a;

function decorationOf(css: string): PlanRun["decoration"] {
  if (css.includes("underline")) return "UNDERLINE";
  if (css.includes("line-through")) return "STRIKETHROUGH";
  return "NONE";
}

const hasBorder = ({ borders }: ElementNode["style"]) =>
  Object.values(borders).some((b) => b.width > 0 && !/^(none|hidden)$/.test(b.style));

const cssRgb = ({ r, g, b }: Color) =>
  `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;

const SHADOWS = new Set<PlanEffect["type"]>(["DROP_SHADOW", "INNER_SHADOW"]);

/** How far a state's colour may be from a token's, per channel, to be that token: 8-bit rounding. */
const TOKEN_EPSILON = 1.5 / 255;

/**
 * The fill a state paints: bound to the colour token it is, as `hover:bg-accent` is accent, so it
 * follows the theme as the resting fill does; else the colour as captured.
 *
 * Only a token of the same alpha binds: measured in Figma, a bound fill's opacity is always 1, so
 * `hover:bg-primary/90` would lose its 90 %; it stays the captured colour. The token the layer rests
 * on wins; otherwise one only, as two tokens of one value (primary and foreground in shadcn's Light)
 * differ in other modes, and guessing would give the wrong one there.
 */
function stateFill(bg: Color, colors: PlanColor[], resting: string | undefined): PlanPaint {
  const plain: PlanPaint = { type: "SOLID", color: rgb(bg), opacity: bg.a };
  const near = (c: PlanColor) =>
    Math.abs(c.rgba.r - bg.r) <= TOKEN_EPSILON &&
    Math.abs(c.rgba.g - bg.g) <= TOKEN_EPSILON &&
    Math.abs(c.rgba.b - bg.b) <= TOKEN_EPSILON &&
    Math.abs(c.rgba.a - bg.a) <= TOKEN_EPSILON;
  const found = colors.filter(near);
  const token = found.find((c) => c.key === resting) ?? (found.length === 1 ? found[0] : undefined);
  if (!token) return plain;
  return { type: "SOLID", color: rgb(token.rgba), opacity: token.rgba.a, colorKey: token.key };
}

function boxPatch(
  node: ElementNode,
  hover: Look,
  op: PlanOp,
  onLost: () => void,
  colors: PlanColor[]
): HoverPatch {
  const patch: HoverPatch = {};
  const { style } = node;
  // Against the layer as planned: a disabled occurrence's own opacity may have been taken off it.
  const resting = "opacity" in op ? op.opacity : node.opacity;
  if (hover.opacity !== undefined && hover.opacity !== resting) patch.opacity = hover.opacity;
  if (op.op !== "frame") return patch;
  if (hover.outline && hover.outline.width > 0 && hover.outline.color.a > 0) {
    const { color, width, offset } = hover.outline;
    patch.outline = { color, width, offset };
  }

  const clipped = (style.backgroundClip ?? "").split(/[\s,]+/).includes("text");
  const bg = hover.backgroundColor;
  if (bg && !clipped && !sameColor(bg, style.backgroundColor)) {
    // The background color is the lowest fill, and only there when it was painted at all.
    const rest = style.backgroundColor.a > 0 ? op.fills.slice(1) : op.fills;
    const lowest = op.fills[0];
    const resting = lowest?.type === "SOLID" ? lowest.colorKey : undefined;
    const solid = stateFill(bg, colors, resting);
    patch.fills = bg.a > 0 ? [solid, ...rest] : rest;
  }

  const stroke = op.strokes;
  const edge = hover.borderColor;
  if (edge && stroke && !sameColor(edge, { ...stroke.color, a: stroke.opacity })) {
    patch.strokeColor = edge;
  } else if (edge && !stroke && hasBorder(style)) {
    // A border that paints nothing at rest has no stroke for a patch to recolor.
    onLost();
  }

  if (hover.boxShadows) {
    const shadows = hover.boxShadows.map(
      (s): PlanEffect => ({
        type: s.inset ? "INNER_SHADOW" : "DROP_SHADOW",
        color: { ...rgb(s.color), a: s.color.a },
        offset: { x: s.x, y: s.y },
        radius: s.blur,
        spread: s.spread,
      })
    );
    const effects = [...shadows, ...op.effects.filter((e) => !SHADOWS.has(e.type))];
    if (JSON.stringify(effects) !== JSON.stringify(op.effects)) patch.effects = effects;
  }
  return patch;
}

type Inherited = { color?: Color; resting?: Color; decoration?: string };

/** The ranges of runs colored `resting`, or all runs when it is unknown, that are not `color` yet. */
export function inheritedRanges(
  runs: Extract<PlanOp, { op: "text" }>["runs"],
  color: Color,
  resting: Color | undefined
): [number, number][] {
  const ranges: [number, number][] = [];
  for (const run of runs) {
    const at = { ...run.color, a: run.opacity };
    if (resting && !sameColor(at, resting)) continue;
    if (sameColor(at, color)) continue;
    const last = ranges.at(-1);
    if (last && last[1] === run.start) last[1] = run.end;
    else ranges.push([run.start, run.end]);
  }
  return ranges;
}

/** What each state changes, per op id: `hoverPatches` for each, joined by layer. */
export function statePatches(
  root: CaptureNode,
  ops: PlanOp[],
  onLost: () => void = () => {},
  /** The page's colour tokens, which a state's background binds to when it is one. */
  colors: PlanColor[] = []
): Map<string, StatePatches> {
  const out = new Map<string, StatePatches>();
  for (const state of STATES) {
    for (const [id, patch] of hoverPatches(root, ops, onLost, state, colors)) {
      out.set(id, { ...out.get(id), [state]: patch });
    }
  }
  return out;
}

/**
 * What a state (`:hover` unless said) changes, per op id, compared with the look the plan already
 * has. A color or decoration on an element in the state reaches the text below it, until a deeper
 * element sets its own. What a holder sets is kept below. `onLost` hears of each layer a state
 * changes that no patch can reach.
 */
export function hoverPatches(
  root: CaptureNode,
  ops: PlanOp[],
  onLost: () => void = () => {},
  state: State = "hover",
  colors: PlanColor[] = []
): Map<string, HoverPatch> {
  const byId = new Map(ops.map((op) => [op.id, op]));
  const out = new Map<string, HoverPatch>();
  const stack: { node: CaptureNode; inherited: Inherited }[] = [{ node: root, inherited: {} }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node } = at;
    let { inherited } = at;
    const op = byId.get(node.id);
    if (node.kind === "element") {
      // A file captured before `states` holds its hover as `hover`.
      const hover = node.states?.[state] ?? (state === "hover" ? node.hover : undefined);
      if (hover) {
        inherited = {
          color: hover.color ?? inherited.color,
          resting: hover.color ? hover.restingColor : inherited.resting,
          decoration: hover.decoration ?? inherited.decoration,
        };
        const patch = op ? boxPatch(node, hover, op, onLost, colors) : {};
        if (Object.keys(patch).length > 0) out.set(node.id, patch);
      }
      for (const child of node.children) stack.push({ node: child, inherited });
    } else if (node.kind === "text" && op?.op === "text") {
      const patch: HoverPatch = {};
      const color = inherited.color;
      if (color) {
        const ranges = inheritedRanges(op.runs, color, inherited.resting);
        if (ranges.length > 0) {
          patch.textColor = color;
          patch.ranges = ranges;
          if (inherited.resting) patch.resting = inherited.resting;
        }
      }
      if (inherited.decoration !== undefined) {
        const decoration = decorationOf(inherited.decoration);
        if (node.runs.some((r) => decorationOf(r.decoration) !== decoration)) {
          patch.decoration = decoration;
        }
      }
      if (Object.keys(patch).length > 0) out.set(node.id, patch);
    } else if (node.kind === "svg" && inherited.color) {
      // Colors are written out in the markup, so a vector drawn in the resting color keeps it.
      const { resting } = inherited;
      if (!resting || node.markup.includes(cssRgb(resting))) onLost();
    }
  }
  return out;
}
