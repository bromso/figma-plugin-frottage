import { keepValue } from "@repo/capture-schema/component-rules";
import { MANTINE_CODE } from "./classes";

type Fiber = { name: string; props: object };
type Props = Record<string, unknown>;

// The `color` and `radius` of a Mantine component, from the nearest fibers in its code list (its
// own), so a Loader inside a Button never takes the Button's. Variant and size are left to the
// element's `data-*` attributes. A component that takes a colour and sets none uses the theme's
// primary colour; a value Tracer can't keep (a CSS value, a `lime.4` path, an object) leaves the
// key out rather than claim the default.
export function mantineCodeProps(
  name: string,
  fibers: readonly Fiber[]
): Record<string, string | boolean> | undefined {
  if (!Object.hasOwn(MANTINE_CODE, name)) return undefined;
  const entry = MANTINE_CODE[name];
  try {
    const at = fibers.findIndex((f) => entry.code.includes(f.name));
    if (at < 0) return undefined;
    // The own fiber is the run of adjacent fibers in the code list (InputBase under TextInput,
    // SliderRoot under Slider); each key is read from the nearest one in the run that sets it.
    let end = at + 1;
    while (end < fibers.length && entry.code.includes(fibers[end].name)) end++;
    const own = fibers.slice(at, end).map((f) => f.props as Props);
    const out: Record<string, string> = {};
    for (const key of entry.colored ? ["color", "radius"] : ["radius"]) {
      const value = own.map((p) => p[key]).find((v) => v !== undefined);
      if (value === undefined) {
        if (key === "color") out.color = "primary";
      } else if (typeof value === "string" && keepValue(value)) {
        out[key] = value;
      }
    }
    return out;
  } catch {
    return undefined;
  }
}
