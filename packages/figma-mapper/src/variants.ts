import type { CaptureComponent } from "@repo/capture-schema";
import {
  bareTag,
  buildForest,
  type Component,
  definition,
  flatten,
  type HoverNotes,
  hugged,
  nodeAt,
  ownLook,
  placement,
  rewraps,
  rootSize,
  TOKENS,
  type Tree,
  uncoloured,
} from "./components";
import type { StatePatches } from "./hover";
import type { PlanComponentProperty, PlanOp, PlanPaint, PlanPropertyValues } from "./plan";
import type { Joiner, LayoutValue, Placed } from "./responsive";

/** A component the page's code or a shadcn marker named, as the capture holds it. */
export type FoundComponent = CaptureComponent;

export type VariantSet = {
  name: string;
  variants: number;
  properties: string[];
  /** Only shadcn markers named it, with no code behind them. */
  markers?: true;
  /** A part the site's pages repeat, which the site's own line reports. */
  site?: true;
};

type FrameOp = Extract<PlanOp, { op: "frame" }>;
type SvgOp = Extract<PlanOp, { op: "svg" }>;

/**
 * Looks of nodes below an occurrence's root, for one set: its children's sets are settled. `norm`
 * is what each op compares as.
 */
type Looks = {
  intern: (text: string) => number;
  inner: Map<Tree, number>;
  norm: (op: PlanOp) => PlanOp;
  /** Leaves out the size of every layer a Breakpoint variable can size. */
  sizeless: boolean;
};

function newLooks(norm: (op: PlanOp) => PlanOp = (op) => op, sizeless = false): Looks {
  const interned = new Map<string, number>();
  const intern = (text: string): number => {
    let n = interned.get(text);
    if (n === undefined) {
      n = interned.size + 1;
      interned.set(text, n);
    }
    return n;
  };
  return { intern, inner: new Map(), norm, sizeless };
}

const BOUND = (key: string) => `bound:${key}`;

/**
 * An op with each value a token that switches by Breakpoint binds replaced by the token's key, for
 * comparing occurrences on two devices: such a token holds each device's value, so the same key is
 * the same look, and a plain value or another token's is not. Any other value compares as it is.
 * Keys are a merge's, so a text style joined across devices is one key.
 */
function bound(op: PlanOp, switches: (key: string) => boolean): PlanOp {
  const out: Record<string, unknown> = { ...op };
  const by = (key: string | undefined): key is string => key !== undefined && switches(key);
  const paint = (p: PlanPaint): unknown => {
    if (p.type === "SOLID" && by(p.colorKey)) return { ...p, color: BOUND(p.colorKey) };
    return p;
  };
  if ("fills" in op) out.fills = op.fills.map(paint);
  if ("strokes" in op && op.strokes && by(op.strokes.colorKey)) {
    out.strokes = { ...op.strokes, color: BOUND(op.strokes.colorKey) };
  }
  if ("radiusKeys" in op && op.radiusKeys) {
    const keys = op.radiusKeys;
    out.radius = op.radius.map((r, i) => (by(keys[i]) ? BOUND(keys[i]) : r));
  }
  if (op.op === "frame") {
    const { layout } = op;
    if (layout.mode !== "NONE" && layout.spacingKeys) {
      const keys = layout.spacingKeys;
      const next: Record<string, unknown> = {
        ...layout,
        padding: layout.padding.map((n, i) => {
          const key = keys.padding?.[i];
          return by(key) ? BOUND(key) : n;
        }),
      };
      for (const field of ["itemSpacing", "counterSpacing", "rowGap", "columnGap"] as const) {
        const key = keys[field];
        if (by(key) && field in layout) next[field] = BOUND(key);
      }
      out.layout = next;
    }
  }
  if (op.op === "text") {
    out.runs = op.runs.map((r) => ({
      ...r,
      ...(by(r.colorKey) ? { color: BOUND(r.colorKey) } : {}),
      ...(by(r.styleKey)
        ? {
            fontSize: BOUND(r.styleKey),
            lineHeight: BOUND(r.styleKey),
            letterSpacing: BOUND(r.styleKey),
          }
        : {}),
    }));
  }
  return out as PlanOp;
}

/** How a child sits in its parent, where a row's label may keep to one line or wrap alike. */
function placed(child: Tree, parent: Tree): string {
  const { childLayout } = child.op;
  if (!rewraps(child) || !childLayout) return placement(child, parent);
  const op = { ...child.op, childLayout: { ...childLayout, sizingH: "FIXED" as const } };
  return `rewraps:${placement({ ...child, op }, parent)}`;
}

/** What a label that wraps again leaves out of its own look. */
const wrapped = (node: Tree): string[] => (rewraps(node) ? ["w", "h", "wrap", "lineCount"] : []);

/**
 * Whether a layer in a main can take its size from a variable. A text's size is its lines'. A
 * nested component can: its instance in the main binds the size, and shows each Breakpoint mode's
 * value inside the outer component's instances (measured in Figma).
 */
const sizable = (node: Tree) => node.op.op !== "text";

/** What a layer a variable can size leaves out of a look without sizes. */
const unsized = (node: Tree, looks: Looks): string[] =>
  looks.sizeless && sizable(node) ? ["w", "h"] : [];

/** What a child adds to its parent's look: an occurrence of a set reads as that set, any variant. */
function childLook(child: Tree, parent: Tree, looks: Looks): string {
  if (child.component) {
    // Without sizes it is its set alone: a variable can hold the size it is fixed at.
    const tag = looks.sizeless
      ? `tag:${child.component.tag}:`
      : bareTag(child.component.tag, child);
    return `${placed(child, parent)}${tag}`;
  }
  return `${placed(child, parent)}${innerLook(child, looks)}`;
}

/**
 * Sizes an instance lays out again: what the layer hugs, what fills its parent, and the height of a
 * text that hugs its lines. Figma cannot resize a layer inside an instance, so any other size
 * compares.
 */
function follows(op: PlanOp): string[] {
  const { sizingH, sizingV } = op.childLayout ?? {};
  return [
    ...hugged(op),
    ...(sizingH === "FILL" ? ["w"] : []),
    ...(sizingV === "FILL" ? ["h"] : []),
    ...(op.op === "text" && sizingV === "HUG" ? ["h", "lineCount"] : []),
  ];
}

/** As the structural signature, without text, image hashes or token keys; iterative, for depth. */
function innerLook(top: Tree, looks: Looks): number {
  const order: Tree[] = [];
  const stack = [top];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (looks.inner.has(node)) continue;
    order.push(node);
    for (const child of node.children) if (!child.component) stack.push(child);
  }
  // Backwards, every child comes before its parent.
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i] as Tree;
    const below = node.children.map((c) => childLook(c, node, looks)).join(",");
    const skip = [...follows(node.op), ...wrapped(node), ...unsized(node, looks)];
    const own = ownLook(looks.norm(node.op), skip, TOKENS);
    looks.inner.set(node, looks.intern(`${own}|${below}`));
  }
  return looks.inner.get(top) as number;
}

/** The root's svg child, the button's icon. */
const iconOf = (node: Tree): Tree | undefined => node.children.find((c) => c.op.op === "svg");

/**
 * An occurrence's look. Its icon's markup is a property, so it never counts; `bare` leaves the icon
 * out altogether, for an occurrence that has none. An instance can take any size its main's auto
 * layout allows, so only `sized` compares that.
 */
function rootLook(node: Tree, looks: Looks, bare: boolean, sized = false): string {
  const icon = iconOf(node);
  const below = node.children.flatMap((c) => {
    if (c !== icon) return [childLook(c, node, looks)];
    if (bare) return [];
    // Its size compares: Figma cannot resize a layer inside an instance.
    const skip = ["markup", ...unsized(c, looks)];
    return [`${placed(c, node)}${ownLook(looks.norm(c.op), skip, TOKENS)}`];
  });
  return `${rootOwn(node, looks, sized)}|${below.join(",")}`;
}

const paintLook = (paint: PlanPaint | undefined) =>
  JSON.stringify(paint, (key, value) => (TOKENS.has(key) ? undefined : value));

/** Whether `fills` are all of `under` with more on top: another base colour is another variant's. */
const drawnOver = (fills: PlanPaint[], under: PlanPaint[]) =>
  under.length > 0 &&
  fills.length > under.length &&
  under.every((paint, i) => paintLook(paint) === paintLook(fills[i]));

/**
 * `op` as its variant `like` in what Figma keeps on an instance, with the tokens: what a tuned
 * occurrence's root would be as its variant's. That is its padding and effects, fills it draws over
 * the variant's own, its clipping, a side it hugs and a width of its own. A side both hug moves by
 * the padding's change; one the variant alone fixes is the variant's size; and a width the variant
 * alone hugs has no size to compare. A height of its own is another size of button, so it stays.
 */
function rootLike(op: PlanOp, like: PlanOp): PlanOp {
  if (op.op !== "frame" || like.op !== "frame") return op;
  if (op.layout.mode === "NONE" || like.layout.mode === "NONE") return op;
  const [top, right, bottom, left] = op.layout.padding;
  const [t, r, b, l] = like.layout.padding;
  const { padding: _own, ...gaps } = op.layout.spacingKeys ?? {};
  const keys = {
    ...gaps,
    ...(like.layout.spacingKeys?.padding ? { padding: like.layout.spacingKeys.padding } : {}),
  };
  const { spacingKeys: _keys, ...layout } = op.layout;
  const { effectStyleKey: _style, ...rest } = op;
  const hugs = hugged(op);
  const theirs = hugged(like);
  // A grid has no side that hugs, and none to take from.
  const stack =
    like.layout.mode === "HORIZONTAL" || like.layout.mode === "VERTICAL" ? like.layout : undefined;
  const fixed = stack ? hugs.filter((side) => !theirs.includes(side)) : [];
  const ownWidth = !hugs.includes("w") && theirs.includes("w");
  const size = (side: "w" | "h", change: number) =>
    fixed.includes(side) ? like[side] : hugs.includes(side) ? op[side] + change : op[side];
  return {
    ...rest,
    w: size("w", l + r - (left + right)),
    h: size("h", t + b - (top + bottom)),
    fills: drawnOver(op.fills, like.fills) ? like.fills : op.fills,
    clips: like.clips,
    effects: like.effects,
    ...(like.effectStyleKey !== undefined ? { effectStyleKey: like.effectStyleKey } : {}),
    layout: {
      ...layout,
      ...(stack && (fixed.includes("w") || ownWidth) ? { sizingH: stack.sizingH } : {}),
      ...(stack && fixed.includes("h") ? { sizingV: stack.sizingV } : {}),
      padding: like.layout.padding,
      ...(Object.keys(keys).length > 0 ? { spacingKeys: keys } : {}),
    },
  } as PlanOp;
}

