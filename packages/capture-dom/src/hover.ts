import type { ElementNode } from "@repo/capture-schema";
import { parseComputedColor, type Rgba } from "./color";
import { flatChildren, isEditable, shadowRootOf } from "./flatten";
import { parseAuthoredBoxShadows, splitTop } from "./styles";
import type { CaptureEnv } from "./walk";

export type Hover = NonNullable<ElementNode["hover"]>;
/** What one state changes on an element. */
export type StateLook = NonNullable<NonNullable<ElementNode["states"]>["focus"]>;
export type States = NonNullable<ElementNode["states"]>;
/** The states read from the page's rules. */
export type State = "hover" | "focus" | "disabled";
type Root = Document | ShadowRoot;
type Win = Window & typeof globalThis;

export type HoverDeps = {
  win: Win;
  computed: (el: Element) => CSSStyleDeclaration;
  /** Counts only: how many sheets could not be read, and how many rules were read in part. */
  report: (code: "hover-unreadable" | "hover-partial" | "hover-stopped", count: number) => void;
  /** Milliseconds, `performance.now()`. */
  now: () => number;
};

/** Matches `LIMITS` in spirit: a page with more rules for one state than this is read up to here. */
const MAX_HOVER_RULES = 2000;
/** Reading stops after this long, all three states together, so a heavy page cannot stall the capture. */
const TIME_BUDGET_MS = 1000;
/** Rules looked at in total, hover or not, so a huge sheet cannot stall the capture. */
const MAX_RULES_SEEN = 200_000;
const MAX_ELEMENTS = 100_000;
const MAX_VAR_DEPTH = 8;
const MAX_VALUE_LENGTH = 2000;
const MAX_SHADOWS = 8;
const MAX_NESTED_COMBOS = 50;
const MAX_LONGHANDS = 500;

// ---------- Which elements may carry a hover

/** Roles of elements that take focus or can be disabled, beside the natively interactive ones. */
const INTERACTIVE_ROLES = new Set([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "switch",
  "menuitem",
  "option",
]);

/** Whether an element takes focus or can be disabled: what a component's Focus and Disabled sit on. */
export function isStateTarget(el: Element): boolean {
  const tag = el.localName;
  if (tag === "a" || tag === "area") return el.hasAttribute("href");
  if (["button", "input", "select", "textarea", "summary"].includes(tag)) return true;
  if (el.hasAttribute("tabindex")) return true;
  const role = el.getAttribute("role")?.trim().toLowerCase();
  return role !== undefined && INTERACTIVE_ROLES.has(role);
}

/**
 * Elements whose states are worth storing: custom elements (a hyphen in the tag) whose tag appears
 * at least twice, and elements the page's code marks as a component (`isComponent`), which are
 * the ones that become components, and everything below them in the flat tree. Editable elements
 * and what they hold are left out. Also returns the roots whose rules can reach them, the roots
 * they sit in and the shadow roots they host, the tags that repeat, and each component's focus
 * target: itself when it takes focus, else the first element inside it that does.
 */
export function stateCandidates(
  doc: Document,
  env: CaptureEnv,
  isComponent: (el: Element) => boolean = () => false
): {
  candidates: Set<Element>;
  roots: Set<Root>;
  repeatedTags: Set<string>;
  targets: Set<Element>;
} {
  const byTag = new Map<string, Element[]>();
  const marked: Element[] = [];
  const stack: Element[] = [doc.documentElement];
  let seen = 0;
  while (stack.length > 0 && seen++ < MAX_ELEMENTS) {
    const el = stack.pop() as Element;
    if (isEditable(el)) continue;
    if (el.localName.includes("-")) {
      const list = byTag.get(el.localName);
      if (list) list.push(el);
      else byTag.set(el.localName, [el]);
    }
    if (isComponent(el)) marked.push(el);
    // Reversed, so the stack pops in document order and so do the roots read later.
    for (const child of flatChildren(el, env).reverse())
      if (child.nodeType === 1) stack.push(child as Element);
  }

  const candidates = new Set<Element>();
  const targets = new Set<Element>();
  const repeatedTags = new Set<string>();
  const starts: Element[] = [];
  for (const [tag, list] of byTag) {
    if (list.length < 2) continue;
    repeatedTags.add(tag);
    starts.push(...list);
  }
  starts.push(...marked);
  let looked = 0;
  for (const start of starts) {
    // The component's focus target, in document order: found inside a component nested in one
    // read before it as well, whose elements are candidates already.
    const search: Element[] = [start];
    while (search.length > 0 && looked++ < MAX_ELEMENTS) {
      const el = search.pop() as Element;
      if (isStateTarget(el)) {
        targets.add(el);
        break;
      }
      if (isEditable(el)) continue;
      for (const child of flatChildren(el, env).reverse())
        if (child.nodeType === 1) search.push(child as Element);
    }
    const down: Element[] = [start];
    while (down.length > 0 && candidates.size < MAX_ELEMENTS) {
      const el = down.pop() as Element;
      if (candidates.has(el) || isEditable(el)) continue;
      candidates.add(el);
      for (const child of flatChildren(el, env).reverse())
        if (child.nodeType === 1) down.push(child as Element);
    }
  }

  const roots = new Set<Root>();
  for (const el of candidates) {
    const root = el.getRootNode();
    if (root.nodeType === 9 || root.nodeType === 11) roots.add(root as Root);
    const own = shadowRootOf(el, env);
    if (own) roots.add(own);
  }
  return { candidates, roots, repeatedTags, targets };
}

