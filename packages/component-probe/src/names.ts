// Which code names count. Pass-through wrappers (a headless kit's `Primitive.*`, slots, providers,
// presences, portals, collections, Reka's `PrimitiveSlot` and `*Impl` parts, Next's `__next_*` boundaries, Motion's
// `motion.*`, VueUse's reusable templates, CSS-in-JS styled wrappers named `Styled(tag)`,
// `styled.tag` or `chakra(tag)`) are never components: the walk goes on to the component they wrap.

const MINIFIED = /^[A-Za-z_$][\w$]?$/;

export function isMinified(name: string): boolean {
  return MINIFIED.test(name);
}

const PASS_EXACT = new Set(["Primitive", "Slot", "SlotClone", "Slottable", "Presence", "Portal"]);
const PASS_PREFIX = ["Primitive.", "__next_", "motion.", "Styled(", "styled.", "chakra("];
const PASS_SUFFIX = ["Slot", ".SlotClone", ".Slottable", "Provider", "Context", "Consumer"];

const PASS_CONTAINS = ["Collection", "ReusableTemplate"];
/** `Impl` as its own word: `CollapsibleContentImpl`, `AccordionImplSingle`, not `ImplementationCard`. */
const IMPL = /Impl(?![a-z])/;

export function isPassThrough(name: string): boolean {
  return (
    PASS_EXACT.has(name) ||
    PASS_PREFIX.some((prefix) => name.startsWith(prefix)) ||
    PASS_SUFFIX.some((suffix) => name.endsWith(suffix)) ||
    PASS_CONTAINS.some((part) => name.includes(part)) ||
    IMPL.test(name)
  );
}

// A component that yields its element to any other named component there, but stands when it is
// the only one: a trigger (`TooltipTrigger`, `PopoverTrigger`), which usually wraps the real
// component, and one given `asChild`, which renders its child's element as its own (a headless kit's
// `PopperAnchor` around Nuxt's `UButton`; alone, shadcn's `<Button asChild variant="outline">`
// around a link is the Button).
export function yields(component: CodeComponent): boolean {
  return component.name.endsWith("Trigger") || component.props.asChild === true;
}

// Whether a code name may name the element: a minified one only when the element is `marked`, that
// is when its `data-slot` or a UI library's classes can rename it.
export function namesElement(name: string, el: Element, marked: (el: Element) => boolean): boolean {
  return !isPassThrough(name) && (!isMinified(name) || marked(el));
}

// A name the file can hold, or null for an anonymous or overlong one.
export function usableName(name: unknown): string | null {
  return typeof name === "string" && name.length > 0 && name.length <= 40 ? name : null;
}

// What the probe found in one element's code, before the markers are merged in.
export type CodeComponent = {
  source: "react" | "vue";
  name: string;
  props: Record<string, unknown>;
  // Reached from the element without passing over a minified component: the element's own
  // component, not a readable wrapper found above one.
  nearest?: boolean;
};
