import { type Capture, TracerFileError, unpackTracerSet } from "@repo/capture-schema";
import { sha256Hex } from "@repo/capture-schema/hash";
import type { LinkFailure, LinkResult } from "@repo/common";
import {
  type A11yNote,
  batchOps,
  COLLECTION_NAMES,
  type ComponentInput,
  captureWidth,
  DEFAULT_IMPORT_OPTIONS,
  type DeviceEntry,
  dropKeys,
  dropSources,
  type FontRef,
  type ImportOptions,
  type ImportReport,
  iconKeys,
  type mapCapture,
  mapCaptureParts,
  mergeDevices,
  mergeVersions,
  missingFonts,
  type PlanLayers,
  type PlanOp,
  type PlanOptions,
  type PlanTokens,
  type PlanVersionTokens,
  planElementPages,
  type ResponsiveCheck,
  rateContrast,
  stripTokens,
} from "@repo/figma-mapper";
import {
  type A11yCounts,
  frameFailureLines,
  frameLines,
  hasA11yFacts,
  noteFrame,
  onceForSite,
  type PageA11y,
  pageA11y,
  pageLines,
} from "./a11y-report";
import { resolveLinks, type SitePage } from "./links";
import { messageForError } from "./messages";
import { groupVersions, isExtra, type LoadedFile, siteOrder, type VersionSet } from "./versions";

export { messageForError };

/** A font the file uses that the user does not have, with the available family chosen for it. */
export type ReviewFont = { family: string; choice: string };

/** What one imported version reports. */
/** How a responsive frame's top layer differs from the page in one Breakpoint mode. */
export type ResponsiveOff = {
  mode: string;
  name: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  hidden?: true;
};
/** What the sandbox found when it switched the responsive frame through its modes. */
export type ResponsiveResult = { off: ResponsiveOff[]; unchecked: string[]; bindFailures: number };

export type VersionResult = {
  /** Set on the responsive frame only. */
  responsive?: ResponsiveResult;
  report: ImportReport;
  failedOps: number;
  missingImages: number;
  rewrappedTexts: number;
  textDriftCount: number;
  autoLayoutFrames: number;
  fallbackFrames: number;
  componentsCreated: number;
  instancesCreated: number;
  overrideFailures: number;
  overrideFailuresInMains: number;
  layoutFailures: number;
  hoverVariants: number;
  hoverFailures: number;
  paintFailures: number;
  resizedFallbacks: number;
  stylesCreated: number;
  stylesReused: number;
  variablesCreated: number;
  variablesReused: number;
  tokenFailures: number;
  /** What the theme import did, for a page imported on its own with layers. */
  theme?: ThemeReport;
  /** The version's accessibility annotations, as the sandbox made them. */
  a11y?: A11yCounts;
  /** A page imported on its own: its accessibility lines. A set's are in its notes. */
  a11yLines?: string[];
};

/** The theme side of a layered import: the plan's notes and what the sandbox did about them. */
export type ThemeReport = {
  source: "site" | "inferred" | "none";
  /** The colors that are near twins of another. */
  twins: number;
  inferred: string[];
  /** Variables created as `name (2)` because a variable of that name held other values. */
  variablesRenamed: number;
  /** Theme modes the file had no room for. */
  modesDropped: string[];
  /** The file has collections from an earlier Tracer version, which were left as they are. */
  legacyCollections: boolean;
};

export type VersionReport = VersionResult & {
  name: string;
  label: string;
  /** In a site, the page the frame is of: its place in the run and its path. */
  page?: { index: number; path: string };
};

/** What a set of versions shares, which no one version reports. */
export type SetReport = {
  /** The page's name. */
  name: string;
  modes: number;
  /** Versions that asked for a mode and got none. */
  modesDropped: number;
  /** Frames that stayed, of those versions, which keep plain values and bind no tokens. */
  plainFrames: number;
  stylesCreated: number;
  stylesReused: number;
  variablesCreated: number;
  variablesReused: number;
  tokenFailures: number;
  layoutFailures: number;
  /** The tokens that stayed plain values in one version, in words. */
  notes: string[];
  /** The lines of `notes` that say something failed: the report shows them in red, not folded away. */
  problems: string[];
  /** A device set's theme, reported once for its frames, which share it. */
  theme?: Pick<VersionResult, "report" | "theme">;
};

export type FileFailure = {
  name: string;
  message: string;
  /** A size (one capture of a file) that failed, not a whole file. */
  size?: boolean;
};

export type Placement = "file-structure" | "new-page" | "current-page";

/** What a device set's collections and mode warnings come to, for the ticks given. */
export type ContentsSummary = { collections: string; components: string; overLimit: string[] };

/** The themes a file holds, each ticked or not; Dark is absent from a file with no dark theme. */
export type ReviewThemes = { light?: { on: boolean }; dark?: { on: boolean } };

/** The themes the user ticked, as the mapper takes them. */
export type ThemeChoice = { light: boolean; dark: boolean };

/** A language a file was captured in; the current one, the page's own, can't be unticked. */
export type ReviewLanguage = { code: string; name: string; on: boolean; current: boolean };

/**
 * What a file holds, shown before import: a device set's captures, ticked, the themes and the
 * languages the file holds, and what they make. A single capture has no devices or extras, only
 * themes. A file in several languages lists each device once, for every language.
 */
export type ReviewContents = {
  devices: { name: string; width: number; on: boolean }[];
  /** A site's pages, in the run's order, all ticked; the device ticks apply to every page. */
  pages?: { name: string; path: string; on: boolean }[];
  extras: { breakpoint: string; width: number; on: boolean }[];
  themes: ReviewThemes;
  /** The current language first; none unless the file holds two or more. */
  languages: ReviewLanguage[];
  /** The collections the ticked captures make, in one line. */
  collections: string;
  /** The components the page's code names, in one line: sets with their variants, then the rest. */
  components: string;
  placement: Placement;
  /** One warning per collection that needs more modes than the remembered limit. */
  overLimit: string[];
  /**
   * The line and warnings again, for other ticks: one boolean per device and per extra, and the
   * codes of the languages ticked.
   */
  summarize?: (
    devices: boolean[],
    extras: boolean[],
    themes?: ThemeChoice,
    languages?: string[]
  ) => ContentsSummary;
};

export type ImportState =
  | { step: "idle" }
  | {
      step: "review";
      missing: ReviewFont[];
      /** Every available family, for the choices. */
      families: string[];
      options: ImportOptions;
      hostname: string;
      /** The first device set of the drop, when it has one. */
      contents?: ReviewContents;
      /** The user asked for the options, which a device set's review otherwise keeps closed. */
      optionsOpen?: boolean;
    }
  | {
      step: "working";
      done: number;
      total: number;
      /** Which file of the drop is in hand; `index` counts from 1. */
      file: { index: number; total: number; name: string; unit: "file" | "size" };
    }
  | ({ step: "done" } & VersionResult & {
        /** One report per imported version, in import order. */
        versions: VersionReport[];
        /** One report per set of two or more versions that left anything. */
        sets: SetReport[];
        /** Files that could not be imported, by name. */
        failures: FileFailure[];
      })
  | { step: "error"; message: string };

export type ImportPort = {
  getPrefs(key: string): Promise<unknown>;
  setPrefs(key: string, value: unknown): Promise<void>;
  listFonts(): Promise<FontRef[]>;
  /** Opens a set of versions; only `endSet` or `cancel` closes it. */
  beginSet(): Promise<void>;
  /** Opens a device set with its merged layers; only `endSet` or `cancel` closes it. */
  beginDeviceSet(meta: {
    name: string;
    layers: PlanLayers;
    options: ImportOptions;
    placement: Placement;
  }): Promise<void>;
  /** The mode limit Figma last refused a mode at, or null. */
  getModeLimit(): Promise<number | null>;
  begin(meta: {
    name: string;
    fonts: FontRef[];
    totalOps: number;
    version?: { index: number; label: string };
    device?: DeviceModes;
    /** A device set's shared definitions, which this frame's ops bring first, by key. */
    components?: { keys: string[]; device: DeviceModes; icons?: string[] };
    /** This frame is the set's responsive one, checked against the page in each mode. */
    responsive?: { checks: ResponsiveCheck[] };
    /** In a site, the page this frame is of; a new page opens a section of its own. */
    page?: { index: number; name: string };
    /** A lone capture's device, whose page the File structure puts it on. */
    filePage?: string;
    /** An element page of the File structure this frame goes on. */
    elementPage?: string;
  }): Promise<void>;
  tokens(tokens: PlanTokens, options: ImportOptions): Promise<void>;
  /** A set's tokens. Gives the versions that got no mode, which must lose their tokens. */
  importModes(
    tokens: PlanVersionTokens,
    options: ImportOptions
  ): Promise<{ droppedVersions: number[] }>;
  image(hash: string, bytes: Uint8Array): Promise<{ ok: boolean }>;
  batch(ops: PlanOp[]): Promise<void>;
  end(): Promise<{
    rootId: string;
    failedOps: number;
    missingImages?: number;
    rewrappedTexts?: number;
    textDriftCount?: number;
    autoLayoutFrames?: number;
    fallbackFrames?: number;
    componentsCreated?: number;
    instancesCreated?: number;
    overrideFailures?: number;
    overrideFailuresInMains?: number;
    layoutFailures?: number;
    hoverVariants?: number;
    hoverFailures?: number;
    paintFailures?: number;
    resizedFallbacks?: number;
    stylesCreated?: number;
    stylesReused?: number;
    variablesCreated?: number;
    variablesReused?: number;
    tokenFailures?: number;
    componentNotes?: string[];
    layers?: { variablesRenamed: number; modesDropped: string[]; legacyCollections?: boolean };
    responsive?: ResponsiveResult;
    a11y?: A11yCounts;
  }>;
  endSet(): Promise<SetResult>;
  /** Takes back the import in hand: a whole set, when one is open. */
  cancel(): Promise<void>;
};

/** A device frame's Device mode, and its Breakpoint mode when the page has any. */
type DeviceModes = { mode: string; breakpoint: string | null };

/** A collection's modes as the sandbox settled them: those it has, and those added to it now. */
type SettledModes = { kind: string; collection: string; created: string[]; added: string[] };

