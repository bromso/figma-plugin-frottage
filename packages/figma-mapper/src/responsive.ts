import { isSectionName } from "./names";
import type { PlanOp } from "./plan";

/**
 * One page in every Breakpoint mode as a single plan. Each mode's page is laid over the widest by
 * the keys its capture gave its nodes: the same element has the same key at every width.
 *
 * A layer that is the same in every mode it is in is one layer. One that only some modes have is
 * shown in those modes, by a boolean variable its `visibleKey` names. One that differs is kept
 * once per group of modes that agree, each copy shown in its group's modes, and inside a copy the
 * same goes on across its modes. So a difference costs the smallest layer that holds it.
 *
 * A copy is built inside one of its own modes: `buildMode` on every op says which, so the applier
 * can switch the frame there first and each layer is laid out, measured and verified as on the
 * page at that width.
 */

/** One mode's page, before structural components: frames, texts and shared instances. */
export type ModePage = { mode: string; width: number; ops: PlanOp[] };

export type ResponsiveSection = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
};
/** What the page's top layers measure in one mode, relative to the frame, for the plugin's check. */
export type ResponsiveCheck = { mode: string; sections: ResponsiveSection[] };

export type ResponsiveFrame = {
  ops: PlanOp[];
  /** The modes each boolean a `visibleKey` names is true in, by key. */
  shows: Map<string, string[]>;
  checks: ResponsiveCheck[];
  /** Layers every mode shares, and the widest page's layers. */
  shared: number;
  total: number;
  /** Names of the layers kept per group of modes. */
  kept: string[];
  /** Texts whose words differ between modes: the widest's show. */
  textsDiffer: number;
  /** Images that are another file in some mode: the widest's shows. */
  imagesDiffer: number;
  /** The sizes and spacings that follow the breakpoint. */
  layout: LayoutVariable[];
  /** Text runs whose size differs by breakpoint and whose text style was left off. */
  restyled: number;
};

/** A layer as a joiner sees it: its op, the op above it and the ops below it. */
export type Placed = { op: PlanOp; parent: PlanOp | null; kids: PlanOp[] };

export type LayoutField =
  | "fontSize"
  | "lineHeight"
  | "letterSpacing"
  | "x"
  | "y"
  | "w"
  | "h"
  | "itemSpacing"
  | "counterSpacing"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft";
/**
 * A value of a merged layer that differs by mode: one per layer merged, in their order. A text's
 * type values name the run they are of.
 */
export type LayoutValue = { field: LayoutField; values: number[]; run?: number };

/** Says when layers of one element in several modes can be one layer, and makes that layer. */
export type Joiner = {
  /** What must be equal for two layers to be one. */
  shape: (layer: Placed) => string;
  /**
   * The one op for layers of one shape, widest first, and what differs; null when they cannot be
   * one. `restyled` counts text runs whose text style was left off, as it cannot switch.
   */
  merge: (layers: Placed[]) => { op: PlanOp; values: LayoutValue[]; restyled?: number } | null;
};

/** A Breakpoint variable a merged layer binds to: one value per page, widest first. */
export type LayoutVariable = { key: string; name: string; field: LayoutField; values: number[] };

type Node = {
  op: PlanOp;
  key: string;
  parent: Node | null;
  kids: Node[];
  /** Which of its parent instance's slots it is in. */
  slot: number | null;
};

type Member = { mode: number; node: Node };
type Unified = {
  /** The modes it stands for, widest first; `from` is the first. */
  modes: number[];
  from: Member;
  members: Member[];
  /** The one op that stands for the members, and what differs between them. */
  op: PlanOp;
  values: LayoutValue[];
  restyled?: number;
  kids: Unified[];
  /** Whether its key came out as several copies under its parent. */
  copy: boolean;
};

const SLOT = /#slot(\d+)$/;
const GRID_TOLERANCE = 1;
const PADDING = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"] as const;
const FIELD_NAMES: Record<LayoutField, string> = {
  fontSize: "font-size",
  lineHeight: "line-height",
  letterSpacing: "letter-spacing",
  x: "left",
  y: "top",
  w: "width",
  h: "height",
  itemSpacing: "gap",
  counterSpacing: "counter-gap",
  paddingTop: "padding-top",
  paddingRight: "padding-right",
  paddingBottom: "padding-bottom",
  paddingLeft: "padding-left",
};

