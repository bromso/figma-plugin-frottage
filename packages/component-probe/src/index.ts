// Finds a page's components and their props, in the page's own JavaScript world, and tags each
// one's root element with them for the capture to read.
import {
  detectHeadless,
  detectLibrary,
  type LibraryAdapter,
  type LibraryComponent,
} from "@repo/ui-libraries";
import { ATTRIBUTE, clearComponents, type FoundComponent, LIBRARY_ATTRIBUTE } from "./attribute";
import { markerName, markerProps } from "./markers";
import { type CodeComponent, isMinified } from "./names";
import { keepProps } from "./props";
import { codePropsOf, findReact, findTheme, hasFiber, namedFibers } from "./react";
import { findVue } from "./vue";

export { ATTRIBUTE, clearComponents, type FoundComponent, LIBRARY_ATTRIBUTE } from "./attribute";
export { keepProps } from "./props";

type Marked = (el: Element) => boolean;

// What a UI library's classes say about one element, held to the file's bounds, and the library
// that said it.
type LibraryFind = {
  lib: LibraryAdapter;
  label: string;
  name: string;
  props: Record<string, string | number | boolean>;
};

const LABEL = /^[A-Za-z0-9 ]{1,20}$/;

// One adapter failing on an odd page leaves the others' finds.
function safely(
  find: (doc: Document, marked: Marked) => Map<Element, CodeComponent>,
  doc: Document,
  marked: Marked
) {
  try {
    return find(doc, marked);
  } catch {
    return new Map<Element, CodeComponent>();
  }
}

// A detector that throws counts as no library.
function libraryOf(doc: Document): LibraryAdapter | null {
  try {
    return detectLibrary(doc);
  } catch {
    return null;
  }
}

// The library's name for the element, or null when it has none the file can hold: the same
// bounds a `data-slot` name meets, and a label the schema accepts. Its props pass the privacy rule
// here, since `keepProps` trusts what fills the code's.
function libraryFind(lib: LibraryAdapter, el: Element): LibraryFind | null {
  return asFind(lib, () => lib.component(el));
}

// The library's name for an element its classes leave unnamed, read from the element's fibers
// (`codeComponent`), held to the same bounds.
function libraryCodeFind(lib: LibraryAdapter, el: Element): LibraryFind | null {
  if (!lib.codeComponent) return null;
  return asFind(lib, () => lib.codeComponent?.(namedFibers(el), el) ?? null);
}

function asFind(lib: LibraryAdapter, read: () => LibraryComponent | null): LibraryFind | null {
  try {
    const component = read();
    const name = component?.name;
    if (!component || typeof name !== "string" || !LABEL.test(lib.label)) return null;
    if (name.length === 0 || name.length > 40 || /[=,|]/.test(name)) return null;
    return { lib, label: lib.label, name, props: keepProps(component.props ?? {}) };
  } catch {
    return null;
  }
}

// A readable code name wins over a `data-slot` or library name, a minified one loses to them (the
// adapters keep a minified one only on an element one of them names), except where a headless
// library names the element and the code is its nearest component (`fromHeadless`, `fromSlot`). The code's props are
// filtered first; the markers' and the library's fill only the keys they lack. A minified
// component the library's name replaces is one of the page's internals (a data grid's cell, a
// transition wrapper), so its props are dropped and only the markers' and the library's remain.
// So are those of a component named as the library names it (a library's own Button): the
// classes give its props, and the code's would only duplicate them in the code's own vocabulary.
function fromCode(code: CodeComponent, el: Element, lib: LibraryFind | null): FoundComponent {
  const internal = lib !== null && (isMinified(code.name) || code.name === lib.name);
  const props = keepProps(internal ? {} : code.props, { ...markerProps(el), ...lib?.props });
  const library = lib ? { library: { label: lib.label, name: lib.name } } : {};
  const rename = lib?.name ?? markerName(el);
  if (rename && isMinified(code.name)) {
    return { source: code.source, name: rename, props, codeName: code.name, ...library };
  }
  return { source: code.source, name: code.name, props, ...library };
}

// The markers' props a site sets (variant, size). Their `state` is dropped where a headless
// library, or one that reads its props from code, names the element: its data-state is the
// library's own state attribute, and the library's states already say it.
function siteMarkerProps(el: Element): Record<string, string> {
  return Object.fromEntries(Object.entries(markerProps(el)).filter(([key]) => key !== "state"));
}

// An element a headless library names, whose nearest component is the library's own part (it
// declares a readable name on every part, which says how the library is built, not what the
// element is): the library's name and states, the markers' variant and size filling the keys
// they lack. The code's props are the part's internals and are dropped; a minified code name is
// kept as `codeName`. A readable component found above a minified one is a site's own wrapper
// and goes through `fromCode`, keeping its name.
function fromHeadless(code: CodeComponent, el: Element, lib: LibraryFind): FoundComponent {
  const props = keepProps(lib.props, siteMarkerProps(el));
  const codeName = isMinified(code.name) ? { codeName: code.name } : {};
  const library = { label: lib.label, name: lib.name };
  return { source: code.source, name: lib.name, props, ...codeName, library };
}

