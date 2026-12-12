import { keepValue } from "@repo/capture-schema/component-rules";
import { codeOf, KEYS, rowOf } from "./rows";

type Fiber = { name: string; props: object };
type Props = Record<string, unknown>;

// Variant, size, colour and radius of the HeroUI component named `name`, from its own fiber, else
// its row's group fiber above (a PaginationItem's Pagination), else HeroUI's documented default; a
// value Tracer can't keep (a CSS value, an object) leaves the key out rather than claim the default.
// A row's look boolean (`isIconOnly`) is kept when its own fiber sets it true.
export function herouiCodeProps(
  name: string,
  fibers: readonly Fiber[]
): Record<string, string | boolean> | undefined {
  const row = rowOf(name);
  if (!row) return undefined;
  try {
    const at = fibers.findIndex((f) => codeOf(f.name) === name);
    if (at < 0) return undefined;
    const own = fibers[at].props as Props;
    const group = row.group
      ? (fibers.slice(at + 1).find((f) => codeOf(f.name) === row.group)?.props as Props | undefined)
      : undefined;
    const out: Record<string, string | boolean> = {};
    for (const key of row.keys ?? KEYS) {
      const value = own[key] ?? group?.[key] ?? row.defaults[key];
      if (typeof value === "string" && keepValue(value)) out[key] = value;
    }
    if (row.look && own[row.look[1]] === true) out[row.look[0]] = true;
    return out;
  } catch {
    return undefined;
  }
}
