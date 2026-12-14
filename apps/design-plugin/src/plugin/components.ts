import type {
  PlanComponentProperty,
  PlanEffect,
  PlanHoverPatch,
  PlanOp,
  PlanPaint,
  PlanPropertyValues,
  PlanRgb,
} from "@repo/figma-mapper";
import { NAMESPACE } from "./tokens";

/**
 * The mains of one import, which live in a section beside the page: a component cannot go inside a
 * component or an instance. Keeps them by key, as `mainComponent` cannot be read under `dynamic-page`.
 */

const SECTION_GAP = 200;
const PADDING = 40;
const GAP = 40;
const WRAP_AT = 1600;
/** Between the variants of a set. */
const VARIANT_GAP = 24;
/** The shared plugin data key that marks a set as Tracer's: `<host>#component:<Name>`. */
export const COMPONENT_KEY = "component";

/** What a definition's root says about the component it makes. */
export type Definition = NonNullable<Extract<PlanOp, { op: "frame" }>["component"]>;
type Values = [string, string][];
type Owner = ComponentNode | ComponentSetNode;
/** A layer of a main that takes a property, by the field Figma references it with. */
const FIELDS = { TEXT: "characters", BOOLEAN: "visible", INSTANCE_SWAP: "mainComponent" } as const;

/** How the applier turns plan paint into Figma's, with its tokens bound. */
export type HoverPaint = {
  paints(list: PlanPaint[]): Paint[];
  effects(list: PlanEffect[]): Effect[];
  /** With `colorKey`, bound to that token, as a layer's own fill is. */
  solid(color: PlanRgb, opacity: number, colorKey?: string): SolidPaint;
  /** Puts a variant on the version's mode, as its main is. */
  mode(node: ComponentNode): void;
};

export type ComponentSetOptions = {
  /** Readies the section when it is made, such as a device set's Color Mode. */
  prepare?: (section: SectionNode) => void;
  /** Told of a set already in the file that this import's variants join. */
  reused?: (set: ComponentSetNode) => void;
  /** A main that lost layers, so patches and references by path would land on the wrong ones. */
  isBroken: (key: string) => boolean;
  /** Any main of the import by key, such as the icon a property swaps to. */
  lookup: (key: string) => ComponentNode | undefined;
  /** The page's host, which a set's tag names. */
  host: () => string;
  /** Sets this import made already, as a theme's earlier version: never added to. */
  made: Set<string>;
  /** The section's name, when not `<rootName> components`. */
  sectionName?: string;
  /** Icons kept in another set of the import (the File structure's Icons page), by key. */
  moreIcons?: () => string[];
};

/** A variant set, or a plain component with properties: what is made once its mains are in. */
type Group = {
  name: string;
  /** A set of variants, which is tagged and which a re-import adds to. */
  variants: boolean;
  keys: string[];
  done: boolean;
  /** The set the variants became, or the one already in the file that they joined. */
  set: ComponentSetNode | null;
  /** The set was in the file before this import. */
  existing: boolean;
  /** The variants stayed separate components: Figma wouldn't combine them. */
  separate: boolean;
  /** Some property couldn't be added or set. */
  propertyFailed: boolean;
  /** Some variant couldn't join the set already in the file, and stays in the section. */
  joinFailed: boolean;
  /** The variant property its Hover variants go by. */
  axis: string;
};

/** A variant as it goes into a set: its main or Hover copy, its values and its definition. */
type Member = {
  node: ComponentNode;
  values: Values;
  def: Definition;
  key?: string;
  /** A state copy: the main it was copied from. */
  of?: string;
};

const variantName = (values: Values) => values.map(([k, v]) => `${k}=${v}`).join(", ");
const baseName = (full: string) => full.split("#")[0] as string;

/** A variant name's values, `Size=sm, State=Hover` as `[["Size", "sm"], ["State", "Hover"]]`. */
const valuesOf = (name: string): Values =>
  name.split(",").flatMap((part) => {
    const [key, value] = part.split("=").map((x) => x.trim());
    return key && value !== undefined ? [[key, value] as [string, string]] : [];
  });
/** Values in a fixed order, to compare variants named in another. */
const sameValues = (a: Values, b: Values) =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/** The states a main can have beside Default, in the order the set lists them. */
const STATES = [
  ["hover", "Hover"],
  ["focus", "Focus"],
  ["disabled", "Disabled"],
] as const;
type StateField = (typeof STATES)[number][0];

