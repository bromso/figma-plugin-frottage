import { type HoverPatch, inheritedRanges, STATES, type State, type StatePatches } from "./hover";
import type {
  A11yNote,
  PlanComponentProperty,
  PlanHoverPatch,
  PlanLayout,
  PlanOp,
  PlanOverride,
  PlanPropertyValues,
  PlanRun,
} from "./plan";

export type Component = {
  key: string;
  name: string;
  tag: string;
  occurrences: Tree[];
  /** A variant of a component set, with its value of each variant property. */
  set?: { key: string; name: string; values: [string, string][] };
  properties?: PlanComponentProperty[];
  /** The main's text the `Label` property shows, which an instance then needs no override for. */
  label?: number[];
  /** The main's icon child, which an occurrence without it (`iconless`) leaves out. */
  iconAt?: number;
  /** Made from a component the page's code or markers name: a set's variant or a plain one. */
  named?: boolean;
  /**
   * The layer, by child-index path from the main's root, whose children are a slot: what each
   * instance holds there is its own, not overrides of the main's.
   */
  slot?: number[];
  /**
   * The main's root, where its first occurrence is `tuned`: that occurrence's as the variant's
   * occurrences from the code have it, in all its instance overrides.
   */
  root?: PlanOp;
};

export type Tree = {
  op: PlanOp;
  parent: Tree | null;
  children: Tree[];
  /** Levels below this node. Every member of a component has the same height. */
  height: number;
  /** Whether this node or anything under it is rotated. */
  rotated: boolean;
  /** Interned signature: what this node contributes to its parent's. */
  signature: number;
  /** Set on every occurrence, so that a node with this set is an instance. */
  component?: Component;
  /** An occurrence of a set's variant: its property values. */
  properties?: PlanPropertyValues;
  /** An occurrence without its main's icon. */
  iconless?: boolean;
  /** The layer of an occurrence whose children fill its component's slot. */
  slotted?: boolean;
  /** An occurrence whose root differs from its variant's in what an instance can override. */
  tuned?: boolean;
};

/** The node at a child-index path below `top`. */
export function nodeAt(top: Tree, path: number[]): Tree | undefined {
  let node: Tree | undefined = top;
  for (const i of path) node = node?.children[i];
  return node;
}

/**
 * Top-level op fields a look does not depend on. Anything else compares, including new fields.
 * A child's placement comes back in its parent's signature, by `placement`.
 */
const PLACEMENT = [
  "id",
  "parent",
  "name",
  "x",
  "y",
  "childLayout",
  "nodeKey",
  "link",
  "linkPage",
  "a11y",
  "a11yAt",
  // Disabled is a state of the instance, not a look of the component.
  "disabledState",
  "disabledFrom",
];
const CONTENT: Partial<Record<PlanOp["op"], string[]>> = {
  text: ["text", "runs"], // the runs' looks are added back by `runLooks`
  image: ["hash"],
};
/**
 * Fields excluded wherever they sit in an op. Token keys follow the value beside them; a run's
 * range and link are content, which a text override carries.
 */
export const INNER = new Set(["colorKey", "styleKey", "start", "end", "href"]);

/**
 * `INNER` and every other token and style key, for comparing across pages or devices: a key follows
 * the value beside it, and each page binds its own, so one page may bind what another leaves plain.
 */
export const TOKENS = new Set([
  ...INNER,
  "spacingKeys",
  "radiusKeys",
  "effectStyleKey",
  "gradientStyleKey",
  "textKey",
]);

const without = (inner: Set<string>) => (key: string, value: unknown) =>
  inner.has(key) ? undefined : value;

/** Runs that differ only by something excluded read as one run. */
function runLooks(runs: PlanRun[], inner: Set<string>): string[] {
  const looks = runs.map((r) => JSON.stringify(r, without(inner)));
  return looks.filter((look, i) => look !== looks[i - 1]);
}

/**
 * A text with its colour left out, for comparing a site's parts across pages: a nav link coloured as
 * the current page differs only there, and a text override carries the colour back.
 */
export function uncoloured(op: PlanOp): PlanOp {
  if (op.op !== "text") return op;
  return { ...op, runs: op.runs.map((r) => ({ ...r, color: { r: 0, g: 0, b: 0 }, opacity: 1 })) };
}

