import type { Capture } from "@repo/capture-schema";
import { nestSelectors, specificity, splitSelectors as splitNested } from "./hover";
import { isTokenValue } from "./styles";

type Themes = NonNullable<Capture["tokens"]["themes"]>;

// Mirror the schema's limits.
const MAX_THEMES = 8;
const MAX_THEME_PROPERTIES = 2000;
const MAX_MODE_LENGTH = 40;
const MAX_CONTEXT_LENGTH = 200;
const DARK_MEDIA = "@media (prefers-color-scheme: dark)";

/** A condition a rule sits in: `applies` is whether it holds in this page now. */
export type RuleCondition = { text: string; applies: boolean; media: boolean };

/**
 * Where a rule sits. `layer` orders cascade layers: one index per level, by first appearance
 * among its siblings, ending in `Infinity` for rules outside any deeper layer, so a plain
 * comparison puts later layers after earlier ones and unlayered rules last. `parents` are the
 * selectors of the rules a nested rule sits in, as `nestSelectors` takes them.
 */
export type RuleContext = { layer: number[]; parents: string[] | undefined };

/**
 * Call `visit` for every style rule in every readable stylesheet, with the conditions (`@media`,
 * `@supports`, `@container`) it sits in. Cross-origin sheets are skipped silently. The walk
 * stops when `visit` returns false. `onSkipped` is called once per sheet that could not be read.
 */
export function walkStyleRules(
  doc: Document,
  visit: (
    rule: CSSStyleRule,
    conditions: RuleCondition[],
    context: RuleContext
  ) => boolean | undefined,
  onSkipped?: () => void
): void {
  const win = doc.defaultView;
  const RuleType = win?.CSSStyleRule;
  if (!win || !RuleType) return;
  const LayerBlock = (win as { CSSLayerBlockRule?: typeof CSSLayerBlockRule }).CSSLayerBlockRule;
  const LayerStatement = (win as { CSSLayerStatementRule?: typeof CSSLayerStatementRule })
    .CSSLayerStatementRule;
  const holds = (rule: { type?: number }, text: string): boolean => {
    try {
      if (rule.type === 4) return win.matchMedia ? win.matchMedia(text).matches : true;
      if (rule.type === 12) return win.CSS ? win.CSS.supports(text) : true;
    } catch {
      // a condition the browser can't test
    }
    return true; // unknown kinds are assumed to hold
  };
  const MediaRule = (win as { CSSMediaRule?: typeof CSSMediaRule }).CSSMediaRule;
  const isMedia = (rule: { type?: number }): boolean =>
    MediaRule ? rule instanceof MediaRule : rule.type === 4;
  // Layer indices by parent path and name, in order of first appearance.
  const layers = new Map<string, Map<string, number>>();
  let anonymous = 0;
  const layerIndex = (parent: number[], name: string): number => {
    const key = parent.join(".");
    let names = layers.get(key);
    if (!names) {
      names = new Map();
      layers.set(key, names);
    }
    let index = names.get(name);
    if (index === undefined) {
      index = names.size;
      names.set(name, index);
    }
    return index;
  };
  const layerPath = (parent: number[], dotted: string): number[] => {
    const path = [...parent];
    const parts = dotted ? dotted.split(".").map((p) => p.trim()) : [`\0${anonymous++}`];
    for (const part of parts) path.push(layerIndex(path, part));
    return path;
  };
  let stopped = false;
  const walk = (
    rules: CSSRuleList,
    conditions: RuleCondition[],
    layer: number[],
    parents: string[] | undefined
  ) => {
    for (const rule of Array.from(rules)) {
      if (stopped) return;
      if (LayerStatement && rule instanceof LayerStatement) {
        for (const name of Array.from(rule.nameList)) layerPath(layer, name);
        continue;
      }
      let inLayer = layer;
      let inParents = parents;
      if (rule instanceof RuleType) {
        if (
          visit(rule, conditions, { layer: [...layer, Number.POSITIVE_INFINITY], parents }) ===
          false
        ) {
          stopped = true;
          return;
        }
        if (rule.cssRules?.length) {
          inParents = nestSelectors(splitNested(rule.selectorText), parents).selectors;
        }
      } else if (LayerBlock && rule instanceof LayerBlock) {
        inLayer = layerPath(layer, rule.name);
      }
      const inner = (rule as { cssRules?: CSSRuleList }).cssRules;
      if (!inner) continue;
      const text = (rule as { conditionText?: string }).conditionText;
      walk(
        inner,
        text === undefined
          ? conditions
          : [...conditions, { text, applies: holds(rule, text), media: isMedia(rule) }],
        inLayer,
        inParents
      );
    }
  };
  for (const sheet of Array.from(doc.styleSheets)) {
    if (stopped) break;
    try {
      walk(sheet.cssRules, [], [], undefined);
    } catch {
      // cross-origin stylesheet
      onSkipped?.();
    }
  }
}