/** A name's part in a variable's: lower case, dashes for what is neither a letter nor a digit. */
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
    .replaceAll(/^-+|-+$/g, "") || "layer";
export const WIDTH_KEY = "breakpoint:breakpoint/width";
const LEVELS_CHECKED = 2;

/**
 * A grid of one row as a row, and of one column as a column, its children at the sizes they have:
 * what such a grid lays out, in the layout that can wrap between modes. Other grids stay grids.
 */
function flowed(ops: PlanOp[]): PlanOp[] {
  const turned = new Set<string>();
  const kidsOf = new Map<string, PlanOp[]>();
  for (const op of ops) {
    if (op.parent === null) continue;
    kidsOf.set(op.parent, [...(kidsOf.get(op.parent) ?? []), op]);
  }
  const out = ops.map((op): PlanOp => {
    if (op.op !== "frame" || op.layout.mode !== "GRID") return op;
    const { rows, columns, rowGap, columnGap, padding, spacingKeys, strokesIncluded } = op.layout;
    if (rows.length !== 1 && columns.length !== 1) return op;
    const row = columns.length > 1;
    // Only where a flow puts every child where the grid has it: each cell taken in order, each
    // child from its cell's start to the next gap, all from the same edge across.
    const kids = (kidsOf.get(op.id) ?? []).filter((k) => k.childLayout?.positioning !== "ABSOLUTE");
    if (kids.length !== (row ? columns.length : rows.length)) return op;
    const gap = row ? columnGap : rowGap;
    const [top, , , left] = padding;
    let at = row ? left : top;
    for (const kid of kids) {
      const [start, size, across, edge] = row
        ? [kid.x, kid.w, kid.y, top]
        : [kid.y, kid.h, kid.x, left];
      if (Math.abs(start - at) > GRID_TOLERANCE || Math.abs(across - edge) > GRID_TOLERANCE) {
        return op;
      }
      at = start + size + gap;
    }
    turned.add(op.id);
    const gapKey = row ? spacingKeys?.columnGap : spacingKeys?.rowGap;
    return {
      ...op,
      layout: {
        mode: row ? "HORIZONTAL" : "VERTICAL",
        wrap: false,
        itemSpacing: row ? columnGap : rowGap,
        counterSpacing: null,
        padding,
        primaryAlign: "MIN",
        counterAlign: "MIN",
        sizingH: "FIXED",
        sizingV: "FIXED",
        ...(gapKey || spacingKeys?.padding
          ? {
              spacingKeys: {
                ...(gapKey ? { itemSpacing: gapKey } : {}),
                ...(spacingKeys?.padding ? { padding: spacingKeys.padding } : {}),
              },
            }
          : {}),
        ...(strokesIncluded ? { strokesIncluded } : {}),
      },
    };
  });
  return out.map((op): PlanOp => {
    if (op.parent === null || !turned.has(op.parent) || !op.childLayout) return op;
    if (op.childLayout.positioning === "ABSOLUTE") return op;
    return { ...op, childLayout: { positioning: "AUTO", sizingH: "FIXED", sizingV: "FIXED" } };
  });
}

/** The page's tree, slots' content under their instance; a node without a key takes its place. */
function treeOf(pageOps: PlanOp[]): Node | null {
  const ops = flowed(pageOps);
  const byId = new Map<string, Node>();
  let root: Node | null = null;
  for (const op of ops) {
    if (op.op === "frame" && op.component) continue;
    const slot = op.parent === null ? null : SLOT.exec(op.parent);
    const parentId = op.parent === null ? null : op.parent.replace(SLOT, "");
    const parent = parentId === null ? null : (byId.get(parentId) ?? null);
    if (parentId !== null && !parent) continue;
    const at = parent ? parent.kids.length : 0;
    const key = op.nodeKey ?? `${parent?.key ?? ""}~${at}`;
    const node: Node = { op, key, parent, kids: [], slot: slot ? Number(slot[1]) : null };
    byId.set(op.id, node);
    if (parent) parent.kids.push(node);
    else root ??= node;
  }
  return root;
}

