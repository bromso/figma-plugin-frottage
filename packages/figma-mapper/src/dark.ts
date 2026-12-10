import type { Capture, CaptureNode } from "@repo/capture-schema";
import { COLOR_SCOPES } from "./catalogue";
import { type HoverPatch, STATES, type StatePatches, statePatches } from "./hover";
import type { PlanOptions } from "./options";
import type { LayerPlan, PlanLayers, PlanOp, PlanRgb, PlanVariable, PlanVarValue } from "./plan";

type Rgba = PlanRgb & { a: number };
type Kind = "fill" | "stroke" | "text";

/** How close two colours are to be one: 8-bit rounding, alpha included. */
const EPSILON = 1.5 / 255;
/** How close two opacities are to be one. */
const OPACITY_EPSILON = 0.01;
/** The most variables one pairing makes; the rest of the differences keep their Light look. */
export const MAX_PAIR_VARIABLES = 400;

/** A colour as `#rrggbb`, with `aa` when not opaque. */
const hex = ({ r, g, b, a }: Rgba) => {
  const two = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `${two(r)}${two(g)}${two(b)}${a < 1 ? two(a) : ""}`;
};

const near = (a: Rgba, b: Rgba) =>
  Math.abs(a.r - b.r) <= EPSILON &&
  Math.abs(a.g - b.g) <= EPSILON &&
  Math.abs(a.b - b.b) <= EPSILON &&
  Math.abs(a.a - b.a) <= EPSILON;

/** Each capture node's key, by node id. */
export function keysOf(root: CaptureNode): Map<string, string> {
  const out = new Map<string, string>();
  const stack: CaptureNode[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.key !== undefined) out.set(node.id, node.key);
    if ("children" in node) stack.push(...node.children);
  }
  return out;
}

/** Each capture node, by id. */
function nodesOf(root: CaptureNode): Map<string, CaptureNode> {
  const out = new Map<string, CaptureNode>();
  const stack: CaptureNode[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    out.set(node.id, node);
    if ("children" in node) stack.push(...node.children);
  }
  return out;
}

/** The `filter-on-leaf` warnings that name an inversion, as the walker counts them. */
function inversions(capture: Capture): number {
  let n = 0;
  for (const w of capture.warnings) {
    if (w.code !== "filter-on-leaf" || !/invert/.test(w.detail ?? "")) continue;
    const times = /\((\d+) times\)/.exec(w.detail ?? "");
    n += times ? Number(times[1]) : 1;
  }
  return n;
}

export type PairResult = {
  /** Layers only the Dark capture has, added hidden in Light: their fonts go in the plan. */
  added: PlanOp[];
  /** The images the added layers show, whose bytes the import must send. */
  hashes: string[];
  /**
   * Gives the colours each state patch paints a Dark value, as the layers' own: a fill, stroke or
   * text colour that differs in the Dark capture's same state (or its resting look, where Dark has
   * no rule for the state) binds to a pair token. Called with the Light plan's patches, by op id,
   * once the patches are made; it reports what it did.
   */
  states: (patches: Map<string, StatePatches>) => void;
};

/**
 * Lays a capture's Dark twin on its ops, which are the Light ones: each colour, opacity and
 * visibility that differs in Dark binds to a token whose Light and Dark values are both right, an
 * existing one if any, else a new Theme token aliasing a new Color Mode variable, which layers of
 * the same pair share. A layer only in Dark is added, hidden in Light. Runs after the layered
 * tokens are made and before components are found, so occurrences that differ alike still join.
 *
 * `mapDark` plans the Dark capture's own layers, as plain ops with their element keys.
 */
