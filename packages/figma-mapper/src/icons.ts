import type { PlanOp } from "./plan";

/**
 * The mains that are icons, by key: those a swap property shows by default, those an instance
 * swaps in or sets as its Icon, and those whose only layer is one vector. The File structure
 * builds them on their own page.
 */
export function iconKeys(ops: PlanOp[]): Set<string> {
  const icons = new Set<string>();
  const kids = new Map<string, PlanOp[]>();
  for (const op of ops) {
    if (op.parent === null) continue;
    const list = kids.get(op.parent) ?? [];
    list.push(op);
    kids.set(op.parent, list);
  }
  for (const op of ops) {
    if (op.op === "frame" && op.component) {
      for (const p of op.component.properties ?? []) {
        if (p.type === "INSTANCE_SWAP") icons.add(p.default);
      }
      const own = kids.get(op.id) ?? [];
      if (own.length === 1 && own[0]?.op === "svg" && (kids.get(own[0].id) ?? []).length === 0) {
        icons.add(op.component.key);
      }
    }
    if (op.op === "instance") {
      for (const o of op.overrides ?? []) if (o.kind === "swap") icons.add(o.key);
      const icon = op.properties?.Icon;
      if (typeof icon === "string") icons.add(icon);
    }
  }
  return icons;
}
