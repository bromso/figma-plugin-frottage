import { keepValue } from "@repo/capture-schema/component-rules";
import { CHAKRA_CODE } from "./classes";

const KEYS = ["variant", "size", "status", "shape", "orientation"] as const;

function kept(value: unknown): string | undefined {
  return typeof value === "string" && keepValue(value) ? value : undefined;
}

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
    const picked: Record<string, string> = {};
    for (const key of KEYS) {
      const v = kept(p[key]);
      if (v !== undefined) picked[key] = v;
    }
    // v3 names the palette colorPalette, v2 colorScheme; `color` itself is a style prop.
    const color = kept(p.colorPalette) ?? kept(p.colorScheme);
    if (color !== undefined) picked.color = color;
    return { ...entry.defaults, ...picked };
  } catch {
    return undefined;
  }
}
