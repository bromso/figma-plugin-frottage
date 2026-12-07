import type { Capture } from "@repo/capture-schema";
import { parseCssColor } from "@repo/capture-schema/css-values";
import {
  type Catalogue,
  COLOR_SCOPES,
  followAlias,
  MAX_VARIABLES,
  NO_DARK_NOTE,
} from "./catalogue";
import { sameColour } from "./infer";
import type { PlanRgb, PlanVarValue, StagedVariable } from "./plan";

/**
 * Names the page's colours from its UI library's theme. A custom property that is a theme colour
 * under the library's own path takes the theme's name; the other theme colours join the catalogue,
 * scales as primitives and semantic names as theme variables, and bind only where the page uses
 * them. Which of several equal ones a page colour takes, binding decides (`alikeInTheme`).
 */

type Rgba = PlanRgb & { a: number };
type Theme = Capture["tokens"]["library"];
export type LibraryColour = {
  name: string;
  kind: "semantic" | "scale";
  light: Rgba;
  dark: Rgba | null;
};
type Colour = LibraryColour;

const LIGHT = "Light";
const DARK = "Dark";

const isColour = (v: PlanVarValue | null | undefined): v is Rgba =>
  typeof v === "object" && v !== null && "r" in v;

function parse(text: string): Rgba | null {
  const c = parseCssColor(text);
  return c ? { r: c.r, g: c.g, b: c.b, a: c.a } : null;
}

