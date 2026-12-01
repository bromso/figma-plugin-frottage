import type { Capture, PageLanguage } from "@repo/capture-schema";
import { breakpointName } from "@repo/capture-schema/css-values";
import { isRadiusDiffers, isThemeNote, MAX_VARIABLES } from "./catalogue";
import { canvasInstances, extractComponents } from "./components";
import type { StatePatches } from "./hover";
import { languageHrefMap, pairTexts } from "./languages";
import { COLLECTION_NAMES, COLLECTION_ORDER, orderVariables } from "./layering";
import { isSectionName } from "./names";
import type {
  LayerPlan,
  PlanCollection,
  PlanCollectionKind,
  PlanLayers,
  PlanOp,
  PlanTextStyle,
  PlanVariable,
  PlanVarValue,
  SpacingKeys,
} from "./plan";
import {
  type LayoutField,
  type ResponsiveCheck,
  type ResponsiveFrame,
  slug,
  unifyPages,
  WIDTH_KEY,
} from "./responsive";
import { findSiteParts, type SiteEntry } from "./site";
import { settleDisabled } from "./states";
import {
  type ComponentInput,
  componentLines,
  layerJoiner,
  type SizeNeed,
  shareVariantSets,
  type VariantSet,
} from "./variants";
import { joinStyles, type StyleJoins, textsOf } from "./versions";

/**
 * Merges the layered plans of one page captured at several widths into one set of collections:
 * a Device mode per device capture, a Breakpoint mode per range of the page's CSS that a capture
 * falls in, and a single Theme that every device's layers bind to.
 *
 * Each Breakpoint mode reads the widest capture in its range, device or extra. A Theme token whose
 * source differs between modes aliases a Breakpoint variable of its name, which aliases a raw value
 * per mode named `<mode>/<name>`; one that is the same everywhere aliases its source as before. Text
 * styles join across captures (shared text, then role) and bind a size, line height or tracking
 * that differs by breakpoint through `type/<style>/size`, `…/line-height` and `…/tracking`.
 *
 * A set captured in several languages merges its current language's entries so. Each other
 * language's capture at a device pairs its texts with that device's; a paired text binds its
 * characters to a Language variable holding its text per language, shared by every device with the
 * same texts. A device that pairs under 80% of its texts is reported.
 *
 * The page's named components make one set each for every frame: their variant properties are
 * decided over every device's occurrences, each definition comes from the widest device that has
 * it, once, in `components`, and every frame's instances use the same keys.
 */

export type DeviceEntry = {
  capture: Capture;
  plan: LayerPlan;
  /**
   * What the plan's named components were made from, from `mapCaptureParts`: null when it made
   * none. A capture that names components must bring it, or the merge throws.
   */
  components?: ComponentInput | null;
};

/** A device capture's frame: its Device mode, and its Breakpoint mode when the page has any. */
export type DeviceFrame = {
  index: number;
  device: string;
  breakpoint: string | null;
  /** In a site's merge, the page the frame belongs to, 0 first. */
  page?: number;
};

export type DeviceMerge = {
  layers: PlanLayers;
  /** Per entry, its plan with every key pointing into `layers` and its text styles joined. */
  plans: LayerPlan[];
  /** Device entries only; extras make no frame. */
  frames: DeviceFrame[];
  /**
   * Every set's variant, plain named component and icon definition, once, from the widest entry
   * that has it, with its keys pointing into `layers`; no plan holds them.
   */
  components: PlanOp[];
  /** The component sets the frames share, and the named components made without properties. */
  sets: VariantSet[];
  plain: string[];
  report: string[];
  /**
   * The page as one frame that its Breakpoint mode re-lays, built after the device frames on
   * `breakpoint`, the widest mode; `checks` are what the plugin compares it with in each mode.
   */
  responsive?: { plan: LayerPlan; checks: ResponsiveCheck[]; breakpoint: string };
  /** In a site's merge, the parts its pages repeat that became components, by name. */
  siteParts?: string[];
  /** In a site's merge, each page's responsive frame, or none for a page that makes none. */
  responsivePages?: (DeviceMerge["responsive"] | undefined)[];
};

/**
 * A merge of one language's entries, before components; `adopt` moves another plan's keys as
 * entry `like`'s. `inputs` are the entries' component inputs with keys into `layers`.
 */
type SetMerge = Omit<DeviceMerge, "components" | "sets" | "plain"> & {
  /** Per entry, its Breakpoint mode's index in the collection's modes; -1 when it has none. */
  rangeAt: number[];
  /** How many Breakpoint modes there are. */
  modes: number;
  /** How many more values could switch by breakpoint; 0 on a page with one range. */
  sizeRoom: () => number;
  /**
   * Makes the Theme token `name` switch by breakpoint from one length per mode, as a type size
   * that differs does, and returns its key; null without room. `layers` takes it in place.
   */
  bindSize: (name: string, perMode: number[], description: string) => string | null;
  /** Each Breakpoint mode's name and the entry its values come from, narrowest first. */
  ranges: { name: string; owner: number }[];
  /** Adds Breakpoint variables, one value per mode; false without room. `layers` takes them. */
  addBreakpointVariables: (variables: PlanVariable[]) => boolean;
  /** How many more variables fit, with a few kept back for the frame's own. */
  breakpointRoom: () => number;
  adopt: (plan: LayerPlan, like: number) => LayerPlan;
  inputs: (ComponentInput | undefined)[];
  adoptInput: (entry: DeviceEntry, like: number) => ComponentInput | undefined;
};

/** A Breakpoint mode: `[min, max)` in pixels, and the entry its values come from. */
type Range = { name: string; min: number; max: number | null; owner: number };

const BASE_MODE = "Base";
const THEME_MODE = "Default";
const BASE_RANGE = "base";
/** Device width, device height, breakpoint min and max width. */
const FIXED_VARIABLES = 4;
const LENGTH_SCOPES = ["WIDTH_HEIGHT"];
/** Under this share of the page's own texts paired, the report names the device. */
const SHARE_RATE = 0.8;
/** Language variables have a budget of their own, apart from `MAX_VARIABLES`. */
export const MAX_LANGUAGE_VARIABLES = 2000;

const isAlias = (v: PlanVarValue): v is { alias: string } =>
  typeof v === "object" && v !== null && "alias" in v;

/**
 * The width a capture was laid out at, which media queries matched: the recorded `version.width`.
 * An older capture has none. One with no device data then goes by its label, the width the user
 * chose, and anything else by `viewport.w`, the client width, which a scrollbar can make narrower.
 */
export function captureWidth(capture: Capture): number {
  const recorded = capture.version?.width;
  if (recorded !== undefined && recorded > 0) return recorded;
  const label = capture.version?.device ? undefined : capture.version?.label;
  const n = label !== undefined && /^\d+(\.\d+)?$/.test(label.trim()) ? Number(label) : Number.NaN;
  return n > 0 ? n : Math.round(capture.source.viewport.w);
}

/** The width a device goes by, for its `device/width` and a name when it has none. */
export const deviceWidth = captureWidth;

const widthOf = (entry: DeviceEntry) => captureWidth(entry.capture);

/** A device capture, or an older one with neither a device nor a breakpoint. */
const isDevice = (entry: DeviceEntry) =>
  entry.capture.version?.device !== undefined || entry.capture.version?.breakpoint === undefined;

/** `name`, or `name-2` and on: the first not in `taken`, recorded as taken. */
function free(name: string, taken: Set<string>): string {
  let out = name;
  for (let n = 2; taken.has(out); n++) out = `${name}-${n}`;
  taken.add(out);
  return out;
}

/** `shadow/1` free, or the next free number (`shadow/2`); a name with no number goes as `free`. */
function numbered(name: string, taken: Set<string>): string {
  const m = /^(.*\/)(\d+)$/.exec(name);
  if (!m) return free(name, taken);
  let n = Number(m[2]);
  while (taken.has(`${m[1]}${n}`)) n++;
  const out = `${m[1]}${n}`;
  taken.add(out);
  return out;
}

/** Unique labels, a repeat getting ` (2)` and on. */
function uniqueLabels(labels: string[]): string[] {
  const taken = new Set<string>();
  return labels.map((label) => {
    let out = label;
    for (let n = 2; taken.has(out); n++) out = `${label} (${n})`;
    taken.add(out);
    return out;
  });
}

function emptyLayers(hostname: string): PlanLayers {
  return {
    hostname,
    modes: ["Light"],
    themeSource: "none",
    collections: [],
    variables: [],
    effectStyles: [],
    gradientStyles: [],
    notes: { twins: [], inferred: [], droppedPrimitives: 0 },
  };
}

/**
 * The page's Breakpoint modes, each read from the widest entry in it. Ranges no entry falls in are
 * left out and named in `missing`. A page that records no boundaries uses its device widths, and
 * with one device there is one range and no Breakpoint mode.
 */
function rangesOf(entries: DeviceEntry[], order: number[]) {
  const recorded = [
    ...new Set(entries.flatMap((e) => e.capture.breakpoints?.widths ?? []).filter((w) => w > 0)),
  ].sort((a, b) => a - b);
  // A page that records none still differs by device: each device width but the narrowest is one.
  const deviceWidths = [...new Set(entries.filter(isDevice).map(widthOf))].sort((a, b) => a - b);
  const fromDevices = recorded.length === 0 && deviceWidths.length > 1;
  const boundaries = fromDevices ? deviceWidths.slice(1) : recorded;
  const all: Omit<Range, "owner">[] =
    boundaries.length === 0
      ? [{ name: BASE_RANGE, min: 0, max: null }]
      : [
          { name: BASE_RANGE, min: 0, max: boundaries[0] ?? null },
          ...boundaries.map((min, i) => ({
            name: breakpointName(min),
            min,
            max: boundaries[i + 1] ?? null,
          })),
        ];
  const inRange = (w: number, range: { min: number; max: number | null }) =>
    w >= range.min && (range.max === null || w < range.max);
  /** An extra goes in the range it was captured for, when the page has it; else by its width. */
  const placed = (i: number) => {
    const e = entries[i] as DeviceEntry;
    const named = isDevice(e) ? undefined : e.capture.version?.breakpoint;
    const at = named === undefined ? -1 : all.findIndex((r) => r.name === named);
    return at >= 0 ? at : all.findIndex((r) => inRange(widthOf(e), r));
  };
  const ranges: Range[] = [];
  const missing: string[] = [];
  for (const [at, range] of all.entries()) {
    // `order` is widest first, so the first entry inside is the widest.
    const owner = order.find((i) => placed(i) === at);
    if (owner === undefined) missing.push(range.name);
    else ranges.push({ ...range, owner });
  }
  // Ranges show smallest to largest. Under a file's mode limit Figma keeps them in this priority:
  // the frames' ranges first, the widest device's first, so a limit leaves out the extras' ranges
  // before any frame's.
  const rank = (r: Range) => {
    const at = all.findIndex((a) => a.name === r.name);
    const framed = order.findIndex((i) => isDevice(entries[i] as DeviceEntry) && placed(i) === at);
    // A range only extras are in: after every frame's, widest first.
    return framed >= 0 ? framed : order.length + all.length - at;
  };
  const priority = [...ranges].sort((a, b) => rank(a) - rank(b)).map((r) => r.name);
  /** The Breakpoint mode an entry is in. */
  const rangeOf = (i: number) => {
    const name = all[placed(i)]?.name;
    return ranges.find((r) => r.name === name);
  };
  return { ranges, priority, missing, breakpoints: boundaries.length > 0, fromDevices, rangeOf };
}

type Rekey = (key: string) => string | undefined;

function rekeyList<T extends string | undefined>(keys: T[], rekey: Rekey) {
  return keys.map((key) => (key === undefined ? key : rekey(key)));
}

