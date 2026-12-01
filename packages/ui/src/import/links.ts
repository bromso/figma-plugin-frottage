import type { PlanOp } from "@repo/figma-mapper";

/** An imported page of a site: the address the run asked for and the one it loaded at. */
export type SitePage = { requested: string; loaded: string };

/** Origin and path, without a trailing slash, query or fragment; null when not http(s). */
export function linkKey(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") || "/" : u.pathname;
    return `${u.origin}${path}`;
  } catch {
    return null;
  }
}

/**
 * Points a frame's links at the site's imported pages: a layer linking to another of them gets
 * `linkPage`, an instance's link gets `page`, and every other link goes. A layer inside a main gets
 * none, as the main is shared by every page. Counts the links kept, and those to a page of the run
 * (`run`, every address it asked for) that wasn't imported.
 *
 * A text's own web link to an imported page goes too, in mains and instance overrides as well:
 * Figma's Present mode opens a text's link in the browser rather than follow the prototype link.
 */
export function resolveLinks(
  ops: PlanOp[],
  pages: SitePage[],
  run: string[],
  own: number
): { linked: number; elsewhere: number } {
  const byKey = new Map<string, number>();
  for (const [i, page] of pages.entries()) {
    for (const url of [page.requested, page.loaded]) {
      const key = linkKey(url);
      if (key && !byKey.has(key)) byKey.set(key, i);
    }
  }
  const inRun = new Set(run.map(linkKey).filter((k): k is string => k !== null));
  let linked = 0;
  let elsewhere = 0;
  const target = (url: string): number | undefined => {
    const key = linkKey(url);
    if (!key) return undefined;
    const page = byKey.get(key);
    if (page === undefined) {
      if (inRun.has(key)) elsewhere++;
      return undefined;
    }
    if (page === own) return undefined;
    linked++;
    return page;
  };

  /** Drops each run's web link to one of the imported pages. */
  const unlink = (runs: { href?: string }[]) => {
    for (const r of runs) {
      if (r.href === undefined) continue;
      const key = linkKey(r.href);
      if (key && byKey.has(key)) delete r.href;
    }
  };

  const byId = new Map(ops.map((op) => [op.id, op]));
  const inMain = new Map<string, boolean>();
  const isInMain = (op: PlanOp): boolean => {
    const chain: PlanOp[] = [];
    let found = false;
    for (let at: PlanOp | undefined = op; at; ) {
      const known = inMain.get(at.id);
      if (known !== undefined) {
        found = known;
        break;
      }
      chain.push(at);
      if (at.op === "frame" && at.component) {
        found = true;
        break;
      }
      at = at.parent === null ? undefined : byId.get(at.parent);
    }
    for (const seen of chain) inMain.set(seen.id, found);
    return found;
  };

  for (const op of ops) {
    if (op.op === "text") unlink(op.runs ?? []);
    if (op.op === "instance") {
      for (const o of op.overrides ?? []) if (o.kind === "text") unlink(o.runs);
    }
    const main = isInMain(op);
    if (op.link !== undefined) {
      const page = main ? undefined : target(op.link);
      delete op.link;
      if (page !== undefined) op.linkPage = page;
    }
    if (op.op === "instance" && op.links) {
      const kept = main
        ? []
        : op.links.flatMap((l) => {
            const page = target(l.url);
            return page === undefined ? [] : [{ ...l, page }];
          });
      if (kept.length > 0) op.links = kept;
      else delete op.links;
    }
  }
  return { linked, elsewhere };
}

/** Takes every link off: an import that is not a site's adds no interactions. */
export function dropLinks(ops: PlanOp[]): void {
  for (const op of ops) {
    delete op.link;
    if (op.op === "instance") delete op.links;
  }
}
