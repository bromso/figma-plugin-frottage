import type { CaptureComponent } from "@repo/capture-schema";
import {
  buildForest,
  hugged,
  ownLook,
  placement,
  rootSize,
  TOKENS,
  type Tree,
  uncoloured,
} from "./components";
import type { PlanOp } from "./plan";

/** One device frame of one page of a site, as the site merge holds it before components. */
export type SiteEntry = {
  ops: PlanOp[];
  /** The components the page's code or markers name, by op id: never a site part themselves. */
  named: Map<string, CaptureComponent>;
  /** Each op's element tag, by op id. */
  tags: Map<string, string>;
  page: number;
  /** The entry's Device mode name. */
  device: string;
};

/** A part the site's pages repeat. */
export type SitePart = { name: string; pages: number; byDevice: boolean };

/** The fewest layers a part holds to be worth a component. */
const MIN_LAYERS = 5;

const LANDMARKS: Record<string, string> = {
  header: "Header",
  footer: "Footer",
  nav: "Navigation",
  aside: "Aside",
};

type Signed = {
  node: Tree;
  /** Its place in its entry, depth first. */
  index: number;
  /** What it adds to its parent's signature, interned. */
  signature: number;
  /** As a part's root: its size left out where an instance resizes it anyway. */
  rootSignature: number;
  /** Its look with every size left out: what tells a layout that changes by device. */
  sizeless: number;
  layers: number;
  /** Whether it is, or holds, the page's main content. */
  holdsMain: boolean;
};

/**
 * Every node of one entry, signed as the structural pass signs them. Signatures are interned by
 * `intern`, shared by every entry, so a subtree's text is held once however deep it is.
 */
function sign(
  ops: PlanOp[],
  tags: Map<string, string>,
  named: Map<string, CaptureComponent>,
  intern: (text: string) => number
): Map<string, Signed> {
  const out = new Map<string, Signed>();
  const nodes = buildForest(ops);
  // A named component's set compares its texts' colours, so a part holding one does too: unless
  // the component holds frames of its own, where a layer that differs becomes a slot, whose
  // content each instance holds as its own. Its root's own texts still compare.
  const strict = new Set<Tree>();
  const owner = new Map<Tree, Tree>();
  for (const node of nodes) {
    const root = named.has(node.op.id) ? node : node.parent ? owner.get(node.parent) : undefined;
    if (!root) continue;
    owner.set(node, root);
    if (!nests(root) || node.parent === root) strict.add(node);
  }
  // Children come after their parents, so backwards signs each child first.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i] as Tree;
    const kids = node.children.map((c) => out.get(c.op.id) as Signed);
    const places = node.children.map((c) => placement(c, node));
    const below = kids.map((k, n) => `${places[n]}${k.signature}`).join(",");
    const sizelessBelow = kids.map((k, n) => `${places[n]}${k.sizeless}`).join(",");
    // A text's colour may differ between pages: the current page's nav link is its own colour.
    const op = strict.has(node) ? node.op : uncoloured(node.op);
    out.set(node.op.id, {
      node,
      index: i,
      signature: intern(`${ownLook(op, hugged(node.op), TOKENS)}|${below}`),
      rootSignature: intern(`${ownLook(op, rootSize(node), TOKENS)}|${below}`),
      sizeless: intern(`${ownLook(op, ["w", "h"], TOKENS)}|${sizelessBelow}`),
      layers: 1 + kids.reduce((n, k) => n + k.layers, 0),
      holdsMain: tags.get(node.op.id) === "main" || kids.some((k) => k.holdsMain),
    });
  }
  return out;
}

/** Whether a component holds a frame of its own below its root, as a slot needs. */
function nests(root: Tree): boolean {
  return root.children.some((c) => c.op.op === "frame" || c.op.op === "instance");
}

type Occurrence = { entry: number; node: Tree };
type Group = { device: string; occurrences: Occurrence[]; pages: Set<number> };

/**
 * The parts a site's pages repeat: a frame of at least 5 layers that looks the same on two or more
 * pages of one device, once per frame, never holding the page's main content. The largest such part
 * wins when it reaches at least the pages the parts inside it do; otherwise the inner part wins.
 * The same part on other devices is found by its element key, or by its landmark where each
 * device has one part of it; when its look differs between them,
 * sizes aside, each device's occurrences carry their device as a prop, so the set gets a Device
 * property. Each is named as a component the page's code names would be, by entry and op id.
 */