type SetResult = {
  rootIds: string[];
  layoutFailures: number;
  /** A device set's frames that got no Device or Breakpoint mode. */
  plainVersions?: number[];
  stylesCreated: number;
  stylesReused: number;
  variablesCreated: number;
  variablesReused: number;
  tokenFailures: number;
  modes: number;
  modesDropped: number;
  /** The layered collections' modes, for a set with layers. */
  layers?: { modesDropped: string[]; modes: SettledModes[] };
  /** A device set's shared definitions: what Figma made of their sets and state variants. */
  components?: { notes: string[]; hoverVariants: number; hoverFailures: number };
  /** A site's prototype interactions: those made, and those Figma refused or had no frame for. */
  links?: LinkResult;
};

/**
 * What the user confirmed in the review step. `fonts` maps a missing family to a chosen one;
 * `contents` has a tick per device and per extra of the review's contents, and where they go.
 */
export type ReviewDecision = {
  options: ImportOptions;
  fonts: ReadonlyMap<string, string>;
  contents?: {
    devices: boolean[];
    extras: boolean[];
    placement: Placement;
    themes?: ThemeChoice;
    /** The codes of the languages to import; the current one is imported regardless. */
    languages?: string[];
    /** A site's pages to import, a tick per page of the review's. */
    pages?: boolean[];
  };
};

export type ReviewSession = {
  /** Review even when no font is missing. */
  forceReview: boolean;
  /** Resolves when the user confirms, or with null when they cancel. */
  decide(): Promise<ReviewDecision | null>;
};

/** Stored options are untrusted: take each boolean field that is one, and keep the default for the rest. */
export function sanitizeOptions(raw: unknown): ImportOptions {
  const options = { ...DEFAULT_IMPORT_OPTIONS };
  if (typeof raw !== "object" || raw === null) return options;
  for (const key of Object.keys(options) as (keyof ImportOptions)[]) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "boolean") options[key] = value;
  }
  return options;
}

/** Prefs never block an import: a failing read is as good as nothing stored. */
async function readPref(port: ImportPort, key: string): Promise<unknown> {
  try {
    return await port.getPrefs(key);
  } catch {
    return undefined;
  }
}

async function writePref(port: ImportPort, key: string, value: unknown): Promise<void> {
  try {
    await port.setPrefs(key, value);
  } catch {
    // Not remembering is the only cost.
  }
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/** Files above this are refused before reading; the container enforces the real limits. */
export const MAX_FILE_BYTES = 300 * 1024 * 1024;

const SHA256_KEY = /^[0-9a-f]{64}$/i;

/** A hidden iframe gets no animation frames, so the import never waits longer than this for one. */
const PAINT_WAIT_MS = 100;

/** Let the browser paint and handle input; safe where requestAnimationFrame is absent or stalled. */
export function yieldToPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      setTimeout(resolve);
      return;
    }
    const fallback = setTimeout(resolve, PAINT_WAIT_MS);
    requestAnimationFrame(() => {
      clearTimeout(fallback);
      setTimeout(resolve);
    });
  });
}

/** The root layer's name: the page title, else its hostname, never anything from the query. */
function importName({ title, url }: Capture["source"]): string {
  const name = title.trim();
  if (name) return name;
  try {
    return new URL(url).hostname || "Tracer import";
  } catch {
    return "Tracer import";
  }
}

async function verifyAssets(assets: Map<string, Uint8Array>): Promise<void> {
  for (const [key, bytes] of assets) {
    if (!SHA256_KEY.test(key)) continue;
    if (sha256Hex(bytes) !== key.toLowerCase()) throw new TracerFileError("corrupt-asset");
    await yieldToPaint();
  }
}

/** Files and bytes in one drop. Over either, nothing is read. */
export const MAX_FILES = 8;
/** Captures in one drop, over all its files. */
export const MAX_CAPTURES = 16;
/** The most pages a site's file holds, each with up to `MAX_CAPTURES` captures. */
export const MAX_SITE_PAGES = 10;

/**
 * What a site's pages are called: their titles, or, where two pages share a title, as a template
 * site's often do, their paths.
 */
function pageNames(firsts: LoadedFile[]): string[] {
  const titles = firsts.map((v) => importName(v.capture.source));
  return firsts.map((v, i) =>
    titles.filter((t) => t === titles[i]).length > 1
      ? pathOf(v.capture.source.url)
      : (titles[i] as string)
  );
}

/** An address's path, for listing a site's pages. */
function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}
export const MAX_TOTAL_BYTES = 600 * 1024 * 1024;

/** Shared by the screen's partial and all-failed reports. */
export function failureHeading(count: number, noun: "file" | "size" = "file"): string {
  return count === 1
    ? `1 ${noun} could not be imported`
    : `${count} ${noun}s could not be imported`;
}

/** The heading for a list of failures: sizes when every one is a size of a file, else files. */
export function failuresHeading(failures: FileFailure[]): string {
  const sizes = failures.length > 0 && failures.every((f) => f.size);
  return failureHeading(failures.length, sizes ? "size" : "file");
}

const TOO_MANY_FILES = `Tracer imports up to ${MAX_FILES} files at a time. Choose fewer files and try again.`;
const TOO_MANY_CAPTURES = `Tracer imports up to ${MAX_CAPTURES} sizes at a time. Choose fewer files and try again.`;
const TOO_MANY_PAGES = `Tracer imports up to ${MAX_SITE_PAGES} pages of a site, each with up to ${MAX_CAPTURES} sizes. Capture fewer and try again.`;
const TOO_MANY_BYTES = "These files add up to more than 600 MB. Choose fewer files and try again.";

/**
 * Read and unpack one file, giving one entry per capture in it. `verify` also checks every image
 * against its hash. A file of several captures names each version by its page, not the file.
 */
export async function loadFile(file: File, verify = true): Promise<LoadedFile[]> {
  if (file.size > MAX_FILE_BYTES) throw new TracerFileError("too-large");
  await yieldToPaint();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { captures, assets } = unpackTracerSet(bytes);
  if (verify) await verifyAssets(assets);
  const several = captures.length > 1;
  return captures.map((capture) => ({
    name: several ? importName(capture.source) : file.name,
    capture,
    assets,
    several,
  }));
}

type FileInfo = { index: number; total: number; name: string; unit: "file" | "size" };

type Plan = ReturnType<typeof mapCapture>;

/** One version, ready to create: its plan, its images and the names the report uses. */
export type PreparedVersion = {
  plan: Plan;
  assets: Map<string, Uint8Array>;
  /** The root layer's name. */
  rootName: string;
  version: { name: string; label: string };
  /** This version's index in its set, when it's in one of two or more. */
  setIndex?: number;
  /** A device set's frame: its modes. It sends its own tokens, which carry the set's layers. */
  device?: DeviceModes;
  /** The device set's shared definitions, at the front of this frame's ops. */
  components?: { keys: string[]; device: DeviceModes; icons?: string[] };
  /** The set's responsive frame: what the sandbox checks it against. */
  responsive?: { checks: ResponsiveCheck[] };
  /** A lone capture's device, whose page the File structure puts it on. */
  filePage?: string;
  /** An element page of the File structure this frame goes on. */
  elementPage?: string;
  /** In a site, the page this frame is of. */
  page?: { index: number; name: string };
};

type VersionContext = {
  port: ImportPort;
  onState: (s: ImportState) => void;
  signal?: AbortSignal;
  options: ImportOptions;
  file: FileInfo;
  /** A set counts all its versions' ops: those before this version's, and the whole. */
  progress?: { done: number; total: number };
};

/** The sandbox's end() result and the plan's report, as the screen shows them. */
function versionResult(
  report: ImportReport,
  result: Awaited<ReturnType<ImportPort["end"]>>,
  layers?: PlanTokens["layers"]
): VersionResult {
  // What Figma made of the component sets goes with the plan's own lines on them.
  const notes = result.componentNotes ?? [];
  return {
    ...(result.responsive ? { responsive: result.responsive } : {}),
    ...(result.a11y ? { a11y: result.a11y } : {}),
    report: notes.length > 0 ? { ...report, warnings: [...report.warnings, ...notes] } : report,
    ...(layers
      ? {
          theme: {
            source: layers.themeSource,
            twins: new Set(layers.notes.twins.flat()).size,
            inferred: layers.notes.inferred,
            variablesRenamed: result.layers?.variablesRenamed ?? 0,
            modesDropped: result.layers?.modesDropped ?? [],
            legacyCollections: result.layers?.legacyCollections ?? false,
          },
        }
      : {}),
    failedOps: result.failedOps,
    missingImages: result.missingImages ?? 0,
    rewrappedTexts: result.rewrappedTexts ?? 0,
    textDriftCount: result.textDriftCount ?? 0,
    autoLayoutFrames: result.autoLayoutFrames ?? 0,
    fallbackFrames: result.fallbackFrames ?? 0,
    componentsCreated: result.componentsCreated ?? 0,
    instancesCreated: result.instancesCreated ?? 0,
    overrideFailures: result.overrideFailures ?? 0,
    overrideFailuresInMains: result.overrideFailuresInMains ?? 0,
    layoutFailures: result.layoutFailures ?? 0,
    hoverVariants: result.hoverVariants ?? 0,
    hoverFailures: result.hoverFailures ?? 0,
    paintFailures: result.paintFailures ?? 0,
    resizedFallbacks: result.resizedFallbacks ?? 0,
    stylesCreated: result.stylesCreated ?? 0,
    stylesReused: result.stylesReused ?? 0,
    variablesCreated: result.variablesCreated ?? 0,
    variablesReused: result.variablesReused ?? 0,
    tokenFailures: result.tokenFailures ?? 0,
  };
}

/**
 * Create one version in Figma, from a plan and its verified images. Returns null when the
 * user cancelled (the sandbox is already undone, the whole set with it); throws on failure, after
 * undoing what it made. In a set, the sandbox clears a failed version once the next one begins or
 * the set ends: cancelling would take the rest of the set too.
 */
