import type { CaptureComponent } from "@repo/capture-schema";
import { buildForest, hugged, ownLook, placement, rootSize, type Tree } from "./components";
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
  /** What it adds to its parent's signature. */
  signature: string;
  /** As a part's root: its size left out where an instance resizes it anyway. */
  rootSignature: string;
  /** Its tree of op kinds and child counts, sizes left out. */
  shape: string;
  layers: number;
};

/** Every node of one entry, signed as the structural pass signs them. */
function sign(ops: PlanOp[]): Map<string, Signed> {
  const out = new Map<string, Signed>();
  const nodes = buildForest(ops);
  // Children come after their parents, so backwards signs each child first.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i] as Tree;
    const kids = node.children.map((c) => out.get(c.op.id) as Signed);
    const below = node.children
      .map((c, k) => `${placement(c, node)}${kids[k]?.signature ?? ""}`)
      .join(",");
    out.set(node.op.id, {
      node,
      signature: `${ownLook(node.op, hugged(node.op))}|${below}`,
      rootSignature: `${ownLook(node.op, rootSize(node))}|${below}`,
      shape: `${node.op.op}(${kids.map((k) => k?.shape ?? "").join(",")})`,
      layers: 1 + kids.reduce((n, k) => n + (k?.layers ?? 0), 0),
    });
  }
  return out;
}

type Occurrence = { entry: number; node: Tree };
type Group = { device: string; occurrences: Occurrence[]; pages: Set<number> };

/**
 * The parts a site's pages repeat: a frame of at least 5 layers that looks the same on two or more
 * pages of one device, once per frame. The largest such part wins, unless one inside it reaches more
 * pages. The same part on other devices is found by its element key; when its shape differs between
 * them, each device's occurrences carry their device as a prop, so the set gets a Device property.
 * Each is named as a component the page's code names would be, by entry and op id.
 */
export function findSiteParts(entries: SiteEntry[]): {
  parts: SitePart[];
  named: Map<number, Map<string, CaptureComponent>>;
} {
  const signed = entries.map((e) => sign(e.ops));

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
      if (node.op.op !== "frame" || !node.parent || node.rotated) continue;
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

  // ---------- The largest wins, unless the inner one reaches more pages
  const groupOf = new Map<Tree, Group>();
  for (const g of groups) for (const o of g.occurrences) groupOf.set(o.node, g);
  const kept = groups.filter((g) =>
    g.occurrences.every((o) => {
      for (let at = o.node.parent; at; at = at.parent) {
        const outer = groupOf.get(at);
        if (outer && outer.pages.size >= g.pages.size) return false;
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
  const ordered = [...unions.values()].sort(
    (a, b) => firstIndex(a, entries) - firstIndex(b, entries)
  );
  for (const members of ordered) {
    const first = members
      .flatMap((g) => g.occurrences)
      .sort((a, b) => a.entry - b.entry || order(a.node) - order(b.node))[0] as Occurrence;
    const entry = entries[first.entry] as SiteEntry;
    const tag = entry.tags.get(first.node.op.id);
    const name = free((tag && LANDMARKS[tag]) || first.node.op.name.slice(0, 40) || "Section");
    const shapes = new Set(
      members.map(
        (g) =>
          signed[g.occurrences[0]?.entry as number]?.get(g.occurrences[0]?.node.op.id as string)
            ?.shape
      )
    );
    const byDevice = shapes.size > 1;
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

/** Where a node sits in its entry: depth-first order, from its op's place among its siblings. */
function order(node: Tree): number {
  let n = 0;
  for (let at: Tree | null = node; at?.parent; at = at.parent) {
    n = n * 1000 + at.parent.children.indexOf(at);
  }
  return n;
}

function firstIndex(groups: Group[], entries: SiteEntry[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const g of groups) {
    for (const o of g.occurrences) {
      best = Math.min(best, (entries[o.entry]?.page ?? 0) * 1e9 + o.entry * 1e6 + order(o.node));
    }
  }
  return best;
}