export function pairTheme(
  ops: PlanOp[],
  light: Capture,
  dark: Capture,
  layers: PlanLayers,
  mapDark: (capture: Capture) => LayerPlan,
  warn: (line: string) => void
): PairResult {
  const result: PairResult = { added: [], hashes: [], states: () => {} };
  const darkPlan = mapDark(dark);
  const darkByKey = new Map<string, PlanOp>();
  for (const op of darkPlan.ops) if (op.nodeKey !== undefined) darkByKey.set(op.nodeKey, op);
  const lightKeys = keysOf(light.root);

  // ---------- Color Mode with Light and Dark
  let colorMode = layers.collections.find((c) => c.kind === "colorMode");
  if (!colorMode) {
    colorMode = { kind: "colorMode", name: "Color Mode", modes: ["Light", "Dark"] };
    const theme = layers.collections.findIndex((c) => c.kind === "theme");
    layers.collections.splice(theme < 0 ? layers.collections.length : theme, 0, colorMode);
  }
  for (const mode of ["Light", "Dark"]) {
    if (colorMode.modes.includes(mode)) continue;
    colorMode.modes.push(mode);
    // A mode added to the collection takes Light's value in every variable it holds.
    for (const v of layers.variables) {
      if (v.collection === "colorMode") v.values.push(v.values[0] as PlanVarValue);
    }
  }
  layers.modes = [...colorMode.modes];
  const lightAt = colorMode.modes.indexOf("Light");
  const darkAt = colorMode.modes.indexOf("Dark");

  const byKey = new Map(layers.variables.map((v) => [v.key, v]));
  const modeIndex = (v: PlanVariable, mode: "Light" | "Dark") =>
    v.collection === "colorMode" ? (mode === "Light" ? lightAt : darkAt) : 0;
  /** A variable's value in a mode, through its aliases. */
  const resolve = (key: string, mode: "Light" | "Dark"): PlanVarValue | undefined => {
    let v = byKey.get(key);
    for (let depth = 0; v && depth < 16; depth++) {
      const value = v.values[modeIndex(v, mode)];
      if (value && typeof value === "object" && "alias" in value) {
        v = byKey.get(value.alias);
        continue;
      }
      return value;
    }
    return undefined;
  };
  const colourOf = (key: string | undefined, raw: Rgba, mode: "Light" | "Dark"): Rgba => {
    const value = key ? resolve(key, mode) : undefined;
    if (value && typeof value === "object" && "r" in value) {
      return { r: value.r, g: value.g, b: value.b, a: value.a ?? 1 };
    }
    return raw;
  };

  // ---------- Making and finding the pair tokens
  const theme = () => {
    let t = layers.collections.find((c) => c.kind === "theme");
    if (!t) {
      t = { kind: "theme", name: "Theme", modes: ["Default"] };
      layers.collections.push(t);
    }
    return t;
  };
  const taken = new Set(layers.variables.map((v) => v.key));
  const shared = new Map<string, string>();
  let made = 0;
  let capped = 0;
  const add = (v: PlanVariable) => {
    // Grouped by collection, in `collections` order: after the last of its own.
    let at = -1;
    for (let i = 0; i < layers.variables.length; i++) {
      if (layers.variables[i]?.collection === v.collection) at = i;
    }
    layers.variables.splice(at < 0 ? layers.variables.length : at + 1, 0, v);
    byKey.set(v.key, v);
    taken.add(v.key);
  };
  const freeName = (base: string) => {
    let name = base;
    for (let n = 2; taken.has(`theme:${name}`); n++) name = `${base}-${n}`;
    return name;
  };
  /** A Palette variable of exactly this colour, to alias rather than repeat it. */
  const paletteOf = (c: Rgba): string | undefined =>
    layers.variables.find((v) => {
      if (v.collection !== "palette" || v.type !== "COLOR") return false;
      const value = v.values[0];
      return !!value && typeof value === "object" && "r" in value && near(value as Rgba, c);
    })?.key;
  /**
   * The Theme token a pair of values binds to: one this pairing made for the same pair, else a new
   * Theme token aliasing a new Color Mode variable. Null past the cap.
   */
  const pairToken = (
    type: PlanVariable["type"],
    pairKey: string,
    name: string,
    values: [PlanVarValue, PlanVarValue],
    scopes: string[]
  ): string | null => {
    const known = shared.get(pairKey);
    if (known) return known;
    if (made + 2 > MAX_PAIR_VARIABLES) {
      capped++;
      return null;
    }
    // Named by its values, as its Theme token is: the same pair from another page or device is
    // the same variable when they merge, where a count would give each its own.
    const pairName = `pair/${name}`;
    const modeValues = colorMode.modes.map((m) => (m === "Dark" ? values[1] : values[0]));
    add({
      key: `colorMode:${pairName}`,
      name: pairName,
      collection: "colorMode",
      type,
      values: modeValues,
      description: "Light and Dark as the site shows them, from the dark pass",
      scopes: [],
    });
    theme();
    const themeName = freeName(name);
    add({
      key: `theme:${themeName}`,
      name: themeName,
      collection: "theme",
      type,
      values: [{ alias: `colorMode:${pairName}` }],
      description: "Final theme token; source: Color Mode",
      scopes,
    });
    made += 2;
    shared.set(pairKey, `theme:${themeName}`);
    return `theme:${themeName}`;
  };
  /** An existing Theme token whose Light and Dark values are both these, scoped for the property. */
  const existing = (kind: Kind, lightValue: Rgba, darkValue: Rgba): string | undefined =>
    layers.variables.find((v) => {
      if (v.collection !== "theme" || v.type !== "COLOR") return false;
      const fits =
        v.scopes.length === 0 ||
        v.scopes.includes("ALL_SCOPES") ||
        (kind === "text"
          ? v.scopes.includes("TEXT_FILL") || v.scopes.includes("ALL_FILLS")
          : v.scopes.some((x) => x !== "TEXT_FILL"));
      if (!fits) return false;
      const l = resolve(v.key, "Light");
      const d = resolve(v.key, "Dark");
      const rgba = (x: PlanVarValue | undefined) =>
        x && typeof x === "object" && "r" in x
          ? { ...(x as PlanRgb), a: (x as Rgba).a ?? 1 }
          : null;
      const lv = rgba(l);
      const dv = rgba(d);
      return !!lv && !!dv && near(lv, lightValue) && near(dv, darkValue);
    })?.key;

  /** A colour's token in Dark: its own when right, else one whose pair it is. Null when none. */
  let onNew = 0;
  const colour = (
    kind: Kind,
    key: string | undefined,
    raw: Rgba,
    darkRaw: Rgba
  ): string | undefined | null => {
    const lightValue = colourOf(key, raw, "Light");
    if (near(colourOf(key, raw, "Dark"), darkRaw)) return undefined;
    const found = existing(kind, lightValue, darkRaw);
    if (found) return found;
    const alias = (c: Rgba): PlanVarValue => {
      const palette = paletteOf(c);
      return palette ? { alias: palette } : { r: c.r, g: c.g, b: c.b, a: c.a };
    };
    const pairKey = `${kind}|${JSON.stringify(lightValue)}|${JSON.stringify(darkRaw)}`;
    const before = shared.size;
    const token = pairToken(
      "COLOR",
      pairKey,
      // Named by its values, so the same pair on another device is the same token when merged.
      `color/dark/${kind}-${hex(lightValue)}-${hex(darkRaw)}`,
      [alias(lightValue), alias(darkRaw)],
      kind === "text" ? ["TEXT_FILL"] : [...COLOR_SCOPES]
    );
    if (token && shared.size > before) onNew++;
    return token;
  };

  let kept = 0;
  const changed = new Set<string>();
  /** Dark images to add beside the Light ones they replace, once the walk is done. */
  const swaps: { after: PlanOp; copy: PlanOp }[] = [];
  const lightKeyed = new Set<string>();

  for (const op of ops) {
    const key = lightKeys.get(op.id);
    if (key === undefined) continue;
    lightKeyed.add(key);
    const twin = darkByKey.get(key);
    // What it binds to in Dark joins its look: two occurrences alike in Light but not in Dark
    // stay apart, as a token key alone isn't compared.
    const mark = () => {
      changed.add(op.id);
      op.darkLook = JSON.stringify([
        "fills" in op ? op.fills.map((p) => (p.type === "SOLID" ? p.colorKey : null)) : null,
        op.op === "frame" ? (op.strokes?.colorKey ?? null) : null,
        op.op === "text" ? op.runs.map((r) => r.colorKey ?? null) : null,
        op.opacityKey ?? null,
        op.visibleKey ?? null,
      ]);
    };
    if (!twin) {
      // Gone in Dark: shown in Light only.
      if (op.visibleKey) {
        kept++;
        continue;
      }
      const token = pairToken(
        "BOOLEAN",
        "show|true|false",
        "show/dark/light-only",
        [true, false],
        []
      );
      if (token) {
        op.visibleKey = token;
        mark();
      }
      continue;
    }
    // An image the dark page swaps for another: the dark one beside it, each shown in its mode.
    if (op.op === "image" && twin.op === "image" && op.hash !== twin.hash) {
      if (op.visibleKey) {
        kept++;
      } else {
        const lightOnly = pairToken(
          "BOOLEAN",
          "show|true|false",
          "show/dark/light-only",
          [true, false],
          []
        );
        const darkOnly = pairToken(
          "BOOLEAN",
          "show|false|true",
          "show/dark/dark-only",
          [false, true],
          []
        );
        if (lightOnly && darkOnly) {
          op.visibleKey = lightOnly;
          const { nodeKey: _key, ...rest } = twin;
          const copy = {
            ...rest,
            id: `${op.id}~dark`,
            // Its own key, the same at every width, so the device and responsive merges pair it.
            ...(key !== undefined ? { nodeKey: `${key}~dark` } : {}),
            parent: op.parent,
            x: op.x,
            y: op.y,
            w: op.w,
            h: op.h,
            visibleKey: darkOnly,
          } as PlanOp;
          swaps.push({ after: op, copy });
          result.hashes.push(twin.hash);
          mark();
        }
      }
    }
    if (op.op === "frame" && twin.op === "frame") {
      const same =
        op.fills.length === twin.fills.length &&
        op.fills.every((p, i) => p.type === twin.fills[i]?.type);
      // Painted in one theme only: one fill, transparent in the other, as the page shows it.
      const solidOf = (list: typeof op.fills) =>
        list.length === 1 && list[0]?.type === "SOLID" ? list[0] : undefined;
      const darkOnly = op.fills.length === 0 ? solidOf(twin.fills) : undefined;
      const lightOnly = twin.fills.length === 0 ? solidOf(op.fills) : undefined;
      const clear = { r: 0, g: 0, b: 0, a: 0 };
      if (darkOnly) {
        const token = colour("fill", undefined, clear, {
          ...darkOnly.color,
          a: darkOnly.opacity,
        });
        if (token) {
          // At no opacity, so a binding Figma refuses leaves Light as the page has it: clear.
          op.fills = [{ type: "SOLID", color: darkOnly.color, opacity: 0, colorKey: token }];
          mark();
        }
      } else if (lightOnly && lightOnly.type === "SOLID") {
        const token = colour(
          "fill",
          lightOnly.colorKey,
          { ...lightOnly.color, a: lightOnly.opacity },
          clear
        );
        if (token) {
          lightOnly.colorKey = token;
          mark();
        }
      }
      if (same) {
        op.fills.forEach((paint, i) => {
          const other = twin.fills[i];
          // A gradient's stops each take their pair; one that changes in Dark leaves its paint
          // style, which holds Light's stops only.
          if (
            paint.type !== "SOLID" &&
            paint.type !== "IMAGE" &&
            other?.type === paint.type &&
            paint.stops.length === other.stops.length
          ) {
            let changedStops = false;
            paint.stops.forEach((stop, at) => {
              const dark = other.stops[at];
              if (!dark) return;
              const token = colour("fill", stop.colorKey, stop.color, dark.color);
              if (token) {
                stop.colorKey = token;
                changedStops = true;
              }
            });
            if (changedStops) {
              delete paint.gradientStyleKey;
              mark();
            }
            return;
          }
          if (paint.type !== "SOLID" || other?.type !== "SOLID") return;
          const token = colour(
            "fill",
            paint.colorKey,
            { ...paint.color, a: paint.opacity },
            { ...other.color, a: other.opacity }
          );
          if (token) {
            paint.colorKey = token;
            mark();
          }
        });
      }
      if (op.strokes && twin.strokes) {
        const token = colour(
          "stroke",
          op.strokes.colorKey,
          { ...op.strokes.color, a: op.strokes.opacity },
          { ...twin.strokes.color, a: twin.strokes.opacity }
        );
        if (token) {
          op.strokes.colorKey = token;
          mark();
        }
      }
    }
    if (op.op === "text" && twin.op === "text" && op.text === twin.text) {
      if (op.runs.length === twin.runs.length) {
        op.runs.forEach((run, i) => {
          const other = twin.runs[i];
          if (!other) return;
          const token = colour(
            "text",
            run.colorKey,
            { ...run.color, a: run.opacity },
            { ...other.color, a: other.opacity }
          );
          if (token) {
            run.colorKey = token;
            mark();
          }
        });
      }
    }
    if (
      "opacity" in op &&
      "opacity" in twin &&
      Math.abs(op.opacity - twin.opacity) > OPACITY_EPSILON
    ) {
      const token = pairToken(
        "FLOAT",
        `opacity|${op.opacity}|${twin.opacity}`,
        `opacity/dark/${Math.round(op.opacity * 100)}-${Math.round(twin.opacity * 100)}`,
        // Measured in Figma: a number bound to a layer's opacity is read as a percentage.
        [op.opacity * 100, twin.opacity * 100],
        ["OPACITY"]
      );
      if (token) {
        op.opacityKey = token;
        mark();
      }
    }
  }

  for (const { after, copy } of swaps) {
    ops.splice(ops.indexOf(after) + 1, 0, copy);
    const parent = ops.find((o) => o.id === copy.parent);
    if (parent?.op === "frame") parent.childCount += 1;
    result.added.push(copy);
  }

  // ---------- Layers only in Dark: added, hidden in Light, after their parent's last child
  const opOfKey = new Map<string, PlanOp>();
  for (const op of ops) {
    const key = lightKeys.get(op.id);
    if (key !== undefined) opOfKey.set(key, op);
  }
  const darkById = new Map(darkPlan.ops.map((op) => [op.id, op]));
  for (const op of darkPlan.ops) {
    if (op.nodeKey === undefined || lightKeyed.has(op.nodeKey) || op.parent === null) continue;
    const parent = darkById.get(op.parent);
    const into = parent?.nodeKey !== undefined ? opOfKey.get(parent.nodeKey) : undefined;
    // Only the top of such a subtree, under a layer Light has.
    if (!into || into.op !== "frame") continue;
    const subtree = [op, ...descendants(darkPlan.ops, op.id)];
    const token = pairToken("BOOLEAN", "show|false|true", "show/dark/dark-only", [false, true], []);
    if (!token) continue;
    // Its images' bytes are in the file with the pair's: the import sends them.
    for (const o of subtree) {
      if (o.op === "image") result.hashes.push(o.hash);
      if (o.op === "frame") {
        for (const p of o.fills) if (p.type === "IMAGE") result.hashes.push(p.hash);
      }
    }
    const rename = (id: string) => `${id}~dark`;
    const copies = subtree.map((o): PlanOp => {
      const { nodeKey: _key, ...rest } = o;
      return {
        ...rest,
        id: rename(o.id),
        parent: o.id === op.id ? into.id : rename(o.parent as string),
      } as PlanOp;
    });
    (copies[0] as PlanOp).visibleKey = token;
    // After the parent's last descendant, so it is its last child.
    const last = [into, ...descendants(ops, into.id)].at(-1) as PlanOp;
    ops.splice(ops.indexOf(last) + 1, 0, ...copies);
    into.childCount += 1;
    result.added.push(...copies);
    changed.add(copies[0]?.id as string);
  }

  if (changed.size > 0) {
    warn(
      `Dark mode: ${changed.size} layer${changed.size === 1 ? " follows" : "s follow"} it, ${onNew} on new variables.`
    );
  }
  if (result.added.length > 0) {
    const n = result.added.filter((o) => o.visibleKey).length;
    warn(
      `${n} layer${n === 1 ? "" : "s"} only in Dark ${n === 1 ? "was" : "were"} added, hidden in Light.`
    );
  }
  if (kept > 0) {
    warn(
      `${kept} layer${kept === 1 ? "" : "s"} hidden in Dark ${kept === 1 ? "keeps its" : "keep their"} breakpoint switch and show${kept === 1 ? "s" : ""} in Dark too.`
    );
  }
  if (capped > 0) {
    warn(
      `${capped} dark-mode difference${capped === 1 ? "" : "s"} couldn't get a variable and keep${capped === 1 ? "s" : ""} the Light look.`
    );
  }
  result.states = (patches) => {
    const darkPatches = statePatches(dark.root, darkPlan.ops);
    const lightNodes = nodesOf(light.root);
    const darkNodes = nodesOf(dark.root);
    const byId = new Map(ops.map((op) => [op.id, op]));
    const cappedBefore = capped;
    let followed = 0;
    for (const [id, own] of patches) {
      const op = byId.get(id);
      const key = lightKeys.get(id);
      const twin = key === undefined ? undefined : darkByKey.get(key);
      if (!op || !twin) continue;
      const theirs = darkPatches.get(twin.id) ?? {};
      for (const state of STATES) {
        const patch = own[state];
        if (!patch) continue;
        const other = theirs[state];
        let follows = false;
        // What the state looks like on each page, as captured. Without a Dark look for it (the
        // walk ran out of time, or found no rule), the Light binding stays: a token such as
        // `hover:bg-accent` is often right in Dark already.
        const lightNode = lightNodes.get(id);
        const darkNode = darkNodes.get(twin.id);
        const look = lightNode?.kind === "element" ? lightNode.states?.[state] : undefined;
        const darkLook = darkNode?.kind === "element" ? darkNode.states?.[state] : undefined;
        const first = patch.fills?.[0];
        if (
          darkNode?.kind === "element" &&
          darkLook &&
          look?.backgroundColor &&
          look.backgroundColor.a > 0 &&
          first?.type === "SOLID" &&
          patch.fills
        ) {
          // The state's background is the lowest fill. In Dark it may be clear, which is a value.
          const d = darkLook.backgroundColor ?? darkNode.style.backgroundColor;
          const token = colour("fill", first.colorKey, { ...first.color, a: first.opacity }, d);
          if (token) {
            patch.fills = [{ ...first, colorKey: token }, ...patch.fills.slice(1)];
            follows = true;
          }
        }
        if (patch.strokeColor && darkLook && twin.op === "frame") {
          const d =
            darkLook.borderColor ??
            (twin.strokes ? { ...twin.strokes.color, a: twin.strokes.opacity } : undefined);
          const token = d ? colour("stroke", undefined, patch.strokeColor, d) : undefined;
          if (token) {
            patch.strokeColorKey = token;
            follows = true;
          }
        }
        // A text's state colour is inherited, one for all its ranges: Dark's own when it has one.
        const darkText = other?.textColor;
        if (
          patch.textColor &&
          darkText &&
          op.op === "text" &&
          twin.op === "text" &&
          op.text === twin.text
        ) {
          const token = colour("text", undefined, patch.textColor, darkText);
          if (token) {
            patch.textColorKey = token;
            follows = true;
          }
        }
        // A focus ring: its colour pairs as a stroke's does.
        if (patch.outline && darkLook?.outline) {
          const token = colour("stroke", undefined, patch.outline.color, darkLook.outline.color);
          if (token) {
            patch.outlineColorKey = token;
            follows = true;
          }
        }
        if (follows) followed++;
      }
    }
    // A state only the dark page has rules for: in Light it looks as the layer rests, in Dark as
    // the dark page shows it.
    const lightOfKey = new Map<string, PlanOp>();
    for (const op of ops) {
      const key = lightKeys.get(op.id);
      if (key !== undefined) lightOfKey.set(key, op);
    }
    const darkOps = new Map(darkPlan.ops.map((o) => [o.id, o]));
    for (const [darkId, theirs] of darkPatches) {
      const twin = darkOps.get(darkId);
      const op = twin?.nodeKey !== undefined ? lightOfKey.get(twin.nodeKey) : undefined;
      if (!op || !twin) continue;
      for (const state of STATES) {
        const other = theirs[state];
        if (!other || patches.get(op.id)?.[state]) continue;
        const patch: HoverPatch = {};
        const darkBg = other.fills?.[0];
        if (op.op === "frame" && darkBg?.type === "SOLID") {
          const rest = op.fills[0];
          const clear = { r: 0, g: 0, b: 0, a: 0 };
          const lightValue = rest?.type === "SOLID" ? { ...rest.color, a: rest.opacity } : clear;
          const token = colour(
            "fill",
            rest?.type === "SOLID" ? rest.colorKey : undefined,
            lightValue,
            { ...darkBg.color, a: darkBg.opacity }
          );
          if (token) {
            patch.fills =
              rest?.type === "SOLID"
                ? [{ ...rest, colorKey: token }, ...op.fills.slice(1)]
                : [
                    // At no opacity, so a refused binding leaves Light as it rests: clear.
                    { type: "SOLID", color: darkBg.color, opacity: 0, colorKey: token },
                    ...op.fills,
                  ];
          }
        }
        if (other.strokeColor && op.op === "frame" && op.strokes) {
          const lightValue = { ...op.strokes.color, a: op.strokes.opacity };
          const token = colour("stroke", op.strokes.colorKey, lightValue, other.strokeColor);
          if (token) {
            patch.strokeColor = lightValue;
            patch.strokeColorKey = token;
          }
        }
        if (
          other.textColor &&
          op.op === "text" &&
          twin.op === "text" &&
          op.text === twin.text &&
          op.runs[0]
        ) {
          const run = op.runs[0];
          const lightValue = { ...run.color, a: run.opacity };
          const token = colour("text", run.colorKey, lightValue, other.textColor);
          if (token) {
            patch.textColor = lightValue;
            patch.textColorKey = token;
            patch.resting = lightValue;
            patch.ranges = [[0, op.text.length]];
          }
        }
        if (Object.keys(patch).length === 0) continue;
        patches.set(op.id, { ...patches.get(op.id), [state]: patch });
        followed++;
      }
    }
    if (followed > 0) {
      warn(
        `Dark mode: ${followed} state colour${followed === 1 ? " follows" : "s follow"} it (hover, focus or disabled).`
      );
    }
    const over = capped - cappedBefore;
    if (over > 0) {
      warn(
        `${over} dark-mode state colour${over === 1 ? "" : "s"} couldn't get a variable and keep${over === 1 ? "s" : ""} the Light look.`
      );
    }
  };

  const inverted = Math.max(0, inversions(dark) - inversions(light));
  if (inverted > 0) {
    warn(
      `${inverted} image${inverted === 1 ? " is" : "s are"} inverted in dark mode, which Figma can't switch by mode; ${inverted === 1 ? "it keeps its" : "they keep their"} Light look.`
    );
  }
  return result;
}

/** Every op below `id`, in order. */
function descendants(ops: PlanOp[], id: string): PlanOp[] {
  const out: PlanOp[] = [];
  const parents = new Set([id]);
  for (const op of ops) {
    if (op.parent !== null && parents.has(op.parent)) {
      out.push(op);
      parents.add(op.id);
    }
  }
  return out;
}

/** The plain options a Dark capture is planned with: its layers and their keys, nothing more. */
export const DARK_OPTIONS = (options: PlanOptions): PlanOptions => ({
  ...options,
  components: false,
  tokens: false,
  layers: false,
  a11y: false,
  links: false,
  hoverComponents: false,
  darkPair: undefined,
});
