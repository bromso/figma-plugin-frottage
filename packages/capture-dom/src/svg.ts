import { parseComputedColor } from "./color";
import { insideEditable } from "./flatten";

/**
 * Serialises an inline `<svg>` so it can be rebuilt in Figma without the page around it.
 *
 * The result is built, not cloned: every element is created fresh from the original's name and
 * only the presentation and geometry attributes in `DRAWING_ATTRIBUTES`, so nothing that list does
 * not name can come along, and nothing is read from a form control. Computed `fill`, `stroke`, `opacity`, `color` and friends
 * are written as attributes, `currentColor` is resolved, and `<use>` is inlined from the same tree
 * (so it works inside shadow roots). Scripts, event handlers, styles, animation, `foreignObject`
 * and any reference that leaves the document are dropped. References to `#id` stay; they are not
 * URLs to a page.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** Largest markup a capture keeps for one SVG; larger ones stay placeholders. */
export const MAX_SVG_BYTES = 256 * 1024;
/** Elements one SVG may grow to, counting what `<use>` expands; stops reference bombs early. */
const MAX_ELEMENTS = 4000;
const MAX_USE_DEPTH = 6;

/** Thrown when an SVG outgrows its element budget before it is serialised. */
export class SvgTooLargeError extends Error {}

const DROP_TAGS = new Set([
  "script",
  "style",
  "foreignobject",
  "set",
  "animate",
  "animatetransform",
  "animatemotion",
  "discard",
  "title",
  "desc",
  "metadata",
]);
/** Containers whose children are definitions, not drawing; their `display` does not apply. */
const DEFINITIONS = new Set([
  "defs",
  "symbol",
  "clippath",
  "mask",
  "marker",
  "pattern",
  "lineargradient",
  "radialgradient",
  "filter",
]);
const LEAVES = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textpath",
]);
const TEXTY = new Set(["text", "tspan", "textpath"]);
/** Properties a child takes from its parent; the leaves carry the computed value, containers do not. */
const INHERITED = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "fill-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "fill-rule",
  "clip-rule",
  "visibility",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "letter-spacing",
  "text-anchor",
];
const REFERENCING = ["clip-path", "mask", "filter", "marker-start", "marker-mid", "marker-end"];

/** Attributes that decide what an SVG draws, lower-cased; `href` is handled on its own. */
const DRAWING_ATTRIBUTES = new Set(
  `id width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr d points pathlength viewbox
   preserveaspectratio transform transform-origin transform-box opacity display visibility overflow
   fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin
   stroke-miterlimit stroke-dasharray stroke-dashoffset paint-order vector-effect shape-rendering
   image-rendering text-rendering color-interpolation color-interpolation-filters mix-blend-mode
   clip-path clip-rule clippathunits mask maskunits maskcontentunits mask-type filter filterunits
   primitiveunits marker-start marker-mid marker-end markerwidth markerheight markerunits orient
   refx refy gradientunits gradienttransform spreadmethod offset stop-color stop-opacity
   patternunits patterncontentunits patterntransform font-family font-size font-weight font-style
   font-stretch font-variant letter-spacing word-spacing text-anchor text-decoration
   dominant-baseline alignment-baseline baseline-shift writing-mode direction unicode-bidi dx dy
   rotate textlength lengthadjust startoffset method spacing side xml:space in in2 result
   stddeviation mode type values operator k1 k2 k3 k4 tablevalues slope intercept amplitude
   exponent flood-color flood-opacity lighting-color basefrequency numoctaves seed stitchtiles
   surfacescale specularconstant specularexponent diffuseconstant kernelmatrix order divisor bias
   targetx targety edgemode kernelunitlength preservealpha radius scale xchannelselector
   ychannelselector azimuth elevation z pointsatx pointsaty pointsatz limitingconeangle`.split(
    /\s+/
  )
);

const DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]*$/i;
const EXTERNAL_URL = /url\(\s*(?!['"]?\s*#)/i;
const LOCAL_URL = /url\(\s*['"]?\s*(#[^'")\s]+)\s*['"]?\s*\)/i;

const round3 = (n: number) => String(Math.round(n * 1000) / 1000);
const hex2 = (n: number) =>
  Math.round(Math.min(1, Math.max(0, n)) * 255)
    .toString(16)
    .padStart(2, "0");

type State = {
  doc: Document;
  win: Window & typeof globalThis;
  tree: Node;
  elements: number;
  /** Ids referenced by what was copied. */
  refs: Set<string>;
  /** Ids present in the copy. */
  have: Set<string>;
  tried: Set<string>;
  report: SvgReport;
};

/** What serialising an SVG could not carry over. */
export type SvgReport = {
  transform3d: number;
  /** `<use>` and `<image>` elements whose target lies outside the document. */
  externalRefs: number;
  foreignObjects: number;
};

export const emptySvgReport = (): SvgReport => ({
  transform3d: 0,
  externalRefs: 0,
  foreignObjects: 0,
});

type Flags = {
  /** Properties some ancestor inside the current `<use>` target declares itself. */
  explicit: Set<string>;
  /** The `<use>` whose style the target inherits, or null outside an instance. */
  from: Element | null;
  /** Computed style of `from`, read once. */
  fromStyle: CSSStyleDeclaration | null;
  inDefs: boolean;
  depth: number;
  stack: Element[];
};

function colorValue(value: string): { value: string; alpha: number } | null {
  const v = value.trim();
  if (v === "") return null;
  if (v === "none") return { value: "none", alpha: 1 };
  const local = LOCAL_URL.exec(v);
  if (local) return { value: `url(${local[1]})`, alpha: 1 };
  if (/url\(/i.test(v)) return { value: "none", alpha: 1 };
  const c = parseComputedColor(v);
  // Never omit a paint: an unreadable color keeps a plain keyword, else becomes none.
  if (!c) return { value: /^[a-z]+$/i.test(v) ? v.toLowerCase() : "none", alpha: 1 };
  return { value: `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`, alpha: c.a };
}

function idOf(ref: string): string {
  try {
    return decodeURIComponent(ref);
  } catch {
    return ref;
  }
}

function lookup(st: State, id: string): Element | null {
  const root = st.tree as Partial<Document>;
  const hit = typeof root.getElementById === "function" ? root.getElementById(id) : null;
  return hit && hit.namespaceURI === SVG_NS && !insideEditable(hit) ? hit : null;
}

const hrefOf = (el: Element) =>
  (el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "").trim();

function declares(el: Element, prop: string): boolean {
  return el.hasAttribute(prop) || ((el as SVGElement).style?.getPropertyValue(prop) ?? "") !== "";
}

function copyAttributes(st: State, orig: Element, clone: Element, color: string) {
  for (const a of Array.from(orig.attributes)) {
    const name = a.name;
    const lower = name.toLowerCase();
    if (lower !== "href" && lower !== "xlink:href" && !DRAWING_ATTRIBUTES.has(lower)) continue;
    let value = a.value;
    if (lower === "href" || lower === "xlink:href") {
      const target = value.trim();
      if (target.startsWith("#")) st.refs.add(idOf(target.slice(1)));
      else if (!DATA_IMAGE.test(target)) continue;
      if (a.namespaceURI === XLINK_NS) clone.setAttributeNS(XLINK_NS, "xlink:href", target);
      else clone.setAttribute("href", target);
      continue;
    }
    if (/javascript:|:\/\//i.test(value) || EXTERNAL_URL.test(value)) continue;
    const local = LOCAL_URL.exec(value);
    if (local) st.refs.add(idOf((local[1] as string).slice(1)));
    value = value.replace(/currentcolor/gi, color);
    clone.setAttribute(name, value);
  }
}

function inlineStyle(st: State, orig: Element, clone: Element, s: CSSStyleDeclaration, f: Flags) {
  const tag = orig.localName.toLowerCase();
  const set = (name: string, value: string) => clone.setAttribute(name, value);
  const ref = (value: string) => {
    const m = LOCAL_URL.exec(value);
    if (m) st.refs.add(idOf((m[1] as string).slice(1)));
  };
  // Inside a <use> instance, what the target does not declare itself comes from the <use>.
  const own = (prop: string) => (f.fromStyle && !f.explicit.has(prop) ? f.fromStyle : s);
  const read = (prop: string) => (own(prop) ?? s).getPropertyValue(prop);

  for (const prop of REFERENCING) {
    const v = s.getPropertyValue(prop);
    const m = LOCAL_URL.exec(v);
    if (m) {
      set(prop, `url(${m[1]})`);
      ref(v);
    }
  }
  if (tag === "stop") {
    const c = colorValue(s.getPropertyValue("stop-color"));
    if (c?.value.startsWith("#")) set("stop-color", c.value);
    const o = Number.parseFloat(s.getPropertyValue("stop-opacity"));
    const alpha = (Number.isFinite(o) ? o : 1) * (c?.alpha ?? 1);
    if (alpha !== 1) set("stop-opacity", round3(alpha));
  }
  if (!LEAVES.has(tag)) return;

  // `fill="currentColor"` written on the target reads the <use>'s color, not the sprite's.
  const colorOfSource = () => f.fromStyle?.color;
  const paint = (prop: "fill" | "stroke") => {
    let raw = read(prop);
    if (f.from && /^currentcolor$/i.test((orig.getAttribute(prop) ?? "").trim())) {
      raw = colorOfSource() ?? raw;
    }
    const c = colorValue(raw);
    if (!c) return null;
    ref(c.value);
    // A default stroke is left out; every other value is written, so no ancestor decides it.
    if (prop === "fill" || c.value !== "none") set(prop, c.value);
    return c;
  };
  const fill = paint("fill");
  const stroke = paint("stroke");
  const opacityOf = (prop: string, base: number) => {
    const n = Number.parseFloat(read(prop));
    const v = (Number.isFinite(n) ? n : 1) * base;
    if (v !== 1) set(prop, round3(v));
  };
  if (fill && fill.value !== "none") opacityOf("fill-opacity", fill.alpha);
  if (stroke && stroke.value !== "none") {
    opacityOf("stroke-opacity", stroke.alpha);
    const width = Number.parseFloat(read("stroke-width"));
    if (Number.isFinite(width)) set("stroke-width", round3(width));
    const cap = read("stroke-linecap");
    if (cap && cap !== "butt") set("stroke-linecap", cap);
    const join = read("stroke-linejoin");
    if (join && join !== "miter") set("stroke-linejoin", join);
    const miter = Number.parseFloat(read("stroke-miterlimit"));
    if (Number.isFinite(miter) && miter !== 4) set("stroke-miterlimit", round3(miter));
    const dash = read("stroke-dasharray");
    if (dash && dash !== "none") {
      set("stroke-dasharray", dash.replace(/px/g, ""));
      const offset = Number.parseFloat(read("stroke-dashoffset"));
      if (Number.isFinite(offset) && offset !== 0) set("stroke-dashoffset", round3(offset));
    }
  }
  const rule = read("fill-rule");
  if (rule && rule !== "nonzero") set("fill-rule", rule);
  const clip = read("clip-rule");
  if (clip && clip !== "nonzero") set("clip-rule", clip);
  const visibility = read("visibility");
  if (visibility && visibility !== "visible") set("visibility", "hidden");
  if (TEXTY.has(tag)) {
    for (const prop of ["font-family", "font-size", "font-weight", "font-style", "text-anchor"]) {
      const v = read(prop);
      if (v) set(prop, v.replace(/"/g, "'"));
    }
    const spacing = read("letter-spacing");
    if (spacing && spacing !== "normal") set("letter-spacing", spacing.replace(/px/g, ""));
  }
}

/**
 * A computed CSS transform as an SVG `transform` attribute. SVG's attribute has no origin, so the
 * computed `transform-origin` is baked in: translate(o) matrix translate(-o). The origin is
 * relative to `transform-box`: the view box by default, the element's own box for fill/stroke-box.
 */
function bakeTransform(st: State, orig: Element, s: CSSStyleDeclaration): string | null {
  const t = s.transform;
  if (!t || t === "none") return null;
  if (!t.startsWith("matrix(")) {
    if (t.startsWith("matrix3d(")) st.report.transform3d++;
    return null;
  }
  const parts = s.transformOrigin.split(/\s+/).map((v) => Number.parseFloat(v));
  let ox = Number.isFinite(parts[0]) ? (parts[0] as number) : 0;
  let oy = Number.isFinite(parts[1]) ? (parts[1] as number) : 0;
  const box = s.getPropertyValue("transform-box");
  if (box === "fill-box" || box === "stroke-box") {
    try {
      const b = (orig as SVGGraphicsElement).getBBox();
      ox += b.x;
      oy += b.y;
    } catch {
      // no geometry: the origin stays relative to the view box
    }
  } else {
    const vb = (orig as SVGElement).ownerSVGElement?.viewBox?.baseVal;
    if (vb) {
      ox += vb.x;
      oy += vb.y;
    }
  }
  if (!ox && !oy) return t;
  return `translate(${round3(ox)} ${round3(oy)}) ${t} translate(${round3(-ox)} ${round3(-oy)})`;
}

function copyElement(
  st: State,
  orig: Element,
  parent: Element | null,
  f: Flags,
  isRoot = false
): Element | null {
  if (orig.namespaceURI !== SVG_NS) return null;
  const tag = orig.localName.toLowerCase();
  if (tag === "foreignobject") st.report.foreignObjects++;
  if (DROP_TAGS.has(tag)) return null;
  if (tag === "use") {
    inlineUse(st, orig, parent as Element, f);
    return null;
  }
  const s = st.win.getComputedStyle(orig);
  const inDefs = f.inDefs || DEFINITIONS.has(tag);
  if (!isRoot && !inDefs && s.display === "none") return null;
  if (++st.elements > MAX_ELEMENTS) throw new SvgTooLargeError("too many elements");

  const clone = st.doc.createElementNS(SVG_NS, orig.localName);
  copyAttributes(st, orig, clone, colorValue(s.color)?.value ?? "#000000");
  // An image whose external source was dropped has nothing left to draw.
  if (tag === "image" && !clone.hasAttribute("href") && !clone.hasAttributeNS(XLINK_NS, "href")) {
    if (hrefOf(orig) !== "") st.report.externalRefs++;
    return null;
  }
  const id = clone.getAttribute("id");
  // A <use> instance would repeat its target's ids, and ids must stay unique.
  if (id && f.from) clone.removeAttribute("id");
  else if (id) st.have.add(id);
  // Containers carry no paint of their own: every leaf below holds its computed value.
  if (!LEAVES.has(tag)) {
    for (const prop of INHERITED) clone.removeAttribute(prop);
  }
  if (!isRoot) {
    const opacity = Number.parseFloat(s.opacity);
    if (Number.isFinite(opacity) && opacity !== 1) clone.setAttribute("opacity", round3(opacity));
    // A CSS transform (from a rule) is not in the attributes; the computed one covers both.
    const moved = bakeTransform(st, orig, s);
    if (moved) clone.setAttribute("transform", moved);
    inlineStyle(st, orig, clone, s, f);
  }
  parent?.appendChild(clone);

  const explicit = new Set(f.explicit);
  for (const prop of INHERITED) if (declares(orig, prop)) explicit.add(prop);
  const childFlags: Flags = { ...f, explicit, inDefs };
  for (const child of Array.from(orig.childNodes)) {
    if (child.nodeType === 1) copyElement(st, child as Element, clone, childFlags);
    else if (child.nodeType === 3 && TEXTY.has(tag)) {
      clone.appendChild(st.doc.createTextNode(child.nodeValue ?? ""));
    }
  }
  return clone;
}

function inlineUse(st: State, use: Element, parent: Element, f: Flags) {
  const href = hrefOf(use);
  if (href !== "" && !href.startsWith("#")) st.report.externalRefs++;
  if (!href.startsWith("#") || f.depth >= MAX_USE_DEPTH) return;
  const target = lookup(st, idOf(href.slice(1)));
  if (!target || f.stack.includes(target)) return;
  const tag = target.localName.toLowerCase();
  if (tag === "foreignobject") st.report.foreignObjects++;
  if (DROP_TAGS.has(tag)) return;
  if (++st.elements > MAX_ELEMENTS) throw new SvgTooLargeError("too many elements");

  const s = st.win.getComputedStyle(use);
  if (s.display === "none") return;
  const wrapper = st.doc.createElementNS(SVG_NS, "g");
  const opacity = Number.parseFloat(s.opacity);
  if (Number.isFinite(opacity) && opacity !== 1) wrapper.setAttribute("opacity", round3(opacity));
  const x = Number.parseFloat(use.getAttribute("x") ?? "") || 0;
  const y = Number.parseFloat(use.getAttribute("y") ?? "") || 0;
  const transform = (use.getAttribute("transform") ?? "").trim();
  const flags: Flags = {
    explicit: new Set(),
    from: use,
    fromStyle: s,
    inDefs: false,
    depth: f.depth + 1,
    stack: [...f.stack, target],
  };

  if (tag === "symbol" || tag === "svg") {
    const inner = st.doc.createElementNS(SVG_NS, "svg");
    for (const name of ["viewBox", "preserveAspectRatio"]) {
      const v = target.getAttribute(name);
      if (v && !EXTERNAL_URL.test(v)) inner.setAttribute(name, v);
    }
    if (x) inner.setAttribute("x", round3(x));
    if (y) inner.setAttribute("y", round3(y));
    inner.setAttribute(
      "width",
      use.getAttribute("width") || target.getAttribute("width") || "100%"
    );
    inner.setAttribute(
      "height",
      use.getAttribute("height") || target.getAttribute("height") || "100%"
    );
    if (transform && !EXTERNAL_URL.test(transform)) wrapper.setAttribute("transform", transform);
    wrapper.appendChild(inner);
    parent.appendChild(wrapper);
    for (const prop of INHERITED) if (declares(target, prop)) flags.explicit.add(prop);
    for (const child of Array.from(target.childNodes)) {
      if (child.nodeType === 1) copyElement(st, child as Element, inner, flags);
    }
    return;
  }

  const moved = [transform, x || y ? `translate(${round3(x)} ${round3(y)})` : ""]
    .filter(Boolean)
    .join(" ");
  if (moved && !EXTERNAL_URL.test(moved)) wrapper.setAttribute("transform", moved);
  parent.appendChild(wrapper);
  copyElement(st, target, wrapper, flags);
}

export function serialiseSvg(el: SVGSVGElement, report: SvgReport = emptySvgReport()): string {
  const doc = el.ownerDocument;
  const win = doc.defaultView as Window & typeof globalThis;
  const st: State = {
    doc,
    win,
    tree: el.getRootNode(),
    elements: 0,
    refs: new Set(),
    have: new Set(),
    tried: new Set(),
    report,
  };
  const flags: Flags = {
    explicit: new Set(),
    from: null,
    fromStyle: null,
    inDefs: false,
    depth: 0,
    stack: [],
  };
  const root = copyElement(st, el, null, flags, true);
  if (!root) throw new Error("not an svg element");

  // The rendered size, so a viewBox-only icon keeps the size the page gave it.
  const size = win.getComputedStyle(el);
  const w = Number.parseFloat(size.width);
  const h = Number.parseFloat(size.height);
  if (w > 0 && h > 0) {
    root.setAttribute("width", round3(w));
    root.setAttribute("height", round3(h));
  }

  // Paint servers, clip paths and the like that live elsewhere in the same tree (a sprite).
  let defs: Element | null = null;
  for (;;) {
    const missing = [...st.refs].filter((id) => !st.have.has(id) && !st.tried.has(id));
    if (missing.length === 0) break;
    for (const id of missing) {
      st.tried.add(id);
      const target = lookup(st, id);
      if (!target) continue;
      if (!defs) {
        defs = doc.createElementNS(SVG_NS, "defs");
        root.insertBefore(defs, root.firstChild);
      }
      copyElement(st, target, defs, { ...flags, inDefs: true });
    }
  }

  return new win.XMLSerializer().serializeToString(root);
}

const MASK_URL = /^url\(\s*"((?:[^"\\]|\\.)*)"\s*\)$/;
const MASK_DATA = /^data:image\/svg\+xml((?:;[^,;]*)*),([\s\S]*)$/i;
/** What a mask's glyph may be built from; anything else leaves the element as it was. */
const MASK_TAGS = new Set("svg g path rect circle ellipse line polyline polygon".split(" "));

/**
 * The drawing of an icon that a page paints as a solid colour seen through one inline SVG mask, as
 * Iconify's CSS icons are: the mask's own shapes, painted in that colour at the element's size.
 * Null for any mask this does not cover, and for a glyph that holds more than plain opaque shapes.
 *
 * A mask image shows the colour wherever the image is opaque, whatever its own colour, so every
 * paint becomes `color`. Like `serialiseSvg`, the result is built fresh from named shapes and
 * drawing attributes only.
 */
export function maskIconSvg(
  mask: string,
  color: { r: number; g: number; b: number; a: number },
  w: number,
  h: number,
  doc: Document
): string | null {
  const url = MASK_URL.exec(mask.trim());
  const data = url ? MASK_DATA.exec((url[1] ?? "").replace(/\\(.)/g, "$1")) : null;
  const win = doc.defaultView as (Window & typeof globalThis) | null;
  if (!data || !win || !(w > 0) || !(h > 0)) return null;
  let text = "";
  try {
    if (/;base64$/i.test(data[1] ?? "")) {
      const bytes = Uint8Array.from(win.atob((data[2] ?? "").trim()), (ch) => ch.charCodeAt(0));
      text = new TextDecoder().decode(bytes);
    } else {
      text = decodeURIComponent(data[2] ?? "");
    }
  } catch {
    return null;
  }
  if (text.length > MAX_SVG_BYTES) return null;
  const source = new win.DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (!source || source.localName !== "svg" || source.namespaceURI !== SVG_NS) return null;

  const paint = `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}`;
  let elements = 0;
  const copy = (orig: Element): Element | null => {
    if (orig.namespaceURI !== SVG_NS || !MASK_TAGS.has(orig.localName)) return null;
    if (++elements > MAX_ELEMENTS) return null;
    const clone = doc.createElementNS(SVG_NS, orig.localName);
    for (const attr of Array.from(orig.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if (name === "style" || REFERENCING.includes(name) || /url\(/i.test(value)) return null;
      if (name === "id" || !DRAWING_ATTRIBUTES.has(name)) continue;
      if (name !== "fill" && name !== "stroke") {
        clone.setAttribute(attr.name, value);
        continue;
      }
      if (/^(none|transparent)$/i.test(value)) {
        clone.setAttribute(name, "none");
        continue;
      }
      // A paint that is partly see-through would show the colour fainter there.
      const c = /^currentcolor$/i.test(value) ? { a: 1 } : parseComputedColor(value);
      if (!c || c.a < 1) return null;
      clone.setAttribute(name, paint);
    }
    for (const child of Array.from(orig.children)) {
      const made = copy(child);
      if (!made) return null;
      clone.appendChild(made);
    }
    return clone;
  };
  const root = copy(source);
  if (!root) return null;
  if (!root.hasAttribute("fill")) root.setAttribute("fill", paint);
  root.setAttribute("width", round3(w));
  root.setAttribute("height", round3(h));
  if (color.a < 1) {
    const own = Number.parseFloat(root.getAttribute("opacity") ?? "1");
    root.setAttribute("opacity", round3((Number.isFinite(own) ? own : 1) * color.a));
  }
  return new win.XMLSerializer().serializeToString(root);
}