export async function importVersion(
  prepared: PreparedVersion,
  ctx: VersionContext
): Promise<VersionReport | null> {
  const { port, onState, signal, file } = ctx;
  const {
    plan,
    assets,
    version,
    setIndex,
    device,
    components,
    responsive,
    page,
    filePage,
    elementPage,
  } = prepared;
  const inSet = setIndex !== undefined;
  const before = ctx.progress?.done ?? 0;
  let begun = false;
  const stop = async () => {
    if (begun) {
      begun = false;
      await port.cancel();
    }
    return null;
  };
  try {
    const total = ctx.progress?.total ?? plan.ops.length;
    onState({ step: "working", done: before, total, file });

    // Set first: a begin that fails halfway may still have created state to cancel.
    begun = true;
    await port.begin({
      name: prepared.rootName,
      fonts: plan.fonts,
      totalOps: plan.ops.length,
      ...(inSet ? { version: { index: setIndex, label: version.label } } : {}),
      ...(device ? { device } : {}),
      ...(components ? { components } : {}),
      ...(responsive ? { responsive } : {}),
      ...(page ? { page } : {}),
      ...(filePage ? { filePage } : {}),
      ...(elementPage ? { elementPage } : {}),
    });
    // A Cancel pressed while begin ran waits for it to return, then undoes what it made.
    if (signal?.aborted) return await stop();
    // A set's tokens went ahead of its first version. A device set's layers did, but each device
    // still sends its own text styles, with the layers they bind to.
    if (!inSet || device) await port.tokens(plan.tokens, ctx.options);

    for (const hash of plan.assetHashes) {
      if (signal?.aborted) return await stop();
      const data = assets.get(hash);
      // A failed image is not an error here; the sandbox counts it in `missingImages` at end().
      if (data) await port.image(hash, data);
    }

    let done = before;
    for (const ops of batchOps(plan.ops)) {
      if (signal?.aborted) return await stop();
      await port.batch(ops);
      done += ops.length;
      onState({ step: "working", done, total, file });
    }

    if (signal?.aborted) return await stop();
    const result = await port.end();
    if (!result.rootId) throw new Error("Nothing was created");
    begun = false;
    onState({ step: "working", done: before + plan.ops.length, total, file });
    return { ...versionResult(plan.report, result, plan.tokens.layers), ...version };
  } catch (error) {
    if (begun && !inSet) {
      try {
        await port.cancel();
      } catch {
        // The error below is what matters.
      }
    }
    throw error;
  }
}

/** Fold one more file's missing fonts into the set's, by family; the first `nearest` stays. */
export function mergeMissing(
  into: Map<string, string>,
  found: { family: string; nearest: string }[]
) {
  for (const { family, nearest } of found) if (!into.has(family)) into.set(family, nearest);
}

type SetContext = Pick<VersionContext, "port" | "onState" | "signal" | "options"> & {
  /** One plan per version. */
  plans: Plan[];
  /** Per version, what its plan's named components were made from, for a device merge. */
  components: (ComponentInput | null)[];
  /** The file number of the set's first version, from 1, and the files in the drop. */
  firstFile: number;
  totalFiles: number;
  /** A version's images, read again. */
  assetsOf(version: LoadedFile): Promise<Map<string, Uint8Array>>;
  fail(name: string, error: unknown, size?: boolean): void;
  /** What the progress counts: the dropped files, or the sizes of one file. */
  unit: FileInfo["unit"];
};

type SetOutcome = { versions: VersionReport[]; report: SetReport | null; cancelled: boolean };

/** One frame of a set: its version, its plan, and the label its frame and mode go by. */
type SetMember = {
  version: LoadedFile;
  plan: Plan;
  label: string;
  device?: DeviceModes;
  /** The page's responsive frame, built last from every mode's layers. */
  responsive?: { checks: ResponsiveCheck[] };
  /** In a site, the page the frame is of. */
  page?: { index: number; name: string };
  /** An element page of the File structure (`🎨 Palette`, …): no frame of the page, unreported. */
  elementPage?: string;
  /** A narrower device frame of its page: the widest carries the page's notes, so it has none. */
  quiet?: true;
  /** The root's name, when not its page's or capture's: an element page's is the site's. */
  rootName?: string;
  /** Set once the frame is in Figma: only those count in the set's report. */
  imported?: boolean;
};

/** A device set's definitions every frame shares, which the first frame that imports brings. */
type SharedComponents = {
  ops: PlanOp[];
  keys: string[];
  device: DeviceModes;
  /** The shared mains that are icons, which the File structure builds on their own page. */
  icons: string[];
};

/** How one kind of set opens and reports. Made inside the set's try, so a merge that throws fails it. */
type SetSpec = {
  members: SetMember[];
  /** Opens the set in the sandbox. Gives the members that got no mode, or null when cancelled. */
  open(): Promise<Set<number> | null>;
  /** The set's report lines, from what `endSet` gave, and those of them that say something failed. */
  notes(result: SetResult, kept: VersionReport[]): { notes: string[]; problems: string[] };
  /** Whether a member left without its mode counts as a plain frame of `modesDropped`. */
  modesOwnFrames: boolean;
  /** The frames share one theme, which the set reports once rather than each frame. */
  sharedTheme: boolean;
  shared?: SharedComponents;
  /** The set's name in the report, when not its first page's title: a site's. */
  name?: string;
};

/** The theme its frames share, reported once: their raw values summed, their notes joined. */
function sharedTheme(kept: VersionReport[]): SetReport["theme"] {
  const themed = kept.filter((v) => v.theme);
  const first = themed[0];
  if (!first?.theme) return undefined;
  const raws = themed.flatMap((v) => (v.report.raw ? [v.report.raw] : []));
  const raw =
    raws.length > 0
      ? {
          ...raws[0],
          colors: raws.reduce((n, r) => n + r.colors, 0),
          radii: raws.reduce((n, r) => n + r.radii, 0),
          spacing: raws.reduce((n, r) => n + r.spacing, 0),
        }
      : undefined;
  const themes = themed.map((v) => v.theme as ThemeReport);
  return {
    report: { ...first.report, ...(raw ? { raw } : {}) },
    theme: {
      ...first.theme,
      twins: Math.max(...themes.map((t) => t.twins)),
      inferred: [...new Set(themes.flatMap((t) => t.inferred))],
      variablesRenamed: Math.max(...themes.map((t) => t.variablesRenamed)),
      modesDropped: [...new Set(themes.flatMap((t) => t.modesDropped))],
      legacyCollections: themes.some((t) => t.legacyCollections),
    },
  };
}

/** A version named by its size first, since the page title is the same for all of a file. */
const nameOf = (v: LoadedFile) => {
  const label = v.capture.version?.label;
  return label ? `${label} · ${v.name}` : v.name;
};

/** A set of theme or language versions: one token collection, a mode per version (Stage 3). */
function modesSpec(set: VersionSet, ctx: SetContext): SetSpec {
  const { port, signal, options, plans } = ctx;
  const merged = mergeVersions(
    set.versions.map((v, i) => ({
      label: v.capture.version?.label ?? "",
      plan: plans[i] as Plan,
      cssValues: v.capture.tokens.cssCustomProperties,
    }))
  );
  plans.length = 0;
  return {
    // Mode names are the labels made unique, so the frames are told apart the same way.
    members: set.versions.map((version, i) => ({
      version,
      plan: merged.plans[i] as Plan,
      label: merged.tokens.modes[i] ?? "",
    })),
    async open() {
      await port.beginSet();
      if (signal?.aborted) return null;
      return new Set((await port.importModes(merged.tokens, options)).droppedVersions);
    },
    notes: () => ({ notes: merged.report, problems: [] }),
    modesOwnFrames: true,
    sharedTheme: false,
  };
}

/** The sentence for frames a device set left without their Device or Breakpoint mode. */
export function plainFramesLine(count: number): string {
  return count === 1
    ? "1 frame couldn't get its device or breakpoint modes and keeps its captured values, not linked to variables."
    : `${count} frames couldn't get their device or breakpoint modes and keep their captured values, not linked to variables.`;
}

/** A frame's plan with the shared definitions in front, and the fonts and images they use. */
function withShared(plan: Plan, shared: PlanOp[]): Plan {
  const fonts = new Map(plan.fonts.map((f) => [`${f.family}\u0000${f.style}`, f]));
  const hashes = new Set(plan.assetHashes);
  for (const op of shared) {
    if (op.op === "text")
      for (const r of op.runs)
        fonts.set(`${r.fontName.family}\u0000${r.fontName.style}`, r.fontName);
    if (op.op === "image") hashes.add(op.hash);
    if (op.op === "frame") for (const p of op.fills) if (p.type === "IMAGE") hashes.add(p.hash);
    if (op.op !== "instance") continue;
    for (const o of op.overrides) {
      if (o.kind === "image") hashes.add(o.hash);
      if (o.kind === "text")
        for (const r of o.runs)
          fonts.set(`${r.fontName.family}\u0000${r.fontName.style}`, r.fontName);
    }
  }
  return {
    ...plan,
    ops: [...shared, ...plan.ops],
    fonts: [...fonts.values()],
    assetHashes: [...hashes],
  };
}

/**
 * A version's images, and those its frame's shared definitions use from the set's other versions:
 * a definition comes from the widest version that has it.
 */
async function assetsFor(
  version: LoadedFile,
  plan: Plan,
  versions: LoadedFile[],
  assetsOf: SetContext["assetsOf"]
): Promise<Map<string, Uint8Array>> {
  const own = await assetsOf(version);
  const assets = new Map(own);
  for (const other of versions) {
    const missing = plan.assetHashes.filter((h) => !assets.has(h));
    if (missing.length === 0) break;
    if (other === version) continue;
    const more = await assetsOf(other);
    for (const hash of missing) {
      const data = more.get(hash);
      if (data) assets.set(hash, data);
    }
  }
  return assets;
}

/** What a device set's shared definitions came to in Figma, for the set's notes. */
function sharedLines(made: SetResult["components"]): string[] {
  if (!made) return [];
  const lines = [...made.notes];
  const { hoverVariants: n } = made;
  if (n > 0) lines.push(`State variants: ${n}.`);
  const failure = hoverFailureLine(made);
  if (failure) lines.push(failure);
  return lines;
}

/** The line about components that got no state variant, or none when every one did. */
function hoverFailureLine(made: SetResult["components"]): string | undefined {
  const failed = made?.hoverFailures ?? 0;
  if (failed === 0) return undefined;
  return failed === 1
    ? "1 component could not get a state variant and stays as imported."
    : `${failed} components could not get a state variant and stay as imported.`;
}

/** The most failed links the report names; the rest are counted. */
const NAMED_LINK_FAILURES = 10;

/** Why a link got no interaction, as the report says it. */
const LINK_FAILURE_REASONS: Record<LinkFailure["reason"], string> = {
  "no-frame": "that page has no frame of this kind.",
  refused: "Figma refused the click.",
  "not-found": "the layer isn't in its instance.",
  gone: "Figma replaced the layer and its copy wasn't found.",
};

