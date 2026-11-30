import type { Capture } from "@repo/capture-schema";

/** One unpacked file. `assets` may be empty when only the capture is needed. */
export type LoadedFile = {
  name: string;
  capture: Capture;
  assets: Map<string, Uint8Array>;
  /** One of several captures in its file, so a version of that file rather than a file. */
  several?: boolean;
};

/** The files of one page, in the order they import: by `compareVersions`. */
export type VersionSet = { url: string; versions: LoadedFile[] };

/** Pages compare by origin and path: no query, no fragment, no trailing slash. */
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}${u.pathname}`.replace(/\/+$/, "");
  } catch {
    return url.replace(/\/+$/, "");
  }
}

const KINDS = ["viewport", "theme", "language"];

/** An extra capture: one taken for a breakpoint range no device covers, which makes no frame. */
export function isExtra(file: LoadedFile): boolean {
  const version = file.capture.version;
  return version?.breakpoint !== undefined && version.device === undefined;
}

/**
 * Viewports, then themes, then languages; within a kind, devices before extra captures, then
 * widest first, then by label. The order doesn't depend on which file came first, since the first
 * version names a set's tokens.
 */
function compareVersions(a: LoadedFile, b: LoadedFile): number {
  const [x, y] = [a.capture, b.capture];
  const kinds = KINDS.indexOf(x.version?.kind ?? "") - KINDS.indexOf(y.version?.kind ?? "");
  if (kinds !== 0) return kinds;
  const extras = Number(isExtra(a)) - Number(isExtra(b));
  if (extras !== 0) return extras;
  const widths = y.source.viewport.w - x.source.viewport.w;
  if (widths !== 0) return widths;
  const [p = "", q = ""] = [x.version?.label, y.version?.label];
  return p < q ? -1 : p > q ? 1 : 0;
}

/**
 * Group files by page: a language run's by the address it began at, others by their own. Sets
 * keep the order their page first appears in, and a set's versions are in `compareVersions` order.
 * `viewport.w` is the client width, so it orders but never names: a file without a label is
 * labelled by its width.
 */
export function groupVersions(files: LoadedFile[]): VersionSet[] {
  const sets = new Map<string, VersionSet>();
  for (const file of files) {
    // A language run's captures share the address the run began at; each is on its own page.
    const url = pageKey(file.capture.language?.base ?? file.capture.source.url);
    // A run over pages says which page each capture is, which a redirect can't blur.
    const site = file.capture.site;
    const key = site ? `${url}#${site.index}` : url;
    let set = sets.get(key);
    if (!set) {
      set = { url, versions: [] };
      sets.set(key, set);
    }
    const { capture } = file;
    const labelled = capture.version
      ? file
      : {
          ...file,
          capture: {
            ...capture,
            version: { label: String(Math.round(capture.source.viewport.w)), kind: "viewport" },
          } as Capture,
        };
    set.versions.push(labelled);
  }
  for (const set of sets.values()) set.versions.sort(compareVersions);
  return [...sets.values()];
}

/**
 * A run over several pages of one site, as its sets in the run's order: by the page each capture
 * says it is. Null when the drop isn't one run: fewer than two sets, a capture that doesn't record
 * the run's pages or lists other pages, or two sets that claim one page.
 */
export function siteOrder(sets: VersionSet[]): VersionSet[] | null {
  if (sets.length < 2) return null;
  const indexOf = (set: VersionSet) => set.versions[0]?.capture.site?.index;
  if (sets.some((set) => set.versions.some((v) => v.capture.site === undefined))) return null;
  // One run: every capture lists the same pages, and each page is one set.
  const list = JSON.stringify(sets[0]?.versions[0]?.capture.site?.pages);
  if (sets.some((set) => set.versions.some((v) => JSON.stringify(v.capture.site?.pages) !== list)))
    return null;
  if (sets.some((set) => set.versions.some((v) => v.capture.site?.index !== indexOf(set))))
    return null;
  if (new Set(sets.map(indexOf)).size !== sets.length) return null;
  return [...sets].sort((a, b) => (indexOf(a) ?? 0) - (indexOf(b) ?? 0));
}
