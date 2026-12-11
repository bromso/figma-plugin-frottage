import type { LibraryComponent } from "../types";
import { codeOf, FLAGS, rowOf } from "./rows";

type Fiber = { name: string; props: object };

// The element's HeroUI name, from the nearest HeroUI or NextUI fiber above it (a site wrapper may be
// nearer): only when that fiber is a row and the element's tag is one the row renders, so a Button
// fiber above a wrapper's `div`, or a Tooltip fiber, names nothing. States come from the element's
// `data-*` flags, and `disabled` from the fiber for a row whose root writes none.
export function herouiCodeComponent(
  fibers: readonly Fiber[],
  el: Element
): LibraryComponent | null {
  try {
    const fiber = fibers.find((f) => codeOf(f.name) !== null);
    if (!fiber) return null;
    const name = codeOf(fiber.name) as string;
    const row = rowOf(name);
    if (!row?.tags.includes(el.tagName.toLowerCase())) return null;
    const props: Record<string, string | boolean> = {};
    for (const [key, attr] of row.state ? [...FLAGS, row.state] : FLAGS) {
      if (el.getAttribute(attr) === "true") props[key] = true;
    }
    if (row.fiberDisabled && (fiber.props as { isDisabled?: unknown }).isDisabled === true) {
      props.disabled = true;
    }
    const orientation = row.orientation ? el.getAttribute("data-orientation") : null;
    if (orientation === "horizontal" || orientation === "vertical") props.orientation = orientation;
    return { name, props };
  } catch {
    return null;
  }
}
