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
};

/** What `a` and `b` compare as: an op and the op above it. */
export type Placed = { op: PlanOp; parent: PlanOp | null };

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
  kids: Unified[];
  /** Whether its key came out as several copies under its parent. */
  copy: boolean;
};

const SLOT = /#slot(\d+)$/;
export const WIDTH_KEY = "breakpoint:breakpoint/width";
const LEVELS_CHECKED = 2;

/** The page's tree, slots' content under their instance; a node without a key takes its place. */
function treeOf(ops: PlanOp[]): Node | null {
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
 * Lays `pages`, widest first, into one plan. `same` says whether two layers with one key compare
 * alike where they sit; `allModes` is the Breakpoint collection's order, for names.
 */
export function unifyPages(
  pages: ModePage[],
  same: (a: Placed, b: Placed) => boolean,
  allModes: string[]
): ResponsiveFrame | null {
  const roots = pages.map((p) => treeOf(p.ops));
  if (roots.some((r) => r === null) || pages.length < 2) return null;
  const names = pages.map((p) => p.mode);
  const placed = (n: Node): Placed => ({ op: n.op, parent: n.parent?.op ?? null });
  let textsDiffer = 0;
  let imagesDiffer = 0;
  const kept: string[] = [];

  /** One key's layers in the modes that have it, as the copies it takes. */
  const unify = (group: Member[], forced: boolean): Unified[] => {
    const classes: { members: Member[]; order: string[]; slots: Set<string> }[] = [];
    for (const member of group) {
      const keys = member.node.kids.map((k) => k.key);
      let joined = false;
      for (const c of classes) {
        const rep = (c.members[0] as Member).node;
        if (!forced && !same(placed(rep), placed(member.node))) continue;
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
      if (!joined)
        classes.push({ members: [member], order: keys, slots: new Set(slotsOf(member.node)) });
    }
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
      return { modes: c.members.map((m) => m.mode), from, members: c.members, kids, copy };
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

  const emit = (u: Unified, parent: Unified | null, built: number, depth: number) => {
    const { op } = u.from.node;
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
      ...(parent === null ? { sizeKeys: { ...op.sizeKeys, w: WIDTH_KEY } } : {}),
    } as PlanOp;
    if (next.op === "frame")
      next.childCount = u.kids.filter((k) => k.from.node.slot === null).length;
    if (next.op === "instance" && next.slots) {
      next.slots = next.slots.map((s, n) => ({ path: s.path, id: `${id}#slot${n}` }));
    }
    ops.push(next);
    if (depth > 0 && depth <= LEVELS_CHECKED) {
      for (const m of u.members) {
        const at = places[m.mode]?.get(m.node);
        if (!at) continue;
        const { name, w, h } = m.node.op;
        sections[m.mode]?.push({ id, name, x: at.x, y: at.y, w, h });
      }
    }
    for (const kid of u.kids) emit(kid, u, mode, depth + 1);
  };
  emit(root, null, 0, 0);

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
  };
}