/** Everything in the op that compares, leaving out `skip` as well, and `inner` at any depth. */
export function ownLook(op: PlanOp, skip: string[] = [], inner = INNER): string {
  const excluded = new Set([...PLACEMENT, ...(CONTENT[op.op] ?? []), ...skip, ...inner]);
  if (op.op === "text" && !op.wrap) excluded.add("w");
  const kept = Object.entries(op).filter(([key]) => !excluded.has(key));
  const look = op.op === "text" ? [...kept, ["runs", runLooks(op.runs, inner)]] : kept;
  return JSON.stringify(look, without(inner));
}

type AutoLayout = Extract<PlanLayout, { sizingH: unknown }>;

const isAuto = (layout: PlanLayout): layout is AutoLayout =>
  layout.mode === "HORIZONTAL" || layout.mode === "VERTICAL";

/** Sizes that follow the content, at any depth: the instance hugs again, so they never compare. */
export function hugged(op: PlanOp): string[] {
  if (op.op !== "frame" || !isAuto(op.layout)) return [];
  const { sizingH, sizingV } = op.layout;
  return [...(sizingH === "HUG" ? ["w"] : []), ...(sizingV === "HUG" ? ["h"] : [])];
}

/**
 * What a definition's root leaves out. Auto layout moves the children, so `resize` takes care of any
 * size; without it, a resize would not move them.
 */
export function rootSize({ op, children }: Tree): string[] {
  if (op.op !== "frame") return [];
  return isAuto(op.layout) || children.length === 0 ? ["w", "h"] : [];
}

/**
 * A text in a row that either keeps to one line or wraps at the room the row leaves it: the same
 * label at another width. An instance can switch it between the two, by `textAutoResize` and
 * filling the row, though it cannot set a width; so its width, wrap and lines never compare.
 */
export function rewraps({ op, parent }: Tree): boolean {
  if (op.op !== "text" || parent?.op.op !== "frame") return false;
  if (parent.op.layout.mode !== "HORIZONTAL") return false;
  const sizing = op.childLayout?.sizingH;
  return op.wrap ? sizing === "FIXED" || sizing === "FILL" : sizing === "HUG";
}

/** Positions come from subtracting page coordinates, so they carry rounding noise. */
const tenth = (n: number) => Math.round(n * 10) / 10;

/** The edge a label stays on as its text changes; other layers are placed by their left edge. */
function anchorX(op: PlanOp): number {
  if (op.op !== "text" || op.wrap) return op.x;
  if (op.align === "CENTER") return op.x + op.w / 2;
  return op.align === "RIGHT" ? op.x + op.w : op.x;
}

/** How a child sits in its parent. `x` and `y` count only where the parent's layout does not set them. */
export function placement({ op }: Tree, parent: Tree): string {
  const free =
    (parent.op.op === "frame" && parent.op.layout.mode === "NONE") ||
    op.childLayout?.positioning === "ABSOLUTE";
  const at = free ? [tenth(anchorX(op)), tenth(op.y)] : [];
  return JSON.stringify([op.childLayout ?? null, ...at]);
}

/**
 * What a repeated child adds: its tag, so it can be swapped, and any size an instance won't take on
 * its own. No override holds a size, so a child of another fixed size is another component.
 */
export function bareTag(tag: string, { op }: Tree): string {
  const follows = hugged(op);
  const free = (axis: "w" | "h", sizing: "sizingH" | "sizingV") =>
    follows.includes(axis) || op.childLayout?.[sizing] === "FILL";
  const w = free("w", "sizingH") ? "" : op.w;
  const h = free("h", "sizingV") ? "" : op.h;
  return `tag:${tag}:${w}x${h}`;
}

/**
 * What an instance op adds to a signature: the set it is a variant of, or its component, and a size
 * it is set to. Its variant, label and other values are overrides of whatever holds it.
 */
function instanceLook(op: Extract<PlanOp, { op: "instance" }>): string {
  const of = op.key.startsWith("set:") ? op.key.slice(0, op.key.indexOf("|")) : op.key;
  return `instance:${of}:${op.resize ? `${op.w}x${op.h}` : ""}`;
}

export function buildForest(ops: PlanOp[]): Tree[] {
  const byId = new Map<string, Tree>();
  const nodes: Tree[] = [];
  for (const op of ops) {
    const parent = op.parent === null ? null : (byId.get(op.parent) ?? null);
    const node: Tree = { op, parent, children: [], height: 0, rotated: false, signature: 0 };
    byId.set(op.id, node);
    parent?.children.push(node);
    nodes.push(node);
  }
  // Parents come before their children in `ops`, so backwards sees each child first.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i] as Tree;
    node.rotated ||= "rotation" in node.op && node.op.rotation !== undefined;
    if (!node.parent) continue;
    node.parent.height = Math.max(node.parent.height, node.height + 1);
    node.parent.rotated ||= node.rotated;
  }
  return nodes;
}