export function applyLibraryTheme(
  catalogue: Catalogue,
  theme: Theme,
  choice?: { light: boolean; dark: boolean }
): void {
  if (!theme) return;
  const label = theme.label;
  const colours: Colour[] = [];
  for (const c of theme.colors) {
    const light = parse(c.light);
    if (!light) continue;
    const dark = c.dark === undefined ? null : parse(c.dark);
    colours.push({ name: c.name, kind: c.kind, light, dark });
  }
  if (colours.length === 0) return;
  const darkOnly = choice?.dark === true && !choice.light;

  // A dark value adds Dark where the page had none and both themes are wanted. Theme variables
  // already there repeat their Light value in it.
  let addedDark = false;
  const both = !choice || (choice.light && choice.dark);
  const hasDark = colours.some((c) => c.dark);
  const hadNote = catalogue.notes.includes(NO_DARK_NOTE);
  if (hasDark && !catalogue.modes.includes(DARK) && both) {
    const light = Math.max(0, catalogue.modes.indexOf(LIGHT));
    catalogue.modes = [...catalogue.modes, DARK];
    for (const v of catalogue.variables) {
      if (v.collection !== "theme") continue;
      v.values = [...v.values, v.values[light] ?? (v.values[0] as PlanVarValue)];
    }
    catalogue.notes = catalogue.notes.filter((note) => note !== NO_DARK_NOTE);
    // Binding drops it again when nothing kept switches in it.
    catalogue.libraryDark = hadNote ? { note: NO_DARK_NOTE } : {};
    addedDark = true;
  }
  // Dark alone, on a page with no dark theme of its own: the one mode holds the theme's dark
  // values, so it is Dark.
  if (darkOnly && hasDark && catalogue.modes.length === 1 && catalogue.modes[0] === LIGHT) {
    catalogue.modes = [DARK];
    if (catalogue.activeMode === LIGHT) catalogue.activeMode = DARK;
    catalogue.notes = catalogue.notes.filter((note) => note !== NO_DARK_NOTE);
  }
  const modes = catalogue.modes;
  const lightAt = modes.indexOf(LIGHT);
  const darkAt = modes.indexOf(DARK);
  /** A colour's value in a mode: Dark's (and a dark-only import's one mode) is its dark one. */
  const valueIn = (c: Colour, mode: string) =>
    mode === DARK || darkOnly ? (c.dark ?? c.light) : c.light;
  /** A primitive's one value. */
  const single = (c: Colour) => (darkOnly ? (c.dark ?? c.light) : c.light);

  const byKey = new Map(catalogue.variables.map((v) => [v.key, v]));
  const followed = (value: PlanVarValue | undefined) => followAlias(byKey, value);
  const same = (value: PlanVarValue | null | undefined, c: Rgba) =>
    isColour(value) && sameColour(value, c);
  const named = new Set<string>();
  let changed = false;
  /** Each semantic variable's theme colour, for `alikeInTheme`. */
  const pairs = new Map<StagedVariable, Colour>();
  /** The site's theme variables step (1) named for a semantic colour. */
  const adopted: StagedVariable[] = [];

  // (1) A custom property ending in the colour's path, as `--…-primary-main`, holding its Light
  // value, takes its name. The shortest such property wins.
  for (const c of colours) {
    const suffix = `-${c.name.replaceAll("/", "-")}`.toLowerCase();
    const candidates = catalogue.variables.filter((v) => {
      if (v.type !== "COLOR" || v.library || !v.cssVar) return false;
      if (!v.cssVar.toLowerCase().endsWith(suffix)) return false;
      if (v.collection !== "theme") return same(followed(v.values[0]), c.light);
      if (lightAt >= 0) return same(followed(v.values[lightAt]), c.light);
      return same(followed(v.values[0]), valueIn(c, modes[0] as string));
    });
    candidates.sort((a, b) => (a.cssVar as string).length - (b.cssVar as string).length);
    const v = candidates[0];
    if (!v) continue;
    const key = `${v.collection}:${c.name}`;
    // A site name stripped of the library's prefix (`--bs-body-bg` is `theme:body-bg`) already
    // carries the library's name: adopt it in place when its collection fits the colour's kind.
    const inPlace =
      v.key === key && v.collection === (c.kind === "semantic" ? "theme" : "primitives");
    if (byKey.has(key) && !inPlace) continue;
    const old = v.key;
    byKey.delete(old);
    v.key = key;
    v.name = c.name;
    v.library = label;
    byKey.set(key, v);
    for (const other of catalogue.variables) {
      other.values = other.values.map((value) =>
        typeof value === "object" && "alias" in value && value.alias === old
          ? { alias: key }
          : value
      );
    }
    // The theme's Dark value fills in only where Dark came from the theme, not the page.
    if (addedDark && darkAt >= 0 && v.collection === "theme" && c.dark) v.values[darkAt] = c.dark;
    named.add(c.name);
    if (c.kind === "semantic") {
      pairs.set(v, c);
      if (v.collection === "theme") adopted.push(v);
    }
    changed = true;
  }

  const add = (v: Omit<StagedVariable, "key" | "name" | "scopes" | "type">, name: string) => {
    if (catalogue.variables.length >= MAX_VARIABLES) {
      catalogue.dropped++;
      return null;
    }
    let free = name;
    for (let n = 2; byKey.has(`${v.collection}:${free}`); n++) free = `${name}-${n}`;
    const made: StagedVariable = {
      key: `${v.collection}:${free}`,
      name: free,
      type: "COLOR",
      scopes: COLOR_SCOPES,
      ...v,
    };
    catalogue.variables.push(made);
    byKey.set(made.key, made);
    changed = true;
    return made;
  };
  const description = (c: Colour) => `From ${label}: ${c.name}`;

  // (2) Scales first, so a semantic name can alias a step listed after it.
  const primitives = catalogue.variables.filter(
    (v) => v.library && v.collection === "primitives" && v.type === "COLOR"
  );
  for (const c of colours) {
    if (c.kind !== "scale" || named.has(c.name)) continue;
    const value = single(c);
    if (primitives.some((p) => same(followed(p.values[0]), value))) continue;
    const v = add(
      { collection: "primitives", values: [value], description: description(c), library: label },
      c.name
    );
    if (v) primitives.push(v);
  }

  // A semantic the site named aliases the theme's equal scale step in Light, as one made below
  // does, unless the site already points it at another variable.
  const aliasAt = Math.max(lightAt, 0);
  for (const v of adopted) {
    const value = v.values[aliasAt];
    if (!isColour(value)) continue;
    const step = primitives.find((p) => same(followed(p.values[0]), value));
    if (step) v.values[aliasAt] = { alias: step.key };
  }

  // (3) Semantic names, every one: binding picks among those equal to a page colour, by the
  // theme's own pair (`alikeInTheme`), and keeps only what it binds.
  for (const c of colours) {
    if (c.kind !== "semantic" || named.has(c.name)) continue;
    const values: PlanVarValue[] = modes.map((mode) => valueIn(c, mode));
    const step = primitives.find((p) => same(followed(p.values[0]), values[aliasAt] as Rgba));
    if (step) values[aliasAt] = { alias: step.key };
    const v = add(
      { collection: "theme", values, description: description(c), library: label },
      c.name
    );
    if (v) pairs.set(v, c);
  }

  // The theme source becomes the site's only where binding keeps one of these.
  if (changed) catalogue.libraryPairs = { hasDark, pairs };
}

/**
 * Whether library semantics are the same colour by their theme's own light/dark pair, not by the
 * modes this import makes: with one mode, "equal in every mode" would be "equal in Light". A
 * theme with no dark values says nothing of Dark, so only colours of one palette group, as
 * `background/default` and `background/paper`, are alike. Null where any isn't the theme's.
 */
export function alikeInTheme(catalogue: Catalogue, vs: StagedVariable[]): boolean | null {
  const info = catalogue.libraryPairs;
  if (!info) return null;
  const cs = vs.map((v) => info.pairs.get(v));
  if (cs.some((c) => !c)) return null;
  const [first, ...rest] = cs as Colour[];
  if (!first) return null;
  const group = (c: Colour) => {
    const i = c.name.lastIndexOf("/");
    return i < 0 ? c.name : c.name.slice(0, i);
  };
  return rest.every((c) => {
    if (!sameColour(c.light, first.light)) return false;
    if (!info.hasDark) return group(c) === group(first);
    return sameColour(c.dark ?? c.light, first.dark ?? first.light);
  });
}