/**
 * An occurrence with its root as `like`'s, for comparing: its children are its own, but for a label
 * on one line, which draws the same at its variant's alignment. A link styled as a button does not
 * centre its text as a `<button>` does.
 */
function treeLike(node: Tree, like: Tree): Tree {
  const label = like.children.find((c) => c.op.op === "text")?.op;
  const children = node.children.map((child) => {
    const { op } = child;
    if (op.op !== "text" || label?.op !== "text" || op.wrap || op.lineCount !== 1) return child;
    return op.align === label.align ? child : { ...child, op: { ...op, align: label.align } };
  });
  return { ...node, op: rootLike(node.op, like.op), children };
}

/** An occurrence's root as its look compares it, without its children. */
function rootOwn(node: Tree, looks: Looks, sized: boolean): string {
  // The children say how many there are, the icon or not.
  const skip = [...(sized ? hugged(node.op) : rootSize(node)), "childCount"];
  const op = sized ? node.op : resizable(node.op);
  return ownLook(looks.norm(op), skip, TOKENS);
}

/** A layer below the root as its look compares it, without its children. */
function innerOwn(node: Tree, looks: Looks): string {
  // How many children it has is for its children to say.
  const skip = [...follows(node.op), ...wrapped(node), "childCount"];
  return ownLook(looks.norm(node.op), skip, TOKENS);
}

const SAME = "same" as const;

/**
 * Where `b` differs from `a` only below one layer, the path to that layer: the slot whose children
 * each instance holds as its own. Each layer above it, and its placement, compares as its look
 * does; a nested component compares by its set. At a layer whose children differ in number, or
 * where two of them differ, or one whose own look differs, the slot is that layer; with only one
 * differing child like it in itself, the slot is further in. Null when no slot makes them alike:
 * a layer differs in itself, the slot would not be in horizontal or vertical auto layout, or the
 * component has an icon, which its own properties handle.
 */
function slotPath(a: Tree, b: Tree, looks: Looks, sized: boolean): number[] | null {
  if (iconOf(a) || iconOf(b) || !nests(a)) return null;
  if (rootOwn(a, looks, sized) !== rootOwn(b, looks, sized)) return null;
  const found = below(a, b, [], looks);
  return found === SAME ? null : found;
}

function below(a: Tree, b: Tree, path: number[], looks: Looks): number[] | null | typeof SAME {
  const here = holds(a) ? path : null;
  if (a.children.length !== b.children.length) return here;
  const differ: number[] = [];
  for (const [i, ca] of a.children.entries()) {
    const cb = b.children[i] as Tree;
    if (childLook(ca, a, looks) !== childLook(cb, b, looks)) differ.push(i);
  }
  if (differ.length === 0) return SAME;
  if (differ.length > 1) return here;
  const i = differ[0] as number;
  const [ca, cb] = [a.children[i] as Tree, b.children[i] as Tree];
  const alike =
    !ca.component &&
    !cb.component &&
    placed(ca, a) === placed(cb, b) &&
    innerOwn(ca, looks) === innerOwn(cb, looks);
  // One layer styled otherwise is a different look; one that holds something else is content.
  if (!alike) return shape(ca) === shape(cb) ? null : here;
  const inner = below(ca, cb, [...path, i], looks);
  return inner === null || inner === SAME ? here : inner;
}

/** What layers a subtree holds, by kind, whatever they look like. */
function shape({ op, children, component }: Tree): string {
  if (component) return component.tag;
  return `${op.op}(${children.map(shape).join(",")})`;
}

/**
 * Whether a component holds a frame of its own below its root: one of only a label and icons (a
 * button) has its properties for what varies, and no slot.
 */
function nests(root: Tree): boolean {
  return root.children.some((c) => c.op.op === "frame" || c.op.op === "instance" || c.component);
}

/** A layer that can hold a slot: a frame in horizontal or vertical auto layout. */
function holds({ op }: Tree): boolean {
  return op.op === "frame" && (op.layout.mode === "HORIZONTAL" || op.layout.mode === "VERTICAL");
}

/** The longest path both start with. */
function common(p: number[], q: number[]): number[] {
  const out: number[] = [];
  for (const [i, n] of p.entries()) {
    if (q[i] !== n) break;
    out.push(n);
  }
  return out;
}

/** The slot every path is in: their common start; undefined for none. */
function slotOf(paths: number[][]): number[] | undefined {
  const [first, ...rest] = paths;
  return first && rest.reduce(common, first);
}

/**
 * A root's size is an instance's to take: an axis it hugs, or one its parent fills, compares as the
 * same sizing, so a card its grid row stretches is its hugging variant. Its children follow by
 * their own FILL and HUG sizing. An axis fixed at the root's own size still compares.
 */
function resizable(op: PlanOp): PlanOp {
  if (op.op !== "frame" || (op.layout.mode !== "HORIZONTAL" && op.layout.mode !== "VERTICAL"))
    return op;
  const { layout, childLayout } = op;
  const follows = (sizing: string, parent: string | undefined) =>
    sizing === "HUG" || parent === "FILL" ? "FOLLOWS" : sizing;
  return {
    ...op,
    layout: {
      ...layout,
      sizingH: follows(layout.sizingH, childLayout?.sizingH),
      sizingV: follows(layout.sizingV, childLayout?.sizingV),
    },
  } as PlanOp;
}

/** The first text below the root, down its own layers only, with its path. */
function labelOf(root: Tree): { path: number[]; text: string } | undefined {
  const stack = [{ node: root, path: [] as number[] }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node, path } = at;
    if (node.op.op === "text") return { path, text: node.op.text };
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i] as Tree;
      if (!child.component) stack.push({ node: child, path: [...path, i] });
    }
  }
  return undefined;
}

const capital = (key: string) => `${key.charAt(0).toUpperCase()}${key.slice(1)}`;

/** Another key already reads as this one's property name (`size` and `Size`): the first stays. */
const collides = (keys: string[], key: string) =>
  keys.some((k) => k !== key && capital(k) === capital(key));

/** An icon's name from its markup: `data-icon`, `aria-label`, then a class that reads as a name. */
function iconName(markup: string, n: number): string {
  const open = markup.match(/^\s*<svg\b[^>]*>/i)?.[0] ?? "";
  const attribute = (name: string) =>
    open.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1]?.trim();
  const classes = attribute("class")?.split(/\s+/) ?? [];
  const named = classes.find((c) => /^[a-z]+(-[a-z]+)+$/i.test(c));
  return (attribute("data-icon") || attribute("aria-label") || named || `Icon ${n}`).slice(0, 40);
}

/**
 * An icon's markup without the svg root's own `width` and `height`: the same icon at another size
 * is the same icon component.
 */
function iconMarkup(markup: string): string {
  return markup.replace(/^(\s*<svg\b)([^>]*)>/i, (_, open: string, attributes: string) => {
    const kept = attributes.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    return `${open}${kept}>`;
  });
}