/** Marks every occurrence and returns the components, inner-first. */
function findComponents(nodes: Tree[], tags: Map<string, string>): Component[] {
  const interned = new Map<string, number>();
  const intern = (text: string): number => {
    let n = interned.get(text);
    if (n === undefined) {
      n = interned.size + 1;
      interned.set(text, n);
    }
    return n;
  };

  const levels: Tree[][] = [];
  for (const node of nodes) {
    const level = levels[node.height];
    if (level) level.push(node);
    else levels[node.height] = [node];
  }

  const found: Component[] = [];
  const perTag = new Map<string, number>();
  // One height at a time, inner first: everything below a node is settled when it is reached, and
  // no component can hold itself, however a child that reads as a bare tag hides what is under it.
  for (const level of levels) {
    const groups = new Map<string, Tree[]>();
    for (const node of level) {
      const below = node.children
        .map((c) => {
          const look = c.component ? bareTag(c.component.tag, c) : c.signature;
          return `${placement(c, node)}${look}`;
        })
        .join(",");
      const own =
        node.op.op === "instance" ? instanceLook(node.op) : ownLook(node.op, hugged(node.op));
      node.signature = intern(`${own}|${below}`);
      const tag = tags.get(node.op.id);
      if (!tag?.includes("-") || node.op.op !== "frame" || !node.parent || node.rotated) continue;
      const group = `${tag}\0${ownLook(node.op, rootSize(node))}|${below}`;
      const members = groups.get(group);
      if (members) members.push(node);
      else groups.set(group, [node]);
    }
    for (const [group, occurrences] of groups) {
      if (occurrences.length < 2) continue;
      const tag = group.slice(0, group.indexOf("\0"));
      const n = (perTag.get(tag) ?? 0) + 1;
      perTag.set(tag, n);
      const component = { key: `${tag}#${n}`, name: `${tag} / ${n}`, tag, occurrences };
      for (const node of occurrences) node.component = component;
      found.push(component);
    }
  }
  for (const component of found) {
    if (perTag.get(component.tag) === 1) component.name = component.tag;
  }
  return found;
}

const childAt = (children: Tree[], i: number) => children[i] as Tree;

/**
 * Each child of `node` beside the child of `base` it stands for, with that one's index, which is its
 * index down the expanded tree. An occurrence without its main's icon leaves that child out.
 */
function besides(base: Tree, node: Tree): { base: Tree; node: Tree; at: number }[] {
  const icon = node.component?.iconAt;
  const skip =
    icon !== undefined && node.iconless && base === node.component?.occurrences[0] ? icon : -1;
  return node.children.map((child, i) => {
    const at = skip >= 0 && i >= skip ? i + 1 : i;
    return { base: childAt(base.children, at), node: child, at };
  });
}

/**
 * What a tuned occurrence sets on its instance, at `path`: each only where its main differs, and
 * nothing for one that differs in what needs no override, as a one-line label's alignment.
 */