/** What became of a site's links: interactions made, refused, and those to pages not imported. */
export function linkLines(made: LinkResult | undefined, elsewhere: number): string[] {
  const lines: string[] = [];
  if (made && made.made > 0) {
    lines.push(
      made.made === 1
        ? "Links: 1 became a prototype interaction."
        : `Links: ${made.made} became prototype interactions.`
    );
  }
  lines.push(...linkFailureLines(made));
  if (elsewhere > 0) {
    lines.push(
      elsewhere === 1
        ? "1 link points to a page that was not imported."
        : `${elsewhere} links point to pages that were not imported.`
    );
  }
  return lines;
}

/** The links that couldn't be added: a count, then each one named with why, up to a limit. */
export function linkFailureLines(made: LinkResult | undefined): string[] {
  const lines: string[] = [];
  if (made && made.failed > 0) {
    const named = made.failures ?? [];
    const count =
      made.failed === 1
        ? "1 link couldn't be added in Figma"
        : `${made.failed} links couldn't be added in Figma`;
    lines.push(`${count}${named.length > 0 ? ":" : "."}`);
    for (const f of named.slice(0, NAMED_LINK_FAILURES)) {
      lines.push(`${f.layer} in ${f.frame} → ${f.page}: ${LINK_FAILURE_REASONS[f.reason]}`);
    }
    if (named.length > NAMED_LINK_FAILURES) {
      lines.push(`And ${named.length - NAMED_LINK_FAILURES} more.`);
    }
  }
  return lines;
}

export const RESPONSIVE_LABEL = "Responsive";

/** Takes a plan's accessibility notes off: mains and responsive frames carry none. */
function dropA11y(ops: PlanOp[]): void {
  for (const op of ops) {
    delete op.a11y;
    if (op.op === "instance") delete op.a11yAt;
  }
}

/** Takes the notes off every layer inside a main, an instance's own included. */
function dropMainA11y(ops: PlanOp[]): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  const inMain = new Map<string, boolean>();
  const isIn = (op: PlanOp): boolean => {
    const chain: PlanOp[] = [];
    let found = false;
    for (let at: PlanOp | undefined = op; at; ) {
      const known = inMain.get(at.id);
      if (known !== undefined) {
        found = known;
        break;
      }
      chain.push(at);
      if (at.op === "frame" && at.component) {
        found = true;
        break;
      }
      at = at.parent === null ? undefined : byId.get(at.parent);
    }
    for (const seen of chain) inMain.set(seen.id, found);
    return found;
  };
  dropA11y(ops.filter(isIn));
}

/**
 * A page imported on its own, its texts rated for contrast as a device frame's are, and its page's
 * issues and passes gathered for the report. Without the option its plan has no notes to rate.
 */
function annotated(plan: Plan, capture: Capture, on: boolean): { plan: Plan; page?: PageA11y } {
  if (!on) return { plan };
  dropMainA11y(plan.ops);
  const page = pageA11y();
  page.facts = hasA11yFacts(capture);
  const { passed, unthemed } = rateContrast(plan.ops, [], plan.tokens.layers);
  noteFrame(page, plan.ops, passed, unthemed);
  return { plan, page };
}
const MAX_RESPONSIVE_LINES = 10;

/** In words, the largest way a layer differs from the page. */
function offBy({ dx, dy, dw, dh }: ResponsiveOff): string {
  const [amount, more, less] = (
    [
      [dh, "taller", "shorter"],
      [dw, "wider", "narrower"],
      [dy, "lower", "higher"],
      [dx, "further right", "further left"],
    ] as const
  ).reduce((best, next) => (Math.abs(next[0]) > Math.abs(best[0]) ? next : best));
  return `${Math.round(Math.abs(amount))} px ${amount > 0 ? more : less} than on the page`;
}

/** What the sandbox's check of the responsive frame found, one line per layer and mode. */
export function responsiveLines(result: ResponsiveResult | undefined): string[] {
  if (!result) return [];
  const lines = result.off.map((off) =>
    off.hidden
      ? `Responsive frame: in ${off.mode}, ${off.name} is hidden where the page shows it.`
      : `Responsive frame: in ${off.mode}, ${off.name} is ${offBy(off)}.`
  );
  const shown = lines.slice(0, MAX_RESPONSIVE_LINES);
  const more = lines.length - shown.length;
  if (more > 0) shown.push(`Responsive frame: ${more} more differences from the page.`);
  for (const mode of result.unchecked) shown.push(`Responsive frame: not checked in ${mode}.`);
  const failure = bindFailureLine(result);
  if (failure) shown.push(failure);
  return shown;
}

/** The responsive frame's layers that couldn't be switched by breakpoint, or none. */
function bindFailureLine(result: ResponsiveResult | undefined): string | undefined {
  const n = result?.bindFailures ?? 0;
  if (n === 0) return undefined;
  return n === 1
    ? "Responsive frame: 1 layer couldn't be switched by breakpoint and shows in every one."
    : `Responsive frame: ${n} layers couldn't be switched by breakpoint and show in every one.`;
}