/** FNV-1a over the markup: the same icon has the same key on every device. */
function markupHash(markup: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < markup.length; i++) {
    h ^= markup.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** One icon component per distinct markup, keyed by its hash, named in the order they are met. */
class Icons {
  readonly components: Component[] = [];
  readonly ops: PlanOp[] = [];
  /** The entry each icon was first met in. */
  readonly owners: number[] = [];
  private byMarkup = new Map<string, Component>();

  of(svg: SvgOp, entry = 0): Component {
    const markup = iconMarkup(svg.markup);
    const known = this.byMarkup.get(markup);
    if (known) return known;
    const n = this.components.length + 1;
    const hash = markupHash(markup);
    // Two markups with one hash keep apart; on another device the pair may count the other way.
    const taken = this.components.some((c) => c.key === `icon:${hash}`);
    const key = taken ? `icon:${hash}-${n}` : `icon:${hash}`;
    const name = iconName(svg.markup, n);
    const root: FrameOp = {
      op: "frame",
      id: key,
      parent: null,
      name,
      x: 0,
      y: 0,
      w: svg.w,
      h: svg.h,
      fills: [],
      strokes: null,
      radius: [0, 0, 0, 0],
      opacity: 1,
      effects: [],
      clips: false,
      layout: { mode: "NONE" },
      childCount: 1,
      component: { key, name },
    };
    const { childLayout: _placedByInstances, ...own } = svg;
    this.ops.push(root, { ...own, id: `${key}/${svg.id}`, parent: key, x: 0, y: 0 });
    const tree: Tree = {
      op: root,
      parent: null,
      children: [],
      height: 1,
      rotated: false,
      signature: 0,
    };
    const component: Component = { key, name, tag: "icon", occurrences: [tree] };
    tree.component = component;
    this.byMarkup.set(markup, component);
    this.components.push(component);
    this.owners.push(entry);
    return component;
  }
}

/** One entry's occurrences of one name, with the looks they compare by in that entry. */
type Side = {
  entry: number;
  occurrences: Tree[];
  found: (node: Tree) => FoundComponent;
  looks: Looks;
  bareOf: (node: Tree) => string;
  /** With a fixed root size: an icon button is a smaller one. */
  sizedOf: (node: Tree) => string;
  /** Occurrences whose props the code gave, or all when none did. */
  coded: Tree[];
  /** Static markup with only a data-slot, which joins by its look alone. */
  late: Tree[];
};

function sideOf(entry: number, occurrences: Tree[], named: Map<string, FoundComponent>): Side {
  const looks = newLooks();
  const cache = (sized: boolean) => {
    const seen = new Map<Tree, string>();
    return (node: Tree): string => {
      let look = seen.get(node);
      if (look === undefined) {
        look = rootLook(node, looks, true, sized);
        seen.set(node, look);
      }
      return look;
    };
  };
  const found = (node: Tree) => named.get(node.op.id) as FoundComponent;
  // Static markup with only a data-slot says nothing of its props: it joins by its look alone.
  const propless = (node: Tree) =>
    found(node).source === "marker" && Object.keys(found(node).props).length === 0;
  const someCoded = occurrences.some((n) => !propless(n));
  return {
    entry,
    occurrences,
    found,
    looks,
    bareOf: cache(false),
    sizedOf: cache(true),
    coded: someCoded ? occurrences.filter((n) => !propless(n)) : occurrences,
    late: someCoded ? occurrences.filter(propless) : [],
  };
}

/** The props the coded occurrences set, in first-seen order, and which of them are flags. */
function propsOf(side: Side): { keys: string[]; booleans: Set<string> } {
  const keys: string[] = [];
  const booleans = new Set<string>();
  for (const node of side.coded) {
    for (const [key, value] of Object.entries(side.found(node).props)) {
      if (collides(keys, key)) continue;
      if (!keys.includes(key)) keys.push(key);
      if (typeof value === "boolean") booleans.add(key);
    }
  }
  return { keys, booleans };
}

/** A prop the code leaves out takes its default: `false` for a flag. */
const propValueIn =
  (side: Side, booleans: Set<string>) =>
  (node: Tree, key: string): string => {
    const value = side.found(node).props[key];
    if (value !== undefined) return String(value);
    return booleans.has(key) ? "false" : "default";
  };

/**
 * The props that are variant properties in one entry: a prop is one when its values differ and the
 * occurrences of one value look otherwise than those of another; one that every value shares a
 * look across (an index) is none. A fixed size is part of the look here.
 */
function keptIn(side: Side): string[] {
  const { keys, booleans } = propsOf(side);
  const propValue = propValueIn(side, booleans);
  const combination = (node: Tree, of: string[]) =>
    JSON.stringify(of.map((k) => propValue(node, k)));
  /** The looks of the occurrences, by their values of `of`. */
  const looksBy = (of: string[]): string[] => {
    const byValue = new Map<string, Set<string>>();
    for (const node of side.coded) {
      const value = combination(node, of);
      const seen = byValue.get(value) ?? new Set<string>();
      seen.add(side.sizedOf(node));
      byValue.set(value, seen);
    }
    return [...byValue.values()].map((seen) => JSON.stringify([...seen].sort()));
  };
  let kept = keys.filter((key) => new Set(looksBy([key])).size > 1);
  // A prop the others already decide the look by, and two of whose values look alike, only
  // numbers what the others tell apart (an index beside a variant): it goes. Props that change
  // the look together each tell their looks apart, so both stay.
  for (const key of [...kept]) {
    const others = kept.filter((k) => k !== key);
    const decided = looksBy(others).every((seen) => JSON.parse(seen).length === 1);
    const own = looksBy([key]);
    if (decided && new Set(own).size < own.length) kept = others;
  }
  return kept;
}

/** A name's variant properties and flags, decided once for every entry. */
type Axes = { kept: string[]; booleans: Set<string> };

/**
 * The axes over the entries that decide: a prop is kept when any of them keeps it, so every entry's
 * variant names and keys agree.
 */
function axesOf(
  sides: Side[],
  decides: (side: Side) => boolean,
  /** Props that are axes whenever they're there: a site part's device, one value per frame. */
  forced: string[] = []
): Axes {
  const keys: string[] = [];
  const kept = new Set<string>();
  const booleans = new Set<string>();
  for (const side of sides) {
    const own = propsOf(side);
    for (const key of own.booleans) booleans.add(key);
    if (!decides(side)) continue;
    for (const key of own.keys) if (!keys.includes(key) && !collides(keys, key)) keys.push(key);
    for (const key of keptIn(side)) kept.add(key);
  }
  return { kept: keys.filter((key) => kept.has(key) || forced.includes(key)), booleans };
}

/** One entry's occurrences of one variant: its main, the ones that join it, and its values. */
type Part = {
  side: Side;
  main: Tree;
  members: Tree[];
  values: [string, string][];
  /** Slot paths of the members that joined only with a slot. */
  slots: number[][];
  /**
   * The members whose root padding and effects are their own, each with the member from the code
   * whose root its variant's is.
   */
  tunes: Map<Tree, Tree>;
  /** The main as its variant's looks compare it: with that root, where it is tuned. */
  ref: Tree;
};

/** An occurrence's prop values on the kept axes, as one key. */
const combinationIn = (side: Side, { kept, booleans }: Axes) => {
  const propValue = propValueIn(side, booleans);
  return (node: Tree) => JSON.stringify(kept.map((k) => propValue(node, k)));
};

/**
 * An entry's variants against fixed axes; occurrences that look different are counted. A variant
 * is the look most of its occurrences share: `shared` counts a look over every entry that decides,
 * then the entry's own count says, then the first met.
 */
function partsOf(
  side: Side,
  axes: Axes,
  shared: (node: Tree) => number = () => 0
): { parts: Part[]; notJoined: number } {
  const { kept, booleans } = axes;
  const propValue = propValueIn(side, booleans);
  const combination = combinationIn(side, axes);
  let notJoined = 0;
  const groups = new Map<string, Tree[]>();
  const slots = new Map<Tree[], number[][]>();
  /** Joins `node` to `members` with a slot, when one makes it look like their first. */
  const slotted = (members: Tree[], node: Tree, sized: boolean): boolean => {
    const path = slotPath(members[0] as Tree, node, side.looks, sized);
    if (!path) return false;
    members.push(node);
    slots.set(members, [...(slots.get(members) ?? []), path]);
    return true;
  };
  const tunes = new Map<Tree, Tree>();
  /** Whether `node` looks like `members` but for what `rootLike` gives its root. */
  const fitsTuned = (members: Tree[], node: Tree) => {
    const first = members[0] as Tree;
    return rootLook(treeLike(node, first), side.looks, true, true) === side.sizedOf(first);
  };
  /** Joins `node` to `members` as one that keeps its own root, where it has something to keep. */
  const tune = (members: Tree[], node: Tree): boolean => {
    if (rootLike(node.op, (members[0] as Tree).op) === node.op) return false;
    tunes.set(node, members[0] as Tree);
    members.push(node);
    return true;
  };
  const combos = new Map<string, Tree[]>();
  for (const node of side.coded) {
    const c = combination(node);
    const all = combos.get(c);
    if (all) all.push(node);
    else combos.set(c, [node]);
  }
  for (const [c, all] of combos) {
    // One combination's looks, each in the order it was met.
    const looks = new Map<string, Tree[]>();
    for (const node of all) {
      const look = side.bareOf(node);
      const alike = looks.get(look);
      if (alike) alike.push(node);
      else looks.set(look, [node]);
    }
    const [first] = looks.values() as unknown as [Tree[]];
    let most = first;
    for (const alike of looks.values()) {
      const [n, m] = [shared(alike[0] as Tree), shared(most[0] as Tree)];
      if (n > m || (n === m && alike.length > most.length)) most = alike;
    }
    /** The variant as `alike`'s look: who joins it by a slot or with a root of its own. */
    const attempt = (alike: Tree[]) => {
      const members = [...alike];
      const base = new Set(alike);
      const paths: number[][] = [];
      const own: Tree[] = [];
      let failed = 0;
      for (const node of all) {
        if (base.has(node)) continue;
        const path = slotPath(members[0] as Tree, node, side.looks, false);
        // The code names its variant, so beyond a slot only what an instance keeps may differ.
        const keeps =
          !path &&
          fitsTuned(members, node) &&
          rootLike(node.op, (members[0] as Tree).op) !== node.op;
        if (path) paths.push(path);
        else if (keeps) own.push(node);
        else failed++;
        if (path || keeps) members.push(node);
      }
      return { members, paths, own, failed };
    };
    // The look most share, unless the first met lets them all join: a slot opens one way.
    let made = attempt(most);
    if (made.failed > 0 && first !== most) {
      const other = attempt(first);
      if (other.failed === 0) made = other;
    }
    groups.set(c, made.members);
    if (made.paths.length > 0) slots.set(made.members, made.paths);
    for (const node of made.own) tunes.set(node, made.members[0] as Tree);
    notJoined += made.failed;
  }
  /**
   * Joins `node` to the one variant it looks like but for what `rootLike` gives its root, which
   * Figma keeps on an instance. One that fits two this way could be either, so it joins neither.
   */
  const tuned = (node: Tree): boolean => {
    const fits = [...groups.values()].filter((m) => fitsTuned(m, node));
    return fits.length === 1 && tune(fits[0] as Tree[], node);
  };
  for (const node of side.late) {
    // Nothing but the look ties it to a variant, so its size must match too.
    const members = [...groups.values()].find(
      (m) => side.sizedOf(m[0] as Tree) === side.sizedOf(node)
    );
    if (members) members.push(node);
    else if ([...groups.values()].some((m) => slotted(m, node, true))) continue;
    else if (!tuned(node)) notJoined++;
  }
  /** A member as its variant's looks compare it. */
  const shown = (node: Tree): Tree => {
    const like = tunes.get(node);
    return like ? treeLike(node, like) : node;
  };
  // Each variant's main, and who joins it: with an icon, the same icon place as the main's.
  const parts: Part[] = [];
  for (const members of groups.values()) {
    // One with the variant's own root where there is one: a tuned main borrows it.
    const main =
      members.find((m) => iconOf(m) && !tunes.has(m)) ??
      members.find((m) => iconOf(m)) ??
      (members[0] as Tree);
    const ref = shown(main);
    const full = rootLook(ref, side.looks, false);
    const joined = [main];
    for (const node of members) {
      if (node === main) continue;
      if (!iconOf(node) || rootLook(shown(node), side.looks, false) === full) joined.push(node);
      else notJoined++;
    }
    // The first is from the code: a static one that became the main, for its icon, has no props.
    const coded = members[0] as Tree;
    const values = kept.map((k): [string, string] => [capital(k), propValue(coded, k)]);
    const own = new Map(joined.flatMap((n) => (tunes.has(n) ? [[n, tunes.get(n) as Tree]] : [])));
    parts.push({
      side,
      main,
      members: joined,
      values,
      slots: slots.get(members) ?? [],
      tunes: own as Map<Tree, Tree>,
      ref,
    });
  }
  return { parts, notJoined };
}

type Built = {
  variants: Component[];
  /** The entry each variant's main comes from. */
  owners: number[];
  properties: string[];
  notJoined: number;
  sizes: SizeNeed[];
};

type SizeAt = { path: number[]; field: "w" | "h" };
const sizeId = ({ path, field }: SizeAt) => `${path.join(".")}|${field}`;
const SIZE_EPSILON = 0.05;

/** A layer's size along `field` when it is fixed: neither hugging nor filling. */
function fixedSize({ op }: Tree, field: "w" | "h"): number | undefined {
  const sizing = field === "w" ? op.childLayout?.sizingH : op.childLayout?.sizingV;
  return sizing === "HUG" || sizing === "FILL" ? undefined : op[field];
}

/**
 * The fixed sizes below `a`'s root that `b` has otherwise, for two occurrences that look alike
 * without sizes: every layer a variable can size, a nested component included but not below it.
 */
function sizeDiffs(a: Tree, b: Tree): SizeAt[] {
  const out: SizeAt[] = [];
  const stack: { a: Tree; b: Tree; path: number[] }[] = [{ a, b, path: [] }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    for (const [i, child] of at.a.children.entries()) {
      const other = at.b.children[i];
      if (!other || !sizable(child) || !sizable(other)) continue;
      const path = [...at.path, i];
      for (const field of ["w", "h"] as const) {
        const [x, y] = [fixedSize(child, field), fixedSize(other, field)];
        if (x !== undefined && y !== undefined && Math.abs(x - y) > SIZE_EPSILON) {
          out.push({ path, field });
        }
      }
      // A nested component's own layers are its main's.
      if (!child.component) stack.push({ a: child, b: other, path });
    }
  }
  const rank = (at: SizeAt) => `${at.path.join(".")}|${at.field === "w" ? 0 : 1}`;
  return out.sort((p, q) => rank(p).localeCompare(rank(q)));
}

/**
 * One name's set across entries, the first the widest: a variant per combination of the props that
 * change the look, its main from the first entry that has it, from its first occurrence there, or
 * from the first with an icon when only some have one. Another entry's occurrences of a variant are
 * instances of that main when they look like it, a token's Breakpoint value aside; occurrences
 * that look different from their variant stay as they are and are counted, in entries that decide.
 */
function buildSet(
  name: string,
  sides: Side[],
  decides: (side: Side) => boolean,
  icons: Icons,
  switches: (key: string) => boolean,
  /** Room left for size variables, shared by every set; absent when no size may differ. */
  sizing: { rangeAt: number[]; left: number; inputs: number } | undefined,
  forced: string[] = [],
  /** A site's part: its texts' colours may differ between pages, as text overrides. */
  site = false
): Built {
  const axes = axesOf(sides, decides, forced);
  const { kept } = axes;
  let notJoined = 0;
  const byVariant = new Map<string, Part[]>();
  // Each variant's main entry, and the others that look like it.
  const norm = (op: PlanOp) => bound(site ? uncoloured(op) : op, switches);
  const cross = newLooks(norm);
  // How many occurrences share a look, over the entries that decide: one page's first is not all.
  const counts = new Map<string, number>();
  // Without sizes: one card is as many sizes as there are devices.
  const sizeless = newLooks(norm, true);
  const lookKey = (side: Side, node: Tree) =>
    `${combinationIn(side, axes)(node)}${rootLook(node, sizeless, true)}`;
  for (const side of sides) {
    if (!decides(side)) continue;
    for (const node of side.coded) {
      const key = lookKey(side, node);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  for (const side of sides) {
    const made = partsOf(side, axes, (node) => counts.get(lookKey(side, node)) ?? 0);
    if (decides(side)) notJoined += made.notJoined;
    for (const part of made.parts) {
      const variantName = part.values.map(([k, v]) => `${k}=${v}`).join(", ");
      const parts = byVariant.get(variantName);
      if (parts) parts.push(part);
      else byVariant.set(variantName, [part]);
    }
  }

  const crossLook = (part: Part, bare: boolean) => rootLook(part.ref, cross, bare);
  // As each entry shows it, whatever binds its values: one page's tokens are not another's.
  const shown = newLooks((op) => (site ? uncoloured(op) : op));
  const rangeOf = (part: Part) => sizing?.rangeAt[part.side.entry] ?? 0;
  type Variant = { name: string; parts: Part[]; slot: number[] | undefined; sized: SizeAt[] };
  const variants: Variant[] = [];
  for (const [variantName, parts] of byVariant) {
    // The page's own language decides: a variant only another language shows is none, and the
    // main is a deciding entry's, with an icon when one has it.
    const deciding = parts.filter((p) => decides(p.side));
    const winner = deciding.find((p) => iconOf(p.main)) ?? deciding[0];
    if (!winner) continue;
    const joined = [winner];
    const paths = [...winner.slots];
    const sized = new Map<string, SizeAt>();
    /** A part's size at a place the winner has: undefined where its layers are not the winner's. */
    const sizeOf = (part: Part, at: SizeAt): number | undefined => {
      if (!iconOf(part.main) !== !iconOf(winner.main)) return undefined;
      const node = nodeAt(part.main, at.path);
      return node && sizable(node) ? fixedSize(node, at.field) : undefined;
    };
    /**
     * Whether a joined part of `part`'s breakpoint shows another size at one of `places`: one
     * variable holds one value per breakpoint, so both could not show their own.
     */
    const clashes = (part: Part, places: SizeAt[]): boolean => {
      if (!sizing || places.length === 0) return false;
      const range = sizing.rangeAt[part.side.entry];
      return joined.some(
        (other) =>
          sizing.rangeAt[other.side.entry] === range &&
          places.some((at) => {
            const [x, y] = [sizeOf(other, at), sizeOf(part, at)];
            return x !== undefined && y !== undefined && Math.abs(x - y) > SIZE_EPSILON;
          })
      );
    };
    /** Whether `part`, which looks like the winner, fits the sizes its breakpoint already has. */
    const fits = (part: Part) => !clashes(part, [...sized.values()]);
    /**
     * Whether `part` looks like the winner but for fixed sizes a Breakpoint variable can hold:
     * no joined part of its breakpoint shows another size, and the variables fit.
     */
    const joinsBySize = (part: Part): boolean => {
      if (!sizing || !iconOf(part.main) !== !iconOf(winner.main)) return false;
      if (rootLook(part.ref, sizeless, false) !== rootLook(winner.ref, sizeless, false)) {
        return false;
      }
      const diffs = sizeDiffs(winner.main, part.main);
      const fresh = diffs.filter((d) => !sized.has(sizeId(d)));
      if (fresh.length > sizing.left) return false;
      if (clashes(part, [...sized.values(), ...fresh])) return false;
      for (const d of fresh) sized.set(sizeId(d), d);
      sizing.left -= fresh.length;
      return true;
    };
    for (const part of parts) {
      if (part === winner) continue;
      // A main without the icon has no place for it.
      if (iconOf(part.main) && !iconOf(winner.main)) {
        if (decides(part.side)) notJoined += part.members.length;
        continue;
      }
      const bare = !iconOf(part.main) || !iconOf(winner.main);
      if (crossLook(part, bare) === crossLook(winner, bare)) {
        // Like the main, but its breakpoint's size may already be another device's.
        if (fits(part)) {
          joined.push(part);
          paths.push(...part.slots);
        } else if (decides(part.side)) notJoined += part.members.length;
        continue;
      }
      if (joinsBySize(part)) {
        joined.push(part);
        paths.push(...part.slots);
        continue;
      }
      // One that shows what a joined part of its own breakpoint shows is shown by the same main,
      // in that breakpoint's mode: another page binds its own tokens and text styles to the look.
      const range = rangeOf(part);
      const mine = rootLook(part.ref, shown, bare);
      if (
        joined.some(
          (other) =>
            rangeOf(other) === range &&
            (!iconOf(other.main) || !iconOf(winner.main)) === bare &&
            rootLook(other.ref, shown, bare) === mine
        )
      ) {
        joined.push(part);
        paths.push(...part.slots);
        continue;
      }
      const path = slotPath(winner.ref, part.ref, cross, false);
      if (path && fits(part)) {
        joined.push(part);
        paths.push(path, ...part.slots);
      } else if (decides(part.side)) notJoined += part.members.length;
    }
    variants.push({
      name: variantName,
      parts: joined,
      slot: slotOf(paths),
      sized: [...sized.values()],
    });
  }

  const membersOf = (parts: Part[]) => parts.flatMap((p) => p.members);
  const all = variants.flatMap((v) => membersOf(v.parts));
  const labels = new Set(
    variants.flatMap((v) =>
      membersOf(v.parts.filter((p) => decides(p.side))).flatMap((n) => labelOf(n)?.text ?? [])
    )
  );
  const markups = new Set(
    all.flatMap((n) => {
      const svg = iconOf(n)?.op as SvgOp | undefined;
      return svg ? [iconMarkup(svg.markup)] : [];
    })
  );
  const swaps = markups.size > 1;

  const built: Component[] = [];
  const owners: number[] = [];
  const sizes: SizeNeed[] = [];
  for (const { name: variantName, parts, slot, sized } of variants) {
    const winner = parts[0] as Part;
    const main = winner.main;
    const members = membersOf(parts);
    const values = winner.values;
    const icon = iconOf(main);
    const iconAt = icon ? main.children.indexOf(icon) : -1;
    const showIcon = icon !== undefined && members.some((m) => !iconOf(m));
    // A site part's texts that differ are text overrides, colour and all: it has no Label.
    const found = !site && labels.size > 1 ? labelOf(main) : undefined;
    // A text in the slot is the instance's own, not a property.
    const label = found && slot && within(found.path, slot) ? undefined : found;
    const entry = winner.side.entry;
    const iconComponent = swaps && icon ? icons.of(icon.op as SvgOp, entry) : undefined;
    const properties: PlanComponentProperty[] = [];
    // A text property has one default for the whole set, which every variant then shows; the
    // component's name reads right on each, where the first label found would not.
    if (label) properties.push({ type: "TEXT", name: "Label", path: label.path, default: name });
    if (showIcon)
      properties.push({ type: "BOOLEAN", name: "Show icon", path: [iconAt], default: true });
    if (iconComponent) {
      const key = iconComponent.key;
      properties.push({ type: "INSTANCE_SWAP", name: "Icon", path: [iconAt], default: key });
    }
    // Without variant properties there is nothing to choose between: a plain component.
    const plain = kept.length === 0;
    const component: Component = {
      key: plain ? `component:${name}` : `set:${name}|${variantName}`,
      name: plain ? name : variantName,
      tag: plain ? `component:${name}` : `set:${name}`,
      // The main's own entry's occurrences: the definition reads its hovers there.
      occurrences: winner.members,
      named: true,
      ...(plain ? {} : { set: { key: `set:${name}`, name, values } }),
      properties,
      ...(label ? { label: label.path } : {}),
      ...(icon ? { iconAt } : {}),
      ...(slot ? { slot } : {}),
      ...(winner.ref !== main ? { root: winner.ref.op } : {}),
    };
    // Read before the main's icon becomes an instance of its own component.
    for (const at of sized) {
      // What is below the slot's layer is each instance's own.
      if (slot && at.path.length > slot.length && within(at.path, slot)) continue;
      const layer = nodeAt(main, at.path) as Tree;
      const values: (number | undefined)[] = Array.from({ length: sizing?.inputs ?? 0 });
      for (const part of parts) {
        const node = iconOf(part.main) || !icon ? nodeAt(part.main, at.path) : undefined;
        const value = node && sizable(node) ? fixedSize(node, at.field) : undefined;
        if (value !== undefined) values[part.side.entry] ??= value;
      }
      sizes.push({
        component: name,
        // A nested component goes by its own name: its layer's is often its first text's.
        layer: layer.component?.set?.name ?? layer.component?.name ?? layer.op.name,
        id: `${component.key}/${layer.op.id}`,
        field: at.field,
        values,
      });
    }
    for (const part of parts) {
      for (const node of part.members) {
        node.component = component;
        if (part.tunes.has(node)) node.tuned = true;
        const holder = slot && nodeAt(node, slot);
        if (holder) holder.slotted = true;
        const own = iconOf(node);
        if (icon && !own) node.iconless = true;
        const values: PlanPropertyValues = {};
        if (label) values.Label = labelOf(node)?.text ?? "";
        if (showIcon) values["Show icon"] = own !== undefined;
        if (iconComponent && own) values.Icon = icons.of(own.op as SvgOp, part.side.entry).key;
        if (Object.keys(values).length > 0) node.properties = values;
      }
    }
    // The main shows its icon as an instance, which an instance's Icon swaps.
    if (icon && iconComponent) icon.component = iconComponent;
    built.push(component);
    owners.push(entry);
  }
  return { variants: built, owners, properties: kept.map(capital), notJoined, sizes };
}

/** Whether `path` is at or below `top`. */
const within = (path: number[], top: number[]) => top.every((n, i) => path[i] === n);

/** The sets each definition's main holds instances of, so it can come after them. */
function usedBy(component: Component): Component[] {
  const used: Component[] = [];
  const main = component.occurrences[0] as Tree;
  const stack = [...main.children];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.component) used.push(node.component);
    else stack.push(...node.children);
  }
  return used;
}

/**
 * A fixed size inside a main that differs by input: `values[input]`, undefined where that input
 * has no occurrence like the main. `id` is the definition's op.
 */
export type SizeNeed = {
  component: string;
  layer: string;
  id: string;
  field: "w" | "h";
  values: (number | undefined)[];
};

/** What lets occurrences join although a fixed size differs: a Breakpoint variable holds it. */
export type Sizing = {
  /** Per input, its Breakpoint mode's index. */
  rangeAt: number[];
  /** How many size variables may still be made. */
  room: number;
};

/** An instance as two modes compare it: its component, what it sets and where its slots are. */
function instanceSame(op: Extract<PlanOp, { op: "instance" }>): string {
  const skip = new Set(follows(op));
  return JSON.stringify([
    op.key,
    op.properties ?? null,
    op.overrides.map((over) => (over.kind === "text" ? { ...over, source: undefined } : over)),
    (op.slots ?? []).map((slot) => slot.path),
    op.resize,
    skip.has("w") ? null : op.w,
    skip.has("h") ? null : op.h,
  ]);
}

type FlowLayout = Extract<FrameOp["layout"], { mode: "HORIZONTAL" | "VERTICAL" }>;
type Axis = "H" | "V";
const SIZE_TOLERANCE = 0.5;
const FILLS_TOLERANCE = 1;
/** A row a hair wider than its frame would wrap in Figma. */
const WRAP_SLACK = 0.01;
const RATIO_TOLERANCE = 0.02;
const PADDING_FIELDS = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"] as const;

const flowOf = (op: PlanOp): FlowLayout | null =>
  op.op === "frame" && (op.layout.mode === "HORIZONTAL" || op.layout.mode === "VERTICAL")
    ? op.layout
    : null;
const inFlow = (kids: PlanOp[]) => kids.filter((k) => k.childLayout?.positioning !== "ABSOLUTE");
const sizeOn = (op: PlanOp, axis: Axis) => (axis === "H" ? op.w : op.h);
const sizingOn = (op: PlanOp, axis: Axis) =>
  axis === "H" ? op.childLayout?.sizingH : op.childLayout?.sizingV;

/** How a layer gets its size along an axis: from its parent, from its content, or its own. */
function sizedBy(op: PlanOp, axis: Axis): "FILL" | "HUG" | "FIXED" {
  const inParent = sizingOn(op, axis);
  if (inParent === "FILL") return "FILL";
  const flow = flowOf(op);
  const own = flow ? (axis === "H" ? flow.sizingH : flow.sizingV) : undefined;
  return inParent === "HUG" || own === "HUG" ? "HUG" : "FIXED";
}

/**
 * Whether a frame's alignment along an axis changes nothing: its children take up all the room
 * there, so start, centre and end put them in the same place.
 */
function alignFree(op: PlanOp, kids: PlanOp[], axis: Axis): boolean {
  const layout = flowOf(op);
  if (!layout) return false;
  const flow = inFlow(kids);
  if (flow.length === 0) return true;
  const [top, right, bottom, left] = layout.padding;
  const inner = axis === "H" ? op.w - left - right : op.h - top - bottom;
  const along = (layout.mode === "HORIZONTAL") === (axis === "H");
  if (along) {
    // Several lines each have room of their own, which the sum of the children hides.
    if (layout.wrap && flow.length > 1) return false;
    if (flow.some((k) => sizingOn(k, axis) === "FILL")) return true;
    const used =
      flow.reduce((sum, k) => sum + sizeOn(k, axis), 0) + layout.itemSpacing * (flow.length - 1);
    // Exactly the room: content that overflows starts where its alignment puts it.
    return Math.abs(used - inner) <= FILLS_TOLERANCE;
  }
  return flow.every(
    (k) => sizingOn(k, axis) === "FILL" || Math.abs(sizeOn(k, axis) - inner) <= FILLS_TOLERANCE
  );
}

type Align = { primary: FlowLayout["primaryAlign"]; counter: FlowLayout["counterAlign"] };

type Wrapped = {
  primary: FlowLayout["primaryAlign"] | undefined;
  counter: FlowLayout["counterAlign"] | undefined;
  /** Per layer, the gap between items on a line and between lines. */
  gaps: number[];
  lines: number[];
};

/**
 * A frame that is a row in some modes and a column in others as one wrapping row: where it is a
 * row its children fit on one line, and where it is a column no two fit on a line, so each is on
 * its own. Null when a mode fits neither, already wraps, or needs another alignment.
 */
function wrapRow(layers: Placed[], flows: FlowLayout[], counts: number[]): Wrapped | null {
  if (flows.some((f) => f.wrap)) return null;
  const rows = flows.filter((f, i) => f.mode === "HORIZONTAL" && (counts[i] as number) > 1);
  const columns = flows.filter((f, i) => f.mode === "VERTICAL" && (counts[i] as number) > 1);
  const gap = (rows[0] as FlowLayout).itemSpacing;
  const line = (columns[0] as FlowLayout).itemSpacing;
  const across = new Set<FlowLayout["primaryAlign"]>();
  const down = new Set<FlowLayout["counterAlign"]>();
  for (const [i, layer] of layers.entries()) {
    const flow = flows[i] as FlowLayout;
    const kids = inFlow(layer.kids);
    const [, right, , left] = flow.padding;
    const inner = layer.op.w - left - right;
    const freeH = alignFree(layer.op, layer.kids, "H");
    // A text that fills has no width of its own for a variable to hold, so nothing would wrap it.
    if (kids.some((k) => k.op === "text" && k.childLayout?.sizingH === "FILL")) return null;
    if (flow.mode === "HORIZONTAL") {
      const used = kids.reduce((sum, k) => sum + k.w, 0) + flow.itemSpacing * (kids.length - 1);
      if (used > inner + WRAP_SLACK) return null;
      if (!freeH) across.add(flow.primaryAlign);
      if (!alignFree(layer.op, layer.kids, "V")) down.add(flow.counterAlign);
    } else {
      const pairs = kids.slice(1).map((k, at) => (kids[at] as PlanOp).w + k.w + gap);
      if (pairs.some((w) => w <= inner + FILLS_TOLERANCE)) return null;
      // Lines stack from the top: a column that does not fill its height starts there too, so
      // the row's own alignment down must be the top.
      if (!alignFree(layer.op, layer.kids, "V")) {
        if (flow.primaryAlign !== "MIN") return null;
        down.add("MIN");
      }
      if (!freeH) across.add(flow.counterAlign === "BASELINE" ? "MIN" : flow.counterAlign);
    }
  }
  if (across.size > 1 || down.size > 1) return null;
  return {
    primary: [...across][0],
    counter: [...down][0],
    gaps: flows.map((f, i) =>
      f.mode === "HORIZONTAL" && (counts[i] as number) > 1 ? f.itemSpacing : gap
    ),
    lines: flows.map((f, i) =>
      f.mode === "VERTICAL" && (counts[i] as number) > 1 ? f.itemSpacing : line
    ),
  };
}

/** A one-child frame's alignment as it reads in the other direction. */
function turned({ primary, counter }: Align): Align {
  const along: FlowLayout["primaryAlign"] = counter === "BASELINE" ? "MIN" : counter;
  const across: FlowLayout["counterAlign"] =
    primary === "MIN" || primary === "SPACE_BETWEEN" ? "MIN" : primary === "MAX" ? "MAX" : "CENTER";
  return { primary: along, counter: across };
}

/**
 * Says when a responsive frame's layers of one element can be one layer, and makes that layer.
 *
 * A text or a component instance must look the same in every mode, as in the first version: its
 * words, or what it sets, are the layer. A frame, picture or vector may differ in what a variable
 * can hold or a layout guess left free: its size, how it is sized, its padding and gaps, an
 * alignment where its children fill the axis, and its direction where it has one child. Its
 * *shape* is the rest; layers of one shape merge unless two modes need another alignment or
 * direction.
 */
export function layerJoiner(switches: (key: string) => boolean): Joiner {
  const looks = newLooks((op) => bound(op, switches));
  const bare = (op: PlanOp, parent: Tree | null): Tree => ({
    op,
    parent,
    children: [],
    height: 0,
    rotated: false,
    signature: 0,
  });
  /** Every layer may differ in size and place; a text in its type sizes and wrapping too. */
  const flexible = (_op: PlanOp) => true;
  const ANY = "*" as never;
  /** The op with what may differ between modes taken out. */
  const loose = (op: PlanOp): PlanOp => {
    if (!flexible(op)) return op;
    const out = { ...op, w: 0, h: 0 } as PlanOp;
    if (op.childLayout) out.childLayout = { ...op.childLayout, sizingH: ANY, sizingV: ANY };
    // Whether an instance is set to its own size goes with the size.
    if (out.op === "instance") out.resize = false;
    // The svg root's own size is the layer's, which a variable can hold.
    if (out.op === "svg") out.markup = iconMarkup(out.markup);
    // A text's size, line height, tracking and wrapping are a variable's to hold, and a text
    // style may differ where they do. Its font, colour and the rest stay its own.
    if (out.op === "text") {
      out.wrap = ANY;
      out.lineCount = 0;
      out.runs = out.runs.map(({ styleKey: _style, ...r }) => ({
        ...r,
        fontSize: 0,
        lineHeight: r.lineHeight === null ? null : 0,
        letterSpacing: 0,
      }));
    }
    const flow = flowOf(op);
    if (flow && out.op === "frame") {
      const { spacingKeys: _keys, ...rest } = flow;
      out.layout = {
        ...rest,
        mode: ANY,
        sizingH: ANY,
        sizingV: ANY,
        padding: [0, 0, 0, 0],
        itemSpacing: 0,
        counterSpacing: null,
        primaryAlign: ANY,
        counterAlign: ANY,
      };
    }
    return out;
  };
  /** Whether a layer's own x and y place it: its parent lays nothing out, or leaves it out. */
  const placedFreely = (op: PlanOp, parent: PlanOp | null): boolean =>
    (parent?.op === "frame" && parent.layout.mode === "NONE") ||
    op.childLayout?.positioning === "ABSOLUTE";
  /** Numbers as a look compares them: a gradient's transform differs in its last digits by width. */
  const rounded = (look: string) =>
    look.replace(/(?<![#\w.])(-?\d+\.\d{4,}(e-?\d+)?|-?\d+(\.\d+)?e-?\d+)(?![\w])/g, (n) =>
      String(Math.round(Number(n) * 1000) / 1000 || 0)
    );
  const shape = ({ op, parent }: Placed): string => {
    const above = parent ? bare(loose(parent), null) : null;
    const node = bare(loose(op), above);
    // A flexible layer's place is a variable's to hold; a text's or an instance's is its own.
    const where = !above
      ? ""
      : flexible(op)
        ? `${placedFreely(op, parent) ? "free" : "flow"}:${JSON.stringify(node.op.childLayout ?? null)}`
        : placed(node, above);
    const own = node.op.op === "instance" ? instanceSame(node.op) : innerOwn(node, looks);
    return rounded(`${op.op}|${where}|${own}`);
  };

  /** A spacing all modes agree on, or that one token switches for them all, needs no variable. */
  const settled = (values: number[], keys: (string | undefined)[]): boolean => {
    if (values.every((v) => Math.abs(v - (values[0] as number)) <= SIZE_TOLERANCE)) return true;
    const [key] = keys;
    return key !== undefined && switches(key) && keys.every((k) => k === key);
  };

  const merge = (layers: Placed[]): { op: PlanOp; values: LayoutValue[] } | null => {
    const first = (layers[0] as Placed).op;
    if (!flexible(first)) return { op: first, values: [] };
    const values: LayoutValue[] = [];
    const out = { ...first } as PlanOp;
    if (first.childLayout) out.childLayout = { ...first.childLayout };
    let restyled = 0;

    // ---------- A text's type: per run, a variable where its size, line height or tracking
    // differs, and no text style then, as one cannot switch by breakpoint.
    if (first.op === "text" && out.op === "text") {
      const texts = layers.map((l) => l.op as typeof first);
      const breaks = (t: typeof first) => t.runs.map((r) => `${r.start}-${r.end}`).join(",");
      // Runs must break in the same places; words that differ, in one run, show the widest's.
      const sameWords = texts.every((t) => t.text === first.text);
      const oneRun = texts.every((t) => t.runs.length <= 1);
      if (sameWords ? texts.some((t) => breaks(t) !== breaks(first)) : !oneRun) return null;
      out.runs = first.runs.map((r) => ({ ...r }));
      for (const [i, run] of out.runs.entries()) {
        const ofRun = texts.map((t) => t.runs[i] as typeof run);
        const lines = ofRun.map((r) => r.lineHeight);
        if (lines.some((l) => (l === null) !== (lines[0] === null))) return null;
        const style = ofRun.map((r) => r.styleKey);
        const same = style.every((k) => k === style[0]);
        // A style every mode links, and that switches by breakpoint, holds them already. One that
        // switches but only some modes link would hold its own size in the others.
        const held = style[0] !== undefined && switches(style[0]) && same;
        let differs = !same && style.some((k) => k !== undefined && switches(k));
        for (const field of ["fontSize", "lineHeight", "letterSpacing"] as const) {
          const list = ofRun.map((r) => r[field] ?? 0);
          if (held || list.every((v) => Math.abs(v - (list[0] as number)) <= SIZE_TOLERANCE)) {
            continue;
          }
          differs = true;
          values.push({ field, values: list, run: i });
        }
        if (differs && run.styleKey !== undefined) {
          delete run.styleKey;
          restyled = 1;
        }
      }
    }

    // ---------- Place: where its own x and y set it and they differ, padding around it holds
    // them, which cannot be negative, and a turned layer's corner is not its place.
    if (placedFreely(first, (layers[0] as Placed).parent)) {
      for (const field of ["x", "y"] as const) {
        const at = layers.map((l) => l.op[field]);
        if (at.every((v) => Math.abs(v - (at[0] as number)) <= SIZE_TOLERANCE)) continue;
        values.push({ field, values: at });
      }
      // A turned layer's corner is not its place, and a text centred or set right on its place
      // would grow from its left in the frame that holds it.
      const turns = layers.some((l) => "rotation" in l.op && Boolean(l.op.rotation));
      const set = first.op === "text" && first.align !== "LEFT";
      if (values.length > 0 && (turns || set)) return null;
    }

    // ---------- A vector bound to another proportion would stretch its drawing, where the page
    // letterboxes it.
    if (first.op === "svg") {
      const ratios = layers.map((l) => l.op.w / Math.max(l.op.h, 0.01));
      const [ratio] = ratios as [number];
      if (ratios.some((r) => Math.abs(r - ratio) > ratio * RATIO_TOLERANCE)) return null;
    }

    // ---------- Direction and alignment, where the modes that need one agree.
    const flows = layers.map((l) => flowOf(l.op));
    const lead = flows[0];
    let layout: FlowLayout | null = lead ? { ...lead } : null;
    if (layout && flows.every((f) => f !== null)) {
      const all = flows as FlowLayout[];
      const counts = layers.map((l) => inFlow(l.kids).length);
      const needed = new Set(all.filter((_, i) => (counts[i] as number) > 1).map((f) => f.mode));
      // A row in some modes and a column in others: one wrapping row, where each fits.
      const wrapped = needed.size > 1 ? wrapRow(layers, all, counts) : undefined;
      if (wrapped === null) return null;
      const mode = wrapped ? "HORIZONTAL" : ([...needed][0] ?? layout.mode);
      const primaryAxis: Axis = mode === "HORIZONTAL" ? "H" : "V";
      const counterAxis: Axis = mode === "HORIZONTAL" ? "V" : "H";
      const aligns = all.map((f) => {
        const own = { primary: f.primaryAlign, counter: f.counterAlign };
        return f.mode === mode ? own : turned(own);
      });
      const pick = <T>(of: (a: Align) => T, axis: Axis): T | null | undefined => {
        const held = new Set(
          aligns.flatMap((a, i) => {
            const layer = layers[i] as Placed;
            return alignFree(layer.op, layer.kids, axis) ? [] : [of(a)];
          })
        );
        if (held.size > 1) return null;
        return held.size === 1 ? [...held][0] : undefined;
      };
      const primary = wrapped ? wrapped.primary : pick((a) => a.primary, primaryAxis);
      const counter = wrapped ? wrapped.counter : pick((a) => a.counter, counterAxis);
      if (primary === null || counter === null) return null;
      const from = aligns[0] as Align;
      layout = {
        ...layout,
        mode,
        primaryAlign: primary ?? from.primary,
        counterAlign: counter ?? from.counter,
      };
      if (wrapped) {
        layout.wrap = true;
        layout.itemSpacing = wrapped.gaps[0] as number;
        layout.counterSpacing = wrapped.lines[0] as number;
        const keys = { ...layout.spacingKeys };
        delete keys.itemSpacing;
        delete keys.counterSpacing;
        layout.spacingKeys = keys;
        const differs = (list: number[]) =>
          list.some((v) => Math.abs(v - (list[0] as number)) > SIZE_TOLERANCE);
        if (differs(wrapped.gaps)) values.push({ field: "itemSpacing", values: wrapped.gaps });
        if (differs(wrapped.lines)) values.push({ field: "counterSpacing", values: wrapped.lines });
      }

      // ---------- Gaps and padding: a variable where the modes differ.
      const keys = { ...layout.spacingKeys };
      const several = all.flatMap((f, i) => ((counts[i] as number) > 1 ? [f] : []));
      const gapOf = (f: FlowLayout) => f.itemSpacing;
      if (several.length > 0 && !wrapped) {
        const gap = gapOf(several[0] as FlowLayout);
        const gaps = all.map((f, i) => ((counts[i] as number) > 1 ? gapOf(f) : gap));
        layout.itemSpacing = gaps[0] as number;
        if (
          !settled(
            gaps,
            all.map((f) => f.spacingKeys?.itemSpacing)
          )
        ) {
          values.push({ field: "itemSpacing", values: gaps });
          delete keys.itemSpacing;
        }
      }
      if (layout.wrap && !wrapped) {
        const lines = all.map((f) => f.counterSpacing ?? f.itemSpacing);
        if (
          !settled(
            lines,
            all.map((f) => f.spacingKeys?.counterSpacing)
          )
        ) {
          layout.counterSpacing = lines[0] as number;
          values.push({ field: "counterSpacing", values: lines });
          delete keys.counterSpacing;
        }
      }
      const padding = [...(keys.padding ?? [])] as NonNullable<typeof keys.padding>;
      for (const [side, field] of PADDING_FIELDS.entries()) {
        const sides = all.map((f) => f.padding[side] as number);
        const held = all.map((f) => f.spacingKeys?.padding?.[side]);
        if (settled(sides, held)) {
          // A token only some modes bind would hold its own value in the others.
          if (held.some((k) => k !== held[0])) padding[side] = undefined;
          continue;
        }
        // A frame that counts its stroke pads by less than its inset, which a token allows for
        // and a plain variable would not.
        if (all.some((f) => f.strokesIncluded)) return null;
        values.push({ field, values: sides });
        padding[side] = undefined;
      }
      if (keys.padding) keys.padding = padding;
      layout.spacingKeys = keys;
    }

    // ---------- Size: a variable where it is fixed and differs, or fixed in only some modes.
    for (const [axis, field] of [
      ["H", "w"],
      ["V", "h"],
    ] as const) {
      // A text's height is its lines'.
      if (first.op === "text" && axis === "V") continue;
      // A text that does not hug its words everywhere gets a width of its own in every mode, even
      // one all modes share: the import widens it there, as it widens a device frame's text, to
      // the lines the page gave it. Where it fills its parent, its width is the room it fills,
      // which its lines' box is narrower than.
      if (first.op === "text") {
        const room = (l: Placed) => {
          const flow = l.parent ? flowOf(l.parent) : null;
          const [, right, , left] = flow?.padding ?? [0, 0, 0, 0];
          return flow && l.parent ? l.parent.w - left - right : l.op.w;
        };
        const ways = layers.map((l) =>
          l.op.childLayout
            ? (l.op.childLayout.sizingH ?? "FIXED")
            : l.op.op === "text" && l.op.wrap
              ? "FIXED"
              : "HUG"
        );
        if (ways.every((w) => w === "HUG")) continue;
        if (out.childLayout) out.childLayout.sizingH = "FIXED";
        values.push({
          field: "w",
          values: layers.map((l, i) => (ways[i] === "FILL" ? room(l) : l.op.w)),
        });
        continue;
      }
      const how = layers.map((l) =>
        l.op.op === "text" && !l.op.childLayout
          ? l.op.wrap
            ? "FIXED"
            : "HUG"
          : sizedBy(l.op, axis)
      );
      const sizes = layers.map((l) => sizeOn(l.op, axis));
      // Under a row in some modes and a column in others, its width is what wraps it.
      const turns =
        axis === "H" &&
        new Set(layers.map((l) => (l.parent ? flowOf(l.parent)?.mode : 0))).size > 1;
      const mixed = turns || how.some((h) => h !== how[0]);
      if (!mixed && how[0] !== "FIXED") continue;
      if (mixed) {
        // Fixed with each mode's own size is what each of them comes to.
        const key = axis === "H" ? "sizingH" : "sizingV";
        if (out.childLayout) out.childLayout[key] = "FIXED";
        if (layout) layout[key] = "FIXED";
      }
      if (sizes.some((v) => Math.abs(v - (sizes[0] as number)) > SIZE_TOLERANCE)) {
        values.push({ field, values: sizes });
      }
    }
    if (layout && out.op === "frame") out.layout = layout;
    if (out.op === "instance") {
      out.resize = layers.some((l) => l.op.op === "instance" && l.op.resize);
    }
    if (out.op === "text") {
      // A text of a width of its own wraps at it, however many lines it came to.
      const own = out.childLayout ? out.childLayout.sizingH === "FIXED" : true;
      const anyWraps = layers.some((l) => l.op.op === "text" && l.op.wrap);
      out.wrap = anyWraps || (own && values.some((v) => v.field === "w"));
    }
    return { op: out, values, ...(restyled > 0 ? { restyled } : {}) };
  };
  return { shape, merge };
}

/** One capture's ops before components, and what names them, as `shareVariantSets` takes it. */
export type VariantInput = {
  ops: PlanOp[];
  /** A node id to the component it is the root of. */
  named: Map<string, FoundComponent>;
  hovers?: Map<string, StatePatches>;
  /** Name each instance text's captured id, for a capture with a language. */
  sources?: boolean;
  /**
   * Whether its occurrences decide the sets, their properties and the report: the page's own
   * language does, another language's capture takes the same keys. Default true.
   */
  decides?: boolean;
};

/** What the sets of several captures of one page came to, the first capture the widest. */
export type SharedSets = {
  /** Icon definitions, then every variant main after the mains it holds instances of. */
  definitions: { owner: number; ops: PlanOp[] }[];
  /** Per input, its page with each occurrence that joined an instance. */
  pages: PlanOp[][];
  sets: VariantSet[];
  /** Named components made without variant properties, in page order. */
  plain: string[];
  fromMarkers: number;
  /** Per UI library label, the sets its own names gave. */
  fromLibrary: Map<string, number>;
  /** A readable code name a UI library names differently, with the library's label and name. */
  libraryNamed: { from: string; label: string; name: string }[];
  renamed: { from: string; to: string }[];
  notJoined: Map<string, number>;
  /** The sizes the mains bind to Breakpoint variables. */
  sizes: SizeNeed[];
  hoverCapped?: number;
  hoverSwapped?: number;
};

/**
 * Makes one component set of every component the code or markers name at least twice in one of
 * the inputs that decide, for all of them: the props a set's variants differ by are those any of
 * them keeps, each variant's main comes from the first input that has it, and each input's
 * occurrences that look like their variant are instances of it. Null when no name qualifies.
 */
export function shareVariantSets(
  inputs: VariantInput[],
  /** Whether a token or text style key switches by Breakpoint, its value then each device's. */
  switches: (key: string) => boolean = () => false,
  /** Given when the inputs are in Breakpoint modes, so a fixed size may differ between them. */
  sizing?: Sizing,
  /** A site's repeated parts: each qualifies with two occurrences in all, one per page. */
  siteNames?: Set<string>
): SharedSets | null {
  const decidesAt = inputs.map((input) => input.decides !== false);
  const forests = inputs.map((input) => buildForest(input.ops));
  /** Per name, its occurrences in each input. */
  const byName = new Map<string, Tree[][]>();
  for (const [entry, nodes] of forests.entries()) {
    const { named } = inputs[entry] as VariantInput;
    for (const node of nodes) {
      const found = named.get(node.op.id);
      if (!found || node.op.op !== "frame" || !node.parent || node.rotated) continue;
      let perEntry = byName.get(found.name);
      if (!perEntry) {
        perEntry = inputs.map(() => []);
        byName.set(found.name, perEntry);
      }
      perEntry[entry]?.push(node);
    }
  }
  // Inner names first, so an outer one's look reads them as their sets.
  const qualifying = [...byName]
    .filter(
      ([name, perEntry]) =>
        perEntry.some((o, entry) => decidesAt[entry] && o.length >= 2) ||
        (siteNames?.has(name) === true && perEntry.flat().length >= 2)
    )
    .map(([name, perEntry]) => ({
      name,
      perEntry,
      height: Math.max(...perEntry.flat().map((n) => n.height)),
    }))
    .sort((a, b) => a.height - b.height);
  if (qualifying.length === 0) return null;

  const icons = new Icons();
  const variants: Component[] = [];
  const owners = new Map<Component, number>();
  const sets: (VariantSet & { first: { entry: number; node: Tree } })[] = [];
  const notJoined = new Map<string, number>();
  const renamed = new Map<string, { from: string; to: string }>();
  let fromMarkers = 0;
  const fromLibrary = new Map<string, number>();
  const libraryNamed = new Map<string, { from: string; label: string; name: string }>();
  const budget = sizing && { rangeAt: sizing.rangeAt, left: sizing.room, inputs: inputs.length };
  const sizes: SizeNeed[] = [];
  for (const { name, perEntry } of qualifying) {
    const sides = perEntry.flatMap((occurrences, entry) =>
      occurrences.length > 0
        ? [sideOf(entry, occurrences, (inputs[entry] as VariantInput).named)]
        : []
    );
    const decides = (side: Side) => decidesAt[side.entry] === true;
    // A site part that differs by device has a variant per device, one per frame.
    const forced = siteNames?.has(name) ? ["device"] : [];
    const built = buildSet(
      name,
      sides,
      decides,
      icons,
      switches,
      budget,
      forced,
      siteNames?.has(name)
    );
    sizes.push(...built.sizes);
    variants.push(...built.variants);
    for (const [i, c] of built.variants.entries()) owners.set(c, built.owners[i] as number);
    const firstSide = sides.find(decides) as Side;
    const first = { entry: firstSide.entry, node: firstSide.occurrences[0] as Tree };
    const found = sides.filter(decides).flatMap((s) => s.occurrences.map(s.found));
    const markers = found.every((f) => f.source === "marker");
    sets.push({
      name,
      variants: built.variants.length,
      properties: built.properties,
      ...(markers && !siteNames?.has(name) ? { markers: true as const } : {}),
      ...(siteNames?.has(name) ? { site: true as const } : {}),
      first,
    });

    if (built.notJoined > 0) notJoined.set(name, built.notJoined);
    const fromSite = siteNames?.has(name) === true;
    // A library's own name is the library's to report, not a marker's or a data-slot's.
    const named = (f: FoundComponent) => f.library !== undefined && f.name === f.library.name;
    const label = found[0]?.library?.label;
    if (!fromSite && label && found.every((f) => named(f) && f.library?.label === label)) {
      fromLibrary.set(label, (fromLibrary.get(label) ?? 0) + 1);
    } else if (!fromSite && found.every((f) => f.source === "marker" || f.codeName)) {
      fromMarkers++;
    }
    for (const f of found) {
      if (f.library && f.name !== f.library.name) {
        const { label: l, name: n } = f.library;
        libraryNamed.set(`${f.name}\0${n}`, { from: f.name, label: l, name: n });
      }
    }
    for (const { codeName } of found.filter((f) => !named(f))) {
      if (codeName) renamed.set(`${codeName}\0${name}`, { from: codeName, to: name });
    }
  }

  // Every main after the mains it holds instances of.
  const ordered: Component[] = [];
  const visited = new Set<Component>();
  const visit = (component: Component) => {
    if (visited.has(component)) return;
    visited.add(component);
    for (const used of usedBy(component)) if (used.named) visit(used);
    ordered.push(component);
  };
  for (const component of variants) visit(component);

  const notes: HoverNotes = { capped: 0, swapped: 0 };
  const definitions = [
    ...icons.owners.map((owner, i) => ({ owner, ops: icons.ops.slice(2 * i, 2 * i + 2) })),
    ...ordered.map((c) => {
      const owner = owners.get(c) ?? 0;
      const { hovers = new Map(), sources = false } = inputs[owner] as VariantInput;
      return { owner, ops: definition(c, hovers, notes, sources) };
    }),
  ];
  const pages = forests.map((nodes, entry) =>
    nodes
      .filter((n) => n.parent === null)
      .flatMap((r) => flatten(r, (id) => id, (inputs[entry] as VariantInput).sources ?? false))
  );
  const orders = forests.map((nodes) => new Map(nodes.map((n, i) => [n, i])));
  const rank = ({ first }: (typeof sets)[number]) => [
    first.entry,
    orders[first.entry]?.get(first.node) ?? 0,
  ];
  sets.sort((a, b) => {
    const [ea, na] = rank(a) as [number, number];
    const [eb, nb] = rank(b) as [number, number];
    return ea - eb || na - nb;
  });
  return {
    definitions,
    pages,
    sets: sets.filter((set) => set.properties.length > 0).map(({ first: _, ...set }) => set),
    plain: sets.filter((set) => set.properties.length === 0).map((set) => set.name),
    fromMarkers,
    fromLibrary,
    libraryNamed: [...libraryNamed.values()],
    renamed: [...renamed.values()],
    notJoined,
    sizes,
    ...(notes.capped > 0 ? { hoverCapped: notes.capped } : {}),
    ...(notes.swapped > 0 ? { hoverSwapped: notes.swapped } : {}),
  };
}

/**
 * Makes a component set of every component the page's code or markers name at least twice in
 * `ops`: one variant per combination of props seen, its definition at the front, inner-first, and
 * each occurrence that looks like its variant an instance of it with its `Label`, `Show icon` and
 * `Icon` values. One without variant properties is a plain component, listed in `plain`. `named`
 * maps a node id to the component it is the root of. What is left goes on to `extractComponents`.
 */
export function extractVariantSets(
  ops: PlanOp[],
  named: Map<string, FoundComponent>,
  hovers: Map<string, StatePatches> = new Map(),
  /** Name each instance text's captured id, for a capture with a language. */
  sources = false
): Omit<SharedSets, "definitions" | "pages" | "sizes"> & { ops: PlanOp[] } {
  const none = {
    ops,
    sets: [],
    plain: [],
    fromMarkers: 0,
    fromLibrary: new Map<string, number>(),
    libraryNamed: [],
    renamed: [],
    notJoined: new Map<string, number>(),
  };
  if (named.size === 0) return none;
  const shared = shareVariantSets([{ ops, named, hovers, sources }]);
  if (!shared) return none;
  const { definitions, pages, sizes: _none, ...rest } = shared;
  return { ...rest, ops: [...definitions.flatMap((d) => d.ops), ...(pages[0] ?? [])] };
}

/** The report's lines for a page's sets: each set, markers, names replaced, looks that differ. */
export function componentLines(
  found: Pick<SharedSets, "sets" | "fromMarkers" | "renamed" | "notJoined"> &
    Partial<Pick<SharedSets, "fromLibrary" | "libraryNamed">>
): string[] {
  const lines: string[] = [];
  for (const set of found.sets) {
    // A site part has the site's own lines.
    if (set.site) continue;
    const n = set.variants;
    const listed = set.properties.length > 0 ? ` (${set.properties.join(", ")})` : "";
    const from = set.markers ? "markers" : "code";
    lines.push(`${set.name}: ${n} variant${n === 1 ? "" : "s"} from the page's ${from}${listed}.`);
  }
  if (found.fromMarkers > 0) {
    const n = found.fromMarkers;
    lines.push(`${n} component${n === 1 ? "" : "s"} named by shadcn markers.`);
  }
  for (const [label, n] of found.fromLibrary ?? []) {
    lines.push(`${n} component${n === 1 ? "" : "s"} named by ${label}.`);
  }
  for (const { from, label, name } of found.libraryNamed ?? []) {
    lines.push(`A component named "${from}" in the code is ${label}'s ${name}.`);
  }
  for (const { from, to } of found.renamed) {
    lines.push(`A component named "${from}" in the code was named ${to} from its data-slot.`);
  }
  for (const [name, n] of found.notJoined) {
    // `CarouselItem` reads as `carousel item`.
    const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
    // A name of several words ("Section - Trusted by product builders") can't take a plural "s".
    const phrase = /\s/.test(name);
    const what = phrase
      ? `${n === 1 ? "copy" : "copies"} of ${name}`
      : `${words}${n === 1 ? "" : "s"}`;
    // A plain component has no variants: its occurrences differ from the component itself.
    const of = found.sets.some((set) => set.name === name) ? "variant" : "component";
    lines.push(
      n === 1
        ? `1 ${what} looks different from its ${name} ${of} and stays as it is.`
        : `${n} ${what} look different from their ${name} ${of} and stay as they are.`
    );
  }
  return lines;
}

/**
 * What `mapCaptureParts` made a plan's named components from: the capture's ops before any
 * component, with its tags, and the report lines it wrote for them, so a device merge can make the
 * sets again across its frames.
 */
export type ComponentInput = VariantInput & {
  tags: Map<string, string>;
  lines: string[];
  /** The sets and plain components it made, for a review of the capture alone. */
  sets: VariantSet[];
  plain: string[];
};