/** As before `states`: the candidates for hover alone. */
export function hoverCandidates(doc: Document, env: CaptureEnv) {
  return stateCandidates(doc, env);
}

// ---------- Selectors

/** Split a selector list on its top-level commas. */
export function splitSelectors(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quote) {
      if (ch === "\\") current += ch + (text[++i] ?? "");
      else {
        current += ch;
        if (ch === quote) quote = "";
      }
      continue;
    }
    if (ch === "\\") {
      current += ch + (text[++i] ?? "");
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

type Analysis =
  | { kind: "none" }
  | { kind: "skip" }
  | { kind: "partial" }
  | {
      kind: "ok";
      selector: string;
      /** The state part is in the selector's last compound: the matched element is in the state. */
      subject: boolean;
      /** Focus read through `:focus` rather than `:focus-visible`, used where no ring rule exists. */
      plainFocus?: true;
      /**
       * The selector up to the compound that holds the state part: what the element in the state
       * must match, when that is not the matched element itself.
       */
      scope: string;
    };

/** The pseudo-classes that put an element in each state. */
const STATE_PSEUDOS: Record<State, Set<string>> = {
  hover: new Set(["hover"]),
  focus: new Set(["focus-visible", "focus"]),
  disabled: new Set(["disabled"]),
};

/** Attribute selectors that mark an element disabled: `[disabled]`, `[aria-disabled=true]`, `[data-disabled]`. */
const DISABLED_ATTRIBUTE =
  /^\[\s*(?:disabled|aria-disabled\s*=\s*(["']?)true\1|data-disabled(?:\s*=\s*(["']?)(?:true)?\2)?)\s*(?:[is]\s*)?\]$/i;

/** Selector lists that match when any branch does. */
const GROUPS = new Set(["is", "where", "matches", "-webkit-any", "-moz-any"]);
const PSEUDO_ELEMENT_NAMES = new Set(["before", "after", "first-line", "first-letter"]);

/**
 * Replace each `:hover` with `:is(*)`, "assume it is hovered", which is valid wherever `:hover`
 * was. `:not(:hover)` describes the resting element, so it is skipped. `:hover` under `:has()`
 * or beside a pseudo-element can't be answered from the elements that exist, so it is partial.
 * So is `:hover` in an `:is()` or `:where()` with a branch that has none: that branch matches at
 * rest, and `:is(*)` would give it a hover it never has.
 */
export function analyse(selector: string, state: State = "hover"): Analysis {
  let out = "";
  /** Where in `out` each state part went, and where the last top-level combinator ends. */
  const at: number[] = [];
  let lastCombinator = -1;
  /** Where each top-level combinator starts in `out`. */
  const combinators: number[] = [];
  let plain = false;
  let visible = false;
  const pseudos = STATE_PSEUDOS[state];
  /** Records a state part and writes "assume it is in the state" in its place. */
  const mark = () => {
    hover = true;
    const top = stack[stack.length - 1];
    if (top) top.branches[top.branches.length - 1] = true;
    if (stack.some((f) => f.name === "not")) negated = true;
    if (stack.some((f) => f.name === "has")) has = true;
    at.push(out.length);
    out += ":is(*)";
  };
  // `branches` says, per comma-separated branch of the group, whether :hover is in it.
  const stack: Array<{ name: string; branches: boolean[] }> = [];
  let hover = false;
  let negated = false;
  let has = false;
  let pseudoElement = false;
  let mixed = false;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i] as string;
    if (ch === "\\") {
      out += ch + (selector[++i] ?? "");
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < selector.length && selector[j] !== ch) j += selector[j] === "\\" ? 2 : 1;
      out += selector.slice(i, j + 1);
      i = j;
    } else if (ch === "[") {
      let j = i + 1;
      while (j < selector.length && selector[j] !== "]") {
        if (selector[j] === '"' || selector[j] === "'") {
          const q = selector[j];
          j++;
          while (j < selector.length && selector[j] !== q) j += selector[j] === "\\" ? 2 : 1;
        }
        j++;
      }
      const attribute = selector.slice(i, j + 1);
      if (state === "disabled" && DISABLED_ATTRIBUTE.test(attribute)) mark();
      else out += attribute;
      i = j;
    } else if (ch === "(") {
      stack.push({ name: (/:([\w-]+)$/.exec(out)?.[1] ?? "").toLowerCase(), branches: [false] });
      out += ch;
    } else if (ch === ")") {
      const frame = stack.pop();
      if (frame?.branches.some(Boolean)) {
        // A group that matches at rest through a branch without :hover can't be read as hovered.
        if (GROUPS.has(frame.name) && !frame.branches.every(Boolean)) mixed = true;
        const parent = stack[stack.length - 1];
        if (parent) parent.branches[parent.branches.length - 1] = true;
      }
      out += ch;
    } else if (ch === "," && stack.length > 0) {
      stack[stack.length - 1]?.branches.push(false);
      out += ch;
    } else if (stack.length === 0 && (ch === " " || ch === ">" || ch === "+" || ch === "~")) {
      combinators.push(out.length);
      out += ch;
      lastCombinator = out.length;
    } else if (ch === ":") {
      if (selector[i + 1] === ":") {
        pseudoElement = true;
        out += "::";
        i++;
        continue;
      }
      const name = /^[\w-]+/.exec(selector.slice(i + 1))?.[0] ?? "";
      i += name.length;
      const lower = name.toLowerCase();
      if (pseudos.has(lower)) {
        if (lower === "focus") plain = true;
        if (lower === "focus-visible") visible = true;
        mark();
      } else {
        if (PSEUDO_ELEMENT_NAMES.has(lower)) pseudoElement = true;
        out += `:${name}`;
      }
    } else {
      out += ch;
    }
  }
  if (!hover) return { kind: "none" };
  if (pseudoElement || has || mixed) return { kind: "partial" };
  if (negated) return { kind: "skip" };
  const subject = at.some((p) => p >= lastCombinator);
  const last = Math.max(...at);
  const end = combinators.find((p) => p > last);
  return {
    kind: "ok",
    selector: out,
    subject,
    scope: (end === undefined ? out : out.slice(0, end)).trim(),
    ...(plain && !visible ? { plainFocus: true as const } : {}),
  };
}

/** The end of the parentheses that open at `open`, or -1. */
function closeOf(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

// ---------- Values

type Lookup = (name: string) => string | undefined;

/**
 * Substitute `var()` up to `MAX_VAR_DEPTH` times, with fallbacks. Null when a variable has no
 * value and no fallback, when it is still unresolved after that, or when the text grows too long.
 */
export function resolveVars(value: string, lookup: Lookup): string | null {
  let text = value;
  for (let round = 0; round <= MAX_VAR_DEPTH; round++) {
    if (!/var\(/i.test(text)) return text;
    if (round === MAX_VAR_DEPTH) return null;
    let out = "";
    let i = 0;
    while (i < text.length) {
      const at = text.slice(i).search(/var\(/i);
      if (at < 0) {
        out += text.slice(i);
        break;
      }
      const start = i + at;
      out += text.slice(i, start);
      const end = closeOf(text, start + 3);
      if (end < 0) return null;
      const inner = text.slice(start + 4, end);
      const comma = inner.indexOf(",");
      const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
      const fallback = comma < 0 ? undefined : inner.slice(comma + 1).trim();
      if (!name.startsWith("--")) return null;
      const got = lookup(name)?.trim();
      const use = got ? got : fallback;
      // `var(--x,)` falls back to nothing, as Tailwind's `--tw-ring-inset` does.
      if (use === undefined) return null;
      out += use;
      i = end + 1;
      if (out.length > MAX_VALUE_LENGTH) return null;
    }
    text = out;
  }
  return null;
}

/** A number with px or no unit, inside `calc()`. */
const CALC_TOKEN = /\s*(?:([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px)?|([-+*/()]))/iy;

/** Works out a `calc()` body of px and plain numbers; null for anything else. */
function evalCalc(body: string): { value: number; px: boolean } | null {
  const tokens: (number | string)[] = [];
  let px = false;
  CALC_TOKEN.lastIndex = 0;
  let i = 0;
  while (i < body.length) {
    if (/\s/.test(body[i] as string)) {
      i++;
      continue;
    }
    CALC_TOKEN.lastIndex = i;
    const m = CALC_TOKEN.exec(body);
    if (!m) return null;
    i = CALC_TOKEN.lastIndex;
    if (m[3]) tokens.push(m[3]);
    else {
      // A sign right after a value is an operator, as `3px+0px` has none in real CSS.
      if (/^[+-]/.test(m[1] as string) && typeof tokens[tokens.length - 1] === "number") {
        tokens.push((m[1] as string)[0] as string);
        tokens.push(Number((m[1] as string).slice(1)));
      } else tokens.push(Number(m[1]));
      if (m[2]) px = true;
    }
  }
  let pos = 0;
  const expr = (): number | null => {
    let left = term();
    while (left !== null && (tokens[pos] === "+" || tokens[pos] === "-")) {
      const op = tokens[pos++];
      const right = term();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const term = (): number | null => {
    let left = factor();
    while (left !== null && (tokens[pos] === "*" || tokens[pos] === "/")) {
      const op = tokens[pos++];
      const right = factor();
      if (right === null || (op === "/" && right === 0)) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  };
  const factor = (): number | null => {
    const t = tokens[pos++];
    if (typeof t === "number") return t;
    if (t === "-") {
      const v = factor();
      return v === null ? null : -v;
    }
    if (t === "(") {
      const v = expr();
      return tokens[pos++] === ")" ? v : null;
    }
    return null;
  };
  const value = expr();
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) return null;
  return { value, px };
}

/**
 * A resolved value made parseable: a space after a `)` that runs into the next token, as Tailwind's
 * minified `calc(3px + 0px)var(--c)` does once `var()` is gone, and each `calc()` of px and plain
 * numbers worked out. Null for a `calc()` with any other unit.
 */
export function normalizeValue(text: string): string | null {
  let out = text.replace(/\)(?=[A-Za-z0-9#.])/g, ") ");
  for (let guard = 0; guard < 50; guard++) {
    // The innermost first, as a `calc()` nested in another works out to a plain length; never
    // `-webkit-calc()`, whose body isn't read.
    if (/-webkit-calc\(/i.test(out)) return null;
    const all = [...out.matchAll(/calc\(/gi)];
    const at = all.length > 0 ? (all[all.length - 1]?.index ?? -1) : -1;
    if (at < 0) return out.trim();
    const end = closeOf(out, at + 4);
    if (end < 0) return null;
    const done = evalCalc(out.slice(at + 5, end));
    if (!done) return null;
    const n = Math.round(done.value * 1000) / 1000;
    out = `${out.slice(0, at)}${n}${done.px ? "px" : ""}${out.slice(end + 1)}`;
  }
  return null;
}

const UNPINNED = /^(?:currentcolor|inherit|initial|unset|revert|revert-layer)$/i;

/** A color token as authored; null for `currentcolor` and the like, which depend on the element. */
function colourOf(token: string): Rgba | null {
  if (UNPINNED.test(token.trim())) return null;
  return parseComputedColor(token);
}

const LINES = new Set(["none", "underline", "overline", "line-through"]);

type Declared = {
  get: (name: string) => string;
  custom: Lookup;
  unsupported: boolean;
};

const IGNORED =
  /^(?:transition|cursor$|will-change$|pointer-events$|user-select$|-webkit-tap-highlight-color$)/;

/** Whether the rule declares anything outside the supported set (custom properties and motion aside). */
function hasUnsupported(style: CSSStyleDeclaration, get: (n: string) => string): boolean {
  const shorthand = {
    background: get("background") !== "",
    border: get("border") !== "",
    borderColor: get("border-color") !== "",
    decoration: get("text-decoration") !== "",
  };
  const count = Math.min(style.length, MAX_LONGHANDS);
  for (let i = 0; i < count; i++) {
    const name = style.item(i);
    if (name.startsWith("--") || IGNORED.test(name)) continue;
    if (name === "background-color" || name === "color" || name === "opacity") continue;
    if (name === "box-shadow" || name === "text-decoration-line") continue;
    if (name.startsWith("outline")) continue;
    if (name.startsWith("background-") && shorthand.background) continue;
    if (name.startsWith("border") && shorthand.border) continue;
    if (/^border-(?:top|right|bottom|left)-color$/.test(name) && shorthand.borderColor) continue;
    if (name.startsWith("text-decoration-") && shorthand.decoration) continue;
    return true;
  }
  return false;
}

function declared(rule: CSSStyleRule): Declared {
  const style = rule.style;
  const get = (name: string) => style.getPropertyValue(name).trim();
  return {
    get,
    custom: (name) => get(name) || undefined,
    // A rule that only sets custom properties counts: the state's values are resolved through them.
    unsupported: hasUnsupported(style, get),
  };
}

/**
 * One element's rules for one state, in document order, as one declaration: the later rule wins a
 * property, and a custom property set by any of them is the state's, as the cascade would have it.
 * Values are read rule by rule, but the outline, written one longhand per rule, from all at once.
 */
function mergeDeclared(list: Declared[]): Declared {
  return {
    get: (name) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const v = (list[i] as Declared).get(name);
        if (v !== "") return v;
      }
      return "";
    },
    custom: (name) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const v = (list[i] as Declared).custom(name);
        if (v !== undefined) return v;
      }
      return undefined;
    },
    unsupported: list.some((d) => d.unsupported),
  };
}

/** A color out of a shorthand's tokens. `rest` is true when other tokens (width, image, style...) came with it. */
function colourFromShorthand(tokens: string[]): { color: Rgba | null; rest: boolean } {
  let color: Rgba | null = null;
  let rest = false;
  for (const token of tokens) {
    const parsed = /^url\(|gradient\(|^image-set\(/i.test(token) ? null : colourOf(token);
    if (parsed) color = parsed;
    else rest = true;
  }
  return { color, rest };
}

/**
 * Write what the rule says into `into` for one element. Returns whether anything in the rule was
 * left out: an unreadable value, or a property the format has no place for.
 */
function apply(
  into: StateLook,
  d: Declared,
  el: Element,
  deps: HoverDeps,
  /** The outline is read once, from all of a state's rules together: Tailwind writes one per longhand. */
  part: "box" | "outline" = "box"
): boolean {
  let partial = d.unsupported;
  let computed: CSSStyleDeclaration | undefined;
  const lookup: Lookup = (name) => {
    const own = d.custom(name);
    if (own !== undefined) return own;
    computed ??= deps.computed(el);
    return computed.getPropertyValue(name);
  };
  /** The declared text of the first property that has one, with `var()` resolved. */
  const read = (...names: string[]): { text: string; name: string } | null => {
    for (const name of names) {
      const raw = d.get(name);
      if (raw === "") continue;
      const resolved = resolveVars(raw, lookup);
      const text = resolved === null ? null : normalizeValue(resolved);
      if (text === null) {
        partial = true;
        return null;
      }
      return { text: text.trim(), name };
    }
    return null;
  };

  if (part === "outline") {
    const ring = readOutline(read, () => {
      computed ??= deps.computed(el);
      return computed;
    });
    if (ring === "partial") partial = true;
    else if (ring) into.outline = ring;
    // `outline: none` after a ring takes it away again.
    else if (ring === null) delete into.outline;
    return partial;
  }

  const bg = read("background-color", "background");
  if (bg) {
    const { color, rest } = colourFromShorthand(
      bg.name === "background" ? splitTop(bg.text, " ") : [bg.text]
    );
    if (color) into.backgroundColor = color;
    if (!color || rest) partial = true;
  }

  const fg = read("color");
  if (fg) {
    const color = colourOf(fg.text);
    if (color) into.color = color;
    else partial = true;
  }

  const border = read("border-color", "border");
  if (border) {
    const tokens = splitTop(border.text, " ");
    if (border.name === "border-color") {
      const colors = tokens.map(colourOf);
      const first = colors[0];
      const same = colors.every((c) => c && first && JSON.stringify(c) === JSON.stringify(first));
      if (first && same) into.borderColor = first;
      else partial = true;
    } else {
      const { color } = colourFromShorthand(tokens);
      if (color) into.borderColor = color;
      partial = true; // width and style come with a border shorthand
    }
  }

  const opacity = read("opacity");
  if (opacity) {
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(%?)$/.exec(opacity.text);
    const n = m ? Number(m[1]) / (m[2] ? 100 : 1) : Number.NaN;
    if (Number.isFinite(n)) into.opacity = Math.min(1, Math.max(0, n));
    else partial = true;
  }

  const shadow = read("box-shadow");
  if (shadow) {
    const shadows = parseAuthoredBoxShadows(shadow.text);
    if (shadows) {
      // Tailwind fills unused shadow slots with transparent ones, which paint nothing.
      const seen = shadows.filter((sh) => sh.color.a > 0);
      into.boxShadows = seen.slice(0, MAX_SHADOWS);
      if (seen.length > MAX_SHADOWS) partial = true;
    } else partial = true;
  }

  const line = read("text-decoration-line", "text-decoration");
  if (line) {
    const tokens = line.text.toLowerCase().split(/\s+/).filter(Boolean);
    const lines = tokens.filter((t) => LINES.has(t));
    if (lines.length > 0) into.decoration = lines.join(" ");
    if (lines.length === 0 || (line.name === "text-decoration" && lines.length < tokens.length)) {
      partial = true;
    }
  }
  return partial;
}

const OUTLINE_WIDTHS: Record<string, number> = { thin: 1, medium: 3, thick: 5 };
const OUTLINE_STYLES = new Set([
  "none",
  "auto",
  "dotted",
  "dashed",
  "solid",
  "double",
  "groove",
  "ridge",
  "inset",
  "outset",
]);

/**
 * The outline a state draws, from `outline` or its longhands; what it leaves out comes from the
 * element at rest. Undefined when the state sets none, null when it sets `none`.
 */
function readOutline(
  read: (...names: string[]) => { text: string; name: string } | null,
  resting: () => CSSStyleDeclaration
): StateLook["outline"] | null | undefined | "partial" {
  const short = read("outline");
  const parts: { color?: string; width?: string; style?: string } = {};
  if (short) {
    for (const token of splitTop(short.text, " ")) {
      const lower = token.toLowerCase();
      if (OUTLINE_STYLES.has(lower)) parts.style = lower;
      // Any length is the width; one in a unit other than px is read as partial below.
      else if (lower in OUTLINE_WIDTHS || /^-?[\d.]+[a-z%]*$/.test(lower)) parts.width = lower;
      else parts.color = token;
    }
  }
  const color = read("outline-color")?.text ?? parts.color;
  const width = read("outline-width")?.text ?? parts.width;
  const style = read("outline-style")?.text.toLowerCase() ?? parts.style;
  const offset = read("outline-offset")?.text;
  if (!short && color === undefined && width === undefined && style === undefined) return undefined;
  const rest = resting();
  const finalStyle = style ?? rest.getPropertyValue("outline-style").trim();
  if (finalStyle === "none" || finalStyle === "") return null;
  const px = (v: string | undefined, fallback: string): number | null => {
    const t = (v ?? fallback).trim().toLowerCase();
    if (t in OUTLINE_WIDTHS) return OUTLINE_WIDTHS[t] as number;
    const m = /^(-?[\d.]+)(px)?$/.exec(t);
    return m ? Number(m[1]) : null;
  };
  // A state that names no width keeps the element's, which is `medium` (3 px) unset. Chrome gives
  // 0px for an element whose outline style is none, so that one is taken as unset.
  const restingNone = rest.getPropertyValue("outline-style").trim() === "none";
  const restingWidth = restingNone ? "medium" : rest.getPropertyValue("outline-width") || "medium";
  const w = px(width, short ? "medium" : restingWidth);
  const o = px(offset, rest.getPropertyValue("outline-offset") || "0");
  const c = colourOf(color ?? (short ? "currentcolor" : rest.getPropertyValue("outline-color")));
  const ink = c ?? parseComputedColor(rest.getPropertyValue("color"));
  if (w === null || o === null || !ink) return "partial";
  if (w <= 0) return null;
  return { color: ink, width: w, style: finalStyle === "auto" ? "solid" : finalStyle, offset: o };
}

/**
 * A nested rule's selectors with each parent branch folded in as CSS nesting means it. Branches
 * stay apart, so a parent branch without :hover stays a resting selector. `truncated` says some
 * combinations were dropped.
 */
export function nestSelectors(
  own: string[],
  parents: string[] | undefined
): { selectors: string[]; truncated: boolean } {
  if (!parents) return { selectors: own, truncated: false };
  const selectors: string[] = [];
  for (const child of own) {
    for (const parent of parents) {
      if (selectors.length >= MAX_NESTED_COMBOS) return { selectors, truncated: true };
      selectors.push(
        child.includes("&") ? child.replaceAll("&", `:is(${parent})`) : `:is(${parent}) ${child}`
      );
    }
  }
  return { selectors, truncated: false };
}

// ---------- Reading the sheets

/** A state's prefilter: whether a selector can hold that state at all. */
const MENTIONS: Record<State, RegExp> = {
  hover: /:hover/i,
  focus: /:focus/i,
  disabled: /:disabled|\[\s*(?:aria-|data-)?disabled/i,
};
const STATES: State[] = ["hover", "focus", "disabled"];

/** As before `states`: what hovering changes, for each candidate. */
export function readHover(
  roots: Iterable<Root>,
  candidates: Set<Element>,
  deps: HoverDeps
): Map<Element, Hover> {
  const out = new Map<Element, Hover>();
  for (const [el, states] of readStates(roots, candidates, new Set(), deps)) {
    if (states.hover) out.set(el, states.hover);
  }
  return out;
}

/**
 * Read the `:hover`, focus and disabled rules in `roots` and return, for each candidate element
 * they reach, what each state changes. Nothing is written to the page and no pointer moves: the
 * rules are read from the stylesheets and matched against the candidates.
 *
 * Hover reaches a component and everything in it. Focus and disabled reach a focus target in
 * `targets`, and what is inside it through rules that name the target's state.
 *
 * Each element's rules for a state are gathered first and resolved together, so a value written
 * through custom properties another of its state rules sets (Tailwind's ring) is read.
 * Specificity is not computed. Where two matching rules set the same property, the later rule in
 * document order wins (adopted sheets after the root's own), as if all had equal weight. Script
 * driven states can't be seen.
 */
export function readStates(
  roots: Iterable<Root>,
  candidates: Set<Element>,
  targets: Set<Element>,
  deps: HoverDeps
): Map<Element, States> {
  const result = new Map<Element, States>();
  if (candidates.size === 0) return result;
  const { win } = deps;
  let unreadable = 0;
  let partial = 0;
  const stateRules: Record<State, number> = { hover: 0, focus: 0, disabled: 0 };
  let seen = 0;
  let stopped = false;
  const startedAt = deps.now();
  // Each rule and sheet is counted once, however many roots or imports reach it.
  const countedRules: Record<State, WeakSet<CSSRule>> = {
    hover: new WeakSet(),
    focus: new WeakSet(),
    disabled: new WeakSet(),
  };
  const partialRules = new WeakSet<CSSRule>();
  const unreadableSheets = new WeakSet<CSSStyleSheet>();
  const readIn = new WeakMap<Root, WeakSet<CSSStyleSheet>>();

  const markPartial = (rule: CSSRule) => {
    if (partialRules.has(rule)) return;
    partialRules.add(rule);
    partial++;
  };

  type Key = State | "plainFocus";
  /** Each element's rules per state, in document order, resolved once all are read. */
  const gathered = new Map<Element, Map<Key, { decl: Declared; rule: CSSRule }[]>>();
  const gather = (el: Element, key: Key, decl: Declared, rule: CSSRule) => {
    let byKey = gathered.get(el);
    if (!byKey) {
      byKey = new Map();
      gathered.set(el, byKey);
    }
    const list = byKey.get(key) ?? [];
    list.push({ decl, rule });
    byKey.set(key, list);
  };
  /**
   * Whether `el` or what holds it is a focus target that matches `scope`, the rule's part up to its
   * state: only then does focusing or disabling that target reach `el`.
   */
  const underTarget = (el: Element, scope: string): boolean => {
    for (let at: Element | null = el; at; ) {
      if (targets.has(at)) {
        try {
          // `:host(<state>) .x` names the host from inside its root.
          const host = /^:host\((.*)\)$/.exec(scope);
          if (at.matches(host ? (host[1] as string) : scope)) return true;
        } catch {
          return false;
        }
      }
      const up: Element | null = at.parentElement;
      at = up ?? ((at.getRootNode() as ShadowRoot).host || null);
    }
    return false;
  };

  const matching = (root: Root, selector: string): Element[] => {
    const found = root.querySelectorAll(selector);
    const hits: Element[] = [];
    for (const el of Array.from(found)) if (candidates.has(el)) hits.push(el);
    return hits;
  };

  /** The candidates one rewritten selector reaches inside `root`. Throws on an invalid selector. */
  const reach = (root: Root, selector: string): Element[] => {
    // `:host .x:hover` and `:host-context()` are not read; only `:host(...)` is.
    if (/^:host/i.test(selector) && !/^:host\(/i.test(selector)) throw new Error("bare host");
    if (!/^:host\(/i.test(selector)) return matching(root, selector);
    if (root.nodeType !== 11) return [];
    const host = (root as ShadowRoot).host;
    const end = closeOf(selector, 5);
    if (end < 0) throw new Error("unbalanced");
    const inner = selector.slice(6, end);
    const rest = selector.slice(end + 1);
    if (!host.matches(inner)) return [];
    if (rest.trim() === "") return candidates.has(host) ? [host] : [];
    // `:host(:hover) .title`: anything in this root is a descendant of its host.
    if (/^\s/.test(rest) && !/^\s*[>+~]/.test(rest)) return matching(root, rest.trim());
    throw new Error("unsupported host combinator");
  };

  const handleSelectors = (root: Root, selectors: string[], rule: CSSStyleRule, state: State) => {
    let decl: Declared | undefined;
    let ruleIsPartial = false;
    let counted = false;
    for (const sel of selectors) {
      const a = analyse(
        sel.replace(/^:host:(hover|focus-visible|focus|disabled)(?![\w-])/i, ":host(:$1)"),
        state
      );
      if (a.kind === "none" || a.kind === "skip") continue;
      // Once per rule and state, however many roots or imports read its sheet.
      if (!counted && !countedRules[state].has(rule)) {
        counted = true;
        countedRules[state].add(rule);
        if (++stateRules[state] > MAX_HOVER_RULES) {
          stopped = true;
          break;
        }
      }
      if (a.kind === "partial") {
        ruleIsPartial = true;
        continue;
      }
      let hits: Element[];
      try {
        hits = reach(root, a.selector);
      } catch {
        ruleIsPartial = true;
        continue;
      }
      // Focus and disabled are one element's: the component's target, or what is inside it.
      if (state !== "hover")
        hits = hits.filter((el) => (a.subject ? targets.has(el) : underTarget(el, a.scope)));
      if (hits.length === 0) continue;
      decl ??= declared(rule);
      const key: Key = a.plainFocus ? "plainFocus" : state;
      for (const el of hits) gather(el, key, decl, rule);
    }
    if (ruleIsPartial) markPartial(rule);
  };

  const mentionsState = (text: string) => STATES.some((st) => MENTIONS[st].test(text));
  /** Whether any style rule inside `rules` has a state selector, looking a few levels down. */
  const holdsHover = (rules: CSSRuleList, depth = 0): boolean => {
    if (depth > 8) return true;
    for (const rule of Array.from(rules)) {
      if (rule instanceof win.CSSStyleRule && mentionsState(rule.selectorText)) return true;
      const inner = (rule as { cssRules?: CSSRuleList }).cssRules;
      if (inner && holdsHover(inner, depth + 1)) return true;
    }
    return false;
  };

  const readRules = (rules: CSSRuleList, root: Root, parents: string[] | undefined) => {
    for (const rule of Array.from(rules)) {
      if (stopped || seen++ > MAX_RULES_SEEN || deps.now() - startedAt > TIME_BUDGET_MS) {
        stopped = true;
        return;
      }
      if (rule instanceof win.CSSStyleRule) {
        const { selectors, truncated } = nestSelectors(splitSelectors(rule.selectorText), parents);
        if (truncated) markPartial(rule);
        for (const state of STATES) {
          if (selectors.some((s) => MENTIONS[state].test(s)))
            handleSelectors(root, selectors, rule, state);
        }
        if (rule.cssRules && rule.cssRules.length > 0) readRules(rule.cssRules, root, selectors);
      } else if (rule instanceof win.CSSMediaRule) {
        if (win.matchMedia(rule.media.mediaText).matches) readRules(rule.cssRules, root, parents);
      } else if (rule instanceof win.CSSSupportsRule) {
        if (win.CSS.supports(rule.conditionText)) readRules(rule.cssRules, root, parents);
      } else if (rule instanceof win.CSSImportRule) {
        if (rule.styleSheet) readSheet(rule.styleSheet, root);
      } else if (win.CSSLayerBlockRule && rule instanceof win.CSSLayerBlockRule) {
        readRules(rule.cssRules, root, parents);
      } else {
        // @container, @scope and the like depend on state the reader cannot see.
        const inner = (rule as { cssRules?: CSSRuleList }).cssRules;
        if (inner && holdsHover(inner)) markPartial(rule);
      }
    }
  };

  const readSheet = (sheet: CSSStyleSheet, root: Root) => {
    if (sheet.disabled) return;
    let done = readIn.get(root);
    if (!done) {
      done = new WeakSet();
      readIn.set(root, done);
    }
    if (done.has(sheet)) return;
    done.add(sheet);
    const media = sheet.media?.mediaText;
    if (media && !win.matchMedia(media).matches) return;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      if (!unreadableSheets.has(sheet)) {
        unreadableSheets.add(sheet);
        unreadable++; // cross-origin
      }
      return;
    }
    readRules(rules, root, undefined);
  };

  for (const root of roots) {
    const sheets = [...Array.from(root.styleSheets), ...(root.adoptedStyleSheets ?? [])];
    for (const sheet of sheets) {
      if (stopped) break;
      readSheet(sheet, root);
    }
  }

  // Each element's states, from its gathered rules. Focus through `:focus` only where no
  // `:focus-visible` rule reached it.
  for (const [el, byKey] of gathered) {
    const states: States = {};
    const keys: [State, Key][] = [
      ["hover", "hover"],
      ["focus", byKey.has("focus") ? "focus" : "plainFocus"],
      ["disabled", "disabled"],
    ];
    for (const [state, key] of keys) {
      const list = byKey.get(key);
      if (!list) continue;
      const into: StateLook = {};
      // Rule by rule in document order, as the later wins where its value reads and an earlier one
      // stays where it doesn't, each resolving through the custom properties all of them set.
      const merged = mergeDeclared(list.map((x) => x.decl));
      const { custom } = merged;
      for (const { decl, rule } of list) {
        if (apply(into, { ...decl, custom }, el, deps)) markPartial(rule);
      }
      if (apply(into, merged, el, deps, "outline")) {
        for (const { rule } of list) markPartial(rule);
      }
      if (Object.keys(into).length > 0) states[state] = into;
    }
    if (Object.keys(states).length > 0) result.set(el, states);
  }

  if (unreadable > 0) deps.report("hover-unreadable", unreadable);
  if (partial > 0) deps.report("hover-partial", partial);
  if (stopped) deps.report("hover-stopped", 1);
  return result;
}

/** The rule order key: [inline, ids, classes, types] packed into one number. */
export function specificity(selector: string): number {
  let a = 0;
  let b = 0;
  let c = 0;
  const add = (n: number) => {
    a += Math.floor(n / 1e6);
    b += Math.floor(n / 1e3) % 1e3;
    c += n % 1e3;
  };
  const most = (list: string) => Math.max(0, ...splitSelectors(list).map(specificity));
  let i = 0;
  const ident = () => {
    const start = i;
    while (i < selector.length && /[\w\-\\\u0080-\uffff]/.test(selector[i] as string)) {
      i += selector[i] === "\\" ? 2 : 1;
    }
    return selector.slice(start, i);
  };
  const args = (): string => {
    let depth = 1;
    const start = i;
    while (i < selector.length && depth > 0) {
      if (selector[i] === "\\") i++;
      else if (selector[i] === "(") depth++;
      else if (selector[i] === ")") depth--;
      i++;
    }
    return selector.slice(start, i - 1);
  };
  while (i < selector.length) {
    const ch = selector[i] as string;
    if (ch === "#") {
      i++;
      ident();
      a++;
    } else if (ch === ".") {
      i++;
      ident();
      b++;
    } else if (ch === "[") {
      while (i < selector.length && selector[i] !== "]") {
        const q = selector[i];
        if (q === '"' || q === "'") {
          i++;
          while (i < selector.length && selector[i] !== q) i += selector[i] === "\\" ? 2 : 1;
        }
        i++;
      }
      i++;
      b++;
    } else if (ch === ":") {
      const element = selector[i + 1] === ":";
      i += element ? 2 : 1;
      const name = ident().toLowerCase();
      const fn = selector[i] === "(";
      if (fn) i++;
      const inner = fn ? args() : "";
      if (element || ["before", "after", "first-line", "first-letter"].includes(name)) c++;
      else if (name === "where") {
        // no weight
      } else if (["is", "not", "has", "matches", "-webkit-any"].includes(name)) add(most(inner));
      else if (/^nth-(?:last-)?child$/.test(name) && /\sof\s/i.test(inner)) {
        b++;
        add(most(inner.slice(inner.search(/\sof\s/i) + 4)));
      } else b++;
    } else if (/[A-Za-z_\\\u0080-\uffff-]/.test(ch)) {
      ident();
      c++;
    } else i++;
  }
  return Math.min(a, 999) * 1e6 + Math.min(b, 999) * 1e3 + Math.min(c, 999);
}