/** A page captured on devices, and extra captures for its breakpoints: a frame per device. */
function devicesSpec(
  set: VersionSet,
  ctx: SetContext,
  placement: Placement,
  leftOut: string[],
  /** A site: per version its page, the pages' names, and the site's name. */
  site?: {
    pages: number[];
    names: string[];
    name: string;
    /** Each page's requested and loaded address, and every address the run asked for. */
    addresses?: SitePage[];
    run?: string[];
  }
): SetSpec {
  const { port, signal, options, plans, components } = ctx;
  const merge = mergeDevices(
    set.versions.map(
      (v, i): DeviceEntry => ({
        capture: v.capture,
        plan: plans[i] as Plan,
        components: components[i] ?? null,
      })
    ),
    // Its mode switches by variables: without them its breakpoints would all show at once.
    {
      leftOut,
      responsive: options.responsiveFrame && options.tokens,
      ...(site ? { pages: site.pages } : {}),
    }
  );
  plans.length = 0;
  components.length = 0;
  const { layers } = merge;
  const rootWidth = (plan: Plan) =>
    plan.ops.find((op) => op.op === "frame" && op.parent === null && !op.component)?.w ?? 0;
  // The shared mains open on the widest frame's modes, as the mapper took them from it.
  const widest = merge.frames.reduce<(typeof merge.frames)[number] | undefined>(
    (best, frame) =>
      !best ||
      rootWidth(merge.plans[frame.index] as Plan) > rootWidth(merge.plans[best.index] as Plan)
        ? frame
        : best,
    undefined
  );
  const ops = merge.components;
  const shared: SharedComponents | undefined =
    ops.length > 0 && widest
      ? {
          ops,
          keys: ops.flatMap((op) => (op.op === "frame" && op.component ? [op.component.key] : [])),
          device: { mode: widest.device, breakpoint: widest.breakpoint },
          icons: (() => {
            const keys = new Set(
              ops.flatMap((op) => (op.op === "frame" && op.component ? [op.component.key] : []))
            );
            const all = iconKeys([...ops, ...merge.plans.flatMap((p) => p.ops)]);
            return [...all].filter((k) => keys.has(k));
          })(),
        }
      : undefined;
  const { responsive } = merge;
  const pageMeta = (page: number | undefined) =>
    site && page !== undefined ? { page: { index: page, name: site.names[page] ?? "" } } : {};
  const frames: SetMember[] = merge.frames.map((frame) => ({
    version: set.versions[frame.index] as LoadedFile,
    plan: merge.plans[frame.index] as Plan,
    label: frame.device,
    device: { mode: frame.device, breakpoint: frame.breakpoint },
    ...pageMeta(frame.page),
  }));
  /** A site's members: each page's frames, then its responsive frame, page after page. */
  const sitePages = (): SetMember[] =>
    (site?.names ?? []).flatMap((_, page) => {
      const own = merge.frames.filter((f) => f.page === page);
      const made = merge.responsivePages?.[page];
      const wide = own.reduce<(typeof own)[number] | undefined>(
        (best, f) =>
          !best ||
          rootWidth(merge.plans[f.index] as Plan) > rootWidth(merge.plans[best.index] as Plan)
            ? f
            : best,
        undefined
      );
      const members = frames.filter((m, at) => merge.frames[at]?.page === page);
      return made && wide
        ? [
            ...members,
            {
              version: set.versions[wide.index] as LoadedFile,
              plan: made.plan,
              label: RESPONSIVE_LABEL,
              device: { mode: "", breakpoint: made.breakpoint },
              responsive: { checks: made.checks },
              ...pageMeta(page),
            },
          ]
        : members;
    });
  // After the device frames, on the widest breakpoint and no Device mode: it holds layers of every
  // width, so its images are the whole set's.
  const responsiveMember: SetMember[] =
    responsive && widest
      ? [
          {
            version: set.versions[widest.index] as LoadedFile,
            plan: responsive.plan,
            label: RESPONSIVE_LABEL,
            device: { mode: "", breakpoint: responsive.breakpoint },
            responsive: { checks: responsive.checks },
          },
        ]
      : [];
  const pageMembers = site ? sitePages() : [...frames, ...responsiveMember];
  // The File structure's element pages: the variables and text styles this set made, shown and
  // bound, after the frames, on the widest frame's modes so they resolve.
  const widestPlan = widest ? (merge.plans[widest.index] as Plan) : undefined;
  const elementMembers: SetMember[] =
    placement === "file-structure" && options.tokens && widest && widestPlan
      ? planElementPages(
          layers,
          widestPlan.tokens.textStyles,
          site?.name ?? importName((set.versions[0] as LoadedFile).capture.source)
        ).map((element) => ({
          version: set.versions[widest.index] as LoadedFile,
          plan: { ...widestPlan, ops: element.ops, fonts: element.fonts, assetHashes: [] },
          label: element.page,
          elementPage: element.page,
          rootName: site?.name ?? importName((set.versions[0] as LoadedFile).capture.source),
          device: { mode: widest.device, breakpoint: widest.breakpoint },
        }))
      : [];
  const members = [...pageMembers, ...elementMembers];
  // A site's links point at its imported pages; a main's layers and other links keep none.
  let elsewhere = 0;
  if (site?.addresses) {
    resolveLinks(ops, site.addresses, site.run ?? [], -1);
    for (const member of members) {
      const counted = resolveLinks(
        member.plan.ops,
        site.addresses,
        site.run ?? [],
        member.page?.index ?? -1
      );
      // The responsive frame repeats its page's links; they are counted on the device frames.
      if (!member.responsive) elsewhere += counted.elsewhere;
    }
  }
  // Each page's widest device frame is annotated with its notes and contrast: the narrower ones
  // say the same again. The shared mains and the responsive frame carry none. Without the option
  // the plans have none to begin with.
  dropA11y(ops);
  const widestOfPage = new Map<number, SetMember>();
  for (const member of members) {
    if (member.responsive || member.elementPage) continue;
    const index = member.page?.index ?? 0;
    const best = widestOfPage.get(index);
    if (!best || rootWidth(member.plan) > rootWidth(best.plan)) widestOfPage.set(index, member);
  }
  /** Each frame's issues and passes, gathered into its page's once the frame has imported. */
  const a11yFrames: { member: SetMember; index: number; frame: PageA11y }[] = [];
  /** The issues each page's widest frame says, by element: a narrower frame says only others. */
  const saidOnPage = new Map<number, Set<string>>();
  const issueKeys = (planOps: PlanOp[]): string[] =>
    planOps.flatMap((op) => [
      ...(op.a11y ?? []).flatMap((n) => (n.issue && n.element ? [`${n.issue}\0${n.element}`] : [])),
      ...(op.op === "instance"
        ? (op.a11yAt ?? []).flatMap((at) =>
            at.notes.flatMap((n) => (n.issue && n.element ? [`${n.issue}\0${n.element}`] : []))
          )
        : []),
    ]);
  /** Keeps a narrower frame's issues the widest frame of its page doesn't say. */
  const onlyNew = (planOps: PlanOp[], said: Set<string>) => {
    const fresh = (n: A11yNote) =>
      n.issue !== undefined && !(n.element && said.has(`${n.issue}\0${n.element}`));
    for (const op of planOps) {
      if (op.a11y) {
        op.a11y = op.a11y.filter(fresh);
        if (op.a11y.length === 0) delete op.a11y;
      }
      if (op.op === "instance" && op.a11yAt) {
        op.a11yAt = op.a11yAt
          .map((at) => ({ ...at, notes: at.notes.filter(fresh) }))
          .filter((at) => at.notes.length > 0);
        if (op.a11yAt.length === 0) delete op.a11yAt;
      }
    }
  };
  const isWidest = (member: SetMember) => widestOfPage.get(member.page?.index ?? 0) === member;
  // The widest frames first, so each narrower one knows what its page already says.
  const ordered = [...members.filter(isWidest), ...members.filter((m) => !isWidest(m))];
  for (const member of ordered) {
    const narrower = !member.responsive && !member.elementPage && !isWidest(member);
    if (member.responsive || member.elementPage || !options.a11yAnnotations) {
      if (narrower) member.quiet = true;
      dropA11y(member.plan.ops);
      continue;
    }
    // A frame's own mains are made once for all its copies, so they carry none either.
    dropMainA11y(member.plan.ops);
    const { passed, unthemed } = rateContrast(member.plan.ops, ops, member.plan.tokens.layers, {
      device: member.device?.mode ?? null,
      breakpoint: member.device?.breakpoint ?? null,
    });
    const index = member.page?.index ?? 0;
    if (narrower) {
      // It says the same as the widest frame but for its own issues: only those stay.
      onlyNew(member.plan.ops, saidOnPage.get(index) ?? new Set());
      if (issueKeys(member.plan.ops).length === 0) member.quiet = true;
    } else {
      saidOnPage.set(index, new Set(issueKeys(member.plan.ops)));
    }
    // A later page's lines say which page they are about, as the merge's do.
    const frame = pageA11y(index > 0 ? `${pathOf(member.version.capture.source.url)}: ` : "");
    frame.facts = hasA11yFacts(member.version.capture);
    noteFrame(frame, member.plan.ops, passed, unthemed);
    a11yFrames.push({ member, index, frame });
  }
  // A header or footer every page repeats is said once, on the first page, once counted above.
  const siteNamed = new Set(merge.siteParts ?? []);
  const siteKeys = new Set(
    ops.flatMap((op) =>
      op.op === "frame" &&
      op.parent === null &&
      op.component &&
      (siteNamed.has(op.component.name) || siteNamed.has(op.component.set?.name ?? ""))
        ? [op.component.key]
        : []
    )
  );
  onceForSite(
    a11yFrames.map(({ member, index }) => ({ index, ops: member.plan.ops })),
    siteKeys
  );
  return {
    members,
    ...(shared ? { shared } : {}),
    ...(site ? { name: site.name } : {}),
    async open() {
      const first = set.versions[0] as LoadedFile;
      await port.beginDeviceSet({
        name: site?.name ?? importName(first.capture.source),
        layers,
        options,
        placement,
      });
      return signal?.aborted ? null : new Set();
    },
    notes(result, kept) {
      const lines: string[] = site ? [`Pages: ${site.names.join(", ")}`] : [];
      const problems: string[] = [];
      lines.push(...linkLines(result.links, elsewhere));
      problems.push(...linkFailureLines(result.links));
      // The modes Figma made, not the ones planned: a mode limit can leave some out.
      const settled = result.layers?.modes ?? [];
      for (const kind of ["device", "breakpoint", "language"] as const) {
        const made = settled.find((m) => m.kind === kind)?.created ?? [];
        if (made.length > 0) lines.push(`${COLLECTION_NAMES[kind]}: ${made.join(", ")}`);
      }
      for (const { collection, added } of settled) {
        if (added.length > 0) lines.push(`Modes added: ${collection} ${added.join(", ")}.`);
      }
      const dropped = [...new Set(result.layers?.modesDropped ?? [])];
      if (dropped.length > 0) {
        const line = `Not created: ${dropped.join(", ")}.`;
        lines.push(line);
        problems.push(line);
      }
      lines.push(...merge.report);
      for (const made of kept.filter((v) => v.responsive)) {
        // A later page's lines say which page they are about, as the merge's do.
        const path = made.page && made.page.index > 0 ? `${made.page.path}: ` : "";
        lines.push(...responsiveLines(made.responsive).map((line) => `${path}${line}`));
        const failure = bindFailureLine(made.responsive);
        if (failure) problems.push(`${path}${failure}`);
      }
      lines.push(...sharedLines(result.components));
      // Every line the sandbox gives about components says what Figma wouldn't do.
      problems.push(...(result.components?.notes ?? []));
      const hover = hoverFailureLine(result.components);
      if (hover) problems.push(hover);
      const plain = result.plainVersions?.length ?? 0;
      if (plain > 0) {
        lines.push(plainFramesLine(plain));
        problems.push(plainFramesLine(plain));
      }
      if (options.a11yAnnotations) {
        const frames = kept.filter((v) => v.label !== RESPONSIVE_LABEL);
        const counts = frames.map((v) => ({ label: v.label, counts: v.a11y }));
        lines.push(...frameLines(counts));
        problems.push(...frameFailureLines(counts));
        // Only the frames that are in Figma: a failed frame's issues are nowhere to be seen.
        const pages = new Map<number, PageA11y>();
        for (const { member, index, frame } of a11yFrames) {
          if (!member.imported) continue;
          const page = pages.get(index) ?? pageA11y(frame.prefix);
          page.facts ||= frame.facts;
          for (const [kind, elements] of frame.issues) {
            const seen = page.issues.get(kind) ?? new Set<string>();
            for (const element of elements) seen.add(element);
            page.issues.set(kind, seen);
          }
          for (const element of frame.passed) page.passed.add(element);
          for (const element of frame.unthemed) page.unthemed.add(element);
          pages.set(index, page);
        }
        for (const index of [...pages.keys()].sort((a, b) => a - b))
          lines.push(...pageLines(pages.get(index) as PageA11y));
      }
      return { notes: lines, problems };
    },
    modesOwnFrames: false,
    sharedTheme: true,
  };
}

/**
 * Create one page's set of frames: one collection set, the modes each frame takes, one undo step.
 * A frame that fails is named and the others stay, and a set with none left is undone. Cancel
 * takes back the whole set.
 */