function rootOverride({ op, component }: Tree, path: number[]): PlanOverride[] {
  if (op.op !== "frame" || !isAuto(op.layout)) return [];
  const main = component?.root ?? component?.occurrences[0]?.op;
  const base = main?.op === "frame" ? main : undefined;
  const { padding } = op.layout;
  if (!base || !isAuto(base.layout)) return [{ path, kind: "root", padding, effects: op.effects }];
  const [own, theirs] = [hugged(op), hugged(base)];
  const sides = ["w", "h"] as const;
  const hugs = sides.filter((side) => own.includes(side) && !theirs.includes(side));
  const ownWidth = !own.includes("w") && theirs.includes("w");
  const extra = {
    ...(op.fills.length > base.fills.length ? { fills: op.fills } : {}),
    ...(op.clips !== base.clips ? { clips: op.clips } : {}),
    ...(hugs.length > 0 ? { hugs } : {}),
    ...(ownWidth ? { ownWidth } : {}),
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const plain = same(padding, base.layout.padding) && same(op.effects, base.effects);
  if (plain && Object.keys(extra).length === 0) return [];
  return [{ path, kind: "root", padding, effects: op.effects, ...extra }];
}

const samePath = (p: number[], q: number[]) =>
  p.length === q.length && p.every((n, i) => n === q[i]);

/**
 * How `occurrence` differs from its component's first occurrence, parents before children. With
 * `sources`, every text is an override that names its captured text, so it can bind on its own.
 */
function overridesOf(
  occurrence: Tree,
  sources: boolean,
  /** Gets each slot layer below, its own and nested instances', with its path. */
  slots: { path: number[]; node: Tree }[] = []
): PlanOverride[] {
  const first = occurrence.component?.occurrences[0] as Tree;
  if (occurrence === first) return [];
  const overrides: PlanOverride[] = [];
  const stack = [{ base: first, node: occurrence, path: [] as number[], swapped: false }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node, path } = at;
    let { base, swapped } = at;
    const shown = base;
    if (node.component && base.component !== node.component) {
      overrides.push({ path, kind: "swap", key: node.component.key });
      base = node.component.occurrences[0] as Tree;
      // A swap may keep or drop what was set below it, so nothing there can be taken as read.
      swapped = true;
    } else if (
      node !== occurrence &&
      node.component?.named &&
      base !== node.component.occurrences[0]
    ) {
      // Another occurrence of the same variant may lack the icon, so the walk goes on beside the
      // main, which is what the expanded tree holds; what that occurrence set is no longer known.
      base = node.component.occurrences[0] as Tree;
      swapped = true;
    }
    // The instance's own is set once, by `instanceOp`: its main's first occurrence carries it too.
    if (node !== occurrence && node.tuned) overrides.push(...rootOverride(node, path));
    if (node !== occurrence && node.properties) {
      const same = JSON.stringify(node.properties) === JSON.stringify(shown.properties);
      if (swapped || !same)
        overrides.push({ path, kind: "properties", properties: node.properties });
    }
    if (base.op.op === "text" && node.op.op === "text") {
      const { text, runs } = node.op;
      const same = text === base.op.text && JSON.stringify(runs) === JSON.stringify(base.op.runs);
      if (sources) overrides.push({ path, kind: "text", text, runs, source: node.op.id });
      else if (swapped || !same) overrides.push({ path, kind: "text", text, runs });
      // Figma cannot resize a layer inside an instance, but it can wrap a row's label again.
      const { wrap } = node.op;
      if (rewraps(node) && rewraps(base) && (swapped || wrap !== base.op.wrap)) {
        overrides.push({ path, kind: "wrap", wraps: wrap });
      }
    } else if (base.op.op === "image" && node.op.op === "image") {
      const { hash } = node.op;
      if (swapped || hash !== base.op.hash) overrides.push({ path, kind: "image", hash });
    } else if (base.op.op === "instance" && node.op.op === "instance") {
      // An instance op holding its own variant and values, as a set's instance does in a
      // structural component: the copy swaps to its variant and sets its values below.
      const { key, properties, overrides: own } = node.op;
      const other = key !== base.op.key;
      if (other) overrides.push({ path, kind: "swap", key });
      const fresh = swapped || other;
      if (
        properties &&
        (fresh || JSON.stringify(properties) !== JSON.stringify(base.op.properties))
      ) {
        overrides.push({ path, kind: "properties", properties });
      }
      if (fresh || JSON.stringify(own) !== JSON.stringify(base.op.overrides)) {
        for (const o of own) overrides.push({ ...o, path: [...path, ...o.path] });
      }
    }
    // What fills a slot is the instance's own, not an override.
    if (node.slotted) {
      slots.push({ path, node });
      continue;
    }
    const pairs = besides(base, node);
    for (let i = pairs.length - 1; i >= 0; i--) {
      const pair = pairs[i] as (typeof pairs)[number];
      stack.push({ base: pair.base, node: pair.node, path: [...path, pair.at], swapped });
    }
  }
  return overrides;
}

/**
 * Visits the layers an occurrence stands for with their child-index path, as its overrides go:
 * through swaps and named components, not into what fills a slot (placed as the page's own
 * layers). A nested instance op is visited as itself, so its own carried paths can be prefixed.
 */