/** `:root` or `html`, then at most one class or attribute test. */
const ROOT_SELECTOR =
  /^(:root|html)?(?:\.([\w-]+)|\[\s*([\w-]+)\s*(?:[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([\w-]+)))?\s*(?:[is])?\s*\])?$/;

// Whole words only: `high-contrast` and `color-scheme-dark` count, `highlight` and `lightbox` do not.
const THEME_WORD = /(?:^|[-_])(?:dark|light|theme|mode|scheme|contrast|night)(?:$|[-_])/i;
/** The words of THEME_WORD that name a mode's value, and those that name the axis it varies on. */
const VALUE_WORD = /(?:^|[-_])(?:dark|light|contrast|night)(?:$|[-_])/i;
const AXIS_WORD = /(?:^|[-_])(?:theme|mode|scheme)(?:$|[-_])/i;

/**
 * Whether an attribute present with no value names a mode by its own name: `[dark]` and
 * `[data-high-contrast]` do; `[data-theme]` and `[data-color-scheme]` hold for every value of the
 * axis they name, so their rule is base.
 */
function namesValue(attr: string): boolean {
  const words = attr.replace(/^data-/i, "");
  return VALUE_WORD.test(words) && !AXIS_WORD.test(words);
}

function sentenceCase(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The mode a selector names, or null when it is not a root selector with a class or attribute. */
function modeOfSelector(selector: string): string | null {
  const m = ROOT_SELECTOR.exec(selector);
  if (!m) return null;
  const [, prefix, cls, attr, dq, sq, bare] = m;
  const valued = dq ?? sq ?? bare;
  // `[data-theme]` with no value holds for every value of the attribute: it is base, not a mode.
  const name = cls ?? valued ?? (attr && namesValue(attr) ? attr : undefined);
  if (!name) return null;
  // A bare `.card` could be anywhere on the page: only a name that reads as a theme counts.
  if (!prefix && !THEME_WORD.test(cls ?? attr ?? "") && !THEME_WORD.test(name)) return null;
  return sentenceCase(name);
}

/** Split a selector list on commas outside brackets and parentheses. */
function splitSelectors(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += ch;
  }
  out.push(current.trim());
  return out.filter(Boolean);
}

/** A class alone, with no `:root` or `html` before it: it could style anything on the page. */
const BARE_CLASS = /^\.[\w-]+$/;

const isDarkMedia = (condition: string) =>
  /^\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/i.test(condition.trim());

/** The stylesheet themes, the one the page was in, and the root's values outside them. */
export type ReadThemes = {
  themes?: Themes;
  /** The mode of the context the root was in when captured; absent when none applied. */
  activeTheme?: string;
  /** With a context other than Light active: what the root sets outside every context. */
  base?: Record<string, string>;
};

/** Where a declaration sits in the cascade, to say which of two wins. */
type Place = { layer: number[]; spec: number; order: number };

function wins(a: Place, b: Place): boolean {
  for (let i = 0; i < Math.max(a.layer.length, b.layer.length); i++) {
    const x = a.layer[i] ?? Number.POSITIVE_INFINITY;
    const y = b.layer[i] ?? Number.POSITIVE_INFINITY;
    if (x !== y) return x > y;
  }
  if (a.spec !== b.spec) return a.spec > b.spec;
  return a.order > b.order;
}

