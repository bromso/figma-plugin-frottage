import type { IsColor, LibraryTheme } from "./types";

export const MAX_COLORS = 300;
export const MAX_COLOR_NAME = 60;
export const MAX_COLOR_VALUE = 60;
/** Keys read from one palette node. */
export const MAX_PALETTE_KEYS = 200;
/** Palette nodes walked in all. */
export const MAX_PALETTE_NODES = 2000;

const NAME = /^[A-Za-z0-9]+(\/[A-Za-z0-9]+)*$/;

function validName(name: string): boolean {
  return name.length <= MAX_COLOR_NAME && NAME.test(name);
}

/**
 * Walks a nested palette object into `path/name` keys, keeping only string
 * values that are colours. Bounded by depth, keys per node and nodes in all,
 * and cycle-safe; a node whose keys throw, or a key whose getter throws, is
 * skipped, and a string too long to be a colour is never parsed.
 */
export function flattenPalette(raw: unknown, isColor: IsColor, maxDepth = 3): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<object>();

  const walk = (node: unknown, path: string, depth: number): void => {
    if (typeof node !== "object" || node === null || seen.has(node)) return;
    if (seen.size >= MAX_PALETTE_NODES) return;
    seen.add(node);
    let keys: string[];
    try {
      keys = Object.keys(node).slice(0, MAX_PALETTE_KEYS);
    } catch {
      return;
    }
    for (const key of keys) {
      let value: unknown;
      try {
        value = (node as Record<string, unknown>)[key];
      } catch {
        continue;
      }
      const name = path ? `${path}/${key}` : key;
      if (typeof value === "string") {
        if (value.length <= MAX_COLOR_VALUE && validName(name) && isColor(value)) {
          out.set(name, value);
        }
      } else if (depth + 1 < maxDepth) {
        walk(value, name, depth + 1);
      }
    }
  };

  walk(raw, "", 0);
  return out;
}

/** Drops invalid or oversized entries, then caps the list. */
export function boundTheme(theme: LibraryTheme): LibraryTheme {
  const colors = theme.colors
    .filter(
      (c) =>
        validName(c.name) &&
        c.light.length <= MAX_COLOR_VALUE &&
        (c.dark === undefined || c.dark.length <= MAX_COLOR_VALUE)
    )
    .slice(0, MAX_COLORS);
  return { ...theme, colors };
}