export function findSiteParts(entries: SiteEntry[]): {
  parts: SitePart[];
  named: Map<number, Map<string, CaptureComponent>>;
} {
  const interned = new Map<string, number>();
  const intern = (text: string): number => {
    let n = interned.get(text);
    if (n === undefined) {
      n = interned.size + 1;
      interned.set(text, n);
    }
    return n;
  };
  const signed = entries.map((e) => sign(e.ops, e.tags, e.named, intern));
  interned.clear();
  const signedOf = (o: Occurrence) =>
    (signed[o.entry] as Map<string, Signed>).get(o.node.op.id) as Signed;

  // ---------- Candidates per device: one look, once per entry, on two or more pages
  const byKey = new Map<string, Group>();
  for (const [index, e] of entries.entries()) {
    const own = signed[index] as Map<string, Signed>;
    const inNamed = (node: Tree): boolean => {
      for (let at: Tree | null = node; at; at = at.parent) if (e.named.has(at.op.id)) return true;
      return false;
    };
    for (const s of own.values()) {
      const { node } = s;
      if (node.op.op !== "frame" || !node.parent || node.rotated || s.holdsMain) continue;
      if (node.parent.parent === null && node.op.name === "Main") continue;
      if (s.layers < MIN_LAYERS || inNamed(node)) continue;
      const key = `${e.device}\0${s.rootSignature}`;
      const group = byKey.get(key) ?? { device: e.device, occurrences: [], pages: new Set() };
      group.occurrences.push({ entry: index, node });
      group.pages.add(e.page);
      byKey.set(key, group);
    }
  }
  const groups = [...byKey.values()].filter((g) => {
    if (g.pages.size < 2) return false;
    const perEntry = new Set(g.occurrences.map((o) => o.entry));
    // One that repeats within a frame is the structural pass's.
    return perEntry.size === g.occurrences.length;
  });

  // ---------- The largest wins, unless a part inside it reaches more pages
  const groupOf = new Map<Tree, Group>();
  for (const g of groups) for (const o of g.occurrences) groupOf.set(o.node, g);
  const outranked = new Set<Group>();
  for (const g of groups) {
    for (const o of g.occurrences) {
      for (let at = o.node.parent; at; at = at.parent) {
        const outer = groupOf.get(at);
        if (outer && g.pages.size > outer.pages.size) outranked.add(outer);
      }
    }
  }
  const kept = groups.filter(
    (g) =>
      !outranked.has(g) &&
      g.occurrences.every((o) => {
        for (let at = o.node.parent; at; at = at.parent) {
          const outer = groupOf.get(at);
          if (outer && !outranked.has(outer) && outer.pages.size >= g.pages.size) return false;
        }
        return true;
      })
  );

  // ---------- One part across devices, joined by element key on the same page
  const parent = kept.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i] as number] as number;
    return i;
  };
  const byElement = new Map<string, number>();
  for (const [g, group] of kept.entries()) {
    for (const o of group.occurrences) {
      const key = o.node.op.nodeKey;
      if (key === undefined) continue;
      const at = `${entries[o.entry]?.page}\0${key}`;
      const known = byElement.get(at);
      if (known === undefined) byElement.set(at, g);
      else parent[find(g)] = find(known);
    }
  }
  // Element keys are positional, and drift once a page's content differs between widths: a part
  // is also the one on another device that stands for the same landmark, where each device has
  // one part of it and no more.
  const byLandmark = new Map<string, Map<string, Set<number>>>();
  for (const [g, group] of kept.entries()) {
    const first = group.occurrences[0] as Occurrence;
    const landmark = landmarkOf(first.node, (entries[first.entry] as SiteEntry).tags);
    if (!landmark) continue;
    const devices = byLandmark.get(landmark) ?? new Map<string, Set<number>>();
    devices.set(group.device, (devices.get(group.device) ?? new Set()).add(find(g)));
    byLandmark.set(landmark, devices);
  }
  for (const devices of byLandmark.values()) {
    const roots = [...devices.values()];
    if (roots.some((set) => set.size > 1)) continue;
    const [first, ...rest] = roots.map((set) => [...set][0] as number);
    for (const g of rest) parent[find(g)] = find(first as number);
  }
  const unions = new Map<number, Group[]>();
  for (const [g, group] of kept.entries()) {
    const root = find(g);
    unions.set(root, [...(unions.get(root) ?? []), group]);
  }

  // ---------- Names, and each occurrence named
  const taken = new Set<string>();
  for (const e of entries) for (const c of e.named.values()) taken.add(c.name);
  const free = (base: string) => {
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);
    return name;
  };
  const parts: SitePart[] = [];
  const named = new Map<number, Map<string, CaptureComponent>>();
  /** Where a group first shows: its first page, then entry, then place there. */
  const firstOf = (groups: Group[]): Occurrence =>
    groups
      .flatMap((g) => g.occurrences)
      .sort(
        (a, b) =>
          (entries[a.entry]?.page ?? 0) - (entries[b.entry]?.page ?? 0) ||
          a.entry - b.entry ||
          signedOf(a).index - signedOf(b).index
      )[0] as Occurrence;
  const ordered = [...unions.values()]
    .map((members) => ({ members, first: firstOf(members) }))
    .sort(
      (a, b) =>
        (entries[a.first.entry]?.page ?? 0) - (entries[b.first.entry]?.page ?? 0) ||
        a.first.entry - b.first.entry ||
        signedOf(a.first).index - signedOf(b.first).index
    );
  for (const { members, first } of ordered) {
    const entry = entries[first.entry] as SiteEntry;
    const name = free(landmarkOf(first.node, entry.tags) ?? describe(first.node).slice(0, 40));
    const looks = new Set(members.map((g) => signedOf(g.occurrences[0] as Occurrence).sizeless));
    const byDevice = looks.size > 1;
    const pages = new Set(members.flatMap((g) => [...g.pages]));
    parts.push({ name, pages: pages.size, byDevice });
    for (const g of members) {
      for (const o of g.occurrences) {
        const own = named.get(o.entry) ?? new Map<string, CaptureComponent>();
        own.set(o.node.op.id, {
          name,
          source: "marker",
          props: byDevice ? { device: (entries[o.entry] as SiteEntry).device } : {},
        });
        named.set(o.entry, own);
      }
    }
  }
  return { parts, named };
}

