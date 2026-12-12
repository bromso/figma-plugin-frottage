// React leaves its fiber on every rendered element under a `__reactFiber$<random>` key. Walking
// `return` from an element's host fiber reaches the components that rendered it; the nearest one
// that isn't a pass-through wrapper is the element's component, tagged on its first element.
// Every read of the page's objects can throw (a getter, a Proxy), so each element is read apart.
import {
  type CodeComponent,
  isMinified,
  isPassThrough,
  namesElement,
  usableName,
  yields,
} from "./names";

type Fiber = {
  type?: unknown;
  memoizedProps?: unknown;
  return?: Fiber | null;
  child?: Fiber | null;
  sibling?: Fiber | null;
  alternate?: Fiber | null;
  stateNode?: unknown;
};

const FIBER_KEY = "__reactFiber$";
// Bounds the walks on a deep or malformed tree.
const MAX_DEPTH = 200;

function fiberOf(el: Element): Fiber | null {
  for (const key of Object.keys(el)) {
    if (key.startsWith(FIBER_KEY)) return (el as unknown as Record<string, Fiber>)[key] ?? null;
  }
  return null;
}

// A function component or class, a forwardRef (`{ render }`) or a memo (`{ type }`), by its
// `displayName || name`, unwrapping forwardRef and memo; null for anything else.
function componentName(type: unknown, depth = 0): string | null {
  if (typeof type === "function") {
    const fn = type as { displayName?: unknown; name?: unknown };
    return usableName(fn.displayName) ?? usableName(fn.name);
  }
  if (!type || typeof type !== "object" || depth > 4) return null;
  const wrapper = type as { displayName?: unknown; render?: unknown; type?: unknown };
  const inner = wrapper.render ?? wrapper.type;
  if (inner === undefined) return null;
  return usableName(wrapper.displayName) ?? componentName(inner, depth + 1);
}

function isElement(node: unknown): node is Element {
  return !!node && typeof node === "object" && (node as Node).nodeType === 1;
}

// The element a component renders first: its first host fiber holding an element, depth first.
// React 19's hoisted `<title>`, `<meta>` and `<link>` fibers hold none and are passed over.
function firstHost(fiber: Fiber): unknown {
  const stack: Fiber[] = fiber.child ? [fiber.child] : [];
  for (let steps = 0; stack.length > 0 && steps < MAX_DEPTH * 10; steps++) {
    const next = stack.pop() as Fiber;
    if (next.sibling) stack.push(next.sibling);
    if (typeof next.type === "string") {
      if (isElement(next.stateNode)) return next.stateNode;
      continue;
    }
    if (next.child) stack.push(next.child);
  }
  return undefined;
}

// A component's first element. Real fibers know it; without a `child` the element is taken to be
// it, and document order makes it the first one to reach the component.
function rootOf(fiber: Fiber, el: Element): unknown {
  return fiber.child ? firstHost(fiber) : el;
}

// The element's component, when it is that component's first element. Of several components
// sharing the element, the nearest named one wins (a Button inside a TooltipTrigger `asChild`
// stays Button), except that a trigger or an `asChild` one yields to any other; a minified name
// nothing on the element can replace is passed over for the next one up. On an element only a UI
// library's classes name (no `data-slot`), a minified name is kept only if no readable one shares
// the element further up: a readable name beats the library's, which beats a minified one. Each
// component found is marked `nearest` when the walk reached it without passing over a minified one.
// A name `skip` says to pass over (a UI library's layout primitive) on an element nothing `marked`
// is passed over like a wrapper: unclaimed, not counted toward `nearest`, the walk going on to the
// site's own component above it. A readable name reached that way must look like a JSX component
// (an uppercase first letter, not an object-map helper such as MDX's `code`) and be one `past`
// allows (not the library's own internal rendering the primitive); otherwise the walk ends there.
// When no other component is found, the first skipped one rooted on the element is still
// returned, so a caller can tell an element some component is rooted on from one with none; a
// yielding component yields to it as to any other named one.
function componentOf(
  el: Element,
  claimed: Set<Fiber>,
  marked: (el: Element) => boolean,
  skip: (name: string) => boolean,
  past: (name: string) => boolean
): CodeComponent | null {
  // A yielding component found first is kept only if no other named one shares the element.
  let yielding: CodeComponent | null = null;
  // A minified component on a library-named element, kept unless a readable one is found above.
  let minified: CodeComponent | null = null;
  // Whether the walk has passed over a minified component: anything found after it isn't nearest.
  let passed = false;
  // The first skipped component rooted on the element, kept unless a non-yielding one is found.
  let skipped: CodeComponent | null = null;
  // Whether the walk has passed over a skipped component.
  let skippedAny = false;
  let fiber = fiberOf(el)?.return;
  for (let depth = 0; fiber && depth < MAX_DEPTH; depth++, fiber = fiber.return) {
    const name = componentName(fiber.type);
    if (name === null || isPassThrough(name)) continue;
    if (skip(name) && !marked(el)) {
      if (!skipped && rootOf(fiber, el) === el) skipped = codeComponent(name, fiber, !passed);
      skippedAny = true;
      continue;
    }
    if (skippedAny && !isMinified(name) && !(JSX_NAME.test(name) && past(name))) break;
    if (claimed.has(fiber)) break;
    if (rootOf(fiber, el) !== el) break;
    claimed.add(fiber);
    if (fiber.alternate) claimed.add(fiber.alternate);
    const nearest = !passed;
    if (isMinified(name)) passed = true;
    if (!namesElement(name, el, marked)) continue;
    const component = codeComponent(name, fiber, nearest);
    if (yields(component)) {
      if (!minified) yielding ??= component;
      continue;
    }
    if (!isMinified(name)) return component;
    if (minified) continue;
    if (el.hasAttribute("data-slot")) return component;
    minified = component;
  }
  return minified ?? skipped ?? yielding;
}