/**
 * `b`'s keys worked into `a`'s order, each new one before the next key both have. Null when the
 * keys both have come in another order, or sit in another slot.
 */
function mergeOrder(a: string[], b: string[]): string[] | null {
  const inA = new Set(a);
  const common = b.filter((k) => inA.has(k));
  const inB = new Set(b);
  const same = a.filter((k) => inB.has(k));
  if (common.some((k, i) => k !== same[i])) return null;
  const out = [...a];
  // Before the next key both have, so the wider mode's own layers stay first.
  for (const [i, key] of b.entries()) {
    if (out.includes(key)) continue;
    const next = b.slice(i + 1).find((k) => inA.has(k));
    if (next === undefined) out.push(key);
    else out.splice(out.indexOf(next), 0, key);
  }
  return out;
}

const slotsOf = (node: Node) => node.kids.map((k) => `${k.key}@${k.slot ?? ""}`);

/** A label for a set of modes, in the collection's order: neighbours as a range. */
export function modesLabel(modes: string[], all: string[], join = "+"): string {
  const at = modes.map((m) => all.indexOf(m)).sort((x, y) => x - y);
  const runs: string[] = [];
  for (let i = 0; i < at.length; i++) {
    let j = i;
    while (j + 1 < at.length && at[j + 1] === (at[j] as number) + 1) j++;
    const [from, to] = [all[at[i] as number], all[at[j] as number]];
    runs.push(i === j ? `${from}` : `${from}–${to}`);
    i = j;
  }
  return runs.join(join);
}

/**
 * Lays `pages`, widest first, into one plan. `joiner` says which layers with one key can be one
 * layer; `allModes` is the Breakpoint collection's order, for names; `room` is how many layout
 * variables may be made.
 */