/** The state axis: `State`, unless the code already gave the set a `State` (Radix `data-state`). */
const hoverAxis = (keys: Iterable<string>) =>
  [...keys].includes("State") ? "Interaction" : "State";

/** A property's name in Figma, which yields to a variant property of the same name. */
const RENAMED: Record<PlanComponentProperty["name"], string> = {
  Label: "Label text",
  Icon: "Icon swap",
  "Show icon": "Show icon toggle",
};
export const propertyName = (name: PlanComponentProperty["name"], variants: Set<string>) =>
  variants.has(name) ? RENAMED[name] : name;

/**
 * Sets an instance's properties by their names in the plan, `Label` for `Label#1:2`, and its
 * variant's values. `lookup` gives an icon's main for a swap. Something Figma refuses is left off;
 * gives false if anything was.
 */
export function setInstanceProperties(
  node: InstanceNode,
  values: PlanPropertyValues,
  variant: Values,
  lookup: (key: string) => ComponentNode | undefined
): boolean {
  const known = node.componentProperties;
  const kinds = Object.entries(known);
  const variants = new Set(kinds.flatMap(([k, p]) => (p.type === "VARIANT" ? [k] : [])));
  const byName = new Map(
    kinds.flatMap(([full, p]) => (p.type === "VARIANT" ? [] : [[baseName(full), full]]))
  );
  const out: Record<string, string | boolean> = {};
  let ok = true;
  for (const [name, value] of variant) {
    if (variants.has(name)) out[name] = value;
  }
  for (const [name, value] of Object.entries(values)) {
    const full = byName.get(propertyName(name as PlanComponentProperty["name"], variants));
    const type = full ? known[full]?.type : undefined;
    if (!full || !type || type === "VARIANT") {
      ok = false;
      continue;
    }
    if (type !== "INSTANCE_SWAP") {
      out[full] = value;
      continue;
    }
    const icon = typeof value === "string" ? lookup(value) : undefined;
    if (!icon) {
      ok = false;
      continue;
    }
    // Measured in Figma: a swap to the icon the instance already shows resets that icon, which
    // then drops the size its main binds to a Breakpoint variable. So it is left alone.
    if (known[full]?.value === icon.id) continue;
    out[full] = icon.id;
  }
  try {
    node.setProperties(out);
  } catch {
    // One at a time, so a refused one costs itself alone.
    ok = false;
    for (const [name, value] of Object.entries(out)) {
      try {
        node.setProperties({ [name]: value });
      } catch {
        // left as the main has it
      }
    }
  }
  return ok;
}

/**
 * Applies one patch to the layer it names, which throws when that layer cannot take it. An outline
 * becomes an outside stroke, or a ring (a spread shadow) on a layer with a stroke of its own; its
 * offset can't be shown and is counted in `onOffset`.
 */
function patchLayer(
  node: SceneNode,
  patch: PlanHoverPatch,
  paint: HoverPaint,
  onOffset: () => void = () => {}
) {
  const { fills, strokeColor, opacity, effects, textColor, decoration, outline } = patch;
  const { strokeColorKey, textColorKey } = patch;
  if (fills) {
    if (!("fills" in node)) throw new Error("layer takes no fills");
    node.fills = paint.paints(fills);
  }
  if (strokeColor) {
    if (node.type === "GROUP" || node.type === "SLICE") throw new Error("layer takes no strokes");
    const { a, ...color } = strokeColor;
    (node as GeometryMixin).strokes = [paint.solid(color, a, strokeColorKey)];
  }
  if (opacity !== undefined) {
    (node as BlendMixin).opacity = opacity;
  }
  if (effects) {
    if (!("effects" in node)) throw new Error("layer takes no effects");
    node.effects = paint.effects(effects);
  }
  if (textColor || decoration) {
    if (node.type !== "TEXT") throw new Error("layer is not text");
    const end = node.characters.length;
    if (end === 0) return;
    if (textColor) {
      const { a, ...color } = textColor;
      for (const [from, to] of patch.ranges ?? [[0, end]]) {
        const start = Math.max(0, from);
        const stop = Math.min(end, to);
        if (start < stop) node.setRangeFills(start, stop, [paint.solid(color, a, textColorKey)]);
      }
    }
    if (decoration) node.setRangeTextDecoration(0, end, decoration);
  }
  if (outline) {
    const { a, ...color } = outline.color;
    const stroked = "strokes" in node && node.strokes.length > 0;
    if (!stroked && "strokes" in node) {
      const shape = node as GeometryMixin & { strokeWeight: number; strokeAlign: string };
      shape.strokes = [paint.solid(color, a, patch.outlineColorKey)];
      shape.strokeWeight = outline.width;
      shape.strokeAlign = "OUTSIDE";
    } else if ("effects" in node) {
      const ring: DropShadowEffect = {
        type: "DROP_SHADOW",
        color: { ...color, a },
        offset: { x: 0, y: 0 },
        radius: 0,
        spread: outline.width,
        visible: true,
        blendMode: "NORMAL",
      };
      node.effects = [...node.effects, ring];
    } else throw new Error("layer takes no outline");
    if (outline.offset !== 0) onOffset();
  }
}