// A `data-slot` element a headless library would have named, whose nearest component is that
// library's part: the marker's name, even over a readable code name; the markers' variant and
// size, filled with the library's states. The code's props and the markers' `state` are dropped,
// and a minified code name is kept as `codeName`.
function fromSlot(
  code: CodeComponent,
  el: Element,
  name: string,
  lib: LibraryFind
): FoundComponent {
  const props = keepProps(siteMarkerProps(el), lib.props);
  const codeName = isMinified(code.name) ? { codeName: code.name } : {};
  return { source: code.source, name, props, ...codeName };
}

// A library that keeps its props in its own component's fiber (`codeProps`) names the element
// itself: the code's readable name and its props are not used (a site's `PrimaryCTA` around the
// library's Button is a Button), and a minified code name is kept only as `codeName`. The classes'
// and attributes' props beat the fiber's, which beat the markers' variant and size. The markers'
// `state` is dropped: the element's data-state is the library's own, and its props already say it.
function fromLibraryCode(
  lib: LibraryAdapter,
  code: CodeComponent | undefined,
  el: Element,
  find: LibraryFind
): FoundComponent {
  const { label, name } = find;
  const raw = codePropsOf(el, (fibers) => lib.codeProps?.(name, fibers));
  const props = keepProps({ ...raw, ...find.props }, siteMarkerProps(el));
  const codeName = code && isMinified(code.name) ? { codeName: code.name } : {};
  return { source: code?.source ?? "library", name, props, ...codeName, library: { label, name } };
}

// Whether a list of code names holds the name: exactly, or by an entry's prefix ending in `*`
// (only by a prefix when `prefixOnly`).
function listed(list: readonly string[] | undefined, name: string, prefixOnly = false): boolean {
  try {
    return (
      list?.some((entry) =>
        entry.endsWith("*")
          ? name.length >= entry.length && name.startsWith(entry.slice(0, -1))
          : !prefixOnly && entry === name
      ) === true
    );
  } catch {
    return false;
  }
}

// A wrapper's name around the component it wraps, `Outer(Inner)` (a `WithProps(...)` HOC).
const WRAPPED = /^[^()]+\((.+)\)$/;

// A library's primitive, or a wrapper around a namespaced one (a prefix entry): a bare name such
// as `Container` may be the site's own, so the site's `Connect(Container)` keeps its name.
function isPrimitive(lib: LibraryAdapter | null, name: string, wrapped = false): boolean {
  if (listed(lib?.primitives, name, wrapped)) return true;
  const inner = WRAPPED.exec(name)?.[1];
  return inner !== undefined && isPrimitive(lib, inner, true);
}

// On the page of a library that names its components in its code, whether the element's nearest
// named component is one of the library's primitives: its `data-slot` then marks a part of that
// primitive, a plain layer like the primitive itself. A library that names in classes keeps the
// marker rules there: its primitives are layout names a site's own `data-slot` element may sit in.
function partOfPrimitive(lib: LibraryAdapter | null, el: Element): boolean {
  if (!lib?.codeComponent || !lib.primitives) return false;
  const nearest = namedFibers(el)[0];
  return nearest !== undefined && isPrimitive(lib, nearest.name);
}

function inside(el: Element, roots: Set<Element>): boolean {
  for (let up = el.parentElement; up; up = up.parentElement) if (roots.has(up)) return true;
  return false;
}

const COLOR_WORD =
  /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\(.*\)|transparent|white|black|red|green|blue|gray|grey|orange|yellow|purple)$/i;

// The browser's own colour parser when there is one, else a pattern for the common forms.
function isColor(value: string): boolean {
  return typeof globalThis.CSS?.supports === "function"
    ? CSS.supports("color", value)
    : COLOR_WORD.test(value);
}

// Writes the library's theme colours on <html>, read from the theme governing the elements the
// library names (`roots`); a page that throws on reading leaves no theme, never the components.
export function writeTheme(doc: Document, lib: LibraryAdapter | null, roots: Element[]): void {
  try {
    if (!lib?.themeFromCode || !lib.codeTheme || !doc.documentElement) return;
    let raw = findTheme(doc, lib.codeTheme, roots);
    // No provider found (not one that threw): the library's defaults, but only on a page React rendered.
    if (raw === undefined && lib.defaultCodeTheme && roots.slice(0, 200).some(hasFiber)) {
      raw = lib.defaultCodeTheme(doc);
    }
    const theme = raw ? lib.themeFromCode(raw, isColor) : null;
    if (theme) doc.documentElement.setAttribute(LIBRARY_ATTRIBUTE, JSON.stringify(theme));
  } catch {}
}