function byPath(occurrence: Tree, visit: (node: Tree, path: number[]) => void): void {
  const first = occurrence.component?.occurrences[0] as Tree;
  const stack = [{ base: first, node: occurrence, path: [] as number[] }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node, path } = at;
    let { base } = at;
    if (node.component && base.component !== node.component) {
      base = node.component.occurrences[0] as Tree;
    } else if (
      node !== occurrence &&
      node.component?.named &&
      base !== node.component.occurrences[0]
    ) {
      base = node.component.occurrences[0] as Tree;
    }
    visit(node, path);
    if (node.slotted) {
      // Another occurrence fills its slots with its own layers, placed as the page's: it carries
      // nothing for them. In the main's own occurrence every slot's layers, a nested instance's
      // too, are the main's, inside the slot layer, so they are reached by path there: one level
      // down, in the slot.
      if (occurrence !== first) continue;
      for (let i = node.children.length - 1; i >= 0; i--) {
        const child = node.children[i] as Tree;
        stack.push({ base: child, node: child, path: [...path, 0, i] });
      }
      continue;
    }
    const pairs = besides(base, node);
    for (let i = pairs.length - 1; i >= 0; i--) {
      const pair = pairs[i] as (typeof pairs)[number];
      stack.push({ base: pair.base, node: pair.node, path: [...path, pair.at] });
    }
  }
}

/** The links of the layers an occurrence stands for: a main holds none, so each instance carries its own. */
function linksOf(occurrence: Tree): { path: number[]; url: string }[] {
  const links: { path: number[]; url: string }[] = [];
  byPath(occurrence, (node, path) => {
    if (node.op.link) links.push({ path, url: node.op.link });
    if (node.op.op === "instance") {
      for (const l of node.op.links ?? []) links.push({ path: [...path, ...l.path], url: l.url });
    }
  });
  return links;
}

/** The accessibility notes of the layers an occurrence stands for, as its links. */
function notesOf(occurrence: Tree): { path: number[]; notes: A11yNote[] }[] {
  const out: { path: number[]; notes: A11yNote[] }[] = [];
  byPath(occurrence, (node, path) => {
    if (node.op.a11y?.length) out.push({ path, notes: node.op.a11y });
    if (node.op.op === "instance") {
      for (const at of node.op.a11yAt ?? [])
        out.push({ path: [...path, ...at.path], notes: at.notes });
    }
  });
  return out;
}

const isFixed = (layout: PlanLayout, axis: "sizingH" | "sizingV"): boolean =>
  isAuto(layout) ? layout[axis] === "FIXED" : true;

/**
 * An occurrence as an instance op, then what it puts in its slots: each slot layer's children,
 * flattened as page layers are, moved into the slot, which starts inside the layer's padding.
 */
function instanceOps(
  node: Tree,
  id: string,
  parent: string,
  rename: (id: string) => string,
  sources: boolean
): PlanOp[] {
  const found: { path: number[]; node: Tree }[] = [];
  const op = instanceOp(node, id, parent, sources, found);
  if (found.length === 0) return [op];
  const slots = found.map((f, n) => ({ path: [...f.path, 0], id: `${id}#slot${n}` }));
  const content = found.flatMap((f, n) => {
    const into = `${id}#slot${n}`;
    const [top, , , left] = paddingOf(f.node.op);
    return f.node.children.flatMap((child) => {
      const moved = { ...child, op: { ...child.op, x: child.op.x - left, y: child.op.y - top } };
      const childId = rename(child.op.id);
      if (child.component) {
        return instanceOps(moved as Tree, childId, into, rename, sources);
      }
      const ops = flatten(moved as Tree, rename, sources);
      return [{ ...(ops[0] as PlanOp), parent: into } as PlanOp, ...ops.slice(1)];
    });
  });
  return [{ ...op, slots } as PlanOp, ...content];
}

/** A frame's padding, [top, right, bottom, left]; none without auto layout. */
function paddingOf(op: PlanOp): [number, number, number, number] {
  return op.op === "frame" && op.layout.mode !== "NONE" ? op.layout.padding : [0, 0, 0, 0];
}