export function unifyPages(
  pages: ModePage[],
  joiner: Joiner,
  allModes: string[],
  room = Number.POSITIVE_INFINITY,
  /** Layout variable names already used, by another page's frame of one site. */
  taken: Set<string> = new Set()
): ResponsiveFrame | null {
  const roots = pages.map((p) => treeOf(p.ops));
  if (roots.some((r) => r === null) || pages.length < 2) return null;
  const names = pages.map((p) => p.mode);
  const placed = (n: Node): Placed => ({
    op: n.op,
    parent: n.parent?.op ?? null,
    kids: n.kids.map((k) => k.op),
  });
  const mergeOf = (members: Member[]) => joiner.merge(members.map((m) => placed(m.node)));
  let textsDiffer = 0;
  let imagesDiffer = 0;
  const kept: string[] = [];

  type Class = { members: Member[]; order: string[]; slots: Set<string>; shape: string };
  /** How many variables the layers merged so far need; none is made past `room`. */
  let reserved = 0;
  /** A value the root's width does not count for: the frame's own variable holds it. */
  const needs = (merged: { values: LayoutValue[] } | null, root: boolean) =>
    (merged?.values ?? []).filter((v) => !(root && v.field === "w")).length;

  /**
   * One key's layers by which can be one layer. With `bind` off only layers that agree in every
   * value join, as before any variable could hold a difference.
   */
  const partition = (group: Member[], forced: boolean, bind: boolean): Class[] => {
    const classes: Class[] = [];
    for (const member of group) {
      const keys = member.node.kids.map((k) => k.key);
      const shape = forced ? "" : joiner.shape(placed(member.node));
      let joined = false;
      for (const c of classes) {
        const merged = forced ? null : mergeOf([...c.members, member]);
        const fits = merged && (bind || merged.values.length === 0);
        if (!forced && (c.shape !== shape || !fits)) continue;
        const order = mergeOrder(c.order, keys);
        // A child in another slot of its instance is another place.
        const slots = slotsOf(member.node);
        const moved = slots.some((s) => {
          const key = s.slice(0, s.lastIndexOf("@"));
          return !c.slots.has(s) && c.order.includes(key);
        });
        if (!order || moved) {
          if (!forced) continue;
          // The root is one layer whatever: this mode's children stand beside the others'.
          for (const kid of member.node.kids) kid.key = `${kid.key}~${member.mode}`;
          c.order.push(...member.node.kids.map((k) => k.key));
        } else {
          c.order = order;
        }
        for (const s of slotsOf(member.node)) c.slots.add(s);
        c.members.push(member);
        joined = true;
        break;
      }
      if (!joined) {
        const slots = new Set(slotsOf(member.node));
        classes.push({ members: [member], order: keys, slots, shape });
      }
    }
    return classes;
  };

  /** One key's layers in the modes that have it, as the copies it takes. */
  const unify = (group: Member[], forced: boolean): Unified[] => {
    const root = group[0]?.node.parent === null;
    let classes = partition(group, forced, true);
    let need = classes.reduce((sum, c) => sum + needs(mergeOf(c.members), root), 0);
    let bound = true;
    if (reserved + need > room) {
      // No room for what differs: the layers stay apart, each as its own mode has it.
      bound = false;
      need = 0;
      if (!forced) classes = partition(group, forced, false);
    }
    reserved += need;
    return classes.map((c) => {
      const from = c.members[0] as Member;
      if (from.node.op.op === "text") {
        const text = from.node.op.text;
        if (c.members.some((m) => m.node.op.op === "text" && m.node.op.text !== text))
          textsDiffer++;
      }
      if (from.node.op.op === "image") {
        const { hash } = from.node.op;
        if (c.members.some((m) => m.node.op.op === "image" && m.node.op.hash !== hash))
          imagesDiffer++;
      }
      const kids = c.order.flatMap((key) => {
        const sub = c.members.flatMap((m) => {
          const node = m.node.kids.find((k) => k.key === key);
          return node ? [{ mode: m.mode, node }] : [];
        });
        return unify(sub, false);
      });
      const copy = classes.length > 1;
      if (copy && !kept.includes(from.node.op.name)) kept.push(from.node.op.name);
      // The root is one layer whatever: where its modes cannot merge, or nothing can hold what
      // differs, it is the widest's.
      const merged = (bound ? mergeOf(c.members) : null) ??
        (forced ? null : mergeOf(c.members)) ?? { op: from.node.op, values: [] };
      return {
        modes: c.members.map((m) => m.mode),
        from,
        members: c.members,
        ...merged,
        kids,
        copy,
      };
    });
  };

  const [root] = unify(
    roots.map((node, mode) => ({ mode, node: node as Node })),
    true
  );
  if (!root) return null;

  // ---------- Flatten: ids, parents, visibility, the mode each op is built in.

  const ops: PlanOp[] = [];
  const shows = new Map<string, string[]>();
  const sections = pages.map((): ResponsiveSection[] => []);
  let shared = 0;
  /** Each mode's layers' places relative to their root. */
  const places = roots.map((r) => {
    const at = new Map<Node, { x: number; y: number }>();
    const walk = (n: Node, x: number, y: number) => {
      at.set(n, { x, y });
      for (const k of n.kids) walk(k, x + k.op.x, y + k.op.y);
    };
    walk(r as Node, 0, 0);
    return at;
  });
  const idOf = (u: Unified) => `r${u.from.mode}/${u.from.node.op.id}`;
  const showKey = (modes: number[]): string => {
    const label = modesLabel(
      modes.map((m) => names[m] as string),
      allModes
    );
    const key = `breakpoint:show/${label}`;
    if (!shows.has(key))
      shows.set(
        key,
        modes.map((m) => names[m] as string)
      );
    return key;
  };

  // ---------- Layout variables: one per kind and values, named after the first layer to use it.

  const layout: LayoutVariable[] = [];
  const byValues = new Map<string, string>();
  /** The key of the variable holding `values`, one per mode of `modes`; null without room. */
  const variableFor = (
    field: LayoutField,
    values: number[],
    modes: number[],
    path: string,
    suffix = "",
    /** A variable of its own, which the applier may change for this layer alone. */
    own = false
  ): string | null => {
    // A page the layer is not in reads its nearest page's value: nothing shows it there.
    const perPage = pages.map((_, page) => {
      const nearest = modes.reduce((best, m) =>
        Math.abs(m - page) < Math.abs(best - page) ? m : best
      );
      return values[modes.indexOf(nearest)] as number;
    });
    const kind =
      field === "w" || field === "h"
        ? "size"
        : field === "fontSize" || field === "lineHeight" || field === "letterSpacing"
          ? field
          : "space";
    const id = `${kind}|${perPage.join(",")}`;
    const known = own ? undefined : byValues.get(id);
    if (known) return known;
    const base = `layout/${path}/${FIELD_NAMES[field]}${suffix}`;
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    taken.add(name);
    const key = `breakpoint:${name}`;
    if (!own) byValues.set(id, key);
    layout.push({ key, name, field, values: perPage });
    return key;
  };

  /** The merged op with each value that differs bound to its variable. */
  const boundOp = (u: Unified, path: string): PlanOp => {
    const op = { ...u.op } as PlanOp;
    if (u.values.length === 0) return op;
    const sizeKeys = { ...op.sizeKeys };
    const flow = op.op === "frame" && op.layout.mode !== "NONE" ? { ...op.layout } : null;
    const keys = { ...flow?.spacingKeys };
    const padding = [...(keys.padding ?? [])] as NonNullable<typeof keys.padding>;
    const runs = op.op === "text" ? op.runs.map((r) => ({ ...r })) : [];
    for (const { field, values, run } of u.values) {
      // Its place is its wrapper's padding, and the page's width is the frame's own variable.
      if (field === "x" || field === "y") continue;
      if (field === "w" && u.from.node.parent === null) continue;
      const suffix = run !== undefined && runs.length > 1 ? `-${run + 1}` : "";
      // A text's width is its own: the applier widens it, breakpoint by breakpoint, to its lines.
      const own = field === "w" && op.op === "text";
      const key = variableFor(field, values, u.modes, path, suffix, own);
      if (!key) continue;
      if (field === "fontSize" || field === "lineHeight" || field === "letterSpacing") {
        const target = runs[run ?? 0];
        if (target) target[`${field}Key`] = key;
        continue;
      }
      if (field === "w" || field === "h") sizeKeys[field] = key;
      else if (field === "itemSpacing" || field === "counterSpacing") keys[field] = key;
      else padding[PADDING.indexOf(field as (typeof PADDING)[number])] = key;
    }
    if (sizeKeys.w || sizeKeys.h) op.sizeKeys = sizeKeys;
    if (op.op === "text") {
      op.runs = runs;
      if (sizeKeys.w) {
        op.fitLines = Object.fromEntries(
          u.members.flatMap((m) =>
            m.node.op.op === "text" ? [[names[m.mode] as string, m.node.op.lineCount]] : []
          )
        );
      }
    }
    if (flow && op.op === "frame") {
      if (padding.some((k) => k !== undefined)) keys.padding = padding;
      op.layout = { ...flow, spacingKeys: keys };
    }
    return op;
  };

  /**
   * A layer whose own x and y place it, and differ by mode, inside a frame that holds them as
   * padding: Figma binds no layer's x or y to a variable, and it does bind padding. The frame sits
   * at its parent's corner in every mode, hugs the layer, and takes over where and when it shows.
   */
  const positioned = (
    layer: PlanOp,
    moves: LayoutValue[],
    modes: number[],
    path: string
  ): PlanOp[] => {
    // The frame sits where the layer is furthest up or left in any mode, which may be above or
    // left of its parent's corner, and its padding holds how much further it is in each: padding
    // cannot be negative.
    const at = (field: "x" | "y") => {
      const move = moves.find((m) => m.field === field);
      const corner = move ? Math.min(...move.values) : layer[field];
      const key = move
        ? (variableFor(
            field,
            move.values.map((v) => v - corner),
            modes,
            path
          ) ?? undefined)
        : undefined;
      return { corner, key, pad: layer[field] - corner };
    };
    const [across, down] = [at("x"), at("y")];
    const [left, top] = [across.key, down.key];
    const { visibleKey, childLayout, ...inner } = layer;
    const flow = layer.op === "frame" && layer.layout.mode !== "NONE" ? layer.layout : null;
    // A text hugs its lines down, and across unless it wraps at a width of its own.
    const hugs = (axis: "sizingH" | "sizingV") =>
      layer.op === "text"
        ? axis === "sizingV" || !layer.wrap
          ? ("HUG" as const)
          : ("FIXED" as const)
        : flow && "sizingH" in flow && flow[axis] === "HUG"
          ? ("HUG" as const)
          : ("FIXED" as const);
    const id = `${layer.id}~at`;
    const wrapper: PlanOp = {
      op: "frame",
      id,
      parent: layer.parent,
      name: `${layer.name} · position`,
      x: across.corner,
      y: down.corner,
      w: across.pad + layer.w,
      h: down.pad + layer.h,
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
        padding: [down.pad, 0, 0, across.pad],
        primaryAlign: "MIN",
        counterAlign: "MIN",
        sizingH: "HUG",
        sizingV: "HUG",
        spacingKeys: { padding: [top, undefined, undefined, left] },
      },
      childCount: 1,
      ...(layer.buildMode ? { buildMode: layer.buildMode } : {}),
      ...(layer.keepLayout ? { keepLayout: true as const } : {}),
      ...(visibleKey ? { visibleKey } : {}),
      // In a parent that lays its children out, it stays out of the flow as the layer did.
      ...(childLayout?.positioning === "ABSOLUTE"
        ? { childLayout: { positioning: "ABSOLUTE" as const, sizingH: "HUG", sizingV: "HUG" } }
        : {}),
    };
    const held = {
      ...inner,
      parent: id,
      childLayout: {
        positioning: "AUTO" as const,
        sizingH: hugs("sizingH"),
        sizingV: hugs("sizingV"),
      },
    } as PlanOp;
    return [wrapper, held];
  };

  let restyled = 0;
  const emit = (
    u: Unified,
    parent: Unified | null,
    built: number,
    depth: number,
    section: string
  ) => {
    const here = isSectionName(u.from.node.op.name) ? slug(u.from.node.op.name) : section;
    const own = slug(u.from.node.op.name);
    const path = here === own || here === "" ? own : `${here}/${own}`;
    const op = boundOp(u, path);
    restyled += u.restyled ?? 0;
    const mode = u.modes.includes(built) ? built : (u.modes[0] as number);
    const id = idOf(u);
    const within = parent ? parent.modes.length : pages.length;
    if (u.modes.length === pages.length) shared++;
    const slot = u.from.node.slot;
    const parentId =
      parent === null ? null : slot === null ? idOf(parent) : `${idOf(parent)}#slot${slot}`;
    const label = modesLabel(
      u.modes.map((m) => names[m] as string),
      allModes,
      ", "
    );
    const { nodeKey: _key, ...rest } = op;
    const next = {
      ...rest,
      id,
      parent: parentId,
      name: u.copy ? `${op.name} · ${label}` : op.name,
      buildMode: names[mode] as string,
      ...(u.modes.length > 1 ? { keepLayout: true as const } : {}),
      ...(parent && u.modes.length < within ? { visibleKey: showKey(u.modes) } : {}),
      // The page's width is the frame's own variable, whatever its sizes came to.
      ...(parent === null ? { sizeKeys: { ...op.sizeKeys, w: WIDTH_KEY } } : {}),
    } as PlanOp;
    if (next.op === "frame")
      next.childCount = u.kids.filter((k) => k.from.node.slot === null).length;
    if (next.op === "instance" && next.slots) {
      next.slots = next.slots.map((s, n) => ({ path: s.path, id: `${id}#slot${n}` }));
    }
    const moves = u.values.filter((v) => v.field === "x" || v.field === "y");
    if (moves.length > 0 && parentId !== null) {
      ops.push(...positioned(next, moves, u.modes, path));
    } else {
      ops.push(next);
    }
    if (depth > 0 && depth <= LEVELS_CHECKED) {
      for (const m of u.members) {
        const at = places[m.mode]?.get(m.node);
        if (!at) continue;
        const { name, w, h } = m.node.op;
        sections[m.mode]?.push({ id, name, x: at.x, y: at.y, w, h });
      }
    }
    for (const kid of u.kids) emit(kid, u, mode, depth + 1, here);
  };
  emit(root, null, 0, 0, "");

  const total = pages[0]?.ops.filter((op) => !(op.op === "frame" && op.component)).length ?? 0;
  return {
    ops,
    shows,
    checks: pages.map((p, m) => ({ mode: p.mode, sections: sections[m] ?? [] })),
    shared,
    total,
    kept,
    textsDiffer,
    imagesDiffer,
    layout,
    restyled,
  };
}