async function importSet(
  set: VersionSet,
  ctx: SetContext,
  makeSpec: () => SetSpec
): Promise<SetOutcome> {
  const { port, onState, signal, options, fail, unit } = ctx;
  const kept: VersionReport[] = [];
  const failed = new Set<LoadedFile>();
  let members: SetMember[] = [];
  let open = false;
  const cancelled = { versions: [], report: null, cancelled: true };
  const stop = async () => {
    if (open) {
      open = false;
      await port.cancel();
    }
    return cancelled;
  };

  try {
    const spec = makeSpec();
    members = spec.members;
    /** The shared definitions, until a frame that brought them has imported. */
    let carry = spec.shared;
    let total = members.reduce((sum, m) => sum + m.plan.ops.length, 0) + (carry?.ops.length ?? 0);
    let carried = false;

    // Set first: an open that fails halfway may still have created state to cancel.
    open = true;
    const dropped = await spec.open();
    if (!dropped || signal?.aborted) return await stop();

    let plainFrames = 0;
    let done = 0;
    /** The element pages Figma couldn't make, which the notes name. */
    const elementFailed: string[] = [];
    let lastFile: FileInfo | undefined;
    for (const [i, member] of members.entries()) {
      if (signal?.aborted) return await stop();
      // With no frame of the page made, the set fails as a whole: no element page shows its tokens.
      if (member.elementPage && kept.length === 0) continue;
      const { version } = member;
      // The responsive frame is one more frame of the last file, not a file of its own; so are the
      // element pages.
      const index = Math.min(ctx.firstFile + i, ctx.totalFiles);
      const file: FileInfo =
        member.elementPage && lastFile
          ? lastFile
          : { index, total: ctx.totalFiles, name: version.name, unit };
      lastFile = file;
      onState({ step: "working", done, total, file });
      // A frame left without its modes loses its own tokens; the shared mains keep theirs.
      const own = dropped.has(i) ? stripTokens(member.plan) : member.plan;
      const plan = carry ? withShared(own, carry.ops) : own;
      // Brought again after a frame that failed: counted again.
      if (carry && carried) total += carry.ops.length;
      if (carry) carried = true;
      try {
        const report = await importVersion(
          {
            plan,
            // The responsive frame holds layers of every width, and so their images.
            assets: member.elementPage
              ? new Map()
              : carry || member.responsive
                ? await assetsFor(version, plan, set.versions, ctx.assetsOf)
                : await ctx.assetsOf(version),
            rootName: member.rootName ?? member.page?.name ?? importName(version.capture.source),
            version: {
              name: version.name,
              label: member.label,
              ...(member.page
                ? { page: { index: member.page.index, path: pathOf(version.capture.source.url) } }
                : {}),
            },
            setIndex: i,
            ...(member.device ? { device: member.device } : {}),
            ...(carry
              ? { components: { keys: carry.keys, device: carry.device, icons: carry.icons } }
              : {}),
            ...(member.responsive ? { responsive: member.responsive } : {}),
            ...(member.page ? { page: member.page } : {}),
            ...(member.elementPage ? { elementPage: member.elementPage } : {}),
          },
          { port, onState, signal, options, file, progress: { done, total } }
        );
        if (!report) {
          open = false;
          return cancelled;
        }
        // A narrower frame has no notes, so no annotation line of its own.
        if (member.quiet) delete report.a11y;
        // An element page is no frame of the page: it stays out of the report's frames.
        if (!member.elementPage) kept.push(report);
        member.imported = true;
        carry = undefined;
        if (dropped.has(i)) plainFrames += 1;
      } catch (error) {
        // An element page is no size of the page: its failure is a note of its own.
        if (member.elementPage) elementFailed.push(member.elementPage);
        else {
          failed.add(version);
          fail(nameOf(version), error, version.several);
        }
      }
      done += plan.ops.length;
      // Let this frame's plan go before the next is made.
      member.plan = undefined as unknown as Plan;
    }

    if (signal?.aborted) return await stop();
    const result = await port.endSet();
    open = false;
    if (kept.length === 0) return { versions: [], report: null, cancelled: false };
    const theme = spec.sharedTheme ? sharedTheme(kept) : undefined;
    if (spec.sharedTheme) for (const version of kept) delete version.theme;
    const lines = spec.notes(result, kept);
    const pagesFailed = elementFailed.map((page) => `The ${page} page couldn't be made.`);
    return {
      versions: kept,
      cancelled: false,
      report: {
        name: spec.name ?? importName((set.versions[0] as LoadedFile).capture.source),
        modes: result.modes,
        modesDropped: spec.modesOwnFrames ? result.modesDropped : 0,
        plainFrames,
        stylesCreated: result.stylesCreated,
        stylesReused: result.stylesReused,
        variablesCreated: result.variablesCreated,
        variablesReused: result.variablesReused,
        tokenFailures: result.tokenFailures,
        layoutFailures: result.layoutFailures,
        notes: [...lines.notes, ...pagesFailed],
        problems: [...lines.problems, ...pagesFailed],
        ...(theme ? { theme } : {}),
      },
    };
  } catch (error) {
    // Nothing of the set is left, so every frame of it failed.
    if (open) {
      try {
        await port.cancel();
      } catch {
        // The failures below are what matter.
      }
    }
    // The element pages are no sizes of the page: the sizes alone are named.
    const sizes = members.filter((m) => !m.elementPage);
    const frames = sizes.length > 0 ? sizes.map((m) => m.version) : set.versions;
    for (const version of frames)
      if (!failed.has(version)) fail(nameOf(version), error, version.several);
    return { versions: [], report: null, cancelled: false };
  }
}

/** Whether `pair` is the other theme of `capture`: the same page, version, language and site page. */
export function isTwin(capture: Capture, pair: Capture): boolean {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  return (
    pair.source.url === capture.source.url &&
    same(pair.version, capture.version) &&
    same(pair.language?.code, capture.language?.code) &&
    same(pair.site?.index, capture.site?.index)
  );
}

/** Whether a set imports as devices: two or more captures, none of them a theme or a language. */
export function isDeviceSet(set: VersionSet): boolean {
  return (
    set.versions.length > 1 &&
    set.versions.every((v) => (v.capture.version?.kind ?? "viewport") === "viewport")
  );
}

/** Collections that switch by mode, listed with their counts; the rest are listed by name. */
const SWITCHING = new Set(["device", "breakpoint", "language", "colorMode"]);

/** The collections a device set's layers make, in one line, and the modes over `limit`. */
export function summarizeLayers(layers: PlanLayers, limit: number | null): ContentsSummary {
  const switching: string[] = [];
  const named: string[] = [];
  const overLimit: string[] = [];
  for (const { kind, name, modes } of layers.collections) {
    if (!SWITCHING.has(kind)) {
      named.push(name);
      continue;
    }
    const n = modes.length;
    switching.push(
      switching.length === 0 ? `${name} ${n} ${n === 1 ? "mode" : "modes"}` : `${name} ${n}`
    );
    if (limit !== null && n > limit) {
      overLimit.push(
        `${name} needs ${n} modes. This file allows ${limit}, so ${n - limit} will be left out.`
      );
    }
  }
  const parts = [...switching, ...(named.length > 0 ? [named.join(", ")] : [])];
  return { collections: parts.join(" · "), components: "", overLimit };
}

/** `Components: Button (4 variants), Card`: sets with their variant count, then other components. */
export function summarizeComponents(
  sets: { name: string; variants: number }[],
  plain: string[]
): string {
  const parts = [
    ...sets.map((s) => `${s.name} (${s.variants} variant${s.variants === 1 ? "" : "s"})`),
    ...plain,
  ];
  return parts.length > 0 ? `Components: ${parts.join(", ")}` : "";
}

/**
 * A capture of another language than the page's own, in a set that holds the page's own: the
 * review lists it under its device and its language, not as a device of its own.
 */
function otherLanguage(v: LoadedFile, versions: LoadedFile[]): boolean {
  return (
    v.capture.language?.current === false &&
    versions.some((w) => w.capture.language?.current === true)
  );
}

/** The device a capture was taken on: its device id, or the width it was laid out at. */
const deviceOf = (v: LoadedFile) => v.capture.version?.device?.id ?? `${captureWidth(v.capture)}`;

/**
 * The versions of a device set the review keeps: the ticks are for the page's own captures, and
 * another language's capture goes with its device, when its language is ticked too.
 */
function keptVersions(
  versions: LoadedFile[],
  devices: boolean[],
  extras: boolean[],
  languages?: string[]
): LoadedFile[] {
  const own = ticked(
    versions.filter((v) => !otherLanguage(v, versions)),
    isExtra,
    devices,
    extras
  );
  const onDevices = new Set(own.filter((v) => !isExtra(v)).map(deviceOf));
  return versions.filter((v) =>
    otherLanguage(v, versions)
      ? onDevices.has(deviceOf(v)) &&
        (!languages || languages.includes(v.capture.language?.code ?? ""))
      : own.includes(v)
  );
}

/** The versions of a device set the ticks keep: one tick per device, then one per extra. */
function ticked<T>(
  versions: T[],
  isExtraAt: (v: T) => boolean,
  devices: boolean[],
  extras: boolean[]
): T[] {
  let d = 0;
  let e = 0;
  return versions.filter((v) => (isExtraAt(v) ? extras[e++] : devices[d++]) !== false);
}

/**
 * Import the chosen files. Files of one page form a set: two or more import together, with a mode
 * per version, and a page with one file takes the single-file flow. Sets import one after another,
 * each its own undo step. The review step shows once, with the missing fonts of every file. A bad
 * file is reported by name and the others carry on.
 *
 * Cancel stops the run and undoes the set or the file in hand; those already finished stay.
 */