/** `page` is the root's: the user can change pages during an import, and the section stays with it. */
export function createComponentSet(
  api: PluginAPI,
  rootName: string,
  paint: HoverPaint,
  page: PageNode,
  options: ComponentSetOptions
) {
  const { prepare, reused, isBroken, lookup, host, made } = options;
  const mains = new Map<string, ComponentNode>();
  const defs = new Map<string, Definition>();
  /** Keys in the order their mains came, which the section keeps. */
  const order: string[] = [];
  const groups = new Map<string, Group>();
  const groupOf = new Map<string, Group>();
  /** Keys whose main went into, or is, a variant of a set already in the file. */
  const elsewhere = new Set<string>();
  /** What this import put into sets already in the file, which a discard takes back. */
  const addedVariants: ComponentNode[] = [];
  const addedProperties: { owner: Owner; full: string }[] = [];
  /** Plain mains' State sets with Default and Hover. */
  const hoverSets = new Map<string, ComponentSetNode>();
  let section: SectionNode | null = null;
  let hoverVariants = 0;
  /** Components short of a state variant they should have had: each counts once. */
  const failedComponents = new Set<string>();
  /** The states each main's variant was made with, by key: what an instance can be set to. */
  const madeStates = new Map<string, Set<string>>();
  const noteMade = (key: string, value: string) => {
    const set = madeStates.get(key) ?? new Set<string>();
    set.add(value);
    madeStates.set(key, set);
  };
  /** Outlines drawn without their offset, which Figma has no place for. */
  let outlineOffsets = 0;
  /** Instances of plain mains to show a state, once their main's State set is made. */
  const pendingStates: { key: string; node: InstanceNode; state: string }[] = [];
  let finished = false;
  let layoutFailed = false;
  /**
   * Mains that came after their group was made, until their layers are in: `adopt` takes a main
   * as its frame alone, and a copy for a state, or a property, needs the layers below it.
   */
  let late: string[] = [];
  /** The file's sets, read once, when the first set looks for its own. */
  let fileSets: ComponentSetNode[] | null = null;

  const tagOf = (name: string) => `${host()}#component:${name}`;

  /** Tracer's set of `name` for this host on the page, from an earlier import. */
  function taggedSet(name: string): ComponentSetNode | null {
    if (!fileSets) {
      try {
        fileSets = page.findAllWithCriteria({ types: ["COMPONENT_SET"] });
      } catch {
        fileSets = [];
      }
    }
    const tag = tagOf(name);
    return (
      fileSets.find((s) => {
        try {
          return (
            !s.removed && !made.has(s.id) && s.getSharedPluginData(NAMESPACE, COMPONENT_KEY) === tag
          );
        } catch {
          return false;
        }
      }) ?? null
    );
  }

  /** A copy of `main` with a state's patches, or null when one fails. Leaves the main as it was. */
  function hoverCopy(
    main: ComponentNode,
    patches: PlanHoverPatch[],
    owner: string
  ): ComponentNode | null {
    let hover: ComponentNode | undefined;
    try {
      hover = main.clone();
      // Measured in Figma: a clone of a main on a page that isn't open lands on the open page, and
      // a set can't combine across pages. It goes back beside its main.
      const home = main.parent;
      if (home && hover.parent !== home && "appendChild" in home) {
        (home as BaseNode & ChildrenMixin).appendChild(hover);
      }
      paint.mode(hover);
      for (const patch of patches) {
        patchLayer(childAt(hover, patch.path), patch, paint, () => outlineOffsets++);
      }
      return hover;
    } catch {
      failedComponents.add(owner);
      try {
        hover?.remove();
      } catch {
        // already gone
      }
      return null;
    }
  }

  /** A definition's patches per state, those it has, in the set's order. */
  const statesOf = (def: Definition | undefined): [string, PlanHoverPatch[]][] =>
    STATES.flatMap(([field, value]) => {
      const patches = def?.[field as StateField] ?? [];
      return patches.length > 0 ? [[value, patches] as [string, PlanHoverPatch[]]] : [];
    });

  /**
   * Turns a main into a State set with Default and a copy per state, and gives the set. Any
   * failure leaves the main as it was. `combineAsVariants` lays nothing out, so the caller places
   * the variants.
   */
  function addStates(
    key: string,
    main: ComponentNode,
    def: Definition | undefined
  ): { set: ComponentSetNode; copies: ComponentNode[] } | null {
    const name = main.name;
    const copies: ComponentNode[] = [];
    const values: string[] = [];
    for (const [value, patches] of statesOf(def)) {
      const copy = hoverCopy(main, patches, key);
      if (!copy) continue;
      copy.name = `State=${value}`;
      copies.push(copy);
      values.push(value);
    }
    if (copies.length === 0) return null;
    try {
      main.name = "State=Default";
      const set = api.combineAsVariants([main, ...copies], section as SectionNode);
      hoverVariants += copies.length;
      for (const value of values) noteMade(key, value);
      try {
        set.name = name;
      } catch {
        // the set keeps a default name
      }
      return { set, copies };
    } catch {
      failedComponents.add(key);
      try {
        main.name = name;
      } catch {
        // the main keeps its variant name
      }
      for (const copy of copies) {
        try {
          copy.remove();
        } catch {
          // already gone
        }
      }
      return null;
    }
  }

  /**
   * Places a set's variants in a grid, a column per value of their first property and a row per
   * combination of the rest, and fits the set to them.
   */
  function grid(set: ComponentSetNode, members: Member[]) {
    const columns: string[] = [];
    const rows: string[] = [];
    const cells = members.map(({ values }) => {
      const [first, ...rest] = values;
      const column = first?.[1] ?? "";
      const row = variantName(rest);
      if (!columns.includes(column)) columns.push(column);
      if (!rows.includes(row)) rows.push(row);
      return [columns.indexOf(column), rows.indexOf(row)] as const;
    });
    const widths = columns.map(() => 0);
    const heights = rows.map(() => 0);
    for (const [i, [c, r]] of cells.entries()) {
      const { node } = members[i] as Member;
      widths[c] = Math.max(widths[c] as number, node.width);
      heights[r] = Math.max(heights[r] as number, node.height);
    }
    const offsets = (sizes: number[]) =>
      sizes.map((_, i) => sizes.slice(0, i).reduce((sum, n) => sum + n + VARIANT_GAP, 0));
    const xs = offsets(widths);
    const ys = offsets(heights);
    for (const [i, [c, r]] of cells.entries()) {
      const { node } = members[i] as Member;
      node.x = xs[c] as number;
      node.y = ys[r] as number;
    }
    const sum = (sizes: number[]) =>
      sizes.reduce((a, n) => a + n, 0) + VARIANT_GAP * (sizes.length - 1);
    set.resize(sum(widths), sum(heights));
  }

  /** Puts variants that join a set already laid out in a row below what it holds. */
  function addBelow(set: ComponentSetNode, nodes: ComponentNode[]) {
    const kids = set.children.filter((c) => !nodes.includes(c as ComponentNode));
    const bottom = Math.max(0, ...kids.map((c) => c.y + c.height));
    const y = kids.length > 0 ? bottom + VARIANT_GAP : 0;
    let x = 0;
    for (const node of nodes) {
      node.x = x;
      node.y = y;
      x += node.width + VARIANT_GAP;
    }
    const right = Math.max(...set.children.map((c) => c.x + c.width));
    const lowest = Math.max(...set.children.map((c) => c.y + c.height));
    set.resize(right, lowest);
  }

  /** The property's default as Figma takes it: an icon's by its main's id. */
  function defaultOf(prop: PlanComponentProperty): string | boolean | undefined {
    if (prop.type !== "INSTANCE_SWAP") return prop.default;
    return lookup(prop.default)?.id;
  }

  /** Every icon definition of the import, which a swap offers first. */
  function preferredIcons(): InstanceSwapPreferredValue[] {
    const keys = [...new Set([...order, ...(options.moreIcons?.() ?? [])])];
    return keys.flatMap((key) => {
      const icon = key.startsWith("icon:") ? lookup(key) : undefined;
      return icon ? [{ type: "COMPONENT" as const, key: icon.key }] : [];
    });
  }

  /** A variant property's names on `owner`, which a component property must not take. */
  function variantsOn(owner: Owner): string[] {
    try {
      return Object.entries(owner.componentPropertyDefinitions).flatMap(([name, def]) =>
        def.type === "VARIANT" ? [name] : []
      );
    } catch {
      return [];
    }
  }

  /** A property `owner` has of this name and type, or a new one. Null when Figma refused it. */
  function propertyOn(owner: Owner, prop: PlanComponentProperty, name: string): string | null {
    try {
      const have = Object.entries(owner.componentPropertyDefinitions).find(
        ([full, def]) => baseName(full) === name && def.type === prop.type
      );
      if (have) {
        // A set already in the file keeps the icons it prefers, and offers this import's too.
        if (prop.type === "INSTANCE_SWAP") {
          const current = have[1].preferredValues ?? [];
          const more = preferredIcons().filter((v) => !current.some((c) => c.key === v.key));
          if (more.length > 0) {
            try {
              owner.editComponentProperty(have[0], { preferredValues: [...current, ...more] });
            } catch {
              // the swap still takes them; they're just not offered first
            }
          }
        }
        return have[0];
      }
      const value = defaultOf(prop);
      if (value === undefined) return null;
      const full = owner.addComponentProperty(
        name,
        prop.type,
        value,
        prop.type === "INSTANCE_SWAP" ? { preferredValues: preferredIcons() } : undefined
      );
      // A set made by an earlier import keeps what this one gave it only if this one stays.
      if (owner.type === "COMPONENT_SET" && !made.has(owner.id)) {
        addedProperties.push({ owner, full });
      }
      return full;
    } catch {
      return null;
    }
  }

  /** Gives `owner` its members' properties and has each member's layers reference them. */
  function addProperties(group: Group, owner: Owner, members: Member[]) {
    const props = new Map<string, PlanComponentProperty>();
    for (const { def } of members) {
      for (const prop of def.properties ?? []) {
        if (!props.has(prop.name)) props.set(prop.name, prop);
      }
    }
    if (props.size === 0) return;
    const variants = new Set([
      ...members.flatMap((m) => m.values.map(([k]) => k)),
      ...variantsOn(owner),
    ]);
    for (const prop of props.values()) {
      const full = propertyOn(owner, prop, propertyName(prop.name, variants));
      if (!full) {
        group.propertyFailed = true;
        continue;
      }
      const field = FIELDS[prop.type];
      for (const { node, def, key } of members) {
        const own = def.properties?.find((p) => p.name === prop.name && p.type === prop.type);
        if (!own || (key !== undefined && isBroken(key))) continue;
        try {
          const layer = childAt(node, own.path);
          layer.componentPropertyReferences = {
            ...layer.componentPropertyReferences,
            [field]: full,
          };
        } catch {
          group.propertyFailed = true;
        }
      }
    }
  }

  /** The variants of a group, renamed, with Hover copies where a variant has hover patches. */
  function membersOf(group: Group, keys: string[]): Member[] {
    const entries = keys.flatMap((key) => {
      const node = mains.get(key);
      const def = defs.get(key);
      return node && def && !elsewhere.has(key) ? [{ key, node, def }] : [];
    });
    const stated = (key: string) => (isBroken(key) ? [] : statesOf(defs.get(key)));
    const hovered = group.keys.some((key) => stated(key).length > 0);
    const axis = group.axis;
    const members: Member[] = [];
    for (const { key, node, def } of entries) {
      const own = def.set?.values ?? [];
      if (isBroken(key) && statesOf(def).length > 0) failedComponents.add(key);
      const values: Values = hovered ? [...own, [axis, "Default"]] : own;
      if (values.length > 0) node.name = variantName(values);
      members.push({ node, values, def, key });
      for (const [value, patches] of stated(key)) {
        const copy = hoverCopy(node, patches, key);
        if (!copy) continue;
        const state: Values = [...own, [axis, value]];
        copy.name = variantName(state);
        hoverVariants++;
        noteMade(key, value);
        members.push({ node: copy, values: state, def, of: key });
      }
    }
    return members;
  }

  /** Takes back a Hover copy that has no set to be a variant of. */
  function dropCopy(member: Member) {
    hoverVariants--;
    if (member.of !== undefined) {
      failedComponents.add(member.of);
      const value = member.values.find(([k]) => k === "State" || k === "Interaction")?.[1];
      if (value) madeStates.get(member.of)?.delete(value);
    }
    try {
      member.node.remove();
    } catch {
      // already gone
    }
  }

  /**
   * Adds members to a set that is already made: an earlier import's, or this one's. They take its
   * naming first: an earlier set without the hover axis gets no Hover variants, and one with it
   * names theirs Default.
   */
  function join(group: Group, set: ComponentSetNode, all: Member[]) {
    const axis = group.axis;
    const theirs = new Set(variantsOn(set));
    const ours = all.some((m) => m.values.some(([k]) => k === axis));
    const members: Member[] = [];
    for (const member of all) {
      if (ours && !theirs.has(axis)) {
        if (member.key === undefined) {
          dropCopy(member);
          continue;
        }
        member.values = member.values.filter(([k]) => k !== axis);
      } else if (!ours && theirs.has(axis)) {
        member.values = [...member.values, [axis, "Default"]];
      }
      member.node.name = variantName(member.values);
      members.push(member);
    }
    const fresh: Member[] = [];
    for (const member of members) {
      const there = set.children.find((c) => sameValues(valuesOf(c.name), member.values));
      if (!there || there === member.node) {
        fresh.push(member);
        continue;
      }
      // That variant is there already: its instances use it, and this copy goes.
      if (member.key !== undefined) {
        mains.set(member.key, there as ComponentNode);
        elsewhere.add(member.key);
      }
      try {
        member.node.remove();
      } catch {
        // stays in the section
      }
    }
    const moved: Member[] = [];
    for (const member of fresh) {
      try {
        if (member.node.parent !== set) set.appendChild(member.node);
        moved.push(member);
        if (group.existing) addedVariants.push(member.node);
        if (member.key !== undefined) elsewhere.add(member.key);
      } catch {
        // It stays a component of its own in the section, with its own properties.
        group.joinFailed = true;
        if (member.key === undefined) dropCopy(member);
        else addProperties(group, member.node, [member]);
      }
    }
    try {
      if (moved.length > 0)
        addBelow(
          set,
          moved.map((m) => m.node)
        );
    } catch {
      layoutFailed = true;
    }
    addProperties(group, set, moved);
  }

  /** Makes a group's set, or its plain component's properties, once all its mains are in. */
  function finish(group: Group) {
    if (group.done) return;
    group.done = true;
    const members = membersOf(group, group.keys);
    if (!group.variants && members.length === 1) {
      addProperties(group, (members[0] as Member).node, members);
      return;
    }
    const existing = group.variants ? taggedSet(group.name) : null;
    if (existing) {
      group.set = existing;
      group.existing = true;
      reused?.(existing);
      join(group, existing, members);
      return;
    }
    combine(group, members);
  }

  function combine(group: Group, members: Member[]) {
    let set: ComponentSetNode;
    try {
      set = api.combineAsVariants(
        members.map((m) => m.node),
        section as SectionNode
      );
    } catch {
      // Each main stays a component of its own, with its own properties.
      group.separate = true;
      for (const member of members) {
        if (member.key === undefined) {
          dropCopy(member);
          continue;
        }
        try {
          member.node.name = group.variants
            ? `${group.name} / ${variantName(member.def.set?.values ?? [])}`
            : group.name;
        } catch {
          // keeps its variant name
        }
        addProperties(group, member.node, [member]);
      }
      return;
    }
    group.set = set;
    made.add(set.id);
    try {
      set.name = group.name;
    } catch {
      // the set keeps a default name
    }
    if (group.variants) {
      try {
        set.setSharedPluginData(NAMESPACE, COMPONENT_KEY, tagOf(group.name));
      } catch {
        // untagged, so a re-import makes another
      }
    }
    try {
      grid(set, members);
    } catch {
      layoutFailed = true;
    }
    addProperties(group, set, members);
  }

  /**
   * Has the late mains join their groups, all or only `key`: at the next main, the one before is
   * whole, and so is one an instance asks for.
   */
  function settle(key?: string) {
    const due = late.filter((k) => key === undefined || k === key);
    if (due.length === 0) return;
    late = late.filter((k) => !due.includes(k));
    for (const k of due) {
      const group = groupOf.get(k);
      const node = mains.get(k);
      if (!group || !node) continue;
      if (group.set) join(group, group.set, membersOf(group, [k]));
      else addProperties(group, node, membersOf(group, [k]));
    }
  }

  /** Sets a plain main's instance to a state its State set has. */
  function showState(key: string, node: InstanceNode, state: string) {
    if (!hoverSets.has(key) || !madeStates.get(key)?.has(state)) return;
    try {
      node.setProperties({ State: state });
    } catch {
      // it shows Default
    }
  }

  /** Makes every group not made yet, and the plain mains' Hover variants. */
  function finishAll() {
    if (finished) return;
    finished = true;
    settle();
    for (const group of groups.values()) finish(group);
    for (const key of order) {
      if (groupOf.has(key)) continue;
      const node = mains.get(key) as ComponentNode;
      const states = statesOf(defs.get(key));
      if (states.length === 0) continue;
      if (isBroken(key)) {
        failedComponents.add(key);
        continue;
      }
      const made = addStates(key, node, defs.get(key));
      if (!made) continue;
      hoverSets.set(key, made.set);
      // One component that cannot be sized does not stop the rest.
      try {
        const { set, copies } = made;
        let x = 0;
        for (const variant of [node, ...copies]) {
          variant.x = x;
          variant.y = 0;
          x += variant.width + VARIANT_GAP;
        }
        set.resize(x - VARIANT_GAP, Math.max(...[node, ...copies].map((v) => v.height)));
      } catch {
        layoutFailed = true;
      }
    }
    // Instances of those mains that show a state, now that their set has it.
    for (const { key, node, state } of pendingStates.splice(0)) showState(key, node, state);
  }

  /** What the section holds, in the order the mains came. */
  function placed(): (ComponentNode | ComponentSetNode)[] {
    const out: (ComponentNode | ComponentSetNode)[] = [];
    for (const key of order) {
      if (elsewhere.has(key)) continue;
      const group = groupOf.get(key);
      const main = mains.get(key) as ComponentNode;
      // A set already in the file stays where it is; a main that couldn't join it stays here.
      const inSet = group?.set && !group.existing && main.parent === group.set;
      const node = hoverSets.get(key) ?? (inSet ? (group.set as ComponentSetNode) : main);
      if (!out.includes(node)) out.push(node);
    }
    return out;
  }

  return {
    /** Whether a main of `key` came in, without making its set. */
    has: (key: string) => mains.has(key),

    /** A main by key. A set is made the first time one of its variants is asked for. */
    main(key: string): ComponentNode | undefined {
      settle(key);
      const group = groupOf.get(key);
      if (group) finish(group);
      return mains.get(key);
    },

    /** Takes in a main, as its frame: its layers follow. The first one brings the section. */
    adopt(key: string, node: ComponentNode, def: Definition) {
      // A new main: the one before it has its layers.
      settle();
      if (!section) {
        section = api.createSection();
        section.name = options.sectionName ?? `${rootName} components`;
        // A section takes the viewer's theme, and page components are mostly dark text on light.
        section.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
        if (section.parent !== page) page.appendChild(section);
        prepare?.(section);
      }
      section.appendChild(node);
      mains.set(key, node);
      defs.set(key, def);
      order.push(key);
      const id = def.set?.key ?? (def.properties?.length ? key : null);
      if (id === null) return;
      let group = groups.get(id);
      if (!group) {
        group = {
          name: def.set?.name ?? def.name,
          variants: def.set !== undefined,
          keys: [],
          done: false,
          set: null,
          existing: false,
          separate: false,
          propertyFailed: false,
          joinFailed: false,
          axis: hoverAxis((def.set?.values ?? []).map(([k]) => k)),
        };
        groups.set(id, group);
      }
      group.keys.push(key);
      groupOf.set(key, group);
      // A variant after its set was made joins it, once its layers are in.
      if (group.done) late.push(key);
    },

    /**
     * Sets an instance of `key`'s properties and variant values. A refused one is left off and
     * said once for its set.
     */
    setProperties(key: string, node: InstanceNode, values: PlanPropertyValues, state?: string) {
      const group = groupOf.get(key);
      const def = defs.get(key);
      // A state its set has a variant for: Disabled, where the page showed this one disabled.
      if (!group) {
        if (state !== undefined) {
          // A set made already, by an earlier frame of a device set, takes it now.
          if (finished) showState(key, node, state);
          else pendingStates.push({ key, node, state });
        }
        if (Object.keys(values).length === 0) return;
      }
      // Only a state whose variant was made: a copy Figma refused has none to switch to.
      const shows = state !== undefined && madeStates.get(key)?.has(state) === true;
      const own = def?.set?.values ?? [];
      const variant: Values = shows && group ? [...own, [group.axis, state as string]] : own;
      const ok = setInstanceProperties(node, values, variant, lookup);
      if (!ok && group) group.propertyFailed = true;
    },

    hoverCounts: () => ({ hoverVariants, hoverFailures: failedComponents.size }),
    /** Outlines drawn without their offset. */
    outlineOffsets: () => outlineOffsets,

    /** The report's lines: sets Figma wouldn't combine, and properties it wouldn't take. */
    notes(): string[] {
      const lines: string[] = [];
      if (outlineOffsets > 0) {
        lines.push(
          outlineOffsets === 1
            ? "1 focus outline is drawn without its offset, which Figma can't show."
            : `${outlineOffsets} focus outlines are drawn without their offset, which Figma can't show.`
        );
      }
      for (const group of groups.values()) {
        if (group.separate && group.variants) {
          lines.push(
            `${group.name}'s variants couldn't be combined, so they stay separate components.`
          );
        }
        if (group.joinFailed) {
          lines.push(
            `Some of ${group.name}'s variants couldn't join its set in the file, so they stay in this import's section.`
          );
        }
        if (group.propertyFailed) {
          lines.push(
            `Some of ${group.name}'s properties couldn't be added, so its instances show the component's own content there.`
          );
        }
      }
      return lines;
    },

    /** Makes the sets and Hover variants not made yet. `layOut` does too. */
    finish: finishAll,

    /**
     * Makes what is not made yet, then places the mains, or the sets they became, in rows, then the
     * section around them, to the right of `root`.
     */
    layOut(
      root: { x: number; y: number; width: number },
      /** Where the section goes, if not to the right of `root`. */
      at?: { x: number; y: number }
    ) {
      if (!section) return;
      finishAll();
      let failed = layoutFailed;
      let x = PADDING;
      let y = PADDING;
      let right = PADDING;
      let rowHeight = 0;
      for (const node of placed()) {
        try {
          if (x > PADDING && x + node.width > WRAP_AT) {
            x = PADDING;
            y += rowHeight + GAP;
            rowHeight = 0;
          }
          node.x = x;
          node.y = y;
          right = Math.max(right, x + node.width);
          rowHeight = Math.max(rowHeight, node.height);
          x += node.width + GAP;
        } catch {
          failed = true;
        }
      }
      section.resizeWithoutConstraints(right + PADDING, y + rowHeight + PADDING);
      section.x = at ? at.x : root.x + root.width + SECTION_GAP;
      section.y = at ? at.y : root.y;
      // The caller counts it once; what could be placed has been.
      if (failed) throw new Error("some components could not be placed");
    },

    /** Moves the laid out section, for a set of versions. Gives its right edge, if it has one. */
    moveTo(x: number, y: number): number | null {
      if (!section) return null;
      section.x = x;
      section.y = y;
      return x + section.width;
    },

    /**
     * Takes the section and all in it back, and what went into sets already in the file. Instances
     * of the mains go with their own trees.
     */
    discard() {
      for (const node of addedVariants) {
        try {
          node.remove();
        } catch {
          // already gone
        }
      }
      for (const { owner, full } of addedProperties) {
        try {
          if (!owner.removed) owner.deleteComponentProperty(full);
        } catch {
          // already gone
        }
      }
      try {
        section?.remove();
      } catch {
        // already gone
      }
      section = null;
      mains.clear();
      defs.clear();
      groups.clear();
      groupOf.clear();
      hoverSets.clear();
      order.length = 0;
    },
  };
}

export type ComponentSet = ReturnType<typeof createComponentSet>;

/** The node at `path` under an instance, walking `children` by index. */
export function childAt(top: InstanceNode | ComponentNode, path: number[]): SceneNode {
  let node: SceneNode = top;
  for (const i of path) {
    const next: SceneNode | undefined = "children" in node ? node.children[i] : undefined;
    if (!next) throw new Error(`no layer at ${path.join(".")}`);
    node = next;
  }
  return node;
}