/**
 * The stylesheet contexts that restyle the root: `.dark`, `[data-theme="dark"]` or a dark
 * `prefers-color-scheme` block, whether the root is in one now or not. Contexts with the same mode
 * name merge, later rules winning. When the root is in one, its computed values are that theme's,
 * so the values the root's own rules set outside every context are read as well, for Light.
 * A bare class (`.dark`, not `:root.dark`) restyles the root only when it sets one of the root's
 * own variables; one that sets only its own (a component's `.btn-dark`) is no theme. A root with
 * no variables of its own gives nothing to tell them apart by, so then every bare class counts.
 * Once the page switches on the root itself, a bare class counts only for a mode the root has.
 */
export function readThemes(
  doc: Document,
  root: Element,
  isColor: (value: string) => boolean
): ReadThemes {
  const byMode = new Map<string, Themes[number]>();
  const active = new Set<string>();
  /** The winning base declaration of each property, by cascade place. */
  const base = new Map<string, Place & { value: string }>();
  let order = 0;
  const add = (context: string, mode: string, rule: CSSStyleRule, applies: boolean) => {
    // Names past the schema's lengths are skipped, and leave their place to the next.
    if (mode.length > MAX_MODE_LENGTH || context.length > MAX_CONTEXT_LENGTH) return;
    const known = byMode.get(mode);
    if (!known && byMode.size >= MAX_THEMES) return;
    const properties = known?.properties ?? {};
    let count = Object.keys(properties).length;
    for (const name of Array.from(rule.style)) {
      if (!name.startsWith("--") || name.startsWith("--tw-")) continue;
      if (!(name in properties) && count >= MAX_THEME_PROPERTIES) break;
      const value = rule.style.getPropertyValue(name).trim();
      if (!isTokenValue(value, isColor)) continue;
      if (!(name in properties)) count++;
      properties[name] = value;
    }
    // A context with nothing usable takes no place.
    if (count === 0) return;
    if (!known) byMode.set(mode, { context, mode, properties });
    if (applies) active.add(mode);
  };
  const addBase = (rule: CSSStyleRule, place: Place) => {
    for (const name of Array.from(rule.style)) {
      if (!name.startsWith("--") || name.startsWith("--tw-")) continue;
      const held = base.get(name);
      if (held && !wins(place, held)) continue;
      base.set(name, { ...place, value: rule.style.getPropertyValue(name).trim() });
    }
  };
  /** Contexts in stylesheet order, added once the root's own variables are all known. */
  const found: {
    context: string;
    mode: string;
    rule: CSSStyleRule;
    applies: boolean;
    bare: boolean;
  }[] = [];
  const note = (
    selector: string,
    context: string,
    mode: string,
    rule: CSSStyleRule,
    applies: boolean
  ) => found.push({ context, mode, rule, applies, bare: BARE_CLASS.test(selector) });
  const matches = (selector: string): boolean | null => {
    try {
      return root.matches(selector);
    } catch {
      return null; // a selector `matches` can't take
    }
  };
  try {
    walkStyleRules(doc, (rule, conditions, { layer }) => {
      if (!Array.from(rule.style).some((name) => name.startsWith("--"))) return;
      order++;
      const holds = conditions.every((c) => c.applies);
      // Only a `prefers-color-scheme: dark` block may hold a theme; print, width and feature
      // conditions say nothing about a theme.
      const dark = conditions.length > 0 && conditions.every((c) => isDarkMedia(c.text));
      for (const selector of splitSelectors(rule.selectorText)) {
        if (dark && /^(?::root|html)$/.test(selector)) {
          note(selector, DARK_MEDIA, "Dark", rule, holds);
          continue;
        }
        const mode = modeOfSelector(selector);
        const on = matches(selector);
        if (on === null) continue;
        if (mode === null) {
          // The root's own rules, outside any context: what Light is when a context applies.
          if (on && holds && !conditions.some((c) => isDarkMedia(c.text))) {
            addBase(rule, { layer, spec: specificity(selector), order });
          }
          continue;
        }
        if (dark) note(selector, DARK_MEDIA, "Dark", rule, holds && on);
        else if (conditions.length === 0) note(selector, selector, mode, rule, on);
      }
    });
  } catch {
    // themes are best effort
  }
  const restylesRoot = (rule: CSSStyleRule) =>
    base.size === 0 || Array.from(rule.style).some((name) => base.has(name));
  // A page that switches themes on the root itself (`[data-theme]`, `:root.dark`) has said how it
  // does it and what its modes are: a bare class naming another mode is a component's
  // (`.carousel-dark`), even when it sets a root variable. One naming the same mode (`.dark` beside
  // `[data-theme=dark]`) is that theme written twice.
  const rootModes = new Set(
    found
      .filter(
        (f) =>
          !f.bare &&
          f.context !== DARK_MEDIA &&
          f.mode.length <= MAX_MODE_LENGTH &&
          f.context.length <= MAX_CONTEXT_LENGTH
      )
      .map((f) => f.mode)
  );
  const counts = (mode: string, rule: CSSStyleRule) =>
    rootModes.size > 0 ? rootModes.has(mode) : restylesRoot(rule);
  for (const { context, mode, rule, applies, bare } of found) {
    if (!bare || counts(mode, rule)) add(context, mode, rule, applies);
  }
  const themes = [...byMode.values()];
  const out: ReadThemes = {};
  if (themes.length === 0) return out;
  out.themes = themes;
  const on = themes.filter((t) => active.has(t.mode));
  const lead = on.find((t) => t.mode !== "Light") ?? on[0];
  if (!lead) return out;
  out.activeTheme = lead.mode;
  // Light's values for what an active context changes; Light itself needs none.
  const values: Record<string, string> = {};
  let count = 0;
  for (const theme of on) {
    if (theme.mode === "Light") continue;
    for (const name of Object.keys(theme.properties)) {
      const value = base.get(name)?.value;
      if (value === undefined || name in values || !isTokenValue(value, isColor)) continue;
      if (++count > MAX_THEME_PROPERTIES) break;
      values[name] = value;
    }
  }
  if (count > 0) out.base = values;
  return out;
}

