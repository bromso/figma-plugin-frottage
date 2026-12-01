import type { A11yCategory, A11yNote, PlanOp } from "@repo/figma-mapper";
import { childAt } from "./components";

/** What one version's annotations came to. */
export type A11yCounts = {
  annotations: number;
  /** Notes Figma refused, or whose layer an instance didn't have. */
  failed: number;
  /** Figma refused the categories, so no annotation was attempted. */
  refused: boolean;
};

/** The seven categories, as the plugin makes them, in the order Figma's menu lists them. */
export const CATEGORIES: {
  category: A11yCategory;
  label: string;
  color: AnnotationCategoryColor;
}[] = [
  { category: "role", label: "Role and name", color: "blue" },
  { category: "image", label: "Images", color: "green" },
  { category: "heading", label: "Headings", color: "violet" },
  { category: "focus", label: "Focus order", color: "orange" },
  { category: "state", label: "State", color: "teal" },
  { category: "contrast", label: "Contrast", color: "yellow" },
  { category: "issue", label: "Issues", color: "red" },
];

/** The document's plugin data that keeps the categories' ids, to reuse them in later imports. */
export const CATEGORIES_KEY = "a11yCategories";

type Ids = Map<A11yCategory, string>;

/**
 * Writes a layer's accessibility notes as Figma annotations, each in its category. The categories
 * are made once per file and found again by the ids the document keeps.
 */
export function createAnnotator(api: PluginAPI) {
  /** Held while the plugin runs; dropped when Figma refused, so a later import tries again. */
  let ids: Promise<Ids | null> | null = null;
  let counts: A11yCounts | undefined;

  async function stored(): Promise<Ids> {
    const found: Ids = new Map();
    let raw: unknown;
    try {
      raw = JSON.parse(api.root.getPluginData(CATEGORIES_KEY) || "{}");
    } catch {
      return found;
    }
    if (typeof raw !== "object" || raw === null) return found;
    for (const { category } of CATEGORIES) {
      const id = (raw as Record<string, unknown>)[category];
      if (typeof id !== "string") continue;
      // One the user removed is made again.
      const category_ = await api.annotations.getAnnotationCategoryByIdAsync(id);
      if (category_) found.set(category, category_.id);
    }
    return found;
  }

  /** Keeps the ids in the file. Not remembering costs a new set next time only. */
  function remember(found: Ids) {
    try {
      api.root.setPluginData(CATEGORIES_KEY, JSON.stringify(Object.fromEntries(found)));
    } catch {
      // see above
    }
  }

  async function make(): Promise<Ids | null> {
    let found: Ids = new Map();
    try {
      found = await stored();
      for (const { category, label, color } of CATEGORIES) {
        if (found.has(category)) continue;
        const made = await api.annotations.addAnnotationCategoryAsync({ label, color });
        found.set(category, made.id);
        // Each as it is made: one refused halfway must not leave the others to be made twice.
        remember(found);
      }
      remember(found);
      return found;
    } catch {
      return null;
    }
  }

  function categories(): Promise<Ids | null> {
    if (!ids) {
      const made = make();
      ids = made;
      void made.then((found) => {
        if (!found && ids === made) ids = null;
      });
    }
    return ids;
  }

  /** Sets `notes` on `node` as its annotations, or counts them failed. */
  function annotate(node: BaseNode, notes: A11yNote[], found: Ids, into: A11yCounts) {
    try {
      if (!("annotations" in node)) throw new Error("no annotations");
      (node as SceneNode & AnnotationsMixin).annotations = notes.map((note) => ({
        label: note.label,
        categoryId: found.get(note.category) as string,
      }));
      into.annotations += notes.length;
    } catch {
      into.failed += notes.length;
    }
  }

  /** The op's own notes on its layer, and an instance's on the layers at their paths. */
  async function write(node: SceneNode, op: PlanOp): Promise<void> {
    const at = op.op === "instance" ? (op.a11yAt ?? []) : [];
    if (!op.a11y?.length && at.length === 0) return;
    counts ??= { annotations: 0, failed: 0, refused: false };
    const into = counts;
    if (into.refused) return;
    const found = await categories();
    if (!found) {
      into.refused = true;
      return;
    }
    // Setting a layer's annotations replaces them, so the notes for one layer go on together: the
    // op's own, and an instance's for each path, where a nested instance can give one path twice.
    const byPath = new Map<string, { path: number[]; notes: A11yNote[] }>();
    for (const { path, notes } of [{ path: [], notes: op.a11y ?? [] }, ...at]) {
      const key = path.join(".");
      const entry = byPath.get(key) ?? { path, notes: [] };
      entry.notes.push(...notes);
      byPath.set(key, entry);
    }
    for (const { path, notes } of byPath.values()) {
      if (notes.length === 0) continue;
      let inner: BaseNode;
      try {
        // A layer the instance doesn't have, as after a swap Figma refused, costs its notes only.
        inner = path.length === 0 ? node : childAt(node as InstanceNode, path);
      } catch {
        into.failed += notes.length;
        continue;
      }
      annotate(inner, notes, found, into);
    }
  }

  return {
    write,
    /** This version's counts, or none when it had no notes. */
    counts: () => counts,
    /** Starts a new version's counts. The categories stay for the rest of the import. */
    reset() {
      counts = undefined;
    },
    /**
     * Before a new import: the categories are looked up again, as the user may have removed them
     * or undone the import that made them.
     */
    forget() {
      ids = null;
    },
  };
}