export async function runImports(
  files: File[],
  port: ImportPort,
  onState: (s: ImportState) => void,
  session?: ReviewSession,
  /** Aborted by the user's Cancel; checked between steps, images and batches. */
  signal?: AbortSignal
): Promise<void> {
  const failures: FileFailure[] = [];
  const fail = (name: string, error: unknown, size = false) =>
    failures.push({ name, message: messageForError(error), ...(size ? { size } : {}) });
  const unit = files.length === 1 ? "size" : "file";
  const finishWithError = () => {
    const message =
      failures.length === 1
        ? (failures[0]?.message ?? "")
        : [failuresHeading(failures), ...failures.map((f) => `${f.name}: ${f.message}`)].join("\n");
    onState({ step: "error", message });
  };
  /** Counts the files until they are read, then the versions in them. */
  let counted = files.length;
  /** Files are numbered one way throughout: by position in the order they were dropped. */
  const working = (index: number, name: string, done = 0, total = 0): ImportState => ({
    step: "working",
    done,
    total,
    file: { index, total: counted, name, unit },
  });

  try {
    if (files.length > MAX_FILES) return onState({ step: "error", message: TOO_MANY_FILES });
    if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) {
      return onState({ step: "error", message: TOO_MANY_BYTES });
    }

    // Pass 1, one file at a time: keep each capture but let its images go, unless it is the only
    // capture. The images are read again when their version imports.
    const sources = new Map<Capture["source"], { file: File; index: number }>();
    const assetKeys = new Map<Capture["source"], Set<string>>();
    const light: LoadedFile[] = [];
    /**
     * Each capture's Dark pair, by the capture: the dark pass puts a pair right after its twin in
     * the same file, so two captures of one page never take each other's.
     */
    const darkOf = new Map<Capture["source"], Capture>();
    for (const [i, file] of files.entries()) {
      onState(working(i + 1, file.name));
      try {
        const loaded = await loadFile(file, files.length === 1);
        let twin: LoadedFile | undefined;
        for (const [index, one] of loaded.entries()) {
          // A capture of the page in its other theme pairs with its twin: no version of its own.
          if (one.capture.pairOf) {
            if (twin && isTwin(twin.capture, one.capture)) {
              // By source: grouping copies a capture, but its source object stays the same.
              if (one.capture.pairOf.theme === "Dark") darkOf.set(twin.capture.source, one.capture);
              else {
                // The page was captured dark: its Light pair is the capture the import builds
                // from, everywhere, and the dark one is laid on. The file reads it as before.
                const lightOne = { ...one.capture, themeChoice: twin.capture.themeChoice };
                sources.set(lightOne.source, sources.get(twin.capture.source) as never);
                assetKeys.set(lightOne.source, assetKeys.get(twin.capture.source) as never);
                darkOf.set(lightOne.source, twin.capture);
                twin.capture = lightOne;
              }
            }
            twin = undefined;
            continue;
          }
          sources.set(one.capture.source, { file, index });
          assetKeys.set(one.capture.source, new Set(one.assets.keys()));
          light.push(one);
          twin = one;
        }
        // Only a drop of one capture keeps its images; they are read again for any other. A dark
        // pair is no capture of its own here, so a size and its pair keep theirs.
        const own = loaded.filter((one) => !one.capture.pairOf).length;
        if (!(files.length === 1 && own === 1)) {
          for (const one of loaded) {
            one.assets.clear();
            one.assets = new Map();
          }
        }
      } catch (error) {
        fail(file.name, error);
      }
      if (signal?.aborted) return onState({ step: "idle" });
    }
    if (light.length === 0) return finishWithError();
    // A site's file holds up to a page's captures for each of its pages.
    if (light.length > MAX_CAPTURES * MAX_SITE_PAGES) {
      return onState({ step: "error", message: TOO_MANY_PAGES });
    }
    const single = light.length === 1;
    if (!single) for (const one of light) one.assets = new Map();
    // Progress counts versions from here on.
    counted = light.length;

    const grouped = groupVersions(light);
    /** A run over several pages: its pages in the run's order, imported as one site. */
    const site = siteOrder(grouped);
    const sets = site ?? grouped;
    const tooMany = site
      ? sets.length > MAX_SITE_PAGES || sets.some((set) => set.versions.length > MAX_CAPTURES)
      : light.length > MAX_CAPTURES;
    if (tooMany) {
      return onState({ step: "error", message: site ? TOO_MANY_PAGES : TOO_MANY_CAPTURES });
    }
    const ordered = sets.flatMap((s) => s.versions);
    /**
     * A capture's plan, with its Dark pair laid on when both themes are chosen. A page captured
     * dark was swapped for its Light pair when read. Only the layered path pairs.
     */
    const planOf = (
      capture: Capture,
      opts: PlanOptions,
      fonts?: Parameters<typeof mapCaptureParts>[3]
    ) => {
      // Both themes chosen: in the review when it showed them, else when capturing.
      const themes = opts.themes ?? capture.themeChoice;
      const dark =
        opts.layers && themes?.light && themes.dark ? darkOf.get(capture.source) : undefined;
      if (!dark) return mapCaptureParts(capture, available, opts, fonts);
      return mapCaptureParts(capture, available, { ...opts, darkPair: dark }, fonts);
    };
    // Grouping may relabel (copy) a file, but its capture's source object stays the same.
    const sourceOf = (v: LoadedFile) =>
      sources.get(v.capture.source) as { file: File; index: number };

    await yieldToPaint();
    const available = await port.listFonts();
    // One review for the drop, so its options belong to the first version's page alone.
    const hostname = hostnameOf(ordered[0]?.capture.source.url ?? "");
    let options = sanitizeOptions(
      hostname ? await readPref(port, `options:${hostname}`) : undefined
    );

    const missing = new Map<string, string>();
    let firstPlan: ReturnType<typeof mapCaptureParts> | undefined;
    // A page imported on its own, or on devices, gets the layered collections; a set of themes or
    // languages keeps one.
    // Its layers carry their accessibility notes, which device frames and pages are annotated with.
    const alone = (o: ImportOptions) => ({ ...o, layers: true, a11y: o.a11yAnnotations });
    // A site's pages are device sets, even one captured at a single size.
    const layered = new Set(sets.filter((s) => site || isDeviceSet(s)).flatMap((s) => s.versions));
    /** The review shows the first device set's contents, from these plans: a site's first page's. */
    const firstDevices = site ? sets[0] : sets.find(isDeviceSet);
    /** A lone page that holds a dark theme is reviewed too, so the user can choose its themes. */
    const reviewed =
      firstDevices ??
      (ordered.length === 1 && ordered[0] && holdsDark(ordered[0].capture) ? sets[0] : undefined);
    const previewParts = new Map<LoadedFile, ReturnType<typeof mapCaptureParts>>();
    for (const v of ordered) {
      const layers = ordered.length === 1 || layered.has(v);
      const made = planOf(v.capture, layers ? alone(options) : options);
      const { plan } = made;
      if (ordered.length === 1) firstPlan = made;
      if (session && reviewed?.versions.includes(v)) previewParts.set(v, made);
      mergeMissing(missing, missingFonts(plan.report, available));
    }
    const contents =
      session && reviewed
        ? await reviewContents(
            reviewed,
            previewParts,
            await readModeLimit(port),
            (v, themes) => planOf(v.capture, { ...alone(options), themes }),
            reviewed === firstDevices,
            site ?? undefined
          )
        : undefined;

    let overrides: Record<string, string> | undefined;
    let deviceChoice: ReviewDecision["contents"];
    /** A set as it imports: without the captures the user unticked, of the set the review showed. */
    const keptOf = (whole: VersionSet): VersionSet => {
      // A site's other pages keep the devices and breakpoints ticked for its first.
      if (site && deviceChoice && firstDevices && whole !== firstDevices) {
        const first = firstDevices.versions;
        const own = first.filter((v) => !isExtra(v) && !otherLanguage(v, first));
        const extras = first.filter(isExtra);
        const onDevices = new Set(
          own.filter((_, i) => deviceChoice?.devices[i] !== false).map(deviceOf)
        );
        const onExtras = new Set(
          extras
            .filter((_, i) => deviceChoice?.extras[i] !== false)
            .map((v) => v.capture.version?.breakpoint)
        );
        return {
          ...whole,
          versions: whole.versions.filter((v) =>
            isExtra(v) ? onExtras.has(v.capture.version?.breakpoint) : onDevices.has(deviceOf(v))
          ),
        };
      }
      const choice = whole === firstDevices ? deviceChoice : undefined;
      return choice
        ? {
            ...whole,
            versions: keptVersions(whole.versions, choice.devices, choice.extras, choice.languages),
          }
        : whole;
    };
    /**
     * The frames a set makes: a device set's ticked devices, or every version. Another language's
     * captures share those frames; the few that get their own are added once the set is merged.
     */
    const framesOf = (whole: VersionSet) => {
      const { versions } = keptOf(whole);
      return site || isDeviceSet(whole)
        ? versions.filter((v) => !isExtra(v) && !otherLanguage(v, versions)).length
        : versions.length;
    };
    /** Progress counts frames, so extras and unticked devices are left out of it. */
    const countFrames = () => {
      counted = sets
        .filter((_, p) => !site || deviceChoice?.pages?.[p] !== false)
        .reduce((sum, whole) => sum + framesOf(whole), 0);
    };
    if (session && (missing.size > 0 || session.forceReview || contents)) {
      const families = [...new Set(available.map((f) => f.family))];
      const reviewFonts: ReviewFont[] = [];
      for (const [family, nearest] of missing) {
        const stored = await readPref(port, `font:${family}`);
        const choice = typeof stored === "string" && families.includes(stored) ? stored : nearest;
        reviewFonts.push({ family, choice });
      }
      onState({
        step: "review",
        missing: reviewFonts,
        families,
        options,
        hostname,
        ...(contents ? { contents, optionsOpen: session.forceReview } : {}),
      });
      const decision = await session.decide();
      if (!decision) return onState({ step: "idle" });
      if (contents) deviceChoice = sanitizeContents(decision.contents);
      countFrames();
      // The review is gone: show progress at once, with a Cancel that works.
      onState(working(1, ordered[0]?.name ?? ""));
      options = sanitizeOptions(decision.options);
      // Prefilled choices the user left alone still apply to the plan, but are not remembered.
      overrides = Object.create(null) as Record<string, string>;
      const changed: [string, string][] = [];
      for (const { family, choice } of reviewFonts) {
        const picked = decision.fonts.get(family);
        const chosen = typeof picked === "string" && families.includes(picked) ? picked : choice;
        overrides[family] = chosen;
        if (chosen !== choice) changed.push([family, chosen]);
      }
      firstPlan = undefined;
      await yieldToPaint();
      if (hostname) await writePref(port, `options:${hostname}`, options);
      for (const [family, chosen] of changed) await writePref(port, `font:${family}`, chosen);
    }
    // The review is over, and its summary with it: the plans go, to be made again below.
    previewParts.clear();

    // A set's plans are built after the review and before its first begin, so their tokens can be
    // merged; each plan is dropped once its version is created.
    const versions: VersionReport[] = [];
    const reports: SetReport[] = [];
    /** What stayed, or null with nothing to show. */
    const doneState = (): ImportState | null => {
      const first = versions[0];
      return first ? { ...first, step: "done", versions, sets: reports, failures } : null;
    };
    /** A Cancel takes back the set in hand. Sets finished before it stay, so they're reported. */
    const cancelled = () => onState(doneState() ?? { step: "idle" });
    const assetsOf = async (version: LoadedFile) => {
      // The first read checked the images only for a drop of one file; any other is read again.
      if (single && files.length === 1) return version.assets;
      const { file, index } = sourceOf(version);
      const again = (await loadFile(file))[index];
      if (!again || !sameKeys(again.assets, assetKeys.get(version.capture.source))) {
        throw new TracerFileError("invalid-capture");
      }
      return again.assets;
    };
    const placement = deviceChoice?.placement ?? "file-structure";
    countFrames();
    if (site) {
      const pages = sets
        .filter((_, p) => deviceChoice?.pages?.[p] !== false)
        .map((whole) => ({ whole, kept: keptOf(whole) }))
        .filter(({ kept }) => kept.versions.some((v) => !isExtra(v)));
      const versionsOf = pages.flatMap(({ kept }) => kept.versions);
      if (versionsOf.length > 0) {
        const chosen = deviceChoice?.themes;
        // A site's layers keep their links, for the prototype's interactions between its pages.
        const linked = { ...alone(options), links: true };
        const planOptions = chosen ? { ...linked, themes: chosen } : linked;
        const made = versionsOf.map((v) => planOf(v.capture, planOptions, overrides));
        const whole: VersionSet = { url: pages[0]?.kept.url ?? "", versions: versionsOf };
        onState(working(1, versionsOf[0]?.name ?? ""));
        const ctx: SetContext = {
          port,
          onState,
          signal,
          options,
          plans: made.map((m) => m.plan),
          components: made.map((m) => m.components),
          firstFile: 1,
          totalFiles: counted,
          assetsOf,
          fail,
          unit,
        };
        const leftOut = [...new Set(pages.flatMap(({ whole: w, kept }) => leftOutOf(w, kept)))];
        const outcome = await importSet(whole, ctx, () =>
          devicesSpec(whole, ctx, placement, leftOut, {
            pages: pages.flatMap(({ kept }, p) => kept.versions.map(() => p)),
            // Named as the review listed them, every page of the file counted.
            names: pages.map(
              ({ whole: w }) =>
                pageNames(sets.map((set) => set.versions[0] as LoadedFile))[sets.indexOf(w)] ?? ""
            ),
            addresses: pages.map(({ kept }) => {
              const capture = (kept.versions[0] as LoadedFile).capture;
              const asked = capture.site?.pages[capture.site.index]?.url;
              return { requested: asked ?? capture.source.url, loaded: capture.source.url };
            }),
            run: versionsOf[0]?.capture.site?.pages.map((p) => p.url) ?? [],
            name: hostname || importName((versionsOf[0] as LoadedFile).capture.source),
          })
        );
        if (outcome.cancelled) return cancelled();
        versions.push(...outcome.versions);
        if (outcome.report) reports.push(outcome.report);
      }
    }
    let index = 0;
    for (const whole of site ? [] : sets) {
      const devices = isDeviceSet(whole);
      const set = keptOf(whole);
      const firstFile = index + 1;
      index += framesOf(whole);
      if (signal?.aborted) return cancelled();
      // With every device unticked there is nothing to make.
      if (devices && !set.versions.some((v) => !isExtra(v))) continue;
      // A set counts uses across its versions, in `mergeVersions`, so each plan proposes them all.
      const chosen = whole === reviewed ? deviceChoice?.themes : undefined;
      const base =
        set.versions.length > 1 && !devices ? { ...options, tokenFloor: 1 } : alone(options);
      const planOptions = chosen ? { ...base, themes: chosen } : base;
      const made = set.versions.map((v) => firstPlan ?? planOf(v.capture, planOptions, overrides));
      const plans = made.map((m) => m.plan);
      const components = made.map((m) => m.components);
      // Only a device merge binds texts by their captured ids.
      if (!devices) {
        dropSources(plans);
        for (const plan of plans) dropKeys(plan.ops);
      }

      if (set.versions.length > 1 || devices) {
        onState(working(firstFile, set.versions[0]?.name ?? ""));
        const ctx: SetContext = {
          port,
          onState,
          signal,
          options,
          plans,
          components,
          firstFile,
          totalFiles: counted,
          assetsOf,
          fail,
          unit,
        };
        const outcome = await importSet(set, ctx, () =>
          devices ? devicesSpec(set, ctx, placement, leftOutOf(whole, set)) : modesSpec(set, ctx)
        );
        if (outcome.cancelled) return cancelled();
        versions.push(...outcome.versions);
        if (outcome.report) reports.push(outcome.report);
        continue;
      }

      const version = set.versions[0] as LoadedFile;
      onState(working(firstFile, version.name));
      try {
        const { plan, page } = annotated(
          plans[0] as Plan,
          version.capture,
          options.a11yAnnotations
        );
        const report = await importVersion(
          {
            plan,
            assets: await assetsOf(version),
            rootName: importName(version.capture.source),
            version: { name: version.name, label: version.capture.version?.label ?? "" },
            ...(placement === "file-structure" && version.capture.version?.device?.name
              ? { filePage: version.capture.version.device.name }
              : {}),
          },
          {
            port,
            onState,
            signal,
            options,
            file: { index: firstFile, total: counted, name: version.name, unit },
          }
        );
        if (!report) return cancelled();
        if (page) {
          const lines = [...frameLines([{ label: "", counts: report.a11y }]), ...pageLines(page)];
          if (lines.length > 0) report.a11yLines = lines;
        }
        versions.push(report);
      } catch (error) {
        fail(version.name, error);
      }
    }

    const done = doneState();
    if (!done) return finishWithError();
    onState(done);
  } catch (error) {
    onState({ step: "error", message: messageForError(error) });
  }
}