function codeComponent(name: string, fiber: Fiber, nearest: boolean): CodeComponent {
  const props = fiber.memoizedProps;
  return {
    source: "react",
    name,
    props: props && typeof props === "object" ? (props as Record<string, unknown>) : {},
    nearest,
  };
}

// How a JSX component's name starts.
const JSX_NAME = /^[A-Z]/;

export function findReact(
  doc: Document,
  marked: (el: Element) => boolean,
  skip: (name: string) => boolean = () => false,
  past: (name: string) => boolean = () => true
): Map<Element, CodeComponent> {
  const found = new Map<Element, CodeComponent>();
  // A component and its alternate (React's other copy of the same fiber) are one component.
  const claimed = new Set<Fiber>();
  for (const el of doc.querySelectorAll("*")) {
    // A page object that throws on reading skips its element only.
    try {
      const component = componentOf(el, claimed, marked, skip, past);
      if (component) found.set(el, component);
    } catch {}
  }
  return found;
}

// How many named fibers above an element a library's `codeProps` is asked about.
const MAX_NAMED = 8;

export type NamedFiber = { name: string; props: object };

// The named fibers above the element, nearest first: at most 8 named ones (hosts, anonymous and
// pass-through fibers are passed over, uncounted). A fiber whose props throw on reading counts
// toward the 8 but is left out; a read that throws further up ends the walk with what it has.
export function namedFibers(el: Element): NamedFiber[] {
  const out: NamedFiber[] = [];
  try {
    let fiber = fiberOf(el)?.return;
    for (let depth = 0, named = 0; fiber && depth < MAX_DEPTH && named < MAX_NAMED; depth++) {
      const name = componentName(fiber.type);
      if (name !== null && !isPassThrough(name)) {
        named++;
        try {
          const props = fiber.memoizedProps;
          out.push({ name, props: props && typeof props === "object" ? props : {} });
        } catch {}
      }
      fiber = fiber.return;
    }
  } catch {}
  return out;
}

// The props `read` takes from the element's named fibers, asked once; undefined when it gives no
// object or throws (a getter, a Proxy, `read` itself).
export function codePropsOf(
  el: Element,
  read: (fibers: readonly NamedFiber[]) => Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  try {
    const hit = read(namedFibers(el));
    return hit && typeof hit === "object" ? hit : undefined;
  } catch {
    return undefined;
  }
}

// Bounds the theme search on a large page.
const MAX_THEME_ELEMENTS = 2000;
const MAX_THEME_ROOTS = 200;

type ReadTheme = (props: object) => object | undefined;

// Whether React rendered the element (it left a fiber on it).
export function hasFiber(el: Element): boolean {
  try {
    return fiberOf(el) !== null;
  } catch {
    return false;
  }
}

// The theme `read` takes from the props of the nearest fiber above the element, or undefined.
function nearestTheme(el: Element, read: ReadTheme, seen?: Set<Fiber>): object | undefined {
  let fiber = fiberOf(el)?.return;
  for (let depth = 0; fiber && depth < MAX_DEPTH && !seen?.has(fiber); depth++) {
    seen?.add(fiber);
    const props = fiber.memoizedProps;
    const theme = props && typeof props === "object" ? read(props) : undefined;
    if (theme && typeof theme === "object") return theme;
    fiber = fiber.return;
  }
  return undefined;
}

// A UI library's theme object: the one governing most of the library's own elements (`roots`,
// sampled evenly), each read up to its nearest theme, so a theme nested inside an app's outer one
// wins where it wraps the library's components; ties go to the first found. Without one there, the
// first theme above the page's first elements. Each element is read apart, since the page's
// objects can throw. Undefined when none was found; null when none was found and a read threw,
// so a page that hides its theme is told apart from one that has none.
export function findTheme(
  doc: Document,
  read: ReadTheme,
  roots: readonly Element[] = []
): object | null | undefined {
  let threw = false;
  // Counted in full first, so a tie goes to the first found, not the first to reach the count.
  const counts = new Map<object, number>();
  const step = Math.max(1, Math.ceil(roots.length / MAX_THEME_ROOTS));
  for (let i = 0; i < roots.length; i += step) {
    try {
      const theme = nearestTheme(roots[i], read);
      if (theme) counts.set(theme, (counts.get(theme) ?? 0) + 1);
    } catch {
      threw = true;
    }
  }
  let best: object | undefined;
  let most = 0;
  for (const [theme, count] of counts) {
    if (count > most) {
      best = theme;
      most = count;
    }
  }
  if (best) return best;
  const seen = new Set<Fiber>();
  let checked = 0;
  for (const el of doc.body?.querySelectorAll("*") ?? []) {
    if (++checked > MAX_THEME_ELEMENTS) break;
    try {
      const theme = nearestTheme(el, read, seen);
      if (theme) return theme;
    } catch {
      threw = true;
    }
  }
  return threw ? null : undefined;
}