function rekeySpacing(keys: SpacingKeys, rekey: Rekey): SpacingKeys | undefined {
  const out: SpacingKeys = {};
  for (const field of ["itemSpacing", "counterSpacing", "rowGap", "columnGap"] as const) {
    const key = keys[field];
    const next = key === undefined ? undefined : rekey(key);
    if (next !== undefined) out[field] = next;
  }
  if (keys.padding) {
    const padding = rekeyList(keys.padding, rekey);
    if (padding.some((key) => key !== undefined)) out.padding = padding as SpacingKeys["padding"];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** A deep copy of `ops` with variable and text style keys renamed, or removed with no new name. */
function rekeyed(value: unknown, vars: Rekey, styles: Rekey): unknown {
  if (Array.isArray(value)) return value.map((item) => rekeyed(item, vars, styles));
  if (typeof value !== "object" || value === null) return value;
  const out: Record<string, unknown> = {};
  for (const [field, inner] of Object.entries(value)) {
    if (field === "spacingKeys") {
      const next = rekeySpacing(inner as SpacingKeys, vars);
      if (next) out[field] = next;
    } else if (field === "radiusKeys") {
      const next = rekeyList(inner as (string | undefined)[], vars);
      if (next.some((key) => key !== undefined)) out[field] = next;
    } else if (field === "colorKey" || field.endsWith("ColorKey") || field === "styleKey") {
      // A state patch's stroke and text colours carry their tokens as `strokeColorKey`, `textColorKey`.
      const next = (field === "styleKey" ? styles : vars)(inner as string);
      if (next !== undefined) out[field] = next;
    } else out[field] = rekeyed(inner, vars, styles);
  }
  return out;
}

const TYPE_FIELDS = [
  { field: "fontSize", suffix: "size", scope: "FONT_SIZE" },
  { field: "lineHeight", suffix: "line-height", scope: "LINE_HEIGHT" },
  { field: "letterSpacing", suffix: "tracking", scope: "LETTER_SPACING" },
] as const;

export type MergeOptions = {
  /** Breakpoints whose extra capture the user left out: not reported as having none. */
  leftOut?: string[];
  /** Also make the page's responsive frame, where its captures share keys. */
  responsive?: boolean;
  /**
   * A site's merge: per entry, the page it is of, 0 first. Each page is merged as it would be
   * alone; their variables and text styles then join by name and value, and their components are
   * shared, and each page gets its own responsive frame.
   */
  pages?: number[];
};

/** Whether any element of the capture is a component the code or a marker named. */
function namesComponents(capture: Capture): boolean {
  const stack = [capture.root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.kind !== "element") continue;
    if (node.component) return true;
    stack.push(...node.children);
  }
  return false;
}

function mergeSet(entries: DeviceEntry[], options: MergeOptions): SetMerge {
  const report: string[] = [];
  // Widest first; the widest entry is the primary one, and wins a tie.
  const order = entries
    .map((_, i) => i)
    .sort((a, b) => {
      const wa = widthOf(entries[a] as DeviceEntry);
      const wb = widthOf(entries[b] as DeviceEntry);
      return wb - wa || a - b;
    });
  const primary = order[0] ?? 0;
  const layersAt = (i: number): PlanLayers =>
    entries[i]?.plan.tokens.layers ?? emptyLayers(entries[i]?.plan.tokens.collection ?? "");
  const top = layersAt(primary);
  // Color Mode holds the themes the first device chose: the primary's modes, narrowed to its.
  const firstLayers = layersAt(0);
  const colorModes = top.modes.some((m) => firstLayers.modes.includes(m))
    ? top.modes.filter((m) => firstLayers.modes.includes(m))
    : top.modes;
  const openMode = [firstLayers.activeMode, top.activeMode].find(
    (m): m is string => m !== undefined && colorModes.includes(m)
  );

  const { ranges, priority, missing, breakpoints, fromDevices, rangeOf } = rangesOf(entries, order);
  if (fromDevices) {
    report.push("This page records no breakpoints, so each device width was used as one.");
  }
  const unreadable = Math.max(0, ...entries.map((e) => e.capture.breakpoints?.unreadable ?? 0));
  if (unreadable > 0) {
    const sheets = unreadable === 1 ? "1 stylesheet" : `${unreadable} stylesheets`;
    report.push(`Breakpoints from ${sheets} couldn't be read.`);
  }
  for (const name of missing) {
    if (!options.leftOut?.includes(name)) report.push(`No capture for the ${name} breakpoint.`);
  }
  const modeNames = ranges.map((r) => r.name);
  /** The widest range, whose value a token that can't switch by breakpoint keeps. */
  const widest = ranges.reduce((best, r, at) => (r.min > (ranges[best]?.min ?? -1) ? at : best), 0);

  const deviceAt = entries.flatMap((e, i) => (isDevice(e) ? [i] : []));
  const deviceNames = uniqueLabels(
    deviceAt.map((i) => {
      const e = entries[i] as DeviceEntry;
      return e.capture.version?.device?.name ?? String(deviceWidth(e.capture));
    })
  );

  // ---------- Raw and Color Mode variables: one per name and value across entries.

  const merged = new Map<string, PlanVariable>();
  const taken = new Map<PlanCollectionKind, Set<string>>(
    COLLECTION_ORDER.map((kind) => [kind, new Set()])
  );
  const namesIn = (kind: PlanCollectionKind) => taken.get(kind) as Set<string>;
  /** `<collection>|<name in its entry>|<values>` to the merged key holding it. */
  const byContent = new Map<string, string>();
  /** Per entry, its raw and Color Mode keys to merged ones. */
  const remaps = entries.map(() => new Map<string, string>());
  /** Variables made for a clash or left behind by a split: gone if nothing aliases them. */
  const prunable = new Set<string>();
  let dropped = 0;
  const reserved = breakpoints ? FIXED_VARIABLES : FIXED_VARIABLES / 2;
  const tokens: PlanVariable[] = [];
  const bpVariables: PlanVariable[] = [];
  const room = (more = 1) =>
    merged.size + tokens.length + bpVariables.length + reserved + more <= MAX_VARIABLES;

  for (const i of order) {
    const layers = layersAt(i);
    const own = new Map(layers.variables.map((v) => [v.key, v]));
    /** A value with no merged home holds its target's value, as layering does. */
    const carried = (value: PlanVarValue, depth = 0): PlanVarValue => {
      if (!isAlias(value)) return value;
      const to = remaps[i]?.get(value.alias);
      if (to) return { alias: to };
      const target = own.get(value.alias)?.values[0];
      return target === undefined || depth > 16 ? value : carried(target, depth + 1);
    };
    for (const v of layers.variables) {
      if (v.collection === "theme") continue;
      // Color Mode's modes follow the primary's, by name.
      const aligned =
        v.collection === "colorMode"
          ? colorModes.map((mode) => v.values[layers.modes.indexOf(mode)] ?? v.values[0])
          : v.values;
      const values = aligned.map((value) => carried(value as PlanVarValue));
      const content = `${v.collection}|${v.name}|${JSON.stringify(values)}`;
      const known = byContent.get(content);
      if (known) {
        remaps[i]?.set(v.key, known);
        continue;
      }
      if (!room()) {
        dropped++;
        continue;
      }
      const names = namesIn(v.collection);
      const clash = names.has(v.name);
      const name = free(v.name, names);
      const key = `${v.collection}:${name}`;
      if (clash) prunable.add(key);
      merged.set(key, { ...v, key, name, values });
      byContent.set(content, key);
      remaps[i]?.set(v.key, key);
    }
  }

  /** A merged variable's values with every alias followed, to compare two of them. */
  const resolved = (key: string, depth = 0): unknown =>
    merged
      .get(key)
      ?.values.map((value) =>
        isAlias(value) && depth < 16 ? resolved(value.alias, depth + 1) : value
      );
  const rawValue = (key: string): PlanVarValue | undefined => {
    let value = merged.get(key)?.values[0];
    for (let depth = 0; value !== undefined && isAlias(value) && depth < 16; depth++) {
      value = merged.get(value.alias)?.values[0];
    }
    return value;
  };

  // ---------- Theme tokens, split by breakpoint where their sources differ.

  const themeNames = namesIn("theme");
  const bpNames = namesIn("breakpoint");

  /**
   * One raw variable per mode, `<mode>/<name>` in its collection, and a Breakpoint variable `name`
   * aliasing them. Returns the Breakpoint variable's key.
   */
  const split = (
    name: string,
    model: Pick<PlanVariable, "type" | "scopes" | "cssVar">,
    perMode: { kind: PlanCollectionKind; value: PlanVarValue; description: string }[]
  ): string => {
    const aliases = perMode.map(({ kind, value, description }, m) => {
      const rawName = free(`${modeNames[m]}/${name}`, namesIn(kind));
      const key = `${kind}:${rawName}`;
      merged.set(key, {
        key,
        name: rawName,
        collection: kind,
        type: model.type,
        values: [value],
        description,
        scopes: model.scopes,
        ...(model.cssVar ? { cssVar: model.cssVar } : {}),
      });
      return { alias: key };
    });
    const bpName = free(name, bpNames);
    const key = `breakpoint:${bpName}`;
    bpVariables.push({
      key,
      name: bpName,
      collection: "breakpoint",
      type: model.type,
      values: aliases,
      description: "Differs by breakpoint",
      scopes: model.scopes,
      ...(model.cssVar ? { cssVar: model.cssVar } : {}),
    });
    return key;
  };
  const splitRoom = () => room(ranges.length + 2);

  /** Each theme token's name, with the entries that have it, the primary's first. */
  const themeOf = order.map((i) => {
    const map = new Map<string, PlanVariable>();
    for (const v of layersAt(i).variables) if (v.collection === "theme") map.set(v.name, v);
    return map;
  });
  const entryAt = new Map(order.map((i, at) => [i, at]));
  const themeIn = (i: number) => themeOf[entryAt.get(i) as number] as Map<string, PlanVariable>;
  const sourceIn = (i: number, name: string): string | undefined => {
    const value = themeIn(i).get(name)?.values[0];
    return value !== undefined && isAlias(value) ? remaps[i]?.get(value.alias) : undefined;
  };
  const allNames = [...new Set(themeOf.flatMap((map) => [...map.keys()]))];
  for (const name of allNames) {
    const fallback = order.map((i) => sourceIn(i, name)).find((key) => key !== undefined);
    if (fallback === undefined) {
      dropped++;
      continue;
    }
    const model = order.map((i) => themeIn(i).get(name)).find(Boolean) as PlanVariable;
    const sources = ranges.map((r) => sourceIn(r.owner, name) ?? fallback);
    const topKey = sources[widest] ?? fallback;
    const differs = new Set(sources.map((key) => JSON.stringify(resolved(key)))).size > 1;
    let alias = topKey;
    let source = COLLECTION_NAMES[(merged.get(topKey) as PlanVariable).collection];
    if (differs) {
      const top = modeNames[widest];
      const kinds = sources.map((key) => (merged.get(key) as PlanVariable).collection);
      if (kinds.includes("colorMode")) {
        report.push(`${name} differs by breakpoint in Color Mode; kept the ${top} value.`);
      } else if (!splitRoom()) {
        dropped += ranges.length + 1;
        report.push(`${name} differs by breakpoint; kept the ${top} value, at the variable limit.`);
      } else {
        alias = split(
          name,
          model,
          sources.map((key, m) => {
            const v = merged.get(key) as PlanVariable;
            prunable.add(key);
            return {
              kind: v.collection,
              value: rawValue(key) as PlanVarValue,
              description: `${v.description} (${modeNames[m]})`,
            };
          })
        );
        source = COLLECTION_NAMES.breakpoint;
      }
    }
    if (!room()) {
      dropped++;
      continue;
    }
    themeNames.add(name);
    tokens.push({
      ...model,
      key: `theme:${name}`,
      name,
      values: [{ alias }],
      description: `Final theme token; source: ${source}`,
    });
  }
  const tokenKeys = new Set(tokens.map((t) => t.key));
  const themeKey: Rekey = (key) =>
    key.startsWith("paint:") || tokenKeys.has(key) ? key : undefined;

  // ---------- Text styles: the primary's, joined by the others; their own ones after.

  const primaryPlan = entries[primary]?.plan;
  const seeds = (primaryPlan?.tokens.textStyles ?? []).map((s) => structuredClone(s));
  const styles: PlanTextStyle[] = [...seeds];
  const styleKeys = new Set(styles.map((s) => s.key));
  const styleNames = new Set(styles.map((s) => s.name));
  const seedTexts = textsOf(primaryPlan?.ops ?? []);
  const originals = primaryPlan?.tokens.textStyles ?? [];
  const styleMaps = entries.map(() => new Map<string, string>());
  const joinsAt = new Map<number, StyleJoins>();
  for (const i of order) {
    const plan = (entries[i] as DeviceEntry).plan;
    if (i === primary) {
      for (const s of seeds) styleMaps[i]?.set(s.key, s.key);
      continue;
    }
    const sets = joinStyles(originals, plan.tokens.textStyles, seedTexts, textsOf(plan.ops));
    joinsAt.set(i, sets);
    for (const [seed, token] of sets.joins) styleMaps[i]?.set(token.key, seed.key);
    for (const style of plan.tokens.textStyles) {
      if (styleMaps[i]?.has(style.key)) continue;
      if (!styleKeys.has(style.key)) {
        const copy = structuredClone(style);
        copy.name = free(style.name, styleNames);
        styles.push(copy);
        styleKeys.add(copy.key);
      }
      styleMaps[i]?.set(style.key, style.key);
    }
  }
  for (const style of styles) {
    if (!style.bind) continue;
    for (const field of Object.keys(style.bind) as (keyof NonNullable<PlanTextStyle["bind"]>)[]) {
      const next = themeKey(style.bind[field] as string);
      if (next === undefined) delete style.bind[field];
    }
    if (Object.keys(style.bind).length === 0) delete style.bind;
  }

  /** Whether a Theme token already switches by breakpoint. */
  const switches = (key: string | undefined) => {
    const value = tokens.find((t) => t.key === key)?.values[0];
    return value !== undefined && isAlias(value) && value.alias.startsWith("breakpoint:");
  };
  if (ranges.length > 1) {
    seeds.forEach((seed, at) => {
      const original = originals[at] as PlanTextStyle;
      const inMode = ranges.map((r) => {
        if (r.owner === primary) return original;
        const sets = joinsAt.get(r.owner);
        return sets?.joins.get(original) ?? sets?.shared.get(original);
      });
      for (const { field, suffix, scope } of TYPE_FIELDS) {
        const values = inMode.map((s) => (s ?? original)[field]);
        if (values.some((v) => v === null) || new Set(values).size < 2) continue;
        if (switches(seed.bind?.[field])) continue;
        if (!room(ranges.length + 2)) {
          dropped += ranges.length + 2;
          report.push(`${seed.name} ${suffix} differs by breakpoint; kept, at the variable limit.`);
          continue;
        }
        const name = free(`type/${seed.name}/${suffix}`, themeNames);
        const bp = split(
          name,
          { type: "FLOAT", scopes: [scope] },
          values.map((value, m) => ({
            kind: "typography",
            value: value as number,
            description: `Text style ${seed.name}, ${suffix} (${modeNames[m]})`,
          }))
        );
        const key = `theme:${name}`;
        tokens.push({
          key,
          name,
          collection: "theme",
          type: "FLOAT",
          values: [{ alias: bp }],
          description: `Final theme token; source: ${COLLECTION_NAMES.breakpoint}`,
          scopes: [scope],
        });
        tokenKeys.add(key);
        seed.bind = { ...seed.bind, [field]: key };
      }
    });
  }

  // ---------- A device sharing a range with a wider capture shows that capture's values.

  const nameOf = (i: number) => {
    const at = deviceAt.indexOf(i);
    return at >= 0
      ? (deviceNames[at] as string)
      : `the ${widthOf(entries[i] as DeviceEntry)} capture`;
  };
  const resolvedIn = (i: number, name: string) => {
    const key = sourceIn(i, name);
    return key === undefined ? undefined : JSON.stringify(resolved(key));
  };
  const looksOf = (i: number) => {
    const sets = joinsAt.get(i);
    return originals.map((s) => {
      const style = i === primary ? s : (sets?.joins.get(s) ?? sets?.shared.get(s));
      return style ? JSON.stringify([style.fontSize, style.lineHeight, style.letterSpacing]) : null;
    });
  };
  if (breakpoints) {
    for (const i of deviceAt) {
      const range = rangeOf(i);
      if (!range || range.owner === i) continue;
      const owner = range.owner;
      const tokenDiffers = [...themeIn(i).keys()].some((name) => {
        const mine = resolvedIn(i, name);
        const theirs = resolvedIn(owner, name);
        return mine !== undefined && theirs !== undefined && mine !== theirs;
      });
      const ownerLooks = looksOf(owner);
      const styleDiffers = looksOf(i).some(
        (look, at) => look !== null && ownerLooks[at] != null && look !== ownerLooks[at]
      );
      if (tokenDiffers || styleDiffers) {
        report.push(
          `${nameOf(i)} shares the ${range.name} breakpoint with ${nameOf(owner)} and uses its values.`
        );
      }
    }
  }

  // ---------- Prune what a split or clash left with nothing aliasing it.

  for (let removed = true; removed; ) {
    removed = false;
    const aliased = new Set<string>();
    for (const v of [...merged.values(), ...bpVariables, ...tokens]) {
      for (const value of v.values) if (isAlias(value)) aliased.add(value.alias);
    }
    for (const key of prunable) {
      if (aliased.has(key) || !merged.has(key)) continue;
      merged.delete(key);
      removed = true;
    }
  }

  // ---------- Device and Breakpoint, and the layers.

  const fixed = (
    kind: "device" | "breakpoint",
    name: string,
    values: number[],
    description: string
  ): PlanVariable => ({
    key: `${kind}:${name}`,
    name,
    collection: kind,
    type: "FLOAT",
    values,
    description,
    scopes: LENGTH_SCOPES,
  });
  const deviceVars =
    deviceAt.length === 0
      ? []
      : [
          fixed(
            "device",
            "device/width",
            deviceAt.map((i) => deviceWidth((entries[i] as DeviceEntry).capture)),
            "The width the device was captured at"
          ),
          fixed(
            "device",
            "device/height",
            deviceAt.map((i) => entries[i]?.capture.version?.device?.height ?? 0),
            "The device's nominal height; reference data only"
          ),
        ];
  const breakpointVars = (): PlanVariable[] =>
    breakpoints
      ? [
          fixed(
            "breakpoint",
            "breakpoint/min-width",
            ranges.map((r) => r.min),
            "Where the range starts"
          ),
          fixed(
            "breakpoint",
            "breakpoint/max-width",
            // Up to the next mode's start: a range with no capture leaves no gap.
            ranges.map((r) => {
              const next = Math.min(...ranges.map((o) => o.min).filter((min) => min > r.min));
              return Number.isFinite(next) ? next - 1 : 0;
            }),
            "Where the range ends; 0 means it has no end"
          ),
          ...bpVariables,
        ]
      : [];

  if (dropped > 0) {
    report.push(
      `${dropped} variable${dropped === 1 ? "" : "s"} past the 1,000-variable limit ${
        dropped === 1 ? "was" : "were"
      } left out`
    );
  }

  const allVariables = () =>
    orderVariables([...merged.values(), ...deviceVars, ...breakpointVars(), ...tokens], modeNames);
  const variables = allVariables();
  const modesOf = (kind: PlanCollectionKind): string[] => {
    switch (kind) {
      case "colorMode":
        return [...colorModes];
      case "theme":
        return [THEME_MODE];
      case "device":
        return deviceNames;
      case "breakpoint":
        return modeNames;
      default:
        return [BASE_MODE];
    }
  };
  const collectionsOf = (all: PlanVariable[]): PlanCollection[] =>
    COLLECTION_ORDER.filter(
      (kind) => kind === "theme" || all.some((v) => v.collection === kind)
    ).map((kind) => ({
      kind,
      name: COLLECTION_NAMES[kind],
      modes: modesOf(kind),
      ...(kind === "breakpoint" ? { priority } : {}),
    }));
  const collections = collectionsOf(variables);

  // Effect and gradient styles, and paint-style colors: one per key, the primary's first.
  const effectStyles: PlanLayers["effectStyles"] = [];
  const gradientStyles: PlanLayers["gradientStyles"] = [];
  const styleColors = new Map<string, NonNullable<PlanLayers["styleColors"]>[number]>();
  const inferred = new Set<string>();
  const effectNames = new Set<string>();
  const gradientNames = new Set<string>();
  for (const i of order) {
    const layers = layersAt(i);
    for (const style of layers.effectStyles) {
      if (effectStyles.some((s) => s.key === style.key)) continue;
      effectStyles.push({
        ...style,
        name: numbered(style.name, effectNames),
        colorKeys: style.colorKeys.map((key) => (key === null ? null : (themeKey(key) ?? null))),
      });
    }
    for (const style of layers.gradientStyles) {
      if (gradientStyles.some((s) => s.key === style.key)) continue;
      gradientStyles.push({
        ...style,
        name: numbered(style.name, gradientNames),
        stopKeys: style.stopKeys.map((key) => (key === null ? null : (themeKey(key) ?? null))),
      });
    }
    for (const color of layers.styleColors ?? []) {
      const known = styleColors.get(color.key);
      styleColors.set(color.key, known ? { ...known, uses: known.uses + color.uses } : color);
    }
    for (const name of layers.notes.inferred) inferred.add(name);
  }
  const twins = top.notes.twins.flatMap(([a, b]): [string, string][] => {
    const x = remaps[primary]?.get(a);
    const y = remaps[primary]?.get(b);
    return x && y && merged.has(x) && merged.has(y) ? [[x, y]] : [];
  });

  const layers: PlanLayers = {
    hostname: top.hostname,
    modes: [...colorModes],
    ...(openMode ? { activeMode: openMode } : {}),
    themeSource: top.themeSource,
    collections,
    variables,
    effectStyles,
    gradientStyles,
    ...(styleColors.size > 0 ? { styleColors: [...styleColors.values()] } : {}),
    notes: {
      twins,
      inferred: [...inferred],
      droppedPrimitives: top.notes.droppedPrimitives + dropped,
    },
  };

  // A radius name that differs is said once for the set, widest capture first, not per frame.
  const differs = new Set(
    order.flatMap((i) => entries[i]?.plan.report.warnings.filter(isRadiusDiffers) ?? [])
  );
  report.push(...differs);
  // Theme notes likewise: the themes are one choice for the set.
  const themeNotes = new Set(
    order.flatMap((i) => entries[i]?.plan.report.warnings.filter(isThemeNote) ?? [])
  );
  report.push(...themeNotes);

  const rekeyPlan = (plan: LayerPlan, styleKey: Rekey): LayerPlan => {
    return {
      ...plan,
      report: {
        ...plan.report,
        warnings: plan.report.warnings.filter(
          (line) => !isRadiusDiffers(line) && !isThemeNote(line)
        ),
      },
      ops: rekeyed(plan.ops, themeKey, styleKey) as PlanOp[],
      tokens: { ...plan.tokens, textStyles: styles, layers },
    };
  };
  const styleKeyOf =
    (i: number): Rekey =>
    (key) =>
      styleMaps[i]?.get(key);
  const adoptedKey =
    (like: number): Rekey =>
    (key) =>
      styleMaps[like]?.get(key) ?? (styleKeys.has(key) ? key : undefined);
  const plans = entries.map(({ plan }, i) => rekeyPlan(plan, styleKeyOf(i)));
  const adopt = (plan: LayerPlan, like: number) => rekeyPlan(plan, adoptedKey(like));
  /** An entry's component input with its keys into `layers`, as its plan's ops'. */
  const rekeyInput = (entry: DeviceEntry, styleKey: Rekey): ComponentInput | undefined => {
    const input = entry.components;
    if (!input) return undefined;
    const { hovers } = input;
    return {
      ...input,
      ops: rekeyed(input.ops, themeKey, styleKey) as PlanOp[],
      ...(hovers
        ? {
            hovers: new Map(
              [...hovers].map(([id, patch]) => [
                id,
                rekeyed(patch, themeKey, styleKey) as StatePatches,
              ])
            ),
          }
        : {}),
    };
  };
  const inputs = entries.map((entry, i) => rekeyInput(entry, styleKeyOf(i)));
  const adoptInput = (entry: DeviceEntry, like: number) => rekeyInput(entry, adoptedKey(like));

  const frames = deviceAt.map((i, at): DeviceFrame => {
    const range = rangeOf(i);
    return {
      index: i,
      device: deviceNames[at] as string,
      breakpoint: breakpoints ? (range?.name ?? null) : null,
    };
  });

  const rangeAt = entries.map((_, i) => {
    const range = rangeOf(i);
    return range ? ranges.indexOf(range) : -1;
  });
  const sizeRoom = () => {
    if (!breakpoints || ranges.length < 2) return 0;
    const used = merged.size + tokens.length + bpVariables.length + reserved;
    return Math.max(0, Math.floor((MAX_VARIABLES - used) / (ranges.length + 2)));
  };
  const bindSize = (name: string, perMode: number[], description: string): string | null => {
    if (sizeRoom() < 1) return null;
    const themeName = free(name, themeNames);
    const bp = split(
      themeName,
      { type: "FLOAT", scopes: LENGTH_SCOPES },
      perMode.map((value, m) => ({
        kind: "spacing",
        value,
        description: `${description} (${modeNames[m]})`,
      }))
    );
    const key = `theme:${themeName}`;
    tokens.push({
      key,
      name: themeName,
      collection: "theme",
      type: "FLOAT",
      values: [{ alias: bp }],
      description: `Final theme token; source: ${COLLECTION_NAMES.breakpoint}`,
      scopes: LENGTH_SCOPES,
    });
    layers.variables = allVariables();
    layers.collections = collectionsOf(layers.variables);
    return key;
  };

  const addBreakpointVariables = (added: PlanVariable[]): boolean => {
    if (!breakpoints || !room(added.length)) return false;
    bpVariables.push(...added);
    layers.variables = allVariables();
    layers.collections = collectionsOf(layers.variables);
    return true;
  };

  return {
    layers,
    plans,
    frames,
    report,
    adopt,
    inputs,
    adoptInput,
    rangeAt,
    modes: ranges.length,
    sizeRoom,
    bindSize,
    ranges: ranges.map(({ name, owner }) => ({ name, owner })),
    addBreakpointVariables,
    breakpointRoom: () =>
      Math.max(
        0,
        MAX_VARIABLES -
          merged.size -
          tokens.length -
          bpVariables.length -
          reserved -
          FRAME_VARIABLES
      ),
  };
}

type Shared = {
  plans: LayerPlan[];
  components: PlanOp[];
  /** Per plan index, the definitions made from it, whose texts bind with its frame's. */
  owned: Map<number, PlanOp[]>;
  lines: string[];
  sets: VariantSet[];
  plain: string[];
  /** Per device entry that took part, its page with shared instances and no structural components. */
  pages: Map<number, PlanOp[]>;
  /** Whether a token or text style key switches by Breakpoint. */
  switches: (key: string) => boolean;
};

/**
 * Makes the page's named components again across its device entries, so every frame shares one set
 * per name (see `shareVariantSets`), and its structural components per frame as before. Entries
 * that decide come first, widest first; an extra makes no frame and keeps its plan. The report
 * lines are the merge's, no longer each plan's.
 */
function shareComponents(
  plans: LayerPlan[],
  inputs: (ComponentInput | undefined)[],
  decides: boolean[],
  widths: number[],
  framed: boolean[],
  /** The merge's Breakpoint modes, where a main's fixed sizes may follow them. */
  sizing?: Pick<SetMerge, "rangeAt" | "sizeRoom" | "bindSize"> & { modes: number },
  /**
   * Entries that make no frame: an extra capture of a breakpoint. It gives the sizes the mains
   * bind its own mode's value, and a responsive frame its page with instances all the same.
   */
  extras: boolean[] = [],
  /** A site's repeated parts, by name: a set with occurrences on two pages, not two per frame. */
  siteNames?: Set<string>
): Shared {
  const tokensOf = (plans.find((_, i) => framed[i]) ?? plans[0])?.tokens;
  const switchingKeys = switchingOf(tokensOf);
  const switches = (key: string) => switchingKeys.has(key);
  const none: Shared = {
    plans,
    components: [],
    owned: new Map(),
    lines: [],
    sets: [],
    plain: [],
    pages: new Map(),
    switches,
  };
  const at = inputs.flatMap((input, i) => (input && input.named.size > 0 && framed[i] ? [i] : []));
  if (at.length === 0) return none;
  const rank = (i: number) => (decides[i] ? 0 : 1);
  at.sort((a, b) => rank(a) - rank(b) || (widths[b] ?? 0) - (widths[a] ?? 0) || a - b);
  // A Theme token aliasing a Breakpoint variable, or a text style bound to one, holds each
  // device's value.
  const room = sizing?.sizeRoom() ?? 0;
  const sizingOf = (entries: number[]) =>
    sizing && room > 0 ? { rangeAt: entries.map((i) => sizing.rangeAt[i] ?? -1), room } : undefined;
  const inputOf = (i: number) => ({
    ...(inputs[i] as ComponentInput),
    // An entry that makes no frame takes the frames' components and adds none.
    decides: decides[i] === true && framed[i] === true,
  });
  const shared = shareVariantSets(at.map(inputOf), switches, sizingOf(at), siteNames);
  if (!shared) return none;
  const components = shared.definitions.flatMap((d) => d.ops);
  // Before the sizes bind: an extra's page compares the mains as they were made.
  const extraAt = inputs.flatMap((input, i) =>
    input && input.named.size > 0 && extras[i] && !framed[i] ? [i] : []
  );
  const again =
    extraAt.length > 0
      ? shareVariantSets(
          [...at, ...extraAt].map(inputOf),
          switches,
          sizingOf([...at, ...extraAt]),
          siteNames
        )
      : null;
  const made1 = definitionLooks(shared.definitions);
  // A size the mains bind takes each extra's own value in the extra's mode, where the extra has
  // the very main: what the page measured there, not the nearest device's.
  const everyAt = [...at, ...extraAt];
  const mainOf = new Map(
    shared.definitions.flatMap(({ ops }) => {
      const [root] = ops;
      const key = root?.op === "frame" ? root.component?.key : undefined;
      return key === undefined ? [] : ops.map((op): [string, string] => [op.id, key]);
    })
  );
  const made2 = again ? definitionLooks(again.definitions) : new Map<string, string>();
  const fromExtras = new Map(
    (again?.sizes ?? []).flatMap((need): [string, (number | undefined)[]][] => {
      const key = mainOf.get(need.id);
      const same = key !== undefined && made1.get(key) === made2.get(key);
      return same ? [[`${need.id}|${need.field}`, need.values.slice(at.length)]] : [];
    })
  );
  const sizes = shared.sizes.map((need) => ({
    ...need,
    values: [
      ...need.values,
      ...(fromExtras.get(`${need.id}|${need.field}`) ?? extraAt.map(() => undefined)),
    ],
  }));
  // A size every device agrees on and only an extra's breakpoint has otherwise: bound too, from
  // the pass that saw the extra, so the main shows the page's size there.
  const ownNeeds = new Set(shared.sizes.map((need) => `${need.id}|${need.field}`));
  for (const need of again?.sizes ?? []) {
    const id = `${need.id}|${need.field}`;
    if (!ownNeeds.has(id) && fromExtras.has(id)) sizes.push(need);
  }
  const sizeLines = sizing ? bindSizes(sizes, components, everyAt, sizing) : [];
  const own = new Set(components);
  const owned = new Map<number, PlanOp[]>();
  for (const { owner, ops } of shared.definitions) {
    const i = at[owner] as number;
    owned.set(i, [...(owned.get(i) ?? []), ...ops]);
  }
  /** Instances inside the mains, which are on the canvas once, with the first frame. */
  const inMains = canvasInstances(components);
  const next = [...plans];
  const pages = new Map(at.map((i, k) => [i, shared.pages[k] ?? []]));
  if (again && sizing) {
    const held = {
      looks: made1,
      /** The value each bound size holds in each mode, by definition op and side. */
      bound: new Map(
        sizes.flatMap((need): [string, number[]][] => {
          const op = components.find((o) => o.id === need.id);
          const values = sizeByMode(need.values, everyAt, sizing);
          return op?.sizeKeys?.[need.field] && values ? [[`${need.id}|${need.field}`, values]] : [];
        })
      ),
    };
    for (const [n, i] of extraAt.entries()) {
      pages.set(
        i,
        extraPage(
          again,
          at.length + n,
          sizing.rangeAt[i] ?? -1,
          held,
          (inputs[i] as ComponentInput).ops
        )
      );
    }
  }
  at.forEach((i, k) => {
    const input = inputs[i] as ComponentInput;
    const plan = plans[i] as LayerPlan;
    // The shared mains are in front, as definitions already made, so the structural pass reads
    // their instances as it does on one capture.
    const found = extractComponents(
      [...components, ...(shared.pages[k] ?? [])],
      input.tags,
      input.hovers,
      input.sources
    );
    const lines = new Set(input.lines);
    const made = shared.definitions.filter((d) => d.owner === k).length;
    next[i] = {
      ...plan,
      // Whether an occurrence was disabled is on its instance now; a plain layer keeps its look.
      ops: settleDisabled(found.ops.filter((op) => !own.has(op))),
      report: {
        ...plan.report,
        warnings: plan.report.warnings.filter((line) => !lines.has(line)),
        components: found.components + made,
        instances: found.instances - (k === 0 ? 0 : inMains),
      },
    };
  });
  return {
    plans: next,
    components,
    owned,
    lines: [...componentLines(shared), ...sizeLines],
    sets: shared.sets,
    plain: shared.plain,
    pages,
    switches,
  };
}

/** The keys of tokens and text styles whose value switches by Breakpoint. */
function switchingOf(tokens: LayerPlan["tokens"] | undefined): Set<string> {
  const switching = new Set(
    (tokens?.layers?.variables ?? [])
      .filter((v) =>
        v.values.some((value) => isAlias(value) && value.alias.startsWith("breakpoint:"))
      )
      .map((v) => v.key)
  );
  for (const style of tokens?.textStyles ?? []) {
    if (Object.values(style.bind ?? {}).some((key) => switching.has(key))) switching.add(style.key);
  }
  return switching;
}

/**
 * Binds each size a main's layer needs to a Theme token that switches by breakpoint, on the
 * definition's op, and returns the report's lines. A mode none of the inputs is in takes the size
 * of the nearest wider mode that has one, else the nearest narrower. A layer as wide as it is
 * high in every mode binds both to one `…/size`.
 */
/**
 * A size per Breakpoint mode from one per input: a mode none of the inputs is in takes the size of
 * the nearest wider mode that has one, else the nearest narrower. Null when no input has one.
 */
function sizeByMode(
  values: (number | undefined)[],
  at: number[],
  sizing: { rangeAt: number[]; modes: number }
): number[] | null {
  const known: (number | undefined)[] = Array.from({ length: sizing.modes });
  for (const [k, value] of values.entries()) {
    const mode = sizing.rangeAt[at[k] as number] ?? -1;
    if (value !== undefined && mode >= 0) known[mode] ??= value;
  }
  const filled = known.map((value, m) => {
    if (value !== undefined) return value;
    const wider = known.slice(m + 1).find((v) => v !== undefined);
    return (
      wider ??
      known
        .slice(0, m)
        .reverse()
        .find((v) => v !== undefined)
    );
  });
  return filled.every((v): v is number => v !== undefined) ? filled : null;
}

type Definitions = { owner: number; ops: PlanOp[] }[];

/** Each main as made, by its component's key: what an instance of it relies on. */
function definitionLooks(definitions: Definitions): Map<string, string> {
  const out = new Map<string, string>();
  for (const { ops } of definitions) {
    const [root] = ops;
    if (root?.op !== "frame" || !root.component) continue;
    out.set(
      root.component.key,
      JSON.stringify(ops, (key, value) =>
        key === "sizeKeys" || key === "nodeKey" ? undefined : value
      )
    );
  }
  return out;
}

const EXTRA_SIZE_TOLERANCE = 0.05;

/**
 * An extra capture's page for the responsive frame, with the page's components as instances where
 * that is true to the page. `again` shared the components once more with the extras among the
 * inputs, which the frames' own sharing never saw; an instance from it stands only where the main
 * it names is the very main the frames made, with the same properties and slot, every swap and
 * icon it names exists among them, and each size the main would show in the extra's mode is the
 * size the extra has. Anything else goes back to the layers it was captured as.
 */
function extraPage(
  again: NonNullable<ReturnType<typeof shareVariantSets>>,
  input: number,
  mode: number,
  held: { looks: Map<string, string>; bound: Map<string, number[]> },
  raw: PlanOp[]
): PlanOp[] {
  const looks = definitionLooks(again.definitions);
  const owners = new Map(
    again.definitions.flatMap(({ owner, ops }): [string, number][] => {
      const [root] = ops;
      return root?.op === "frame" && root.component ? [[root.component.key, owner]] : [];
    })
  );
  const known = (key: string) => held.looks.has(key) && held.looks.get(key) === looks.get(key);
  const sized = (key: string): boolean =>
    again.sizes
      .filter((need) => need.id.startsWith(`${key}/`))
      .every((need) => {
        const own = need.values[input];
        if (own === undefined) return true;
        const main = need.values[owners.get(key) ?? -1];
        const shows = held.bound.get(`${need.id}|${need.field}`)?.[mode] ?? main;
        return shows !== undefined && Math.abs(own - shows) <= EXTRA_SIZE_TOLERANCE;
      });
  /** The components a main holds instances of, by its key. */
  const nested = new Map(
    again.definitions.flatMap(({ ops }): [string, string[]][] => {
      const [root] = ops;
      const key = root?.op === "frame" ? root.component?.key : undefined;
      const held = ops.flatMap((op) => (op.op === "instance" ? [op.key] : []));
      return key === undefined ? [] : [[key, held]];
    })
  );
  const stands = (op: Extract<PlanOp, { op: "instance" }>): boolean => {
    // The instance shows its main and every main inside it or swapped into it, so each of those
    // must be the frames' own and the size the page has here.
    const reached = new Set<string>();
    const queue = [
      op.key,
      ...op.overrides.flatMap((over) => (over.kind === "swap" ? [over.key] : [])),
      ...Object.values(op.properties ?? {}).filter(
        (v): v is string => typeof v === "string" && v.startsWith("icon:")
      ),
    ];
    for (let key = queue.pop(); key !== undefined; key = queue.pop()) {
      if (reached.has(key)) continue;
      reached.add(key);
      if (!known(key) || !sized(key)) return false;
      queue.push(...(nested.get(key) ?? []));
    }
    return true;
  };
  const out: PlanOp[] = [];
  const gone = new Set<string>();
  for (const op of again.pages[input] ?? []) {
    const parent = op.parent?.replace(/#slot\d+$/, "");
    if (parent !== undefined && parent !== null && gone.has(parent)) {
      gone.add(op.id);
      continue;
    }
    if (op.op !== "instance" || stands(op)) {
      out.push(op);
      continue;
    }
    // As it was captured, where the instance sat.
    gone.add(op.id);
    const within = new Set([op.id]);
    for (const layer of raw) {
      if (layer.id === op.id) {
        const { childLayout } = op;
        out.push({
          ...layer,
          parent: op.parent,
          x: op.x,
          y: op.y,
          ...(childLayout ? { childLayout } : {}),
        } as PlanOp);
      } else if (layer.parent !== null && within.has(layer.parent)) {
        within.add(layer.id);
        out.push(layer);
      }
    }
  }
  return out;
}

function bindSizes(
  needs: SizeNeed[],
  components: PlanOp[],
  at: number[],
  sizing: Pick<SetMerge, "rangeAt" | "bindSize"> & { modes: number }
): string[] {
  const perMode = (need: SizeNeed): number[] | null => sizeByMode(need.values, at, sizing);
  const byId = new Map<string, SizeNeed[]>();
  for (const need of needs) byId.set(need.id, [...(byId.get(need.id) ?? []), need]);
  const made = new Map<string, number>();
  for (const [id, group] of byId) {
    const op = components.find((o) => o.id === id);
    const first = group[0] as SizeNeed;
    const values = group.map((need) => ({ need, values: perMode(need) }));
    if (!op || values.some((v) => v.values === null)) continue;
    const [a, b] = values;
    const square =
      a && b && (a.values as number[]).every((v, m) => v === (b.values as number[])[m]);
    const base = `size/${slug(first.component)}/${slug(first.layer)}`;
    const what = `${first.component} ${first.layer}`;
    const keys: { w?: string; h?: string } = {};
    const count = (n: number) => made.set(first.component, (made.get(first.component) ?? 0) + n);
    if (square && a) {
      const key = sizing.bindSize(`${base}/size`, a.values as number[], `${what} size`);
      if (key) {
        keys.w = key;
        keys.h = key;
        count(1);
      }
    } else {
      for (const { need, values: v } of values) {
        const side = need.field === "w" ? "width" : "height";
        const key = sizing.bindSize(`${base}/${side}`, v as number[], `${what} ${side}`);
        if (key) {
          keys[need.field] = key;
          count(1);
        }
      }
    }
    if (keys.w || keys.h) op.sizeKeys = keys;
  }
  return [...made].map(
    ([name, n]) => `${name}: ${n === 1 ? "1 size follows" : `${n} sizes follow`} the breakpoint.`
  );
}

type TextOp = Extract<PlanOp, { op: "text" }>;

/** `1 text …` or `<n> texts …`, with the verb that goes with each. */
const textsLine = (n: number, one: string, many: string) =>
  n === 1 ? `1 text ${one}` : `${n} texts ${many}`;

/** Two captures of the same device: by its id, or by width when either has none. */
function sameDevice(a: Capture, b: Capture): boolean {
  const ida = a.version?.device?.id;
  const idb = b.version?.device?.id;
  return ida !== undefined && idb !== undefined ? ida === idb : captureWidth(a) === captureWidth(b);
}

/** `<section>/<layer name>` when a text sits in a landmark or section, else its layer name. */
function variableNameOf(op: TextOp, byId: Map<string, PlanOp>): string {
  const segment = (name: string) => name.replaceAll("/", "-");
  for (let at = parentOf(op.parent, byId), depth = 0; at && depth < 256; depth++) {
    if (isSectionName(at.name)) return `${segment(at.name)}/${segment(op.name)}`;
    at = parentOf(at.parent, byId);
  }
  return segment(op.name);
}

/** An op's parent; what fills a slot has the slot's id, which leads to the instance holding it. */
function parentOf(id: string | null, byId: Map<string, PlanOp>): PlanOp | undefined {
  if (id === null) return undefined;
  return byId.get(id) ?? byId.get(id.replace(/#slot\d+$/, ""));
}

/** The top op above `op`, through its parents. */
function rootOf(op: PlanOp, byId: Map<string, PlanOp>): PlanOp | undefined {
  let at: PlanOp | undefined = op;
  for (let depth = 0; at && at.parent !== null && depth < 256; depth++) {
    at = parentOf(at.parent, byId);
  }
  return at;
}

/** The text op a component's main shows at `path` down its expanded tree, into nested mains. */
function textAt(key: string, path: number[], ops: PlanOp[]): TextOp | undefined {
  const mainOf = (k: string) =>
    ops.find((op) => op.op === "frame" && op.parent === null && op.component?.key === k);
  let at = mainOf(key);
  for (const i of path) {
    if (!at) return undefined;
    const from = at.op === "instance" ? mainOf(at.key) : at;
    at = from && ops.filter((op) => op.parent === from.id)[i];
  }
  return at?.op === "text" ? at : undefined;
}

export const NO_KEYS_LINE =
  "This file was captured before responsive frames existed, so none was made. Capture the page again to get one.";
/** What each kind of layout variable may be used for in Figma's pickers. */
const LAYOUT_SCOPES: Partial<Record<LayoutField, string[]>> = {
  w: LENGTH_SCOPES,
  h: LENGTH_SCOPES,
  fontSize: ["FONT_SIZE"],
  lineHeight: ["LINE_HEIGHT"],
  letterSpacing: ["LETTER_SPACING"],
};
/** Kept back for the frame's width and its visibility booleans when layout variables are counted. */
const FRAME_VARIABLES = 40;
/** Under this share of a mode's layers with a key the widest capture has, the mode is left out. */
const KEYED_SHARE = 0.5;
const MAX_KEPT_NAMES = 10;

type ResponsiveDraft = {
  frame: ResponsiveFrame;
  /** The widest mode, which the frame opens on. */
  breakpoint: string;
  /** The entry each of the frame's modes was laid from, by mode index in its ops' ids. */
  entries: number[];
  lines: string[];
};

/**
 * Lays the page's modes into one responsive frame and adds its Breakpoint variables: the frame's
 * width, and a boolean per set of modes a layer shows in. A device's page has the instances the
 * frames share. An extra capture makes no frame and adds nothing to the components, which keeps
 * the device frames exactly what they are without this; its page has instances where the
 * components the frames made are true to it (`extraPage`), and plain layers elsewhere. A mode takes part when its capture was
 * taken in the widest capture's document, so their keys are one element's, and most of its layers
 * have a key the widest has. A mode left out reads the nearest wider mode's values.
 */
function draftResponsive(
  entries: DeviceEntry[],
  ranges: { name: string; owner: number }[],
  pageOf: (entry: number) => PlanOp[] | undefined,
  /** An entry's layers before components, where its keys are counted: an instance holds many. */
  rawOf: (entry: number) => PlanOp[] | undefined,
  switches: (key: string) => boolean,
  addVariables: (variables: PlanVariable[]) => boolean,
  /** How many more variables the plan has room for. */
  room: () => number,
  /** Layout variable names other pages' frames of one site use. */
  taken?: Set<string>
): { draft?: ResponsiveDraft; lines: string[] } {
  if (ranges.length < 2) return { lines: [] };
  // Widest first.
  const wide = [...ranges].reverse();
  const widest = wide[0] as { name: string; owner: number };
  const document = entries[widest.owner]?.capture.keys?.document;
  if (document === undefined) return { lines: [NO_KEYS_LINE] };
  const keysOf = (ops: PlanOp[]) => ops.flatMap((op) => (op.nodeKey ? [op.nodeKey] : []));
  const layersOf = (entry: number) => rawOf(entry) ?? pageOf(entry) ?? [];
  const widestKeys = new Set(keysOf(layersOf(widest.owner)));
  const lines: string[] = [];
  const covered = wide.flatMap((range) => {
    const ops = pageOf(range.owner);
    const capture = entries[range.owner]?.capture;
    if (!ops || !capture || capture.keys?.document !== document) return [];
    const keys = keysOf(layersOf(range.owner));
    const known = keys.filter((key) => widestKeys.has(key)).length;
    if (range !== widest && known < keys.length * KEYED_SHARE) {
      lines.push(
        `Responsive frame: the ${range.name} breakpoint's page differs too much from the widest and was left out.`
      );
      return [];
    }
    return [{ ...range, ops, width: captureWidth(capture) }];
  });
  if (covered.length < 2) {
    const other = wide.some((r) => entries[r.owner]?.capture.keys?.document !== document);
    return { lines: other && lines.length === 0 ? [NO_KEYS_LINE] : lines };
  }
  const all = ranges.map((r) => r.name);
  const frame = unifyPages(
    covered.map(({ name, width, ops }) => ({ mode: name, width, ops })),
    layerJoiner(switches),
    all,
    room(),
    taken
  );
  if (!frame) return { lines };
  /** The covered mode a Breakpoint mode shows: itself, else the nearest wider, else narrower. */
  const shownAs = (mode: string): (typeof covered)[number] => {
    const at = all.indexOf(mode);
    const wider = covered.filter((c) => all.indexOf(c.name) >= at).at(-1);
    return wider ?? (covered.at(-1) as (typeof covered)[number]);
  };
  const variables: PlanVariable[] = [
    {
      key: WIDTH_KEY,
      name: "breakpoint/width",
      collection: "breakpoint",
      type: "FLOAT",
      values: all.map((mode) => shownAs(mode).width),
      description: "The width the page was captured at in the range",
      scopes: LENGTH_SCOPES,
    },
    ...[...frame.shows].map(
      ([key, modes]): PlanVariable => ({
        key,
        name: key.slice("breakpoint:".length),
        collection: "breakpoint",
        type: "BOOLEAN",
        values: all.map((mode) => modes.includes(shownAs(mode).name)),
        description: "Shows the layers of a responsive frame that these breakpoints have",
        scopes: [],
      })
    ),
    ...frame.layout.map(
      ({ key, name, field, values }): PlanVariable => ({
        key,
        name,
        collection: "breakpoint",
        type: "FLOAT",
        values: all.map((mode) => values[covered.indexOf(shownAs(mode))] as number),
        description: "A responsive frame's layout: what the page measured in each range",
        scopes: LAYOUT_SCOPES[field] ?? ["GAP"],
      })
    ),
  ];
  if (!addVariables(variables)) {
    return { lines: ["The responsive frame was left out, at the variable limit."] };
  }
  const n = covered.length;
  lines.push(
    `Responsive frame: ${frame.shared} of ${frame.total} layers shared across ${n} breakpoints.`
  );
  if (frame.kept.length > 0) {
    const named = frame.kept.slice(0, MAX_KEPT_NAMES).join(", ");
    const more = frame.kept.length - MAX_KEPT_NAMES;
    lines.push(`Kept per breakpoint: ${named}${more > 0 ? `, and ${more} more` : ""}.`);
  }
  if (frame.textsDiffer > 0) {
    lines.push(
      textsLine(
        frame.textsDiffer,
        "differs between breakpoints and shows the widest's.",
        "differ between breakpoints and show the widest's."
      )
    );
  }
  if (frame.layout.length > 0) {
    const n = frame.layout.length;
    lines.push(
      n === 1
        ? "Responsive frame: 1 size or spacing follows the breakpoint."
        : `Responsive frame: ${n} sizes and spacings follow the breakpoint.`
    );
  }
  if (frame.restyled > 0) {
    const n = frame.restyled;
    lines.push(
      n === 1
        ? "Responsive frame: 1 text set at another size by breakpoint has no text style there."
        : `Responsive frame: ${n} texts set at another size by breakpoint have no text style there.`
    );
  }
  if (frame.imagesDiffer > 0) {
    const n = frame.imagesDiffer;
    lines.push(
      n === 1
        ? "1 image differs between breakpoints and shows the widest's."
        : `${n} images differ between breakpoints and show the widest's.`
    );
  }
  const draft = { frame, breakpoint: widest.name, entries: covered.map((c) => c.owner), lines };
  return { draft, lines };
}

/**
 * The responsive frame's plan: its ops with the Language variable of the device frame's text of
 * the same layer, and the fonts and images of every mode it was laid from.
 */
function finishResponsive(draft: ResponsiveDraft, plans: LayerPlan[]): DeviceMerge["responsive"] {
  const { frame, breakpoint, entries } = draft;
  const sources = entries.map((e) => plans[e] as LayerPlan);
  const textKeys = sources.map(
    (plan) =>
      new Map(
        plan.ops.flatMap((op): [string, string][] =>
          op.op === "text" && op.textKey ? [[op.id, op.textKey]] : []
        )
      )
  );
  const ops = frame.ops.map((op): PlanOp => {
    if (op.op !== "text" || op.textKey) return op;
    const [, mode, id] = /^r(\d+)\/(.*)$/.exec(op.id) ?? [];
    const key = textKeys[Number(mode)]?.get(id ?? "");
    return key ? { ...op, textKey: key } : op;
  });
  dropSources([{ ops }]);
  const fonts = new Map(sources.flatMap((p) => p.fonts.map((f) => [`${f.family}\0${f.style}`, f])));
  const first = sources[0] as LayerPlan;
  const count = (kind: PlanOp["op"]) => ops.filter((op) => op.op === kind).length;
  // Its layers are the device frames' over again, so what they left unbound is counted there.
  const { raw: _counted, ...report } = first.report;
  const plan: LayerPlan = {
    ...first,
    ops,
    fonts: [...fonts.values()],
    assetHashes: [...new Set(sources.flatMap((p) => p.assetHashes))],
    report: {
      ...report,
      nodes: ops.length,
      texts: count("text"),
      images: count("image"),
      placeholders: count("placeholder"),
      warnings: [],
      components: 0,
      instances: count("instance"),
    },
  };
  return { plan, checks: frame.checks, breakpoint };
}

/** A plan's page where it holds no components: with them it is not one tree of layers. */
function plainPage(plan: LayerPlan | undefined): PlanOp[] | undefined {
  const made = plan?.ops.some((op) => op.op === "instance" || (op.op === "frame" && op.component));
  return made ? undefined : plan?.ops;
}

/** A capture's keys pair layers across widths while plans merge; a finished plan has none. */
export function dropKeys(ops: PlanOp[]): void {
  for (const op of ops) delete op.nodeKey;
}

/**
 * The captured text ids are only for binding; a finished plan doesn't carry them. A plan that no
 * device merge takes drops them so too.
 */
export function dropSources(plans: Pick<LayerPlan, "ops">[]): void {
  for (const plan of plans) {
    for (const op of plan.ops) {
      if (op.op !== "instance") continue;
      for (const over of op.overrides) if (over.kind === "text") delete over.source;
    }
  }
}

export function mergeDevices(entries: DeviceEntry[], options: MergeOptions = {}): DeviceMerge {
  if (options.pages) return mergeSite(entries, options.pages, options);
  const tagged = entries.flatMap((e) => (e.capture.language ? [e.capture.language] : []));
  const current = tagged.find((l) => l.current);
  const widths = entries.map(widthOf);
  if (entries.some((e) => e.components === undefined && namesComponents(e.capture))) {
    throw new Error("A device entry whose capture names components needs its component input.");
  }
  /** Entries that take part in sharing: device captures. */
  const framed = entries.map(isDevice);
  if (!current) {
    const {
      adopt: _,
      inputs,
      adoptInput: __,
      rangeAt,
      modes,
      sizeRoom,
      bindSize,
      ranges,
      addBreakpointVariables,
      breakpointRoom,
      ...merge
    } = mergeSet(entries, options);
    const shared = shareComponents(
      merge.plans,
      inputs,
      entries.map(() => true),
      widths,
      framed,
      { rangeAt, modes, sizeRoom, bindSize },
      framed.map((f) => !f)
    );
    const made = options.responsive
      ? draftResponsive(
          entries,
          ranges,
          (i) => shared.pages.get(i) ?? inputs[i]?.ops ?? plainPage(merge.plans[i]),
          (i) => inputs[i]?.ops,
          shared.switches,
          addBreakpointVariables,
          breakpointRoom
        )
      : { lines: [] };
    const responsive = made.draft && finishResponsive(made.draft, shared.plans);
    dropSources([...shared.plans, { ops: shared.components }]);
    for (const { ops } of [...shared.plans, { ops: shared.components }]) dropKeys(ops);
    const report = [...merge.report, ...shared.lines, ...made.lines];
    if (tagged.length > 0) {
      report.push("No capture in the page's own language, so languages were left out.");
    }
    return {
      ...merge,
      plans: shared.plans,
      components: shared.components,
      sets: shared.sets,
      plain: shared.plain,
      report,
      ...(responsive ? { responsive } : {}),
    };
  }
  const codeOf = (e: DeviceEntry) => e.capture.language?.code ?? current.code;
  // The current language's entries make the frames and every value but the texts'.
  const baseAt = entries.flatMap((e, i) => (codeOf(e) === current.code ? [i] : []));
  const set = mergeSet(
    baseAt.map((i) => entries[i] as DeviceEntry),
    options
  );
  const known = new Map<string, PageLanguage>([[current.code, current]]);
  for (const l of tagged) {
    if (!known.has(l.code)) known.set(l.code, l);
  }
  const codes = [...known.keys()];
  const names = uniqueLabels([...known.values()].map((l) => l.name));
  const base = names[0] as string;
  const hrefMap = languageHrefMap(
    [...known.values()].map((l) => ({ ...l, current: l.code === current.code }))
  );

  const frames = set.frames.map((f) => ({ ...f, index: baseAt[f.index] as number }));
  const frameOf = (e: DeviceEntry) =>
    frames.find((f) => sameDevice(e.capture, entries[f.index]?.capture as Capture));
  const likeOf = (e: DeviceEntry) => {
    const frame = frameOf(e);
    return frame ? baseAt.indexOf(frame.index) : 0;
  };
  const adopted = entries.map((e, i) => {
    const at = baseAt.indexOf(i);
    if (at >= 0) return set.plans[at] as LayerPlan;
    return set.adopt(e.plan, likeOf(e));
  });
  const allInputs = entries.map((e, i) => {
    const at = baseAt.indexOf(i);
    return at >= 0 ? set.inputs[at] : set.adoptInput(e, likeOf(e));
  });
  const shared = shareComponents(
    adopted,
    allInputs,
    entries.map((e) => codeOf(e) === current.code),
    widths,
    framed,
    {
      // Another language's entry is in the mode of the entry it is adopted like.
      rangeAt: entries.map((e, i) => {
        const at = baseAt.indexOf(i);
        return set.rangeAt[at >= 0 ? at : likeOf(e)] ?? -1;
      }),
      modes: set.modes,
      sizeRoom: set.sizeRoom,
      bindSize: set.bindSize,
    },
    // The page's own language's extras: another language's captures are other documents.
    entries.map((e, i) => !framed[i] && codeOf(e) === current.code)
  );
  const { plans, components, sets, plain } = shared;
  // Before Language joins the collections: this adds to Breakpoint.
  const made = options.responsive
    ? draftResponsive(
        entries,
        set.ranges.map((r) => ({ name: r.name, owner: baseAt[r.owner] as number })),
        (i) => shared.pages.get(i) ?? allInputs[i]?.ops ?? plainPage(adopted[i]),
        (i) => allInputs[i]?.ops,
        shared.switches,
        set.addBreakpointVariables,
        set.breakpointRoom
      )
    : { lines: [] };

  // ---------- Pair each device's texts with each other language's, and bind them.

  const report = [...set.report, ...shared.lines, ...made.lines];
  const counts = codes.map(() => ({ onlyOther: 0, onlyBase: 0 }));
  let mixed = 0;
  let full = 0;
  /** Paired texts no layer shows on its own: inside a repeated part with no override. */
  let repeated = 0;
  const variables: PlanVariable[] = [];
  const takenNames = new Set<string>();
  /** A variable's values in every language, as JSON, to its key. */
  const byValues = new Map<string, string>();
  for (const frame of frames) {
    const capture = entries[frame.index]?.capture as Capture;
    /** Base text id to its text per language, and whether it is mixed in any of them. */
    const texts = new Map<string, { values: (string | undefined)[]; mixed: boolean }>();
    for (const [l, code] of codes.entries()) {
      if (l === 0) continue;
      const other = entries.findIndex(
        (e) => codeOf(e) === code && isDevice(e) && sameDevice(e.capture, capture)
      );
      if (other < 0) continue;
      const pairing = pairTexts(capture, (entries[other] as DeviceEntry).capture, hrefMap);
      if (pairing.rate < SHARE_RATE) {
        // Whole percent, rounded down; the nudge keeps a float like 0.29 * 100 from 28.
        const percent = Math.floor(pairing.rate * 100 + 1e-9);
        report.push(`Only ${percent}% of the ${base} page matches ${names[l]} on ${frame.device}.`);
      }
      const count = counts[l] as (typeof counts)[number];
      count.onlyOther += pairing.onlyOther;
      count.onlyBase += pairing.onlyBase;
      for (const [id, text] of pairing.pairs) {
        const found = texts.get(id) ?? { values: [], mixed: false };
        found.values[l] = text;
        if (pairing.mixed.has(id)) found.mixed = true;
        texts.set(id, found);
      }
    }
    const plan = plans[frame.index] as LayerPlan;
    // The shared mains made from this frame bind their texts with its own.
    const ops = [...(shared.owned.get(frame.index) ?? []), ...plan.ops];
    const pool = [...components, ...plan.ops];
    const byId = new Map(ops.map((op) => [op.id, op]));
    const reached = new Set<string>();
    /** Binds the layer showing captured text `id`, as `text`; its key, or none to stay plain. */
    const bind = (id: string, text: string, nameOf: () => string): string | undefined => {
      const found = texts.get(id);
      if (!found) return undefined;
      reached.add(id);
      if (found.mixed) {
        mixed++;
        return undefined;
      }
      // With three languages or more, one that didn't pair this text keeps the current
      // language's text in its mode.
      const values = codes.map((_, l) => (l === 0 ? text : (found.values[l] ?? text)));
      const content = JSON.stringify(values);
      let key = byValues.get(content);
      if (key === undefined) {
        if (variables.length >= MAX_LANGUAGE_VARIABLES) {
          full++;
          return undefined;
        }
        const name = free(nameOf(), takenNames);
        key = `language:${name}`;
        variables.push({
          key,
          name,
          collection: "language",
          type: "STRING",
          values,
          description: `From the page in ${names.join(", ")}`,
          scopes: ["TEXT_CONTENT"],
        });
        byValues.set(content, key);
      }
      return key;
    };
    for (const op of ops) {
      if (op.op === "text") {
        // A main's text is its first occurrence's, with the component key before its id; it is
        // named where that occurrence's instance sits on the page.
        const root = rootOf(op, byId);
        const prefix = root?.op === "frame" && root.component ? `${root.component.key}/` : "";
        const id = op.id.startsWith(prefix) ? op.id.slice(prefix.length) : op.id;
        const placed = root && prefix ? { ...op, parent: root.id.slice(prefix.length) } : op;
        const key = bind(id, op.text, () => variableNameOf(placed, byId));
        if (key) op.textKey = key;
      } else if (op.op === "instance") {
        for (const over of op.overrides) {
          if (over.kind !== "text" || over.source === undefined) continue;
          const key = bind(over.source, over.text, () => {
            const main = textAt(op.key, over.path, pool);
            return variableNameOf({ ...(main ?? { name: "Text" }), parent: op.id } as TextOp, byId);
          });
          if (key) over.textKey = key;
        }
      }
    }
    for (const [id, found] of texts) {
      if (reached.has(id)) continue;
      if (found.mixed) mixed++;
      else repeated++;
    }
  }
  const responsive = made.draft && finishResponsive(made.draft, plans);
  dropSources([...plans, { ops: components }]);
  for (const { ops } of [...plans, { ops: components }]) dropKeys(ops);

  for (const [l, count] of counts.entries()) {
    const name = names[l];
    if (count.onlyOther > 0) {
      report.push(
        textsLine(
          count.onlyOther,
          `exists only in ${name} and wasn't added.`,
          `exist only in ${name} and weren't added.`
        )
      );
    }
    if (count.onlyBase > 0) {
      report.push(
        textsLine(
          count.onlyBase,
          `has no ${name} version and stays in ${base}.`,
          `have no ${name} version and stay in ${base}.`
        )
      );
    }
  }
  if (mixed > 0) {
    report.push(
      textsLine(mixed, `with mixed styles stays in ${base}.`, `with mixed styles stay in ${base}.`)
    );
  }
  if (repeated > 0) {
    report.push(
      textsLine(
        repeated,
        `in a repeated part stays in ${base}.`,
        `in repeated parts stay in ${base}.`
      )
    );
  }
  if (full > 0) {
    report.push(
      textsLine(
        full,
        `stays in ${base}: the Language collection is full.`,
        `stay in ${base}: the Language collection is full.`
      )
    );
  }

  // The collection exists once a text binds; it goes before Theme, as do its variables.
  const { layers } = set;
  if (variables.length > 0) {
    const beforeTheme = (at: number, length: number) => (at < 0 ? length : at);
    const { collections, variables: all } = layers;
    collections.splice(
      beforeTheme(
        collections.findIndex((c) => c.kind === "theme"),
        collections.length
      ),
      0,
      { kind: "language", name: COLLECTION_NAMES.language, modes: names }
    );
    all.splice(
      beforeTheme(
        all.findIndex((v) => v.collection === "theme"),
        all.length
      ),
      0,
      ...variables
    );
  }

  return {
    layers,
    plans,
    frames,
    components,
    sets,
    plain,
    report,
    ...(responsive ? { responsive } : {}),
  };
}

/** A deep copy of `value` with every string `map` holds renamed: a page's variable and style keys. */
function renamed<T>(value: T, map: Map<string, string>): T {
  if (map.size === 0) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return map.get(v) ?? v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object" && !(v instanceof Map) && !(v instanceof Set)) {
      const out: Record<string, unknown> = {};
      for (const [field, inner] of Object.entries(v)) out[field] = walk(inner);
      return out;
    }
    return v;
  };
  return walk(value) as T;
}

/** The most variables a site's file holds: Figma allows 5,000 in one collection. */
const SITE_MAX_VARIABLES = 4000;

/** How many variables a site of `pages` pages may make: what each page may, up to the site's most. */
export function siteVariableBudget(pages: number): number {
  return Math.min(MAX_VARIABLES * Math.max(1, pages), SITE_MAX_VARIABLES);
}

/** A capture's path, for naming its page in a site's report. */
function pathOf(capture: Capture | undefined): string {
  try {
    return capture ? new URL(capture.source.url).pathname : "";
  } catch {
    return "";
  }
}

/**
 * A site: every page merged as it would be alone, so each page's frames hold its own values; then
 * one set of variables and text styles for them all, joined by name and value, a name that holds
 * other values on another page numbered on; then the named components shared across every page as
 * across one page's devices, and a responsive frame per page.
 */
function mergeSite(entries: DeviceEntry[], pageOf: number[], options: MergeOptions): DeviceMerge {
  if (entries.some((e) => e.components === undefined && namesComponents(e.capture))) {
    throw new Error("A device entry whose capture names components needs its component input.");
  }
  const count = Math.max(0, ...pageOf) + 1;
  const at = Array.from({ length: count }, (_, p) =>
    entries.flatMap((_, i) => (pageOf[i] === p ? [i] : []))
  );
  const alone: MergeOptions = { ...(options.leftOut ? { leftOut: options.leftOut } : {}) };
  const sets = at.map((idx) =>
    idx.length > 0
      ? mergeSet(
          idx.map((i) => entries[i] as DeviceEntry),
          alone
        )
      : undefined
  );
  const first = sets.find((s): s is SetMerge => s !== undefined);
  if (!first) throw new Error("A site needs a page.");

  // ---------- One set of collections: each kind's modes as the pages have them, first page first.

  const modes = new Map<PlanCollectionKind, string[]>();
  for (const set of sets) {
    for (const c of set?.layers.collections ?? []) {
      const known = modes.get(c.kind) ?? [];
      for (const m of c.modes) if (!known.includes(m)) known.push(m);
      modes.set(c.kind, known);
    }
  }
  const bpModes = modes.get("breakpoint") ?? [];
  const priority = first.layers.collections.find((c) => c.kind === "breakpoint")?.priority;

  const out: PlanVariable[] = [];
  const names = new Map<PlanCollectionKind, Set<string>>();
  const namesOf = (kind: PlanCollectionKind) => {
    const known = names.get(kind) ?? new Set<string>();
    names.set(kind, known);
    return known;
  };
  const keys = new Set<string>();
  const byContent = new Map<string, string>();
  /** Per page, its variable and text style keys that the site holds under another key. */
  const remaps = sets.map(() => new Map<string, string>());
  for (const [p, set] of sets.entries()) {
    if (!set) continue;
    const own = new Map(set.layers.variables.map((v) => [v.key, v]));
    const pageModes = (kind: PlanCollectionKind) =>
      set.layers.collections.find((c) => c.kind === kind)?.modes ?? [];
    const placed = new Map<string, string>();
    const place = (v: PlanVariable, depth = 0): string => {
      const done = placed.get(v.key);
      if (done) return done;
      const mine = pageModes(v.collection);
      const all = modes.get(v.collection) ?? mine;
      const values = (all.length > 0 ? all : [""]).map((mode) => {
        const index = mine.indexOf(mode);
        const value = (v.values[index >= 0 ? index : 0] ?? v.values[0]) as PlanVarValue;
        if (!isAlias(value)) return value;
        const target = own.get(value.alias);
        return target && depth < 32 ? { alias: place(target, depth + 1) } : value;
      });
      const content = `${v.collection}|${v.name}|${JSON.stringify(values)}`;
      const known = byContent.get(content);
      if (known) {
        placed.set(v.key, known);
        return known;
      }
      const name = free(v.name, namesOf(v.collection));
      let key = name === v.name && !keys.has(v.key) ? v.key : `${v.collection}:${name}`;
      for (let n = 2; keys.has(key); n++) key = `${v.collection}:${name}~${n}`;
      keys.add(key);
      out.push({ ...v, key, name, values });
      byContent.set(content, key);
      placed.set(v.key, key);
      return key;
    };
    for (const v of set.layers.variables) place(v);
    for (const [from, to] of placed) if (from !== to) remaps[p]?.set(from, to);
  }

  // ---------- Text styles: one per name and look; another page's look under its name, numbered.

  const styles: PlanTextStyle[] = [];
  const styleNames = new Set<string>();
  const styleKeys = new Set<string>();
  const styleByContent = new Map<string, string>();
  for (const [p, set] of sets.entries()) {
    const map = remaps[p] as Map<string, string>;
    for (const style of set?.plans[0]?.tokens.textStyles ?? []) {
      const copy = renamed(structuredClone(style), map);
      const { key: _key, name: _name, ...look } = copy;
      const content = `${style.name}|${JSON.stringify(look)}`;
      const known = styleByContent.get(content);
      if (known) {
        if (known !== style.key) map.set(style.key, known);
        continue;
      }
      copy.name = free(style.name, styleNames);
      let key = style.key;
      for (let n = 2; styleKeys.has(key); n++) key = `${style.key}~${n}`;
      styleKeys.add(key);
      copy.key = key;
      if (key !== style.key) map.set(style.key, key);
      styleByContent.set(content, key);
      styles.push(copy);
    }
  }

  const effectStyles: PlanLayers["effectStyles"] = [];
  const gradientStyles: PlanLayers["gradientStyles"] = [];
  const styleColors = new Map<string, NonNullable<PlanLayers["styleColors"]>[number]>();
  const inferred = new Set<string>();
  for (const [p, set] of sets.entries()) {
    if (!set) continue;
    const map = remaps[p] as Map<string, string>;
    for (const style of set.layers.effectStyles) {
      if (!effectStyles.some((s) => s.key === style.key)) effectStyles.push(renamed(style, map));
    }
    for (const style of set.layers.gradientStyles) {
      if (!gradientStyles.some((s) => s.key === style.key))
        gradientStyles.push(renamed(style, map));
    }
    for (const color of set.layers.styleColors ?? []) {
      const known = styleColors.get(color.key);
      styleColors.set(color.key, known ? { ...known, uses: known.uses + color.uses } : color);
    }
    for (const name of set.layers.notes.inferred) inferred.add(name);
  }

  const collectionsOf = (): PlanCollection[] =>
    COLLECTION_ORDER.filter(
      (kind) => kind === "theme" || out.some((v) => v.collection === kind)
    ).map((kind) => ({
      kind,
      name: COLLECTION_NAMES[kind],
      modes: modes.get(kind) ?? [kind === "theme" ? THEME_MODE : BASE_MODE],
      ...(kind === "breakpoint" && priority ? { priority } : {}),
    }));
  const layers: PlanLayers = {
    ...first.layers,
    modes: modes.get("colorMode") ?? first.layers.modes,
    collections: collectionsOf(),
    variables: orderVariables(out, bpModes),
    effectStyles,
    gradientStyles,
    ...(styleColors.size > 0 ? { styleColors: [...styleColors.values()] } : {}),
    notes: { ...first.layers.notes, inferred: [...inferred] },
  };
  const refresh = () => {
    layers.variables = orderVariables(out, bpModes);
    layers.collections = collectionsOf();
  };
  const add = (v: PlanVariable) => {
    keys.add(v.key);
    out.push(v);
  };

  // ---------- Every page's plans and component inputs, keyed into the site's layers.

  const plans: LayerPlan[] = [];
  const inputs: (ComponentInput | undefined)[] = [];
  const rangeAt: number[] = [];
  const frames: DeviceFrame[] = [];
  for (const [p, set] of sets.entries()) {
    if (!set) continue;
    const map = remaps[p] as Map<string, string>;
    for (const [k, i] of (at[p] as number[]).entries()) {
      const plan = set.plans[k] as LayerPlan;
      plans[i] = {
        ...plan,
        ops: renamed(plan.ops, map),
        tokens: { ...plan.tokens, textStyles: styles, layers },
      };
      const input = set.inputs[k];
      inputs[i] = input && {
        ...input,
        ops: renamed(input.ops, map),
        ...(input.hovers
          ? {
              hovers: new Map([...input.hovers].map(([id, patch]) => [id, renamed(patch, map)])),
            }
          : {}),
      };
      const range = set.ranges[set.rangeAt[k] ?? -1];
      rangeAt[i] = range ? bpModes.indexOf(range.name) : -1;
    }
    for (const f of set.frames) frames.push({ ...f, index: at[p]?.[f.index] as number, page: p });
  }

  // ---------- The parts every page repeats: named as the page's code names its components, so
  // they are shared sets too, an instance on each page and device.

  // The inputs as they were before site parts were named: the responsive frame is planned from
  // these, so it keeps plain layers where the device frames hold site components.
  const baseInputs = [...inputs];
  const siteAt: number[] = [];
  const siteEntries: SiteEntry[] = [];
  for (const f of frames) {
    const input = inputs[f.index];
    if (!input || !isDevice(entries[f.index] as DeviceEntry)) continue;
    siteAt.push(f.index);
    siteEntries.push({
      ops: input.ops,
      named: input.named,
      tags: input.tags,
      page: f.page ?? 0,
      device: f.device,
    });
  }
  const siteParts = siteEntries.length > 1 ? findSiteParts(siteEntries) : null;
  for (const [k, more] of siteParts?.named ?? []) {
    const i = siteAt[k] as number;
    const input = inputs[i] as ComponentInput;
    inputs[i] = { ...input, named: new Map([...input.named, ...more]) };
  }
  const siteNames = new Set(siteParts?.parts.map((p) => p.name) ?? []);
  const siteLines: string[] = [];
  if (siteParts && siteParts.parts.length > 0) {
    siteLines.push(
      `Site components: ${siteParts.parts.map((p) => `${p.name} (${p.pages} pages)`).join(", ")}.`
    );
    for (const p of siteParts.parts) {
      if (p.byDevice)
        siteLines.push(`${p.name}: a variant per device (its layout changes between them).`);
    }
  }

  // ---------- Components across every page, sizes bound by breakpoint in the site's layers.

  const room = () => siteVariableBudget(count) - out.length;
  const sizeRoom = () =>
    bpModes.length < 2 ? 0 : Math.max(0, Math.floor(room() / (bpModes.length + 2)));
  const bindSize = (name: string, perMode: number[], description: string): string | null => {
    if (sizeRoom() < 1) return null;
    const themeName = free(name, namesOf("theme"));
    const aliases = perMode.map((value, m) => {
      const raw = free(`${bpModes[m]}/${themeName}`, namesOf("spacing"));
      const key = `spacing:${raw}`;
      add({
        key,
        name: raw,
        collection: "spacing",
        type: "FLOAT",
        values: [value],
        description: `${description} (${bpModes[m]})`,
        scopes: LENGTH_SCOPES,
      });
      return { alias: key };
    });
    const bpName = free(themeName, namesOf("breakpoint"));
    const bpKey = `breakpoint:${bpName}`;
    add({
      key: bpKey,
      name: bpName,
      collection: "breakpoint",
      type: "FLOAT",
      values: aliases,
      description: "Differs by breakpoint",
      scopes: LENGTH_SCOPES,
    });
    const key = `theme:${themeName}`;
    add({
      key,
      name: themeName,
      collection: "theme",
      type: "FLOAT",
      values: [{ alias: bpKey }],
      description: `Final theme token; source: ${COLLECTION_NAMES.breakpoint}`,
      scopes: LENGTH_SCOPES,
    });
    refresh();
    return key;
  };
  const widths = entries.map(widthOf);
  const framed = entries.map(isDevice);
  // A size bound once is the same variable when asked again, as the responsive frame's run does.
  const boundSizes = new Map<string, string | null>();
  const bindOnce = (name: string, perMode: number[], description: string): string | null => {
    const id = `${name}\0${JSON.stringify(perMode)}`;
    if (boundSizes.has(id)) return boundSizes.get(id) ?? null;
    const key = bindSize(name, perMode, description);
    boundSizes.set(id, key);
    return key;
  };
  const sizing = { rangeAt, modes: bpModes.length, sizeRoom, bindSize: bindOnce };
  const shared = shareComponents(
    plans,
    inputs,
    entries.map(() => true),
    widths,
    framed,
    sizing,
    framed.map((f) => !f),
    siteNames
  );
  // Without site parts, for the responsive frames: their instances would differ by breakpoint.
  const plainShared =
    siteNames.size > 0 && options.responsive
      ? shareComponents(
          plans,
          baseInputs,
          entries.map(() => true),
          widths,
          framed,
          sizing,
          framed.map((f) => !f)
        )
      : shared;

  // ---------- A responsive frame per page, its Breakpoint variables shared by name and value.

  const addVariables = (variables: PlanVariable[]): boolean => {
    if (bpModes.length < 1 || room() < variables.length) return false;
    for (const v of variables) add(v);
    refresh();
    return true;
  };
  const taken = new Set<string>();
  const added = new Map<string, string>();
  const responsiveLines: string[] = [];
  const drafts = at.map((idx, page) => {
    if (!options.responsive || idx.length === 0) return undefined;
    const ownRanges = bpModes.map((name, m) => {
      const inIt = idx
        .filter((i) => rangeAt[i] === m)
        .sort((a, b) => (widths[b] ?? 0) - (widths[a] ?? 0) || a - b);
      return { name, owner: inIt[0] ?? (idx[0] as number) };
    });
    const renames = new Map<string, string>();
    const addShared = (variables: PlanVariable[]): boolean => {
      const fresh: PlanVariable[] = [];
      const mine = new Map<string, string>();
      for (const v of variables) {
        const values = JSON.stringify(v.values);
        const known = added.get(v.key);
        if (known === values) continue;
        if (known === undefined && !keys.has(v.key)) {
          mine.set(v.key, values);
          fresh.push(v);
          continue;
        }
        let n = 2;
        while (added.has(`${v.key}-${n}`) || keys.has(`${v.key}-${n}`)) n++;
        const key = `${v.key}-${n}`;
        mine.set(key, values);
        renames.set(v.key, key);
        fresh.push({ ...v, key, name: `${v.name}-${n}` });
      }
      if (!addVariables(fresh)) return false;
      for (const [key, values] of mine) added.set(key, values);
      return true;
    };
    const made = draftResponsive(
      entries,
      ownRanges,
      (i) => plainShared.pages.get(i) ?? baseInputs[i]?.ops ?? plainPage(plans[i]),
      (i) => baseInputs[i]?.ops,
      shared.switches,
      addShared,
      () => Math.max(0, room() - FRAME_VARIABLES),
      taken
    );
    if (made.draft && renames.size > 0) {
      made.draft.frame.ops = renamed(made.draft.frame.ops, renames);
    }
    const path = page === 0 ? "" : pathOf(entries[idx[0] as number]?.capture);
    responsiveLines.push(...made.lines.map((line) => (path ? `${path}: ${line}` : line)));
    return made.draft;
  });
  const responsivePages = drafts.map((d) => d && finishResponsive(d, shared.plans));
  dropSources([...shared.plans, { ops: shared.components }]);
  for (const { ops } of [...shared.plans, { ops: shared.components }]) dropKeys(ops);

  // A page's own lines, said once; a later page's that differ name its path.
  const report = [...first.report];
  for (const [p, set] of sets.entries()) {
    if (!set || set === first) continue;
    const path = pathOf(entries[at[p]?.[0] as number]?.capture);
    for (const line of set.report) if (!report.includes(line)) report.push(`${path}: ${line}`);
  }
  report.push(...shared.lines, ...siteLines, ...responsiveLines);
  return {
    layers,
    plans: shared.plans,
    frames,
    components: shared.components,
    sets: shared.sets,
    plain: shared.plain,
    report,
    responsivePages,
    ...(siteNames.size > 0 ? { siteParts: [...siteNames] } : {}),
  };
}