/** A layer named as a navigation landmark is. */
const NAVIGATION = /^Navigation\b/;

/** How far below its page's top a header may start, in pixels: a floating one leaves a gap. */
const HEADER_TOP = 200;

/**
 * Whether a part is the site's header whatever its element is: a bar directly in the page's body,
 * at its top, that holds the navigation.
 */
function topsPage(node: Tree, tags: Map<string, string>): boolean {
  const { parent, op } = node;
  if (!parent || !("w" in op)) return false;
  if (parent.parent !== null && tags.get(parent.op.id) !== "body") return false;
  if (op.y > HEADER_TOP || op.w <= op.h) return false;
  const stack = [...node.children];
  for (let at = stack.pop(); at; at = stack.pop()) {
    // A `<nav>` that only wraps its list is collapsed into it, and leaves the list its name.
    if (tags.get(at.op.id) === "nav" || NAVIGATION.test(at.op.name)) return true;
    stack.push(...at.children);
  }
  return false;
}

/**
 * The landmark a part stands for: its own tag's, a header's for a bar at the page's top that holds
 * the navigation, or that of the first landmark inside it that holds most of its layers, as a sticky
 * wrapper around a `<header>` does.
 */
function landmarkOf(node: Tree, tags: Map<string, string>): string | undefined {
  const own = tags.get(node.op.id);
  if (own && LANDMARKS[own]) return LANDMARKS[own];
  if (topsPage(node, tags)) return LANDMARKS.header;
  const size = (n: Tree): number => 1 + n.children.reduce((k, c) => k + size(c), 0);
  const total = size(node);
  const stack = [...node.children];
  while (stack.length > 0) {
    const at = stack.shift() as Tree;
    const tag = tags.get(at.op.id);
    if (tag && LANDMARKS[tag] && size(at) * 5 >= total * 3) return LANDMARKS[tag];
    stack.push(...at.children);
  }
  return undefined;
}

/** A layer name that says nothing about what the part is. */
const GENERIC = /^(div|section|list|item|span|group|frame|container|wrapper)( \d+)?$/i;
/** Ancestors that are the page itself, not a part of it. */
const PAGEWIDE = /^(page|main|body|light|dark|root)$/i;

/**
 * A part's name: its layer's, or where that says nothing ("Div", "Item 2"), the nearest ancestor
 * that does, before it ("Footer › List"), else the first words it shows ("Div · Log in").
 */
function describe(node: Tree): string {
  const own = node.op.name || "Section";
  if (!GENERIC.test(own)) return own;
  for (let at = node.parent; at; at = at.parent) {
    const name = at.op.name;
    if (name && !GENERIC.test(name) && !PAGEWIDE.test(name)) return `${name} › ${own}`;
  }
  // None does: the first words it shows say what it is.
  const stack = [...node.children];
  for (let at = stack.shift(); at; at = stack.shift()) {
    if (at.op.op === "text" && at.op.text.trim()) {
      return `${own} · ${at.op.text.trim().replace(/\s+/g, " ").slice(0, 28)}`;
    }
    stack.push(...at.children);
  }
  return own;
}