function instanceOp(
  node: Tree,
  id: string,
  parent: string,
  sources: boolean,
  slots: { path: number[]; node: Tree }[] = []
): PlanOp {
  const component = node.component as Component;
  const first = component.root ?? (component.occurrences[0] as Tree).op;
  const { x, y, w, h, childLayout } = node.op;
  // A component the code names gives its instances its name, as Figma does; the captured layer's
  // name is often a bare tag ("Div") or the occurrence's own text.
  const name = component.named ? (component.set?.name ?? component.name) : node.op.name;
  const layout = first.op === "frame" ? first.layout : { mode: "NONE" as const };
  const { label } = component;
  // An instance's Label property shows its text; with `sources` the override stays, to bind it.
  const own = node.tuned ? rootOverride(node, []) : [];
  const overrides = [
    ...own,
    ...overridesOf(node, sources, slots).filter(
      (o) => sources || !label || o.kind !== "text" || !samePath(o.path, label)
    ),
  ];
  return {
    op: "instance",
    id,
    parent,
    name,
    x,
    y,
    w,
    h,
    key: component.key,
    resize:
      (isFixed(layout, "sizingH") && w !== first.w) ||
      (isFixed(layout, "sizingV") && h !== first.h) ||
      // A width of its own where the main hugs: the main gives it none.
      own.some((o) => o.kind === "root" && o.ownWidth === true),
    overrides,
    ...(node.properties ? { properties: node.properties } : {}),
    ...(node.op.disabledState ? { state: "Disabled" as const } : {}),
    ...(childLayout ? { childLayout } : {}),
    ...(node.op.nodeKey !== undefined ? { nodeKey: node.op.nodeKey } : {}),
    ...(() => {
      const links = linksOf(node);
      return links.length > 0 ? { links } : {};
    })(),
    ...(() => {
      const a11yAt = notesOf(node);
      return a11yAt.length > 0 ? { a11yAt } : {};
    })(),
  };
}

/** The ops of a subtree, in order, with a repeated element below `top` as one instance op. */
export function flatten(top: Tree, rename: (id: string) => string, sources: boolean): PlanOp[] {
  const out: PlanOp[] = [];
  const stack = [top];
  for (let node = stack.pop(); node; node = stack.pop()) {
    const { op } = node;
    const id = rename(op.id);
    const parent = op.parent === null ? null : rename(op.parent);
    if (node !== top && node.component) {
      out.push(...instanceOps(node, id, parent as string, rename, sources));
      continue;
    }
    out.push({ ...op, id, parent } as PlanOp);
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(childAt(node.children, i));
  }
  return out;
}

/** The most patches one component carries; a page with more is cut off there. */
export const MAX_HOVER_PATCHES = 200;

/**
 * A patch as the main takes it. Text can differ between occurrences, so its ranges are found again
 * in the main's. Null when that leaves nothing to change.
 */
function forMain(patch: HoverPatch, path: number[], base: Tree): PlanHoverPatch | null {
  const { resting, ...rest } = patch;
  if (!rest.textColor || base.op.op !== "text") return { path, ...rest };
  const { textColor, ranges: _theirs, ...others } = rest;
  // A state only Dark has keeps Light's own colour and binds it: its runs are those at that colour.
  const same = (c: { r: number; g: number; b: number }, d: typeof c) =>
    c.r === d.r && c.g === d.g && c.b === d.b;
  const keeps =
    rest.textColorKey !== undefined && resting !== undefined && same(textColor, resting);
  const ranges = keeps
    ? atColour(base.op.runs, textColor)
    : inheritedRanges(base.op.runs, textColor, resting);
  if (ranges.length > 0) return { path, ...others, textColor, ranges };
  return Object.keys(others).length > 0 ? { path, ...others } : null;
}

/** The ranges of runs coloured `color`, joined where they touch. */
function atColour(
  runs: Extract<PlanOp, { op: "text" }>["runs"],
  color: { r: number; g: number; b: number; a: number }
): [number, number][] {
  const out: [number, number][] = [];
  for (const run of runs) {
    const c = run.color;
    if (c.r !== color.r || c.g !== color.g || c.b !== color.b || run.opacity !== color.a) continue;
    const last = out.at(-1);
    if (last && last[1] === run.start) last[1] = run.end;
    else out.push([run.start, run.end]);
  }
  return out;
}

type OccurrenceHover = { patches: PlanHoverPatch[]; capped: boolean; swapped: number };

/**
 * The hover patches of one occurrence, by index down the expanded tree, parents first, walked
 * beside the main. At a nested swap the main holds another component, so nothing there carries over.
 */
