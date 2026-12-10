import { keepValue } from "@repo/capture-schema/component-rules";
import { CHAKRA_CODE } from "./classes";

const KEYS = ["variant", "size", "status", "shape", "orientation"] as const;

// The recipe props a Chakra component's own fiber holds: only from a fiber named in the
// component's code list, so a Spinner inside a Button never takes the Button's props.
export function chakraCodeProps(
  name: string,
  fiberName: string,
  props: object
): Record<string, string | boolean> | undefined {
  if (!Object.hasOwn(CHAKRA_CODE, name)) return undefined;
  const entry = CHAKRA_CODE[name];
  if (!entry.code.includes(fiberName)) return undefined;
  try {
    const p = props as Record<string, unknown>;
    const out: Record<string, string> = {};
    // A key's default applies only when the key is unset; a set value Tracer can't keep
    // (a responsive object, a token path) leaves the key out rather than claim the default.
    const take = (key: string, value: unknown, unset: boolean) => {
      if (unset) {
        const d = entry.defaults[key];
        if (d !== undefined) out[key] = d;
      } else if (typeof value === "string" && keepValue(value)) {
        out[key] = value;
      }
    };
    for (const key of KEYS) take(key, p[key], p[key] === undefined);
    // v3 names the palette colorPalette, v2 colorScheme; `color` itself is a style prop.
    const palette = p.colorPalette === undefined ? p.colorScheme : p.colorPalette;
    take("color", palette, palette === undefined);
    return out;
  } catch {
    return undefined;
  }
}