export function probeComponents(doc: Document): number {
  clearComponents(doc);
  const lib = libraryOf(doc);
  // The page's primary library (theme, primitives, code), then every other headless one on the
  // page: the first that names an element names it.
  let libs: LibraryAdapter[] = [];
  try {
    libs = detectHeadless(doc, lib);
  } catch {}
  if (lib) libs.unshift(lib);
  const libraryFinds = new Map<Element, LibraryFind | null>();
  const yielded = new Map<Element, LibraryFind>();
  const libraryAt = (el: Element): LibraryFind | null => {
    let hit = libraryFinds.get(el);
    if (hit !== undefined) return hit;
    hit = null;
    for (const each of libs) {
      // A page's own data-slot (shadcn) names its parts better than a headless library's
      // primitives. Remember that the library would have named it: the marker then names it over
      // the library's own part (`fromSlot`), and the marker pass names it whatever else the page's
      // code and library name, even inside another component's root.
      if (each.headless === true && el.hasAttribute("data-slot")) {
        const would = yielded.has(el) ? null : libraryFind(each, el);
        if (would) yielded.set(el, would);
      } else {
        hit = libraryFind(each, el);
        if (hit) break;
      }
    }
    libraryFinds.set(el, hit);
    return hit;
  };
  const named: Marked = (el) => el.hasAttribute("data-slot") || libraryAt(el) !== null;
  // A library's primitive is passed over to the site's own component above it on the element,
  // but not to the library's own internal that renders the primitive.
  const react = safely(
    (d, m) =>
      findReact(
        d,
        m,
        (name) => isPrimitive(lib, name),
        (name) => !listed(lib?.internals, name)
      ),
    doc,
    named
  );
  const vue = safely(findVue, doc, named);
  const found = new Map<Element, FoundComponent>();
  const codeNames = new Set<string>();
  const marked: Element[] = [];
  // The elements the primary library names, in document order, for its theme.
  const libraryRoots: Element[] = [];
  for (const el of doc.querySelectorAll("*")) {
    let fromLibrary = libraryAt(el);
    const reactCode = react.get(el);
    // A library that names its components in code names an element its classes don't, when the
    // element is the root of its nearest named component: React found a component on it, which it
    // does only where the walk up met no component whose first element is another one. A primitive
    // the walk passed over still counts: alone on the element, the walk returns it.
    const fromHook = !fromLibrary && reactCode && lib ? libraryCodeFind(lib, el) : null;
    fromLibrary ??= fromHook;
    // A library's layout or text primitive on its own page is a plain layer, unless the library
    // names the element itself.
    let code = reactCode ?? vue.get(el);
    if (code && !fromLibrary && isPrimitive(lib, code.name)) code = undefined;
    if (fromLibrary && fromLibrary.lib === lib) libraryRoots.push(el);
    // Reading the props can throw (a getter, a Proxy); that skips this element only.
    try {
      let component: FoundComponent;
      // Only the primary library reads its props from code.
      if (fromLibrary && fromLibrary.lib === lib && (lib.codeProps || fromHook)) {
        component = fromLibraryCode(lib, code, el, fromLibrary);
      } else if (code) {
        const slot = yielded.get(el);
        const slotName = slot ? markerName(el) : null;
        if (code.nearest && fromLibrary?.lib.headless === true) {
          component = fromHeadless(code, el, fromLibrary);
        } else if (code.nearest && slot && slotName) {
          component = fromSlot(code, el, slotName, slot);
        } else component = fromCode(code, el, fromLibrary);
      } else if (fromLibrary) {
        const { label, name, props } = fromLibrary;
        component = { source: "library", name, props, library: { label, name } };
      } else {
        if (el.hasAttribute("data-slot")) marked.push(el);
        continue;
      }
      found.set(el, component);
      codeNames.add(component.name);
      if (fromLibrary) codeNames.add(fromLibrary.name);
    } catch {}
  }
  // A `data-slot` alone names a component only on a page whose code names none, or where the code
  // or the library names one the same: Astro's static Button joins the islands' Button, while Nuxt
  // UI's parts (`Wrapper`, `Label`, `Title`) stay layers. Inside a found component's root element
  // a `data-slot` marks a part of it (UButton's label span), never a component of its own; so does
  // one whose nearest named component is a library primitive, which is a layer and no root. One a
  // headless library would have named is a component of its own, wherever it sits.
  const codeRoots = new Set(found.keys());
  for (const el of marked) {
    const name = markerName(el);
    if (
      name &&
      (codeNames.size === 0 || codeNames.has(name) || yielded.has(el)) &&
      (yielded.has(el) || !inside(el, codeRoots)) &&
      !partOfPrimitive(lib, el)
    ) {
      // A headless library's props (checked, selected) fill what the markers lack.
      found.set(el, {
        source: "marker",
        name,
        props: keepProps(markerProps(el), yielded.get(el)?.props),
      });
    }
  }
  for (const [el, component] of found) el.setAttribute(ATTRIBUTE, JSON.stringify(component));
  writeTheme(doc, lib, libraryRoots);
  return found.size;
}