function hoverOf(
  top: Tree,
  hovers: Map<string, StatePatches>,
  state: State = "hover"
): OccurrenceHover {
  const first = top.component?.occurrences[0] as Tree;
  const out: OccurrenceHover = { patches: [], capped: false, swapped: 0 };
  const stack = [{ node: top, base: first, path: [] as number[] }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node, path } = at;
    let { base } = at;
    // A component inside has its own Focus and Disabled: focusing or disabling this one is not
    // focusing or disabling that one, so they stop there. Hover reaches in, as hovering does.
    if (node !== top && node.component && state !== "hover") continue;
    if (node.component && base.component !== node.component) {
      out.swapped += hoversBelow(node, hovers, state);
      continue;
    }
    if (node !== top && node.component?.named) base = node.component.occurrences[0] as Tree;
    const hover = hovers.get(node.op.id)?.[state];
    const patch = hover && forMain(hover, path, base);
    if (patch) {
      if (out.patches.length >= MAX_HOVER_PATCHES) return { ...out, capped: true };
      out.patches.push(patch);
    }
    // Another occurrence's slot holds its own layers; the main's are below its slot layer. So
    // does a nested component's occurrence other than its first, whose main the walk now reads.
    if (node.slotted && top !== first) continue;
    if (node.slotted && node.component?.named && node !== base) continue;
    const into = node.slotted ? [...path, 0] : path;
    const pairs = besides(base, node);
    for (let i = pairs.length - 1; i >= 0; i--) {
      const pair = pairs[i] as (typeof pairs)[number];
      // A layer the main lacks has no place for a patch: its hover can't be shown.
      if (!pair.base) {
        out.swapped += hoversBelow(pair.node, hovers, state);
        continue;
      }
      stack.push({ node: pair.node, base: pair.base, path: [...into, pair.at] });
    }
  }
  return out;
}

/** How many layers of a subtree change on hover. */
function hoversBelow(top: Tree, hovers: Map<string, StatePatches>, state: State): number {
  let count = 0;
  const stack = [top];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (hovers.get(node.op.id)?.[state]) count++;
    stack.push(...node.children);
  }
  return count;
}

export type HoverNotes = { capped: number; swapped: number };

/** The name of a component's slot layer, which Figma gives its slot property too. */
export const SLOT_NAME = "Content";

/**
 * `ops` with a slot as the only child of the layer `holderId`: it lays out what the layer held as
 * the layer did, inside its padding, filling it on each axis the layer does not hug.
 */
function withSlot(ops: PlanOp[], holderId: string): PlanOp[] {
  const at = ops.findIndex((o) => o.id === holderId);
  const holder = ops[at];
  if (holder?.op !== "frame" || holder.layout.mode === "NONE") return ops;
  if (holder.layout.mode === "GRID") return ops;
  const { layout } = holder;
  const [top, right, bottom, left] = layout.padding;
  const id = `${holderId}#slot`;
  const { padding: _padding, ...gaps } = layout.spacingKeys ?? {};
  const follows = (sizing: "FIXED" | "HUG") => (sizing === "HUG" ? "HUG" : "FILL");
  const slot: PlanOp = {
    op: "frame",
    id,
    parent: holderId,
    name: SLOT_NAME,
    x: left,
    y: top,
    w: Math.max(0, holder.w - left - right),
    h: Math.max(0, holder.h - top - bottom),
    fills: [],
    strokes: null,
    radius: [0, 0, 0, 0],
    opacity: 1,
    effects: [],
    clips: false,
    layout: {
      ...layout,
      padding: [0, 0, 0, 0],
      strokesIncluded: undefined,
      ...(Object.keys(gaps).length > 0 ? { spacingKeys: gaps } : { spacingKeys: undefined }),
    },
    childCount: holder.childCount,
    slot: true,
    childLayout: {
      positioning: "AUTO",
      sizingH: follows(layout.sizingH),
      sizingV: follows(layout.sizingV),
    },
  };
  const clean = (o: PlanOp) => JSON.parse(JSON.stringify(o)) as PlanOp; // drops the undefined fields set above
  return [
    ...ops.slice(0, at),
    { ...holder, childCount: 1 },
    clean(slot),
    ...ops
      .slice(at + 1)
      .map((o) =>
        o.parent === holderId ? ({ ...o, parent: id, x: o.x - left, y: o.y - top } as PlanOp) : o
      ),
  ];
}

