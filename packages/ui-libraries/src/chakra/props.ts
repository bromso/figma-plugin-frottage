import { keepValue } from "@repo/capture-schema/component-rules";
import { CHAKRA_CODE } from "./classes";

type Fiber = { name: string; props: object };
type Props = Record<string, unknown>;

// v3 names the palette colorPalette, v2 colorScheme; `color` itself is a style prop.
const palette = (p: Props) => (p.colorPalette === undefined ? p.colorScheme : p.colorPalette);
// Read from the own fiber, else from the nearest group above it that sets them.
const INHERITED: [string, (p: Props) => unknown][] = [
  ["variant", (p) => p.variant],
  ["size", (p) => p.size],
  ["color", palette],
];
// Read from the own fiber only.
const OWN = ["status", "shape", "orientation"] as const;

// The recipe props of a Chakra component: from the nearest fibers in its code list (its own), so
// a Spinner inside a Button never takes the Button's props, and for variant, size and colour
// from the nearest group above it (ButtonGroup, CheckboxGroup, RadioGroup) when its own fiber
// leaves them unset, as Chakra passes them down through context.
export function chakraCodeProps(
  name: string,
  fibers: readonly Fiber[]
): Record<string, string | boolean> | undefined {
  if (!Object.hasOwn(CHAKRA_CODE, name)) return undefined;
  const entry = CHAKRA_CODE[name];
  if (entry.code.length === 0) return undefined;
  try {
    const at = fibers.findIndex((f) => entry.code.includes(f.name));
    if (at < 0) return undefined;
    // The own fiber is the run of adjacent named fibers in the code list: in v3 Chakra's root
    // (which holds the recipe props) sits right above Ark's root of the same name (which gets
    // them stripped), so each key is read from the nearest one in the run that sets it.
    let end = at + 1;
    while (end < fibers.length && entry.code.includes(fibers[end].name)) end++;
    const own = fibers.slice(at, end).map((f) => f.props as Props);
    const groups = fibers
      .slice(end)
      .filter((f) => entry.groups.includes(f.name))
      .map((f) => f.props as Props);
    const out: Record<string, string> = {};
    // A key's default applies only when no fiber sets it; a set value Tracer can't keep
    // (a responsive object, a token path) leaves the key out rather than claim the default.
    const take = (key: string, values: unknown[]) => {
      const value = values.find((v) => v !== undefined);
      if (value === undefined) {
        const d = entry.defaults[key];
        if (d !== undefined) out[key] = d;
      } else if (typeof value === "string" && keepValue(value)) {
        out[key] = value;
      }
    };
    for (const [key, read] of INHERITED) take(key, [...own, ...groups].map(read));
    for (const key of OWN)
      take(
        key,
        own.map((p) => p[key])
      );
    return out;
  } catch {
    return undefined;
  }
}