async function readModeLimit(port: ImportPort): Promise<number | null> {
  try {
    const limit = await port.getModeLimit();
    return typeof limit === "number" && limit > 0 ? limit : null;
  } catch {
    return null;
  }
}

/** Whether a capture's stylesheet holds a dark theme. */
function holdsDark(capture: Capture): boolean {
  return capture.tokens.themes?.some((t) => t.mode === "Dark") === true;
}

/** The themes as pre-ticked from a capture's choice; none chosen, or neither, ticks all. */
function themeTicks(capture: Capture): { shown: ReviewThemes; initial: ThemeChoice } {
  const hasDark = holdsDark(capture);
  const choice = capture.themeChoice;
  const chosen = choice && (choice.light || choice.dark) ? choice : undefined;
  const light = chosen ? chosen.light || (chosen.dark && !hasDark) : true;
  const dark = hasDark ? (chosen ? chosen.dark : true) : false;
  return {
    shown: { light: { on: light }, ...(hasDark ? { dark: { on: dark } } : {}) },
    initial: { light, dark },
  };
}

type Parts = ReturnType<typeof mapCaptureParts>;

/**
 * What a file holds as the review shows it, all ticked as the capture chose, with what it makes. A
 * device set lists its captures; a lone page lists only its themes.
 */
async function reviewContents(
  set: VersionSet,
  parts: ReadonlyMap<LoadedFile, Parts>,
  limit: number | null,
  replan: (v: LoadedFile, themes: ThemeChoice) => Parts,
  deviceSet: boolean,
  /** A site's pages, in the run's order: the review lists them, and `set` is the first. */
  site?: VersionSet[]
): Promise<ReviewContents> {
  await yieldToPaint();
  // The width a capture was laid out at, as the merge places it; a device without device data
  // goes by the width its label chose, as its Device mode does.
  const width = (v: LoadedFile) => captureWidth(v.capture);
  const devices = deviceSet
    ? set.versions.filter((v) => !isExtra(v) && !otherLanguage(v, set.versions))
    : [];
  const extras = deviceSet ? set.versions.filter(isExtra) : [];
  const { shown, initial } = themeTicks((set.versions[0] as LoadedFile).capture);
  const none = { collections: "", components: "", overLimit: [] };
  const replanned = new Map<string, Parts>();
  /** A capture's plan and components under these themes: made for the review, or made again. */
  const planUnder = (v: LoadedFile, themes: ThemeChoice): Parts => {
    if (themes.light === initial.light && themes.dark === initial.dark) {
      return parts.get(v) as Parts;
    }
    const key = `${set.versions.indexOf(v)}:${themes.light}:${themes.dark}`;
    let plan = replanned.get(key);
    if (!plan) {
      plan = replan(v, themes);
      replanned.set(key, plan);
    }
    return plan;
  };
  const summarize = (
    deviceTicks: boolean[],
    extraTicks: boolean[],
    themes: ThemeChoice = initial,
    languages?: string[]
  ): ContentsSummary => {
    if (!deviceSet) {
      const { plan, components } = planUnder(set.versions[0] as LoadedFile, themes);
      const layers = plan.tokens.layers;
      // The sets the plan was made with; with variables off there are no collections to list.
      const line = components ? summarizeComponents(components.sets, components.plain) : "";
      return { ...(layers ? summarizeLayers(layers, limit) : none), components: line };
    }
    const kept = keptVersions(set.versions, deviceTicks, extraTicks, languages);
    if (!kept.some((v) => !isExtra(v))) return none;
    const entries = kept.map((v): DeviceEntry => {
      const { plan, components } = planUnder(v, themes);
      return { capture: v.capture, plan, components };
    });
    // One merge gives the layers and the components the frames share.
    const merge = mergeDevices(entries);
    return {
      ...summarizeLayers(merge.layers, limit),
      components: summarizeComponents(merge.sets, merge.plain),
    };
  };
  return {
    devices: devices.map((v) => ({
      name: v.capture.version?.device?.name ?? String(width(v)),
      width: width(v),
      on: true,
    })),
    extras: extras.map((v) => ({
      breakpoint: v.capture.version?.breakpoint ?? "",
      width: width(v),
      on: true,
    })),
    themes: shown,
    languages: deviceSet ? languagesOf(set.versions) : [],
    ...(site
      ? {
          pages: (() => {
            const firsts = site.map((page) => page.versions[0] as LoadedFile);
            const names = pageNames(firsts);
            return firsts.map((v, i) => ({
              name: names[i] as string,
              path: pathOf(v.capture.source.url),
              on: true,
            }));
          })(),
        }
      : {}),
    placement: "file-structure",
    ...summarize(
      devices.map(() => true),
      extras.map(() => true)
    ),
    summarize,
  };
}

/** The languages a set's captures were taken in, the current first, all ticked; none for one. */
function languagesOf(versions: LoadedFile[]): ReviewLanguage[] {
  const found = new Map<string, ReviewLanguage>();
  for (const { capture } of versions) {
    const language = capture.language;
    if (!language || found.has(language.code)) continue;
    const { code, name, current } = language;
    found.set(code, { code, name, on: true, current });
  }
  const all = [...found.values()].sort((a, b) => Number(b.current) - Number(a.current));
  return all.length > 1 && all[0]?.current ? all : [];
}

/** The breakpoints of the extras the user unticked in the review. */
function leftOutOf(whole: VersionSet, kept: VersionSet): string[] {
  return whole.versions.flatMap((v) => {
    const breakpoint = v.capture.version?.breakpoint;
    return isExtra(v) && breakpoint && !kept.versions.includes(v) ? [breakpoint] : [];
  });
}

/** The review's ticks are untrusted: anything that isn't false stays ticked. */
function sanitizeContents(raw: ReviewDecision["contents"]): ReviewDecision["contents"] {
  if (!raw) return undefined;
  const ticks = (list: unknown) => (Array.isArray(list) ? list.map((t) => t !== false) : []);
  return {
    devices: ticks(raw.devices),
    extras: ticks(raw.extras),
    ...(Array.isArray(raw.pages) ? { pages: ticks(raw.pages) } : {}),
    placement:
      raw.placement === "current-page" || raw.placement === "new-page"
        ? raw.placement
        : "file-structure",
    ...(raw.themes
      ? { themes: { light: raw.themes.light !== false, dark: raw.themes.dark !== false } }
      : {}),
    ...(Array.isArray(raw.languages)
      ? { languages: raw.languages.filter((c): c is string => typeof c === "string") }
      : {}),
  };
}

/** A file re-read for its images must still hold the images it held when it was planned. */
function sameKeys(assets: Map<string, Uint8Array>, expected: Set<string> | undefined): boolean {
  return (
    !!expected && assets.size === expected.size && [...assets.keys()].every((k) => expected.has(k))
  );
}