// ---------- The dark pass

/** A site's own dark context on `<html>`: a class, or an attribute and its value. */
export type DarkContext =
  | { kind: "class"; name: string }
  | { kind: "attribute"; name: string; value: string };

/** `.dark`, `html.dark` or `:root.dark` as a whole selector: a theme block. */
const ROOT_CLASS = /^(?:html|:root)?\.(dark)$/i;
/** `[data-theme="dark"]` and the like, alone or on `html` / `:root`: a theme block. */
const ROOT_ATTRIBUTE = /^(?:html|:root)?\[\s*([\w-]+)\s*=\s*["']?(dark)["']?\s*\]$/i;
/** `.dark` used as an ancestor or in a group: `.dark .x`, `:is(.dark *)`, `:where(.dark, .dark *)`. */
const ANCESTOR_CLASS = /(?:^|[\s(,>])\.(dark)(?=[\s*),>]|$)/;
/** A dark attribute used the same way: `[data-theme=dark] .x`. */
const ANCESTOR_ATTRIBUTE = /\[\s*([\w-]+)\s*=\s*["']?(dark)["']?\s*\](?=[\s*),>]|$)/i;

const keyOf = (c: DarkContext) => (c.kind === "class" ? `.${c.name}` : `[${c.name}=${c.value}]`);

/**
 * The context the site turns dark mode on with: from its theme blocks first, else from the rules
 * that style elements inside it (a site with `dark:` utilities and no theme variables). Only a
 * class named `dark` or an attribute valued `dark` counts. Null when the page has neither.
 */
export function darkContext(doc: Document): DarkContext | null {
  const blocks = new Map<string, { context: DarkContext; count: number }>();
  const uses = new Map<string, { context: DarkContext; count: number }>();
  const note = (into: typeof blocks, context: DarkContext) => {
    const key = keyOf(context);
    const known = into.get(key);
    if (known) known.count++;
    else into.set(key, { context, count: 1 });
  };
  try {
    walkStyleRules(doc, (rule) => {
      for (const raw of splitSelectors(rule.selectorText)) {
        const selector = raw.trim();
        const rootClass = ROOT_CLASS.exec(selector);
        if (rootClass) {
          note(blocks, { kind: "class", name: (rootClass[1] as string).toLowerCase() });
          continue;
        }
        const rootAttr = ROOT_ATTRIBUTE.exec(selector);
        if (rootAttr) {
          const [, name, value] = rootAttr as unknown as [string, string, string];
          note(blocks, { kind: "attribute", name: name.toLowerCase(), value: value.toLowerCase() });
          continue;
        }
        const cls = ANCESTOR_CLASS.exec(selector);
        if (cls) note(uses, { kind: "class", name: (cls[1] as string).toLowerCase() });
        const attr = ANCESTOR_ATTRIBUTE.exec(selector);
        if (attr) {
          const [, name, value] = attr as unknown as [string, string, string];
          note(uses, { kind: "attribute", name: name.toLowerCase(), value: value.toLowerCase() });
        }
      }
    });
  } catch {
    return null;
  }
  const most = (from: typeof blocks) =>
    [...from.values()].sort((a, b) => b.count - a.count)[0]?.context ?? null;
  return most(blocks) ?? most(uses);
}

/** Two animation frames, or two turns where the page has none (a hidden tab). */
async function twoFrames(win: Window | null): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await new Promise<void>((resolve) => {
      const fallback = setTimeout(resolve, 50);
      if (win?.requestAnimationFrame) {
        win.requestAnimationFrame(() => {
          clearTimeout(fallback);
          resolve();
        });
      }
    });
  }
}

/** The switch changed nothing the page shows: the context isn't the site's theme. */
export const SWITCH_HAD_NO_EFFECT = "Switching the page's theme changed nothing.";

/** How many elements, in document order, tell whether a theme switch took. */
const LOOK_SAMPLE = 400;

/**
 * What the page shows: the colours and visibility of its first elements, enough to tell whether a
 * theme switch took. A site whose `dark:` rules touch one card and not the page still shows it.
 */
function look(doc: Document): string {
  const win = doc.defaultView;
  if (!win) return "";
  const parts: string[] = [];
  for (const el of Array.from(doc.querySelectorAll("*")).slice(0, LOOK_SAMPLE)) {
    const s = win.getComputedStyle(el);
    parts.push(
      `${s.backgroundColor}|${s.color}|${s.borderTopColor}|${s.colorScheme}|${s.display}|${s.opacity}`
    );
  }
  return parts.join("/");
}

/**
 * Runs `run` with the page in its other theme: the dark context added to `<html>` when it lacks it,
 * removed when it has it. A `light` class beside it (next-themes keeps one) comes off while the page
 * is dark, and an inline `color-scheme` follows the theme. Transitions are stopped meanwhile, so
 * colours are read at their end. Throws `SWITCH_HAD_NO_EFFECT` when the page looks the same after
 * the switch. Everything is put back word for word in a `finally`, however `run` ends.
 */
export async function inOtherTheme<T>(
  doc: Document,
  context: DarkContext,
  run: () => T
): Promise<{ theme: "Light" | "Dark"; value: T }> {
  const html = doc.documentElement;
  // The attributes' text as it was, put back word for word: a toggled class could move.
  const touched = [
    ...new Set(["class", "style", context.kind === "class" ? "class" : context.name]),
  ];
  const before = new Map(touched.map((name) => [name, html.getAttribute(name)]));
  const dark =
    context.kind === "class"
      ? html.classList.contains(context.name)
      : before.get(context.name)?.toLowerCase() === context.value;
  const style = doc.createElement("style");
  style.setAttribute("data-tracer-pass", "");
  style.textContent =
    "*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important}";
  try {
    (doc.head ?? html).appendChild(style);
    const was = look(doc);
    if (context.kind === "class") {
      html.classList.toggle(context.name, !dark);
      // The light class next-themes keeps would hold its own tokens over the dark ones.
      if (!dark) html.classList.remove("light");
    } else if (dark) html.removeAttribute(context.name);
    else html.setAttribute(context.name, context.value);
    // An inline colour scheme (next-themes sets one) follows, for form controls and system colours.
    if (html.style.colorScheme) html.style.colorScheme = dark ? "light" : "dark";
    await twoFrames(doc.defaultView);
    if (look(doc) === was) throw new Error(SWITCH_HAD_NO_EFFECT);
    return { theme: dark ? "Light" : "Dark", value: run() };
  } finally {
    for (const [name, value] of before) {
      if (value === null) html.removeAttribute(name);
      else html.setAttribute(name, value);
    }
    style.remove();
  }
}