export function definition(
  component: Component,
  hovers: Map<string, StatePatches>,
  notes: HoverNotes,
  sources: boolean
): PlanOp[] {
  const { key, name } = component;
  const first = component.occurrences[0] as Tree;
  // A definition's layers are no occurrence: whether one was disabled goes on its instance, and
  // the main keeps the enabled look.
  const flat = flatten(first, (id) => `${key}/${id}`, sources).map((op) => {
    const {
      disabledState: _instanceOnly,
      disabledFrom: _enabled,
      darkLook: _compared,
      ...rest
    } = op;
    return rest as PlanOp;
  });
  // A tuned first occurrence's root is not the main's: what it overrides is its own.
  if (component.root && flat[0]) {
    flat[0] = { ...component.root, id: flat[0].id, parent: flat[0].parent } as PlanOp;
  }
  const holder = component.slot && nodeAt(first, component.slot);
  const [root, ...rest] = holder ? withSlot(flat, `${key}/${holder.op.id}`) : flat;
  const { childLayout: _placedByInstances, ...own } = root as Extract<PlanOp, { op: "frame" }>;
  const patched: Partial<Record<State, PlanHoverPatch[]>> = {};
  if (hovers.size > 0) {
    for (const state of STATES) {
      // The first occurrence that changes in the state; the others share its structure.
      for (const occurrence of component.occurrences) {
        const found = hoverOf(occurrence, hovers, state);
        if (found.capped) notes.capped++;
        notes.swapped += found.swapped;
        if (found.patches.length > 0) {
          patched[state] = found.patches;
          break;
        }
      }
    }
  }
  const { set, properties } = component;
  const info = {
    key,
    name,
    ...patched,
    ...(set ? { set } : {}),
    ...(properties && properties.length > 0 ? { properties } : {}),
  };
  return [{ ...own, parent: null, name, x: 0, y: 0, component: info }, ...rest];
}

/**
 * Every instance on the canvas of a finished `ops`. An instance inside a definition exists once in
 * the main and once in each copy of it, and definitions come inner-first, so going backwards each
 * copy count is final.
 */
export function canvasInstances(ops: PlanOp[]): number {
  // Each root's subtree follows it, parents first.
  const roots: PlanOp[][] = [];
  for (const op of ops) {
    const last = roots[roots.length - 1];
    if (op.parent === null || !last) roots.push([op]);
    else last.push(op);
  }
  const copies = new Map<string, number>();
  let total = 0;
  for (let i = roots.length - 1; i >= 0; i--) {
    const subtree = roots[i] as PlanOp[];
    const root = subtree[0] as PlanOp;
    const key = root.op === "frame" ? root.component?.key : undefined;
    const times = key === undefined ? 1 : (copies.get(key) ?? 1);
    for (const op of subtree) {
      if (op.op !== "instance") continue;
      copies.set(op.key, (copies.get(op.key) ?? 1) + times);
      total += times;
    }
  }
  return total;
}

/**
 * Hoists repeated custom elements to definitions at the front of `ops`, inner-first, and turns each
 * occurrence, the first too, into an `instance` op. A component is one tag and one signature used
 * at least twice. `tags` maps a node id to its tag. Definitions already at the front of `ops`, a
 * set's variants, stay there. `instances` counts them on the canvas, so it can exceed the
 * `instance` ops. `hovers` maps a node id to what `:hover` changes there; a definition carries
 * those of the first occurrence that has any.
 */
export function extractComponents(
  ops: PlanOp[],
  tags: Map<string, string>,
  hovers: Map<string, StatePatches> = new Map(),
  /** Name each instance text's captured id, for a capture with a language. */
  sources = false
): {
  ops: PlanOp[];
  components: number;
  instances: number;
  hoverCapped?: number;
  hoverSwapped?: number;
} {
  const nodes = buildForest(ops);
  const found = findComponents(nodes, tags);
  if (found.length === 0) return { ops, components: 0, instances: canvasInstances(ops) };
  // Definitions already in `ops`, such as a set's variants, stay in front as they are.
  const made = new Set<Tree>();
  for (const node of nodes) {
    if (node.parent ? made.has(node.parent) : node.op.op === "frame" && node.op.component) {
      made.add(node);
    }
  }
  const roots = nodes.filter((n) => n.parent === null && !made.has(n));
  const notes: HoverNotes = { capped: 0, swapped: 0 };
  const definitions = found.map((c) => definition(c, hovers, notes, sources));
  const page = roots.flatMap((r) => flatten(r, (id) => id, sources));
  const out = [
    ...nodes.filter((n) => made.has(n)).map((n) => n.op),
    ...definitions.flat(),
    ...page,
  ];
  return {
    ops: out,
    components: found.length,
    instances: canvasInstances(out),
    ...(notes.capped > 0 ? { hoverCapped: notes.capped } : {}),
    ...(notes.swapped > 0 ? { hoverSwapped: notes.swapped } : {}),
  };
}
