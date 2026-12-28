import type { LinkFailure, LinkResult } from "@repo/common";
import type {
  FontRef,
  ImportOptions,
  PlanEffect,
  PlanLayers,
  PlanLayout,
  PlanOp,
  PlanOverride,
  PlanPaint,
  PlanRgb,
  PlanRun,
  PlanStroke,
  PlanTokens,
  PlanTrack,
  PlanVersionTokens,
  ResponsiveCheck,
} from "@repo/figma-mapper";
import { type A11yCounts, createAnnotator } from "./annotations";
import {
  type ComponentSet,
  childAt,
  createComponentSet,
  type Definition,
  type HoverPaint,
  setInstanceProperties,
} from "./components";
import { ensurePage, isElementPage, labelsSomething, templateFor } from "./file-pages";

const COMPONENTS_PAGE = "🧩 Components";
const ICONS_PAGE = "⚛️ Icons";

import {
  alignedX,
  type Built,
  clampSize,
  createLayoutTracker,
  type LaidMains,
  MAX_WIDEN_STEPS,
  type TextFit,
  turnAbout,
  widenToLines,
} from "./layout-tracker";
import {
  createTokenSet,
  NO_TOKENS,
  type TokenCounts,
  type TokenRuntime,
  type TokenSet,
} from "./tokens";

/**
 * Turns plan ops into Figma layers. Runs in the plugin sandbox. Only types come
 * from @repo/figma-mapper, so plugin.js never bundles Zod or fflate.
 */

export type ImportMeta = {
  name: string;
  fonts: FontRef[];
  totalOps: number;
  /** One version of a set, which gets the name and mode that go with its place in it. */
  version?: { index: number; label: string };
  /** In a device set, the version's Device mode and, for a page with breakpoints, its Breakpoint mode. */
  device?: { mode: string; breakpoint: string | null };
  /**
   * A device set's shared definitions, by key, which this version's ops bring first: they are made
   * once for every frame, in a section below the frames, on the widest frame's `device` modes.
   */
  components?: {
    keys: string[];
    device: { mode: string; breakpoint: string | null };
    /** The shared mains that are icons. */
    icons?: string[];
  };
  /**
   * This version is the set's responsive frame: its ops name the Breakpoint mode each is built in,
   * and once built it is compared, in each mode, with what the page's top layers measure there.
   */
  responsive?: { checks: ResponsiveCheck[] };
  /**
   * In a device set of a site's pages, the page this frame is of: a new page opens a section of
   * its own, named `name`, to the right of the last.
   */
  page?: { index: number; name: string };
  /**
   * A lone capture's device: in the File structure placement its frame goes on that device's page,
   * below what the page holds. A device with no page of its own stays on the page open now.
   */
  filePage?: string;
  /**
   * In the File structure placement, an element page this frame shows (`🎨 Palette`, …): it goes on
   * that page and takes part in no flow.
   */
  elementPage?: string;
};

/** A top layer of a responsive frame that came out more than the tolerance from the page. */
export type ResponsiveOff = {
  mode: string;
  name: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** The layer does not show in the mode, where the page has it. */
  hidden?: true;
};
export type ResponsiveResult = {
  off: ResponsiveOff[];
  /** Modes Figma would not switch the frame to, so nothing is known of them. */
  unchecked: string[];
  /** Layers whose visibility could not be bound, so they show in every mode. */
  bindFailures: number;
};

/** A page captured on several devices, imported as one frame per device in one section. */
export type DeviceSetMeta = {
  /** The section's name: the page's title. */
  name: string;
  /** The merged layers every device binds to, resolved once for the set. */
  layers: PlanLayers;
  options: ImportOptions;
  /** A new page named after the site, or the page open now. */
  placement: "file-structure" | "new-page" | "current-page";
};
export type EndResult = TokenCounts & {
  rootId: string;
  /** A responsive frame's check against the page in each mode. */
  responsive?: ResponsiveResult;
  failedOps: number;
  missingImages: number;
  rewrappedTexts: number;
  /** Text in verified frames that came out a different size from the capture: `text-drift`. */
  textDriftCount: number;
  /** Frames that were proposed auto layout and kept it. */
  autoLayoutFrames: number;
  /** Frames that were proposed auto layout and went back to absolute. */
  fallbackFrames: number;
  fallbackReasons: Record<string, number>;
  componentsCreated: number;
  instancesCreated: number;
  /** Overrides that did not apply, so those layers show the component's own content. */
  overrideFailures: number;
  /** Of those, the ones in a definition, which show in every copy, so the count is a lower bound. */
  overrideFailuresInMains: number;
  /** The section could not be arranged, so its mains may sit on top of each other. */
  layoutFailures: number;
  /** Components given a Hover variant. */
  hoverVariants: number;
  /** The version's accessibility annotations, when its plan had notes. */
  a11y?: A11yCounts;
  /** Components whose Hover variant could not be made, which stay as they were. */
  hoverFailures: number;
  /** Frames that lost their fills or effects to a paint Figma refused; the layers stay. */
  paintFailures: number;
  /** Instances resized from a main that lost its auto layout, whose content did not move with them. */
  resizedFallbacks: number;
  /** Report lines about component sets: those Figma wouldn't combine, properties it refused. */
  componentNotes: string[];
};

/** What a set of versions leaves. Each version's own counts come from its `end`. */
export type SetResult = TokenCounts & {
  /** The frames that stayed, in order. Empty when every version failed. */
  rootIds: string[];
  /** The sections could not be placed, so some may overlap. */
  layoutFailures: number;
  /** A device set's versions left plain, unbound: their Device or Breakpoint mode wasn't set. */
  plainVersions: number[];
  /** What a device set's shared definitions came to, which no one frame reports. */
  components?: { notes: string[]; hoverVariants: number; hoverFailures: number };
  /** A site's prototype interactions: those made, and those Figma refused or had no frame for. */
  links?: LinkResult;
};

/** A set of versions under way. Its finished frames and sections are held until `endSet`. */
type HeldSet = {
  page: PageNode;
  /** Where the next frame goes, in the section for a device set. */
  x: number;
  y: number;
  /** Each frame and its mains, and the section it sits in. */
  finished: {
    root: FrameNode;
    components: ComponentSet;
    section?: SectionNode;
    /** The Figma page the frame was built on, in the File structure placement. */
    on?: PageNode;
    /** An element page's frame, which no flow starts at. */
    element?: true;
    /** In a site, the page the frame is of, its label, and its layers that link to another page. */
    page?: { index: number; name: string };
    label?: string;
    links?: NotedLink[];
  }[];
  /** A device set's section, which holds its frames: the open page's, in a site. */
  section?: SectionNode;
  /** A site's sections, one per page in the run's order, the open one last. */
  sections?: SectionNode[];
  /** The site page the open section holds. */
  pageIndex?: number;
  /** A device set's own language, which its section and mains open on. */
  language?: string;
  /** The page a device set made for itself, which goes if the set does. */
  createdPage?: PageNode;
  /**
   * The File structure placement: each frame goes on its device's page (or the Responsive page),
   * in a section per site page, in a row below what the page held. Pages it made go if the set does.
   */
  fileStructure?: {
    name: string;
    start: PageNode;
    created: PageNode[];
    /** This import's sections on each page, by site page index, in the order they were made. */
    boxes: Map<PageNode, Map<number, SectionNode>>;
    /** Where this import's row starts on each page it touched. */
    rows: Map<PageNode, number>;
    /** Where the next frame goes in each section. */
    next: Map<SectionNode, number>;
  };
  /** The page the user was on before it, which a cancelled set goes back to. */
  previousPage?: PageNode;
  /** Device versions left plain: Figma had no room for, or refused, their modes. */
  plain: number[];
  /** A device set's shared definitions, made by its first version and used by every frame. */
  shared?: {
    components: ComponentSet;
    /** In the File structure placement, the icons among them, made on the Icons page. */
    icons?: ComponentSet;
    iconKeys: Set<string>;
    /** The pages the two sets are made on, in the File structure placement. */
    pages?: { mains: PageNode | null; icons: PageNode | null };
    keys: Set<string>;
    device: NonNullable<ImportMeta["device"]>;
    /** Shared mains that lost layers. */
    broken: Set<string>;
    /** Figma refused the widest frame's modes, so the shared mains stay plain from then on. */
    modeRefused: boolean;
    /**
     * The shared section took the widest frame's Device and Breakpoint modes, so its mains carry
     * none and an instance reads the frame it is in. Measured in Figma: a main with an explicit
     * mode holds every instance to it, and one that reads its section's does not.
     */
    sectionModes: boolean;
    /** Which shared mains hold text, as the frame that laid them out found: every frame reads it. */
    laid: LaidMains;
  };
};

/**
 * A layer that links to another page of the site, and its place in its frame by child index, for
 * when Figma has replaced it.
 */
/** `name` is the layer's, read when noted: Figma may replace the layer before its click is added. */
type NotedLink = { node: SceneNode; name: string; page: number; at: number[] | null };

/** `layer`'s child-index path from `top`, or null when it isn't below it. */
function pathIn(top: BaseNode, layer: BaseNode): number[] | null {
  const path: number[] = [];
  for (let at: BaseNode = layer; at !== top; ) {
    const parent = at.parent;
    if (!parent || !("children" in parent)) return null;
    path.unshift(parent.children.indexOf(at as SceneNode));
    at = parent;
  }
  return path;
}

/**
 * A noted link's layer as it is now. Measured in Figma: a note or a mode set on a layer nested in
 * an instance's content makes Figma copy that content again, which removes the layers found before.
 * The copy stands at the same place in the frame.
 */
function current(link: NotedLink, top: BaseNode): SceneNode {
  if (!link.node.removed || !link.at) return link.node;
  let at: BaseNode = top;
  for (const i of link.at) {
    const next = "children" in at ? (at.children as readonly SceneNode[])[i] : undefined;
    if (!next) throw new Error("the linked layer is gone");
    at = next;
  }
  return at as SceneNode;
}

type Corners = [number, number, number, number];
type FrameOp = Extract<PlanOp, { op: "frame" }>;
type TextOp = Extract<PlanOp, { op: "text" }>;
type InstanceOp = Extract<PlanOp, { op: "instance" }>;

const FALLBACK: FontRef = { family: "Inter", style: "Regular" };
const GAP = 100;
/** A device set's responsive frame's label, as the import names it. */
const RESPONSIVE_LABEL = "Responsive";
/** Between the versions of a set, and between its row of frames and its row of sections. */
const VERSION_GAP = 200;
/** Around a device set's frames, inside its section. */
const SECTION_PADDING = 100;
/** The largest SVG source handed to Figma. Capture applies the same limit; a file can still hold more. */
const MAX_SVG_BYTES = 256 * 1024;
/**
 * Ops and verification share a batch's time, checked between them. This is half of the 2 s a batch
 * may take, as a single op or fallback can run on past it.
 */
const MAX_SLICE_MS = 1000;

/** What `end` returns when the import was cancelled under it. */
const CANCELLED: EndResult = {
  rootId: "",
  failedOps: 0,
  missingImages: 0,
  rewrappedTexts: 0,
  textDriftCount: 0,
  autoLayoutFrames: 0,
  fallbackFrames: 0,
  fallbackReasons: {},
  componentsCreated: 0,
  instancesCreated: 0,
  overrideFailures: 0,
  overrideFailuresInMains: 0,
  layoutFailures: 0,
  hoverVariants: 0,
  hoverFailures: 0,
  paintFailures: 0,
  resizedFallbacks: 0,
  componentNotes: [],
  ...NO_TOKENS,
};

const NO_SET: SetResult = { rootIds: [], layoutFailures: 0, plainVersions: [], ...NO_TOKENS };

const fontKey = (f: FontRef) => `${f.family}\u0000${f.style}`;
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
/** How far, in px, a responsive frame's top layer may be from the page before it is reported. */
const RESPONSIVE_TOLERANCE = 2;
/** UTF-8 size without TextEncoder, which the plugin sandbox may not have. */
function utf8Bytes(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4; // a surrogate pair is one 4-byte character
      i++;
    } else n += 3;
  }
  return n;
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const shortestFirst = (a: PlanOverride, b: PlanOverride) => a.path.length - b.path.length;
const startsWith = (path: number[], prefix: number[]) => prefix.every((n, i) => path[i] === n);

export function createApplier(api: PluginAPI) {
  let active = false;
  let page: PageNode | null = null;
  /** The pages a lone import made for its device, which go if it does, and the page before them. */
  let loneCreated: PageNode[] = [];
  let loneStart: PageNode | null = null;
  let root: FrameNode | null = null;
  let rootName = "";
  let rootX = 0;
  let rootY = 0;
  /** Where the root goes: the page, or a device set's section. */
  let container: PageNode | SectionNode | null = null;
  let rootAttempted = false;
  let pending: SceneNode | null = null;
  let nodes = new Map<string, SceneNode>();
  let failed = new Set<string>();
  let images = new Map<string, string>();
  let loadedFonts = new Set<string>();
  let fallbackOk = true;
  let failedOps = 0;
  let missingImages = 0;
  let tracker = createLayoutTracker();
  /** Set while building FILL text, whose lines are judged once its width is final. */
  let fillFit: TextFit | null = null;
  let sliceStart = 0;
  /** Changes when an import ends, so that work suspended in a yield can tell. */
  let generation = 0;
  /** This import's tokens, from `importTokens` until they are kept or taken back. */
  let tokens: TokenSet | null = null;
  /** Taking tokens back is asynchronous, and the next import must not read them halfway. */
  let cleaning: Promise<unknown> = Promise.resolve();
  /** Style links for the op being built, which need the node finished and in the tree. */
  let styleLinks: (() => Promise<void>)[] = [];
  /** This import's mains, from `begin` until they are kept or taken back. */
  let components: ComponentSet | null = null;
  /** The definition whose ops are arriving, until the page root's do. */
  let definition: string | null = null;
  /** The responsive frame being built: its checks, the mode it is in, and what went wrong. */
  let responsive: NonNullable<ImportMeta["responsive"]> | null = null;
  let builtMode: string | null = null;
  let unbuiltModes = new Set<string>();
  /** Its texts whose width a variable holds, which `checkResponsive` widens to their lines. */
  let fitTexts: { node: TextNode; op: TextOp }[] = [];
  let visibleFailures = 0;
  /** Definitions short of a child. Overrides go by index, so they would land on the wrong layer. */
  let broken = new Set<string>();
  let componentsCreated = 0;
  let instancesCreated = 0;
  let overrideFailures = 0;
  let overrideFailuresInMains = 0;
  let layoutFailures = 0;
  let paintFailures = 0;
  let resizedFallbacks = 0;
  /** The set this import is part of, from `beginSet` until it's kept or taken back. */
  let held: HeldSet | null = null;
  /** This version's place in its set. */
  let versionIndex: number | null = null;
  /** In a site, the page the version in hand is of, and its label. */
  let versionPage: { index: number; name: string } | null = null;
  let versionLabel = "";
  /** The version's layers that link to another page of the site. */
  let versionLinks: NotedLink[] = [];
  /** The version under way is an element page of the File structure. */
  let versionElement = false;
  /** Instance links whose layer could not be found: reported with the set's failed links. */
  let linkFailures: { frame: string; layer: string; page: number }[] = [];
  /** Figma refused this version's mode, so its values wouldn't be what its frames should read. */
  let modeRefused = false;
  /** This version's Device and Breakpoint modes, in a device set. */
  let deviceModes: ImportMeta["device"] | null = null;
  /** This version makes its device set's shared definitions, and reports on them. */
  let buildsShared = false;
  /** The page's host, from its tokens, which tags its component sets. */
  let host = "";
  /** The component sets this import made, which none of its later versions adds to. */
  let madeSets = new Set<string>();
  /** Ops of a shared definition an earlier frame made already, which this one passes over. */
  let skipped = new Set<string>();
  /** Set while a shared set's Hover variant is painted, which binds as the shared mains do. */
  let paintingShared = false;
  /** Writes layers' accessibility notes; its categories outlive any one import. */
  const annotator = createAnnotator(api);

  /** Clears the version in hand and removes what it left. The set around it, if any, stays. */
  function clearVersion() {
    generation++;
    versionLinks = [];
    versionElement = false;
    if (root) {
      try {
        root.remove();
      } catch {
        // already gone
      }
    }
    components?.discard();
    components = null;
    root = null;
    rootName = "";
    rootX = 0;
    rootY = 0;
    page = null;
    container = null;
    active = false;
    rootAttempted = false;
    pending = null;
    responsive = null;
    builtMode = null;
    nodes = new Map();
    failed = new Set();
    images = new Map();
    loadedFonts = new Set();
    fallbackOk = true;
    failedOps = 0;
    missingImages = 0;
    tracker = createLayoutTracker();
    fillFit = null;
    styleLinks = [];
    definition = null;
    broken = new Set();
    componentsCreated = 0;
    instancesCreated = 0;
    overrideFailures = 0;
    overrideFailuresInMains = 0;
    layoutFailures = 0;
    paintFailures = 0;
    resizedFallbacks = 0;
    versionIndex = null;
    modeRefused = false;
    deviceModes = null;
    buildsShared = false;
    skipped = new Set();
    annotator.reset();
  }

  function reset() {
    clearVersion();
    for (const { root: frame, components: section } of held?.finished ?? []) {
      try {
        frame.remove();
      } catch {
        // already gone
      }
      section.discard();
    }
    held?.shared?.components.discard();
    held?.shared?.icons?.discard();
    for (const box of held?.sections ?? (held?.section ? [held.section] : [])) {
      try {
        box.remove(); // emptied above
      } catch {
        // already gone
      }
    }
    // A page made for the set goes with it, once the user is off it.
    const made = held?.createdPage;
    const back = held?.previousPage;
    if (made && back) cleaning = Promise.all([cleaning, dropPage(made, back)]);
    // The File structure's pages this import made go too, the latest first.
    const plan = held?.fileStructure;
    if (plan) dropCreated(plan);
    dropLone();
    held = null;
    linkFailures = [];
    annotator.forget();
    // After the mains: one would keep what it uses in use.
    if (tokens) cleaning = Promise.all([cleaning, tokens.discard()]);
    tokens = null;
    host = "";
    madeSets = new Set();
  }

  async function loadFont(f: FontRef): Promise<void> {
    try {
      await api.loadFontAsync(f);
      loadedFonts.add(fontKey(f));
    } catch {
      // stays out of loadedFonts; text using it falls back
    }
  }

  /** Where a new root goes on `target`: past all that is there. */
  function clearOf(target: PageNode): number {
    let right = 0;
    let any = false;
    for (const child of target.children) {
      const edge = child.x + child.width;
      if (!any || edge > right) right = edge;
      any = true;
    }
    return any ? right + GAP : 0;
  }

  /**
   * Opens a set of versions. Its tokens come next, then `begin` to `end` per version, then
   * `endSet`. Only `endSet` commits, unless there's an unfinished import to close off here.
   */
  async function beginSet(): Promise<void> {
    const stale = active || held !== null;
    reset();
    await cleaning;
    if (stale) api.commitUndo();
    const target = api.currentPage;
    held = { page: target, x: clearOf(target), y: 0, finished: [], plain: [] };
  }

  /** A new page named after the site, numbered on if a page has that name already. */
  async function createPage(name: string): Promise<PageNode> {
    const taken = new Set(api.root.children.map((p) => p.name));
    let free = name;
    for (let n = 2; taken.has(free); n++) free = `${name} (${n})`;
    const made = api.createPage();
    try {
      made.name = free;
      // Under `dynamic-page` a page is used only once it is loaded.
      await made.loadAsync();
    } catch (e) {
      made.remove();
      throw e;
    }
    return made;
  }

  /**
   * Opens a device set: settles its merged layers once, then a section, on the page open now or a
   * new one, takes a frame per device from `begin` to `end`, and `endSet` keeps them. The section
   * opens on the Color Mode the page was captured in, and on its language; each frame sets its own
   * Device and Breakpoint modes. The user stays on the page they are on, as a single import leaves
   * them.
   */
  async function beginDeviceSet(meta: DeviceSetMeta): Promise<void> {
    const stale = active || held !== null;
    reset();
    // A Cancel, or another import, while this waits ends it: what it made so far goes.
    const run = generation;
    await cleaning;
    if (run !== generation) return;
    if (stale) api.commitUndo();
    const { hostname } = meta.layers;
    host = hostname;
    const previousPage = api.currentPage;
    let createdPage: PageNode | undefined;
    if (meta.placement === "new-page") {
      createdPage = await createPage(hostname || meta.name);
      try {
        // Onto the new page, so that the user sees the import.
        if (run === generation) await api.setCurrentPageAsync(createdPage);
      } catch (e) {
        await dropPage(createdPage, previousPage);
        throw e;
      }
      if (run !== generation) {
        await dropPage(createdPage, previousPage);
        return;
      }
    }
    const target = createdPage ?? api.currentPage;
    if (meta.placement === "file-structure") {
      const language = meta.layers.collections.find((c) => c.kind === "language")?.modes[0];
      const set: HeldSet = {
        page: target,
        x: SECTION_PADDING,
        y: SECTION_PADDING,
        finished: [],
        plain: [],
        sections: [],
        ...(language ? { language } : {}),
        fileStructure: {
          name: meta.name,
          start: target,
          created: [],
          boxes: new Map(),
          rows: new Map(),
          next: new Map(),
        },
      };
      held = set;
      await resolveSetTokens(set, meta);
      return;
    }
    let section: SectionNode;
    try {
      const x = clearOf(target);
      section = api.createSection();
      section.name = meta.name;
      if (section.parent !== target) target.appendChild(section);
      section.x = x;
      section.y = 0;
    } catch (e) {
      if (createdPage) await dropPage(createdPage, previousPage);
      throw e;
    }
    // The Language collection's first mode is the page's own language.
    const language = meta.layers.collections.find((c) => c.kind === "language")?.modes[0];
    const set: HeldSet = {
      page: target,
      x: SECTION_PADDING,
      y: SECTION_PADDING,
      finished: [],
      plain: [],
      section,
      sections: [section],
      ...(language ? { language } : {}),
      ...(createdPage ? { createdPage, previousPage } : {}),
    };
    held = set;
    await resolveSetTokens(set, meta);
    if (held !== set) return; // cancelled meanwhile
    openSection(section, language);
  }

  /** Resolves a device set's merged layers once, for every frame. */
  async function resolveSetTokens(set: HeldSet, meta: DeviceSetMeta): Promise<void> {
    const own = createTokenSet(api);
    tokens = own;
    const plan: PlanTokens = {
      textStyles: [],
      colors: [],
      collection: meta.layers.hostname,
      layers: meta.layers,
    };
    await own.resolve(plan, meta.options, tokenRuntime());
    if (held !== set) return;
  }

  /** Takes back the pages a lone import made for its device. */
  function dropLone(): void {
    const back = loneStart;
    for (const made of [...loneCreated].reverse()) {
      if (back) cleaning = Promise.all([cleaning, dropPage(made, back)]);
    }
    // In place: an import still waiting on Figma holds this list and drops what it adds later.
    loneCreated.length = 0;
    loneCreated = [];
  }

  /** Where this import's row starts on `target`: below what the page held when it first came. */
  function rowOn(plan: NonNullable<HeldSet["fileStructure"]>, target: PageNode): number {
    let row = plan.rows.get(target);
    if (row === undefined) {
      const bottom = target.children.reduce((b, n) => Math.max(b, n.y + n.height), 0);
      row = target.children.length > 0 ? bottom + VERSION_GAP : 0;
      plan.rows.set(target, row);
    }
    return row;
  }

  /** An element page of the File structure, found or made, loaded, with this import's row on it. */
  async function elementPage(set: HeldSet, name: string): Promise<PageNode | null> {
    const plan = set.fileStructure;
    if (!plan) return null;
    const target = await ensurePage(api, name, plan.created);
    if (held !== set) {
      dropCreated(plan);
      return null;
    }
    const loader = (target as { loadAsync?: () => Promise<void> }).loadAsync;
    if (typeof loader === "function") await loader.call(target);
    if (held !== set) {
      dropCreated(plan);
      return null;
    }
    rowOn(plan, target);
    return target;
  }

  /**
   * Takes back the pages a File structure import made, the latest first. A page made later, by a
   * `routeFrame` still waiting on Figma when the import stopped, is taken back when it returns.
   */
  function dropCreated(plan: NonNullable<HeldSet["fileStructure"]>): void {
    for (const made of [...plan.created].reverse()) {
      cleaning = Promise.all([cleaning, dropPage(made, plan.start)]);
    }
    plan.created.length = 0;
  }

  /**
   * In the File structure placement, puts the set on the page this frame goes on: its device's
   * page, or the Responsive page, found by name or made; a label with no page of its own stays on
   * the page that was open. Opens the section of the frame's site page there, in this import's row
   * below what the page held, to the right of its other sections.
   */
  async function routeFrame(set: HeldSet, meta: ImportMeta): Promise<void> {
    const plan = set.fileStructure;
    if (!plan) return;
    if (set.section) plan.next.set(set.section, set.x);
    const element = meta.elementPage && isElementPage(meta.elementPage) ? meta.elementPage : null;
    const name = element ?? templateFor(meta.version?.label ?? "");
    const target = name ? await ensurePage(api, name, plan.created) : plan.start;
    // Stopped while Figma made the page: what it made since goes as what it made before did.
    if (held !== set) return dropCreated(plan);
    const loader = (target as { loadAsync?: () => Promise<void> }).loadAsync;
    if (typeof loader === "function") await loader.call(target);
    if (held !== set) return dropCreated(plan);
    const row = rowOn(plan, target);
    const boxes = plan.boxes.get(target) ?? new Map<number, SectionNode>();
    plan.boxes.set(target, boxes);
    const index = meta.page?.index ?? -1;
    let box = boxes.get(index);
    if (!box) {
      const right = [...boxes.values()].reduce<number | null>(
        (r, b) => Math.max(r ?? Number.NEGATIVE_INFINITY, b.x + b.width),
        null
      );
      box = api.createSection();
      box.name = meta.page?.name ?? plan.name;
      if (box.parent !== target) target.appendChild(box);
      box.x = right === null ? 0 : right + VERSION_GAP;
      box.y = row;
      openSection(box, set.language);
      boxes.set(index, box);
      set.sections = [...(set.sections ?? []), box];
    }
    set.page = target;
    set.section = box;
    set.x = plan.next.get(box) ?? SECTION_PADDING;
    set.y = SECTION_PADDING;
  }

  /**
   * Takes back a page a device set made. Figma won't remove the open page, so the user goes back
   * to the one they were on first.
   */
  async function dropPage(made: PageNode, back: PageNode): Promise<void> {
    try {
      if (api.currentPage === made) await api.setCurrentPageAsync(back);
      made.remove();
    } catch {
      // It stays, empty: the user can remove it.
    }
  }

  /**
   * Puts a device set's section, or the section of a device's mains, on the Color Mode the page
   * was captured in and on the Language mode of `language`, which every frame and main in it then
   * reads.
   */
  /**
   * Whether a mode is its collection's default, which a node reads with no mode of its own. A
   * section or page opened on it is left on Auto, so switching the page's mode switches it too.
   */
  function isDefault(mode: { collection: VariableCollection; modeId: string }): boolean {
    try {
      return mode.collection.defaultModeId === mode.modeId;
    } catch {
      return false;
    }
  }

  function openSection(node: SectionNode, language: string | undefined): void {
    const modes = [
      tokens?.openingMode(),
      language === undefined ? null : tokens?.layerMode("language", language),
    ];
    for (const mode of modes) {
      if (!mode || isDefault(mode)) continue;
      try {
        node.setExplicitVariableModeForCollection(mode.collection, mode.modeId);
      } catch {
        tokens?.failed();
      }
    }
  }

  /** A device's Device and Breakpoint modes, without its Language: null when the file lacks one. */
  function deviceAndBreakpoint(device: NonNullable<ImportMeta["device"]>) {
    const modes = deviceSetModes(device);
    if (!modes) return null;
    const [deviceMode, range] = modes;
    return [deviceMode, range].filter((m): m is NonNullable<typeof m> => m != null);
  }

  /**
   * Puts the shared components' section on the widest frame's Device and Breakpoint modes. False
   * when nothing binds or Figma refuses one: the mains then keep their own modes, as before.
   */
  function setSectionModes(node: SectionNode, device: NonNullable<ImportMeta["device"]>): boolean {
    if (!tokens?.hasLayers()) return false;
    const modes = deviceAndBreakpoint(device);
    if (!modes) return false;
    try {
      for (const mode of modes) {
        node.setExplicitVariableModeForCollection(mode.collection, mode.modeId);
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Takes a node's own Device and Breakpoint modes away, so it reads its section's. */
  function clearDeviceModes(
    node: ComponentNode | ComponentSetNode,
    device: NonNullable<ImportMeta["device"]>
  ): void {
    for (const mode of deviceAndBreakpoint(device) ?? []) {
      try {
        node.clearExplicitVariableModeForCollection(mode.collection);
      } catch {
        // It keeps its own mode, which is the section's.
      }
    }
  }

  /**
   * A set an earlier import made, which this one's variants join: its section takes the modes, and
   * its variants, made with modes of their own, lose them. One the user moved out of a section
   * stays as it is.
   */
  function adoptReusedSet(existing: ComponentSetNode, device: NonNullable<ImportMeta["device"]>) {
    const parent = existing.parent;
    if (parent?.type !== "SECTION" || !setSectionModes(parent, device)) return;
    for (const variant of existing.children) {
      if (variant.type === "COMPONENT") clearDeviceModes(variant, device);
    }
  }

  async function begin(meta: ImportMeta): Promise<void> {
    const set = meta.version ? held : null;
    if (set) {
      // Takes what a failed version left, and only that.
      clearVersion();
    } else {
      reset();
      await cleaning;
      api.commitUndo();
    }
    active = true;
    versionIndex = set ? (meta.version?.index ?? null) : null;
    versionPage = set ? (meta.page ?? null) : null;
    versionElement = set?.fileStructure !== undefined && meta.elementPage !== undefined;
    versionLabel = meta.version?.label ?? "";
    deviceModes = set ? (meta.device ?? null) : null;
    responsive = set ? (meta.responsive ?? null) : null;
    builtMode = responsive ? (meta.device?.breakpoint ?? null) : null;
    unbuiltModes = new Set();
    fitTexts = [];
    visibleFailures = 0;
    rootName = meta.version ? `${meta.name} — ${meta.version.label}` : meta.name;
    if (set?.fileStructure) {
      await routeFrame(set, meta);
      if (held !== set) return;
    }
    let lonePage: PageNode | null = null;
    const loneName = !set && meta.filePage ? templateFor(meta.filePage) : null;
    if (loneName) {
      const run = generation;
      // This import's own list: a cancel empties it in place, and what comes in later stays here.
      const mine: PageNode[] = [];
      const start = api.currentPage;
      loneCreated = mine;
      loneStart = start;
      lonePage = await ensurePage(api, loneName, mine);
      const loader = (lonePage as { loadAsync?: () => Promise<void> }).loadAsync;
      if (typeof loader === "function") await loader.call(lonePage);
      // Cancelled meanwhile: what it made since the cancel goes too.
      if (run !== generation) {
        for (const made of [...mine].reverse()) {
          cleaning = Promise.all([cleaning, dropPage(made, start)]);
        }
        mine.length = 0;
        return;
      }
    }
    page = lonePage ?? set?.page ?? api.currentPage;
    const target = page;
    const hoverPaint = (device: ImportMeta["device"] | null, shared = false): HoverPaint => {
      const as = <T>(paint: () => T): T => {
        paintingShared = shared;
        try {
          return paint();
        } finally {
          paintingShared = false;
        }
      };
      return {
        paints: (list) => as(() => paints(list, false)),
        effects,
        solid: (color, opacity, colorKey) => as(() => solidPaint(color, opacity, colorKey)),
        // A shared main's copy reads the section it sits in, as the main does.
        mode: (node) => {
          if (!(shared && held?.shared?.sectionModes)) setMode(node, device);
        },
      };
    };
    const options = {
      // A device set's mains read the modes their frame's section opens on, as their instances do.
      ...(set?.section ? { prepare: (s: SectionNode) => openSection(s, set.language) } : {}),
      isBroken,
      lookup: mainOf,
      host: () => host,
      made: madeSets,
    };
    components = createComponentSet(api, rootName, hoverPaint(deviceModes), target, options);
    /** The shared section opens as the frames' section does, on the widest frame's modes too. */
    const sharedOptions = (device: NonNullable<ImportMeta["device"]>) => ({
      ...options,
      prepare: (s: SectionNode) => {
        openSection(s, set?.language);
        if (set?.shared) set.shared.sectionModes = setSectionModes(s, device);
      },
      reused: (existing: ComponentSetNode) => adoptReusedSet(existing, device),
    });
    // The first frame brings the shared definitions; if it fails, the next brings them again, and
    // only those not made yet are made.
    if (set?.section && meta.components) {
      const { keys, device } = meta.components;
      const plan = set.fileStructure;
      if (plan && !set.shared) {
        // The File structure's mains go on the Components page, its icons on the Icons page; a
        // page that would hold nothing isn't made.
        const iconKeys = new Set(meta.components.icons ?? []);
        const plain = keys.some((k) => !iconKeys.has(k));
        const mains = plain ? await elementPage(set, COMPONENTS_PAGE) : null;
        if (held !== set) return;
        const icons = iconKeys.size > 0 ? await elementPage(set, ICONS_PAGE) : null;
        if (held !== set) return;
        set.shared = {
          components: createComponentSet(
            api,
            plan.name,
            hoverPaint(device, true),
            mains ?? target,
            {
              ...sharedOptions(device),
              sectionName: `${plan.name} components`,
              // Its swaps still offer the icons, which sit in the Icons page's set.
              moreIcons: () => [...iconKeys],
            }
          ),
          ...(icons
            ? {
                icons: createComponentSet(api, plan.name, hoverPaint(device, true), icons, {
                  ...sharedOptions(device),
                  sectionName: `${plan.name} icons`,
                }),
              }
            : {}),
          iconKeys: icons ? iconKeys : new Set(),
          pages: { mains, icons },
          keys: new Set(),
          device,
          broken: new Set(),
          modeRefused: false,
          sectionModes: false,
          laid: new Map(),
        };
      }
      set.shared ??= {
        components: createComponentSet(
          api,
          meta.name,
          hoverPaint(device, true),
          target,
          sharedOptions(device)
        ),
        iconKeys: new Set(),
        keys: new Set(),
        device,
        broken: new Set(),
        modeRefused: false,
        sectionModes: false,
        laid: new Map(),
      };
      for (const key of keys) set.shared.keys.add(key);
      buildsShared = true;
    }
    // A later frame's instances of the shared mains hold text as those mains do.
    if (set?.shared) tracker = createLayoutTracker(set.shared.laid);
    await Promise.all([loadFont(FALLBACK), ...meta.fonts.map(loadFont)]);
    fallbackOk = loadedFonts.has(fontKey(FALLBACK));
    if (set?.section && meta.page && !set.fileStructure) openPage(set, meta.page);
    container = set?.section ?? page;
    rootX = set ? set.x : lonePage ? 0 : clearOf(page);
    rootY = set ? set.y : 0;
    if (lonePage && lonePage.children.length > 0) {
      rootY = lonePage.children.reduce((b, n) => Math.max(b, n.y + n.height), 0) + VERSION_GAP;
    }
  }

  /**
   * In a site, the section of the page a frame is of: the first page takes the set's section, and
   * each later one a new section to the right of the last, on the same modes.
   */
  function openPage(set: HeldSet, onPage: NonNullable<ImportMeta["page"]>): void {
    const box = set.section as SectionNode;
    if (set.pageIndex === undefined) {
      set.pageIndex = onPage.index;
      box.name = onPage.name;
      return;
    }
    if (set.pageIndex === onPage.index) return;
    const frames = set.finished.filter((f) => f.section === box).map((f) => f.root);
    if (frames.length > 0) layoutFailures += fitSection(box, frames);
    const next = api.createSection();
    next.name = onPage.name;
    if (next.parent !== set.page) set.page.appendChild(next);
    // An empty section stays where it was, so the next one takes its place.
    next.x = frames.length > 0 ? box.x + box.width + VERSION_GAP : box.x;
    next.y = box.y;
    if (frames.length === 0) {
      set.sections = (set.sections ?? []).filter((n) => n !== box);
      try {
        box.remove();
      } catch {
        // It stays, empty.
      }
    }
    openSection(next, set.language);
    set.sections = [...(set.sections ?? []), next];
    set.section = next;
    set.pageIndex = onPage.index;
    set.x = SECTION_PADDING;
    set.y = SECTION_PADDING;
  }

  /**
   * Puts a root or a main on its version's mode. Once one is refused the version has no mode it can
   * be true to, and what it builds from then on stays plain. A version's mains are built first, so
   * that catches it before anything binds, or leaves a main already made as it is.
   */
  function setMode(node: FrameNode | ComponentNode | InstanceNode, device = deviceModes): void {
    // The shared mains open on the widest frame's modes, so a refusal of those is theirs alone.
    const shared = held?.shared && device === held.shared.device ? held.shared : null;
    const refuse = () => {
      if (shared) shared.modeRefused = true;
      else modeRefused = true;
    };
    if (versionIndex === null || (shared ? shared.modeRefused : modeRefused)) return;
    // With tokens off nothing binds, so no mode is missed.
    if (device && !tokens?.hasLayers()) return;
    const modes = device ? deviceSetModes(device) : [tokens?.modeOf(versionIndex)];
    if (!modes) {
      refuse();
      return;
    }
    try {
      for (const mode of modes) {
        if (mode) node.setExplicitVariableModeForCollection(mode.collection, mode.modeId);
      }
    } catch {
      refuse();
      tokens?.failed();
    }
  }

  /**
   * A device frame's Device and Breakpoint modes, and its Language mode. Without its Breakpoint
   * mode a frame would read another range's values, so it stays plain; Device holds only reference
   * values, so a frame the file had no Device mode for still binds. Language is set from the start,
   * so that a main, built before it joins its section, isn't measured in the collection's default.
   */
  function deviceSetModes({ mode, breakpoint }: NonNullable<ImportMeta["device"]>) {
    const range =
      breakpoint === null ? null : (tokens?.layerMode("breakpoint", breakpoint) ?? null);
    if (breakpoint !== null && !range) return null;
    const own = held?.language;
    const text = own === undefined ? null : (tokens?.layerMode("language", own) ?? null);
    return [tokens?.layerMode("device", mode) ?? null, range, text];
  }

  /**
   * Puts a frame on the modes its op names, such as an element page's column on Dark. A mode the
   * file lacks leaves it on its default, counted.
   */
  function setOwnModes(node: FrameNode, modes: NonNullable<FrameOp["modes"]>): void {
    const own = bindable();
    if (!own) return;
    for (const { collection, mode } of modes) {
      const target = own.layerMode(collection, mode);
      if (!target) {
        own.failed();
        continue;
      }
      try {
        node.setExplicitVariableModeForCollection(target.collection, target.modeId);
      } catch {
        own.failed();
      }
    }
  }

  /** The tokens this version may bind to: none once its mode was refused. */
  const bindable = () => {
    // A shared definition's layers bind as its main's modes allow, whatever this frame's are.
    const shared = held?.shared;
    const inShared = paintingShared || (definition !== null && shared?.keys.has(definition));
    return (inShared ? shared?.modeRefused : modeRefused) ? undefined : tokens;
  };

  /**
   * Opens a page, not a version, on the Color Mode mode it was captured in: Dark for a page
   * captured dark, else Light. Layers bind to Theme, which aliases Color Mode, so this switches
   * them all.
   */
  function setOpeningMode(node: FrameNode): void {
    if (versionIndex !== null) return;
    const mode = bindable()?.openingMode();
    if (!mode || isDefault(mode)) return;
    try {
      node.setExplicitVariableModeForCollection(mode.collection, mode.modeId);
    } catch {
      tokens?.failed();
    }
  }

  /** Settles the plan's tokens against the file. Comes before any batch that uses them. */
  async function importTokens(plan: PlanTokens, options: ImportOptions): Promise<void> {
    if (!active) throw new Error("import not started");
    host ||= plan.collection;
    tokens ??= createTokenSet(api);
    await tokens.resolve(plan, options, tokenRuntime());
  }

  /**
   * As `importTokens`, for a set of two or more versions, before its first `begin`. The versions
   * it gives must lose their tokens before their batches.
   */
  async function importModes(
    plan: PlanVersionTokens,
    options: ImportOptions
  ): Promise<{ droppedVersions: number[] }> {
    if (!active && !held) throw new Error("import not started");
    host ||= plan.collection;
    tokens ??= createTokenSet(api);
    const set = tokens;
    await set.resolveModes(plan, options, tokenRuntime());
    return { droppedVersions: set.counts().droppedVersions };
  }

  function tokenRuntime(): TokenRuntime {
    const run = generation;
    sliceStart = Date.now();
    return {
      overBudget,
      breathe: () => breathe(run),
      ensureFont: async (font) => {
        if (!loadedFonts.has(fontKey(font))) await loadFont(font);
        return loadedFonts.has(fontKey(font));
      },
    };
  }

  async function addImage(
    hash: string,
    bytes: Uint8Array
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      images.set(hash, api.createImage(bytes).hash);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: message(e) };
    }
  }

  /**
   * A plain paint, bound to its variable if it has one. A bound paint's opacity is 1, as the variable
   * carries the alpha; a refused binding stays plain, with its captured opacity.
   */
  function solidPaint(color: PlanRgb, opacity: number, colorKey?: string): SolidPaint {
    const paint: SolidPaint = { type: "SOLID", color, opacity };
    const binding = bindable()?.color(colorKey);
    if (!binding || !("variable" in binding)) return paint;
    try {
      return api.variables.setBoundVariableForPaint(
        { ...paint, opacity: 1 },
        "color",
        binding.variable
      );
    } catch {
      tokens?.failed();
      return paint;
    }
  }

  /** A gradient stop, bound to its variable where it has one, which then holds its alpha. */
  function gradientStop(stop: {
    position: number;
    color: PlanRgb & { a: number };
    colorKey?: string;
  }): ColorStop {
    const plain: ColorStop = { position: stop.position, color: stop.color };
    const binding = bindable()?.color(stop.colorKey);
    if (!binding || !("variable" in binding)) return plain;
    try {
      const alias = api.variables.createVariableAlias(binding.variable);
      return { ...plain, boundVariables: { color: alias } };
    } catch {
      tokens?.failed();
      return plain;
    }
  }

  function paintStyleId(colorKey?: string): string | undefined {
    const binding = bindable()?.color(colorKey);
    return binding && "paintStyleId" in binding ? binding.paintStyleId : undefined;
  }

  /** `count` is false for a copy of paint already counted, such as a hover variant's. */
  function paints(list: PlanPaint[], count = true): Paint[] {
    const out: Paint[] = [];
    for (const p of list) {
      if (p.type === "SOLID") {
        out.push(solidPaint(p.color, p.opacity, p.colorKey));
      } else if (p.type === "IMAGE") {
        const imageHash = images.get(p.hash);
        if (!imageHash) {
          if (count) missingImages++;
          continue;
        }
        out.push({ type: "IMAGE", imageHash, scaleMode: p.fit === "CROP" ? "FILL" : p.fit });
      } else {
        out.push({
          type: p.type,
          gradientTransform: p.transform,
          gradientStops: p.stops.map((s) => gradientStop(s)),
        });
      }
    }
    return out;
  }

  function effects(list: PlanEffect[]): Effect[] {
    return list.map((e): Effect => {
      if (!("color" in e)) {
        return { type: e.type, blurType: "NORMAL", radius: e.radius, visible: true };
      }
      return {
        type: e.type,
        color: e.color,
        offset: e.offset,
        radius: e.radius,
        spread: e.spread,
        visible: true,
        blendMode: "NORMAL",
      };
    });
  }

  /** Adds a node to its parent, into its cell if it has one. A grid has no other way to place it. */
  function join(parent: FrameNode, node: Built | FrameNode, op: PlanOp) {
    const cell = op.childLayout?.cell;
    if (cell && parent.layoutMode === "GRID") parent.appendChildAt(node, cell.row, cell.column);
    else parent.appendChild(node);
  }

  /** Creates a frame under `parent`, or at the top of the page when `parent` is null. */
  /** The component a layer is in, which makes its slots. */
  function componentOf(node: BaseNode | null): ComponentNode {
    for (let at = node; at; at = at.parent) if (at.type === "COMPONENT") return at;
    throw new Error("a slot needs a component");
  }

  function createFrame(parent: FrameNode | null, op: PlanOp, name: string): FrameNode {
    // Takes a frame's properties, which `buildFrame` sets whatever a main's defaults are.
    const isMain = op.op === "frame" && op.component;
    const node =
      op.op === "frame" && op.slot
        ? (componentOf(parent).createSlot() as unknown as FrameNode)
        : isMain
          ? (api.createComponent() as unknown as FrameNode)
          : api.createFrame();
    pending = node;
    if (parent) join(parent, node, op);
    else if (container && node.parent !== container) container.appendChild(node);
    node.name = name;
    return node;
  }

  function newFrame(parent: FrameNode, op: PlanOp, name: string): FrameNode {
    const node = createFrame(parent, op, name);
    node.resize(clampSize(op.w), clampSize(op.h));
    return node;
  }

  const inLayout = (parent: FrameNode | null): parent is FrameNode =>
    parent !== null && parent.layoutMode !== "NONE";

  /**
   * Where the parent does not place the child, puts it at `x`, `y`. Needs the child in the parent.
   * Returns whether it did: a child that auto layout places is never rotated.
   */
  function place(node: Built, parent: FrameNode | null, op: PlanOp, x = op.x, y = op.y): boolean {
    const child = inLayout(parent) ? op.childLayout : undefined;
    if (child?.positioning === "AUTO") return false;
    if (child) node.layoutPositioning = "ABSOLUTE";
    node.x = x;
    node.y = y;
    return true;
  }

  /**
   * Turns a placed node about its centre, which stays where the capture had it. The mapper keeps a
   * rotated child out of auto layout, so only absolute and unlaid children get here.
   */
  function rotate(node: SceneNode, op: PlanOp, placed: boolean) {
    const degrees = "rotation" in op ? op.rotation : undefined;
    if (!placed || !degrees) return;
    turnAbout(node, op, degrees);
  }

  function setTracks(tracks: GridTrackSize[], plan: PlanTrack[]) {
    for (const [i, track] of tracks.entries()) {
      const planned = plan[i] as PlanTrack;
      track.type = planned.type;
      if (planned.type !== "HUG") track.value = planned.value;
    }
  }

  /**
   * Turns on the op's layout and gives the frame its size, which a frame in auto layout must get
   * after its mode. Both axes start FIXED, as SPACE_* alignment and FLEX tracks need, so HUG comes
   * last. Refused settings leave the frame absolute: losing it would lose its subtree.
   */
  function setLayout(node: FrameNode, op: FrameOp) {
    applyLayout(node, op);
    if (node.layoutMode !== "NONE") bindLengths(node, op.layout);
  }

  /**
   * Binds the gaps and padding that became spacing variables, once the plain values are set. A
   * refused binding counts and leaves the plain value, and the layout as it is.
   */
  function bindLengths(node: FrameNode, layout: PlanLayout) {
    if (layout.mode === "NONE") return;
    const keys = layout.spacingKeys;
    const set = bindable();
    if (!keys || !set) return;
    let refused = false;
    const bind = (field: VariableBindableNodeField, key: string | null | undefined) => {
      const variable = set.spacing(key);
      if (!variable) return;
      try {
        node.setBoundVariable(field, variable);
      } catch {
        refused = true;
      }
    };
    const sides = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"] as const;
    for (const [i, field] of sides.entries()) bind(field, keys.padding?.[i]);
    if (layout.mode === "GRID") {
      bind("gridRowGap", keys.rowGap);
      bind("gridColumnGap", keys.columnGap);
    } else {
      bind("itemSpacing", keys.itemSpacing);
      if (layout.wrap) bind("counterAxisSpacing", keys.counterSpacing);
    }
    // One failure per frame, as the frame is what lost its binding.
    if (refused) set.failed();
  }

  /**
   * Binds a main's layer to the size variables its op names, once its plain size is set, so each
   * instance shows the size of the Breakpoint mode it is in: Figma takes no resize inside an
   * instance. A refused binding counts and leaves the plain size.
   */
  function bindSize(node: SceneNode, op: PlanOp) {
    const keys = op.sizeKeys;
    const set = bindable();
    if (!keys || !set || !("setBoundVariable" in node)) return;
    let refused = false;
    for (const [field, key] of [
      ["width", keys.w],
      ["height", keys.h],
    ] as const) {
      const variable = set.spacing(key);
      if (!variable) continue;
      try {
        node.setBoundVariable(field, variable);
      } catch {
        refused = true;
      }
    }
    if (refused) set.failed();
  }

  /** The stroke a frame counts in its layout, CSS's border-box, if it has one Figma will draw. */
  function strokeInset(op: FrameOp): PlanStroke["weights"] | null {
    const s = op.strokes;
    if (op.layout.mode === "NONE" || !op.layout.strokesIncluded || !s) return null;
    return Object.values(s.weights).every(validWeight) ? s.weights : null;
  }

  /** The frame's padding, inside its stroke where it counts that in its layout. */
  function paddingOf(op: FrameOp): [number, number, number, number] {
    if (op.layout.mode === "NONE") return [0, 0, 0, 0];
    const [top, right, bottom, left] = op.layout.padding;
    const w = strokeInset(op);
    if (!w) return op.layout.padding;
    const less = (px: number, by: number) => Math.max(0, px - by);
    return [less(top, w.top), less(right, w.right), less(bottom, w.bottom), less(left, w.left)];
  }

  function applyLayout(node: FrameNode, op: FrameOp) {
    const { layout } = op;
    const size = () => node.resize(clampSize(op.w), clampSize(op.h));
    if (layout.mode === "NONE") {
      size();
      return;
    }
    try {
      node.layoutMode = layout.mode;
      if (layout.mode === "GRID") {
        node.layoutSizingHorizontal = "FIXED";
        node.layoutSizingVertical = "FIXED";
      } else {
        node.primaryAxisSizingMode = "FIXED";
        node.counterAxisSizingMode = "FIXED";
      }
      size();
      [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft] = paddingOf(op);
      if (layout.strokesIncluded && strokeInset(op)) node.strokesIncludedInLayout = true;
      if (layout.mode === "GRID") {
        node.gridRowCount = layout.rows.length;
        node.gridColumnCount = layout.columns.length;
        setTracks(node.gridRowSizes, layout.rows);
        setTracks(node.gridColumnSizes, layout.columns);
        node.gridRowGap = layout.rowGap;
        node.gridColumnGap = layout.columnGap;
        return;
      }
      node.primaryAxisAlignItems = layout.primaryAlign;
      node.counterAxisAlignItems = layout.counterAlign;
      node.itemSpacing = layout.itemSpacing;
      if (layout.wrap) {
        node.layoutWrap = "WRAP";
        node.counterAxisSpacing = layout.counterSpacing;
      }
      if (layout.sizingH === "HUG") node.layoutSizingHorizontal = "HUG";
      if (layout.sizingV === "HUG") node.layoutSizingVertical = "HUG";
    } catch {
      node.layoutMode = "NONE";
      size();
      tracker.countFallback("apply");
    }
  }

  function parentOf(op: PlanOp): FrameNode {
    const p = nodes.get(op.parent as string);
    if (!p || failed.has(op.parent as string) || !("appendChild" in p)) {
      throw new Error("parent unavailable");
    }
    return p as FrameNode;
  }

  function usableFont(f: FontRef): FontRef {
    if (loadedFonts.has(fontKey(f))) return f;
    if (!fallbackOk) throw new Error(`font ${f.family} ${f.style} unavailable`);
    return FALLBACK;
  }

  /** Only http(s) pages are linked, whatever the plan says. */
  function isWebLink(href: string): boolean {
    return /^https?:\/\//i.test(href);
  }

  /** Whether the range took the style. If not, the run sets its own fields. */
  async function linkTextStyle(node: TextNode, styleId: string, start: number, end: number) {
    const set = tokens;
    try {
      await node.setRangeTextStyleIdAsync(start, end, styleId);
      return true;
    } catch {
      set?.failed();
      return false;
    }
  }

  /** A text style holds no color, so this applies to every run. */
  async function paintRun(node: TextNode, run: PlanRun, start: number, end: number) {
    node.setRangeFills(start, end, [solidPaint(run.color, run.opacity, run.colorKey)]);
    const styleId = paintStyleId(run.colorKey);
    if (!styleId) return;
    const set = tokens;
    try {
      await node.setRangeFillStyleIdAsync(start, end, styleId);
    } catch {
      set?.failed();
    }
  }

  /**
   * Binds a text's characters to its Language variable, once they are set. A refused binding
   * counts and leaves the text as it is.
   */
  function bindText(node: TextNode, key: string | undefined) {
    const set = bindable();
    const variable = set?.text(key);
    if (!set || !variable) return;
    try {
      node.setBoundVariable("characters", variable);
    } catch {
      set.failed();
    }
  }

  /** The style goes first, as linking one overrides the range's own type fields. */
  async function runProps(node: TextNode, run: PlanRun, start: number, end: number) {
    const styleId = bindable()?.textStyleId(run.styleKey);
    const styled = styleId !== undefined && (await linkTextStyle(node, styleId, start, end));
    if (!styled) {
      node.setRangeFontName(start, end, usableFont(run.fontName));
      node.setRangeFontSize(start, end, run.fontSize);
      node.setRangeLineHeight(
        start,
        end,
        run.lineHeight === null ? { unit: "AUTO" } : { unit: "PIXELS", value: run.lineHeight }
      );
      node.setRangeLetterSpacing(start, end, { unit: "PIXELS", value: run.letterSpacing });
      node.setRangeTextDecoration(start, end, run.decoration);
      node.setRangeTextCase(start, end, run.textCase);
    }
    bindRunType(node, run, start, end);
    await paintRun(node, run, start, end);
    if (run.href !== undefined && isWebLink(run.href)) {
      try {
        node.setRangeHyperlink(start, end, { type: "URL", value: run.href });
      } catch {
        // Figma rejected the URL: the run stays, without its link.
        return;
      }
      // Figma restyles linked text (blue, underlined), so put the page's color and decoration back.
      await paintRun(node, run, start, end);
      // On a styled run, only a real difference is worth an override of the style.
      if (!styled || node.getRangeTextDecoration(start, end) !== run.decoration) {
        node.setRangeTextDecoration(start, end, run.decoration);
      }
    }
  }

  /**
   * In a responsive frame, a run's size, line height and tracking bound to the Breakpoint
   * variables that hold them per breakpoint. A refused one keeps the plain value and counts.
   */
  function bindRunType(node: TextNode, run: PlanRun, start: number, end: number) {
    const fields = [
      ["fontSize", run.fontSizeKey],
      ["lineHeight", run.lineHeightKey],
      ["letterSpacing", run.letterSpacingKey],
    ] as const;
    for (const [field, key] of fields) {
      if (!key) continue;
      const variable = bindable()?.spacing(key);
      try {
        if (!variable) throw new Error("no variable");
        node.setRangeBoundVariable(start, end, field, variable);
      } catch {
        tokens?.failed();
      }
    }
  }

  const validWeight = (n: number) => Number.isFinite(n) && n >= 0;

  const CORNERS = [
    "topLeftRadius",
    "topRightRadius",
    "bottomRightRadius",
    "bottomLeftRadius",
  ] as const;

  /** Each corner bound to its variable where it has one; a refused one keeps its value. */
  function setRadius(
    node: FrameNode | RectangleNode,
    radius: Corners,
    keys?: (string | undefined)[]
  ) {
    for (const [i, corner] of CORNERS.entries()) node[corner] = radius[i] as number;
    const set = bindable();
    if (!set || !keys) return;
    for (const [i, corner] of CORNERS.entries()) {
      const variable = set.radius(keys[i]);
      if (!variable) continue;
      try {
        node.setBoundVariable(corner, variable);
      } catch {
        set.failed();
      }
    }
  }

  /** Links the frame's effect style, or else gives it its effects loose. */
  function setEffects(node: FrameNode, op: FrameOp) {
    const loose = () => {
      try {
        node.effects = effects(op.effects);
      } catch {
        paintFailures++;
      }
    };
    const styleId = bindable()?.effectStyleId(op.effectStyleKey);
    if (!styleId) return loose();
    styleLinks.push(async () => {
      try {
        await node.setEffectStyleIdAsync(styleId);
      } catch (e) {
        loose();
        throw e;
      }
    });
  }

  function setStroke(node: FrameNode | RectangleNode, s: PlanStroke | null) {
    if (!s || !Object.values(s.weights).every(validWeight)) return;
    node.strokes = [solidPaint(s.color, s.opacity, s.colorKey)];
    const styleId = paintStyleId(s.colorKey);
    if (styleId) styleLinks.push(() => node.setStrokeStyleIdAsync(styleId));
    node.strokeAlign = "INSIDE";
    node.strokeTopWeight = s.weights.top;
    node.strokeRightWeight = s.weights.right;
    node.strokeBottomWeight = s.weights.bottom;
    node.strokeLeftWeight = s.weights.left;
  }

  function fillParent(node: FrameNode | InstanceNode, parent: FrameNode | null, op: PlanOp) {
    if (!inLayout(parent)) return;
    if (op.childLayout?.sizingH === "FILL") node.layoutSizingHorizontal = "FILL";
    if (op.childLayout?.sizingV === "FILL") node.layoutSizingVertical = "FILL";
  }

  function buildFrame(op: FrameOp, parent: FrameNode | null, device = deviceModes) {
    const name = parent || op.component ? op.name : rootName || op.name;
    const node = createFrame(parent, op, name);
    if (!parent) setMode(node, device);
    if (!parent && !op.component) setOpeningMode(node);
    if (op.modes) setOwnModes(node, op.modes);
    setLayout(node, op);
    node.clipsContent = op.clips;
    // A refused paint costs that paint, not the frame and all that is under it.
    try {
      node.fills = paints(op.fills);
      // A fill style replaces the whole list, so it needs the solid or gradient to be the only fill.
      const [only] = op.fills;
      const fillStyle =
        op.fills.length !== 1 || only?.type === "IMAGE"
          ? undefined
          : only?.type === "SOLID"
            ? paintStyleId(only.colorKey)
            : bindable()?.gradientStyleId(only?.gradientStyleKey);
      if (fillStyle) styleLinks.push(() => node.setFillStyleIdAsync(fillStyle));
    } catch {
      paintFailures++;
      node.fills = [];
    }
    setRadius(node, op.radius, op.radiusKeys);
    setStroke(node, op.strokes);
    setEffects(node, op);
    node.opacity = op.opacity;
    // The import root is placed by the applier, not at its captured offset, and a main by `layOut`.
    // A frame in auto layout is turned by the tracker once its size is final.
    if (parent) {
      const placed = place(node, parent, op);
      if (node.layoutMode === "NONE") rotate(node, op, placed);
    } else if (!op.component) place(node, null, op, rootX, rootY);
    if (op.layout.mode === "NONE" && op.layout.reason) tracker.countFallback(op.layout.reason);
    fillParent(node, parent, op);
    return node;
  }

  async function buildText(op: TextOp, parent: FrameNode): Promise<TextNode> {
    const font = usableFont(op.runs[0]?.fontName ?? FALLBACK);
    const node = api.createText();
    pending = node;
    join(parent, node, op);
    node.name = op.name;
    await setText(node, op, font);
    bindText(node, op.textKey);
    node.textAlignHorizontal = op.align;
    // Figma's Inter runs slightly wider than the browser's, so a box sized to the
    // captured width can wrap differently. Single-line text never wraps; wrapped
    // text is widened until it is back to the captured line count.
    node.textAutoResize = "WIDTH_AND_HEIGHT";
    if (!op.wrap) {
      place(node, parent, op, alignedX(op.align, op.x, op.w, node.width));
      return node;
    }
    // The tallest line sets the line height: the largest pixel value across runs,
    // or the measured one-line height when a run uses AUTO.
    const oneLine = node.height;
    const pixels = op.runs.flatMap((r) => (r.lineHeight === null ? [] : [r.lineHeight]));
    const lineHeight = Math.max(
      ...pixels,
      pixels.length < op.runs.length || pixels.length === 0 ? oneLine : 0
    );
    // Half a line of slack, so the check counts lines and ignores rounding.
    const fit: TextFit = { w: op.w, limit: (Math.max(op.lineCount, 1) + 0.5) * lineHeight };
    // Text that fitted a clipping parent stays inside it: an extra line is better than cut words.
    if (parent.clipsContent && op.x + op.w <= parent.width) fit.max = parent.width - op.x;
    node.textAutoResize = "HEIGHT";
    if (inLayout(parent) && op.childLayout?.sizingH === "FILL") {
      node.layoutSizingHorizontal = "FILL";
      fillFit = fit;
      place(node, parent, op);
      return node;
    }
    // A width a variable holds is each breakpoint's own, which widening here would only undo.
    if (op.sizeKeys?.w) {
      node.resize(clampSize(op.w), clampSize(node.height));
      // Widened to its lines in each breakpoint once the frame is built: see `fitTextsIn`.
      if (op.fitLines) fitTexts.push({ node, op });
      else if (node.height > fit.limit) tracker.noteRewrapped();
      place(node, parent, op, op.x);
      return node;
    }
    if (!widenToLines(node, fit)) tracker.noteRewrapped();
    place(node, parent, op, alignedX(op.align, op.x, op.w, node.width));
    return node;
  }

  /**
   * Sets the characters and every run, which can take several trips to Figma. Style links are made
   * here, so the node must be in the tree by now.
   */
  async function setText(node: TextNode, op: Pick<TextOp, "text" | "runs">, font: FontRef) {
    const run = generation;
    node.fontName = font;
    node.characters = op.text;
    // New text in an instance keeps its main's link. A run puts back any link of its own below.
    if (node.hyperlink !== null && op.text.length > 0) {
      node.setRangeHyperlink(0, op.text.length, null);
    }
    for (const planned of op.runs) {
      const start = Math.max(planned.start, 0);
      const end = Math.min(planned.end, op.text.length);
      if (start >= end) continue;
      await runProps(node, planned, start, end);
      if (run !== generation) throw new Error("import ended");
    }
  }

  /**
   * Counts wrapped text that came out at least a line taller than its main's, without resizing it.
   * An override has no captured line count, so the main's is what it is held to.
   */
  function noteGainedLine(node: TextNode, before: number, runs: PlanRun[]) {
    if (node.textAutoResize !== "HEIGHT") return;
    const line = Math.max(...runs.map((r) => r.lineHeight ?? r.fontSize));
    if (node.height > before + line / 2) tracker.noteRewrapped();
  }

  /** Changes the image alone: its fit and the rest are the main's, and a look never differs there. */
  function setImage(node: SceneNode, hash: string) {
    if (node.type !== "RECTANGLE" && node.type !== "FRAME") throw new Error("not an image");
    const imageHash = images.get(hash);
    if (!imageHash) {
      missingImages++;
      throw new Error("image unavailable");
    }
    const current = (node.fills as readonly Paint[]).find((p) => p.type === "IMAGE");
    node.fills = [
      { ...(current ?? { type: "IMAGE", scaleMode: "FILL" }), imageHash } as ImagePaint,
    ];
  }

  function noteOverrideFailures(count: number) {
    overrideFailures += count;
    if (definition) overrideFailuresInMains += count;
  }

  /**
   * `resize` fixes both axes, so an axis the main hugs goes back to hugging, unless it is one the
   * instance `keeps` as its own.
   */
  function sizeLike(
    node: InstanceNode,
    main: ComponentNode,
    w: number,
    h: number,
    keeps: ("w" | "h")[] = []
  ) {
    node.resize(clampSize(w), clampSize(h));
    if (main.layoutSizingHorizontal === "HUG" && !keeps.includes("w")) {
      node.layoutSizingHorizontal = "HUG";
    }
    if (main.layoutSizingVertical === "HUG" && !keeps.includes("h")) {
      node.layoutSizingVertical = "HUG";
    }
  }

  function hug(node: InstanceNode, sides: ("w" | "h")[] = []) {
    if (sides.includes("w")) node.layoutSizingHorizontal = "HUG";
    if (sides.includes("h")) node.layoutSizingVertical = "HUG";
  }

  async function applyOverride(instance: InstanceNode, override: PlanOverride) {
    const node = childAt(instance, override.path);
    if (override.kind === "properties") {
      if (node.type !== "INSTANCE") throw new Error("not an instance");
      if (!setInstanceProperties(node, override.properties, [], mainOf)) {
        throw new Error("properties refused");
      }
    } else if (override.kind === "image") {
      setImage(node, override.hash);
    } else if (override.kind === "wrap") {
      // Figma ignores `resize` on a layer inside an instance, but takes these: a label that wraps
      // fills the room its row leaves it, as the page's shrinking flex item did.
      if (node.type !== "TEXT") throw new Error("not text");
      node.textAutoResize = override.wraps ? "HEIGHT" : "WIDTH_AND_HEIGHT";
      node.layoutSizingHorizontal = override.wraps ? "FILL" : "HUG";
    } else if (override.kind === "root") {
      // Figma keeps both on an instance (measured), and the instance hugs again by itself.
      if (node.type !== "INSTANCE" || node.layoutMode === "NONE") throw new Error("no auto layout");
      const inside = node.strokesIncludedInLayout;
      const less = (px: number, stroke: number | typeof figma.mixed) =>
        Math.max(0, px - (inside && typeof stroke === "number" ? stroke : 0));
      const [top, right, bottom, left] = override.padding;
      node.paddingTop = less(top, node.strokeTopWeight);
      node.paddingRight = less(right, node.strokeRightWeight);
      node.paddingBottom = less(bottom, node.strokeBottomWeight);
      node.paddingLeft = less(left, node.strokeLeftWeight);
      // The main's linked style would put its own shadows back.
      if (node.effectStyleId) await node.setEffectStyleIdAsync("");
      node.effects = effects(override.effects);
      if (override.fills) {
        // As for the effects: a linked style would put the main's own fill back.
        if (node.fillStyleId) await node.setFillStyleIdAsync("");
        node.fills = paints(override.fills);
      }
      if (override.clips !== undefined) node.clipsContent = override.clips;
      hug(node, override.hugs);
      // Its own width is the instance op's, set when the instance is sized: Figma ignores `resize`
      // on a layer inside an instance, so one further in has no way to take it.
      if (override.ownWidth && override.path.length > 0) throw new Error("cannot size");
    } else if (override.kind === "swap") {
      const main = mainOf(override.key);
      if (!main || node.type !== "INSTANCE") throw new Error("nothing to swap");
      const { layoutSizingHorizontal: sizingH, layoutSizingVertical: sizingV } = node;
      node.swapComponent(main);
      // The swap itself held, so what is below it goes on: only the size is lost if this fails.
      try {
        // A swap keeps the instance's old size. `resize` then drops a FILL, which is its parent's.
        sizeLike(node, main, main.width, main.height);
        if (sizingH === "FILL") node.layoutSizingHorizontal = "FILL";
        if (sizingV === "FILL") node.layoutSizingVertical = "FILL";
      } catch {
        noteOverrideFailures(1);
      }
    } else {
      if (node.type !== "TEXT") throw new Error("not text");
      // An instance's text keeps its main's binding through a text edit, so a text the mapper left
      // plain (no `textKey`, such as one of mixed styles) drops it, or it would show the main's.
      if (!override.textKey && node.boundVariables?.characters) {
        node.setBoundVariable("characters", null);
      }
      const before = node.height;
      await setText(node, override, usableFont(override.runs[0]?.fontName ?? FALLBACK));
      bindText(node, override.textKey);
      noteGainedLine(node, before, override.runs);
    }
  }

  /**
   * Shortest path first: after a swap, a longer path goes on into the swapped component, so what
   * is below a swap that failed has nowhere to go. A failure leaves that layer as the main has it.
   */
  async function applyOverrides(instance: InstanceNode, overrides: PlanOverride[]) {
    const run = generation;
    const lost: number[][] = [];
    for (const override of [...overrides].sort(shortestFirst)) {
      if (overBudget() && !(await breathe(run))) throw new Error("import ended");
      try {
        if (lost.some((path) => startsWith(override.path, path))) throw new Error("swap failed");
        await applyOverride(instance, override);
        if (run !== generation) throw new Error("import ended");
      } catch (e) {
        if (run !== generation) throw e;
        noteOverrideFailures(1);
        if (override.kind !== "swap") continue;
        lost.push(override.path);
        // Paths from outside walk through this instance into a component it never became.
        if (definition) markBroken(definition);
      }
    }
  }

  /**
   * An instance hugs by itself, and `resize` would fix it. It needs resizing only if the plan says
   * so or if its main lost the auto layout the plan counted on.
   */
  function sizeInstance(node: InstanceNode, main: ComponentNode, op: InstanceOp) {
    const lostHug = main.layoutMode === "NONE" && (main.width !== op.w || main.height !== op.h);
    if (lostHug && main.children.length > 0) resizedFallbacks++;
    const own = op.overrides.find((o) => o.kind === "root" && o.path.length === 0);
    const root = own?.kind === "root" ? own : undefined;
    if (op.resize || lostHug) sizeLike(node, main, op.w, op.h, root?.ownWidth ? ["w"] : []);
    // `resize` fixed a side the instance itself hugs, where its main does not.
    hug(node, root?.hugs);
  }

  /** A main of this version's, or of its device set's shared definitions. */
  function mainOf(key: string): ComponentNode | undefined {
    return (
      components?.main(key) ?? held?.shared?.components.main(key) ?? held?.shared?.icons?.main(key)
    );
  }

  /** The mains that hold `key`. */
  const holderOf = (key: string): ComponentSet | null =>
    held?.shared?.keys.has(key) ? sharedHolder(held.shared, key) : components;

  /** The shared set a shared main goes in: the icons' own, in the File structure placement. */
  function sharedHolder(shared: NonNullable<HeldSet["shared"]>, key: string): ComponentSet {
    return shared.icons && shared.iconKeys.has(key) ? shared.icons : shared.components;
  }

  function isBroken(key: string): boolean {
    return broken.has(key) || (held?.shared?.broken.has(key) ?? false);
  }

  /** A shared main stays broken for the frames after the one that made it. */
  function markBroken(key: string) {
    if (held?.shared?.keys.has(key)) held.shared.broken.add(key);
    else broken.add(key);
  }

  /**
   * An instance with no mode of its own reads its main's explicit modes, so one of a shared main
   * (on the widest frame's modes) in another frame is given its own frame's Device and Breakpoint.
   * Inside a shared main it reads that main's modes, which are the same.
   */
  function readsOwnModes(key: string): boolean {
    const shared = held?.shared;
    if (!shared?.keys.has(key) || deviceModes === null) return false;
    // Its main reads its section's modes, so the instance reads its frame's on its own.
    if (shared.sectionModes) return false;
    return definition === null || !shared.keys.has(definition);
  }

  /** Every instance inside `node`, at any depth. */
  function nestedInstances(node: InstanceNode): InstanceNode[] {
    try {
      return node.findAllWithCriteria({ types: ["INSTANCE"] });
    } catch {
      return [];
    }
  }

  async function buildInstance(op: InstanceOp, parent: FrameNode): Promise<InstanceNode> {
    const main = mainOf(op.key);
    if (!main) throw new Error(`no component ${op.key}`);
    const node = main.createInstance();
    pending = node;
    join(parent, node, op);
    node.name = op.name;
    // Before its properties and overrides, so that what they size reads this frame's values.
    if (readsOwnModes(op.key)) {
      setMode(node);
      // A nested instance reads its own main's modes before its parent's, so it gets them too.
      for (const nested of nestedInstances(node)) setMode(nested);
    }
    const swapsBroken = op.overrides.some((o) => o.kind === "swap" && isBroken(o.key));
    if (isBroken(op.key) || swapsBroken) {
      noteOverrideFailures(op.overrides.length);
      if (definition) markBroken(definition);
    } else {
      // First, so that an icon this swaps in takes the size an override then gives it.
      if (op.properties || op.state) {
        holderOf(op.key)?.setProperties(op.key, node, op.properties ?? {}, op.state);
      }
      await applyOverrides(node, op.overrides);
      fillSlots(node, op);
    }
    sizeInstance(node, main, op);
    place(node, parent, op);
    fillParent(node, parent, op);
    instancesCreated++;
    return node;
  }

  /**
   * Empties each slot the instance fills, and takes it as the parent its own layers go in. A path
   * that finds no slot is an override that failed; what was to go there then has no parent.
   */
  function fillSlots(node: InstanceNode, op: InstanceOp) {
    for (const { path, id } of op.slots ?? []) {
      let at: SceneNode | undefined = node;
      for (const i of path) at = at && "children" in at ? at.children[i] : undefined;
      if (at?.type !== "SLOT") {
        noteOverrideFailures(1);
        continue;
      }
      for (const kid of at.children) kid.remove();
      nodes.set(id, at as unknown as FrameNode);
    }
  }

  function buildMain(op: FrameOp, key: string): Built {
    definition = key;
    const shared = held?.shared?.keys.has(key) ? held.shared : null;
    const node = buildFrame(op, null, shared ? shared.device : deviceModes);
    const holder = shared ? sharedHolder(shared, key) : (components as ComponentSet);
    holder.adopt(key, node as unknown as ComponentNode, op.component as Definition);
    // Built on its own modes, so it is measured right before it has a section; in one that
    // carries them it gives them up, and its instances read the frame they are in.
    if (shared?.sectionModes) clearDeviceModes(node as unknown as ComponentNode, shared.device);
    componentsCreated++;
    return node;
  }

  function build(op: PlanOp): Built | Promise<Built> {
    if (op.op === "frame" && op.component) return buildMain(op, op.component.key);
    if (op.op === "frame" && op.parent === null) {
      if (rootAttempted) throw new Error("more than one root op");
      rootAttempted = true;
      definition = null;
      const node = buildFrame(op, null);
      root = node;
      return node;
    }
    const parent = parentOf(op);
    switch (op.op) {
      case "frame":
        return buildFrame(op, parent);
      case "text":
        return buildText(op, parent);
      case "image": {
        const imageHash = images.get(op.hash);
        if (!imageHash) {
          missingImages++;
          const node = newFrame(parent, op, `Image (missing): ${op.name}`);
          node.fills = [{ type: "SOLID", color: { r: 0.5, g: 0.5, b: 0.5 }, opacity: 0.08 }];
          setRadius(node, op.radius, op.radiusKeys);
          node.opacity = op.opacity;
          rotate(node, op, place(node, parent, op));
          return node;
        }
        const node = api.createRectangle();
        pending = node;
        join(parent, node, op);
        node.name = op.name;
        node.resize(clampSize(op.w), clampSize(op.h));
        node.fills = [{ type: "IMAGE", imageHash, scaleMode: op.fit === "CROP" ? "FILL" : op.fit }];
        setRadius(node, op.radius, op.radiusKeys);
        setStroke(node, op.strokes);
        node.opacity = op.opacity;
        rotate(node, op, place(node, parent, op));
        return node;
      }
      case "svg": {
        let imported: FrameNode | null = null;
        // Markup from a `.tracer` file is untrusted: Figma may reject it, and an oversized one is
        // not worth the parse. Either way the import goes on with a marker where the vector was.
        if (utf8Bytes(op.markup) <= MAX_SVG_BYTES) {
          try {
            imported = api.createNodeFromSvg(op.markup);
          } catch {
            imported = null;
          }
        }
        if (!imported) {
          const node = newFrame(parent, op, `SVG (not imported): ${op.name}`);
          node.fills = [{ type: "SOLID", color: { r: 0.5, g: 0.5, b: 0.5 }, opacity: 0.08 }];
          node.opacity = op.opacity;
          rotate(node, op, place(node, parent, op));
          return node;
        }
        pending = imported;
        join(parent, imported, op);
        imported.name = op.name;
        // Resizing moves a frame's children only when they scale with it, so a CSS-scaled SVG
        // (rendered size different from its own) needs SCALE constraints first.
        // One whose size follows a variable is resized by it later, so it needs them too.
        // An icon component's drawing is resized through its instances, whose size a main may
        // bind: without these the instance's box changes and the drawing keeps its size.
        const inIcon = definition?.startsWith("icon:") === true;
        if (inIcon) imported.constraints = { horizontal: "SCALE", vertical: "SCALE" };
        const scales =
          inIcon ||
          op.sizeKeys !== undefined ||
          Math.abs(imported.width - op.w) > 0.5 ||
          Math.abs(imported.height - op.h) > 0.5;
        if (scales) {
          for (const child of imported.children) {
            if ("constraints" in child) {
              child.constraints = { horizontal: "SCALE", vertical: "SCALE" };
            }
          }
        }
        // Browsers clip inline SVG unless its overflow is visible.
        imported.clipsContent = op.clips !== false;
        imported.resize(clampSize(op.w), clampSize(op.h));
        imported.opacity = op.opacity;
        rotate(imported, op, place(imported, parent, op));
        return imported;
      }
      case "placeholder": {
        const node = newFrame(parent, op, op.label);
        node.fills = [{ type: "SOLID", color: { r: 0.5, g: 0.5, b: 0.5 }, opacity: 0.08 }];
        node.opacity = op.opacity;
        place(node, parent, op);
        return node;
      }
      case "instance":
        return buildInstance(op, parent);
    }
  }

  async function applyOp(op: PlanOp): Promise<void> {
    // A shared definition an earlier frame made, brought again by this one: passed over, whole.
    const again =
      op.op === "frame" &&
      op.component &&
      (held?.shared?.components.has(op.component.key) ||
        held?.shared?.icons?.has(op.component.key));
    if (again || (op.parent !== null && skipped.has(op.parent))) {
      skipped.add(op.id);
      // What an instance puts in its slots goes with it.
      if (op.op === "instance") for (const slot of op.slots ?? []) skipped.add(slot.id);
      return;
    }
    const run = generation;
    pending = null;
    fillFit = null;
    try {
      const node = await build(op);
      bindSize(node, op);
      bindVisible(node, op);
      bindOpacity(node, op);
      noteLinks(node, op);
      nodes.set(op.id, node);
      tracker.track(op, node, fillFit);
      // In the batch that builds the layer, so annotations count against the same time slices.
      await annotator.write(node, op);
      // A cancel landed while the categories were made: what follows belongs to the next import.
      if (run !== generation) return;
    } catch {
      // A cancel landed in the build: what follows belongs to the import after it.
      if (run !== generation) return;
      styleLinks = [];
      failed.add(op.id);
      failedOps++;
      if (definition) markBroken(definition);
      const partial = pending as SceneNode | null;
      if (partial && root === partial) root = null;
      try {
        partial?.remove();
      } catch {
        // best effort
      }
      tracker.failed(op);
    }
    pending = null;
    const links = styleLinks;
    styleLinks = [];
    const set = tokens;
    for (const link of links) {
      try {
        await link();
      } catch {
        set?.failed();
      }
    }
  }

  const overBudget = () => Date.now() - sliceStart > MAX_SLICE_MS;

  /** Yields to Figma. False if the import ended meanwhile. */
  async function breathe(run: number): Promise<boolean> {
    await tick();
    sliceStart = Date.now();
    return run === generation;
  }

  /**
   * Verifies the frames that are ready. In a responsive frame only those built in the mode it is
   * in now: a layer is measured against the page at its own breakpoint.
   */
  const drain = (run: number): Promise<boolean> =>
    tracker.drain(
      overBudget,
      () => breathe(run),
      responsive ? (op) => op.buildMode === undefined || op.buildMode === builtMode : undefined
    );

  /** Puts the responsive frame on a Breakpoint mode. False when the file has none or refuses. */
  function setFrameMode(mode: string): boolean {
    const target = tokens?.layerMode("breakpoint", mode);
    if (!root || !target) return false;
    try {
      root.setExplicitVariableModeForCollection(target.collection, target.modeId);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Moves the responsive frame to the mode the next layer is built in: what is ready in the mode
   * it leaves is verified first, and what waited for the mode it enters right after. A mode the
   * frame cannot take is noted, and its layers are built where the frame is.
   */
  async function buildIn(mode: string, run: number): Promise<boolean> {
    if (unbuiltModes.has(mode)) return true;
    if (!(await drain(run))) return false;
    if (!setFrameMode(mode)) {
      unbuiltModes.add(mode);
      return true;
    }
    builtMode = mode;
    // Measured in Figma: after a mode switch a hugging frame's own size is one turn behind, though
    // its children's sizes, places and visibility are current at once.
    await tick();
    if (run !== generation) return false;
    return drain(run);
  }

  /**
   * Keeps a site's layer that links to another of its pages, and an instance's layers that do, for
   * `endSet` to give them interactions once every page's frames are there.
   */
  function noteLinks(node: SceneNode, op: PlanOp) {
    if (versionPage === null) return;
    const keep = (layer: SceneNode, page: number) =>
      versionLinks.push({
        node: layer,
        name: layer.name,
        page,
        at: root ? pathIn(root, layer) : null,
      });
    if (op.linkPage !== undefined) keep(node, op.linkPage);
    if (op.op !== "instance" || !op.links) return;
    for (const link of op.links) {
      if (link.page === undefined) continue;
      // A layer the instance doesn't have, as after a swap Figma refused, costs the link only.
      try {
        const inner = link.path.length === 0 ? node : childAt(node as InstanceNode, link.path);
        keep(inner, link.page);
      } catch {
        linkFailures.push({
          frame: root?.name ?? "",
          layer: `a layer inside ${op.name}`,
          page: link.page,
        });
      }
    }
  }

  /** Binds a responsive frame's layer to the boolean that shows it in its breakpoints. */
  function bindVisible(node: SceneNode, op: PlanOp) {
    if (!op.visibleKey) return;
    const variable = bindable()?.spacing(op.visibleKey);
    try {
      if (!variable) throw new Error("no variable");
      node.setBoundVariable("visible", variable);
    } catch {
      visibleFailures++;
    }
  }

  /** Binds a layer's opacity to the token that holds its Light and Dark values. */
  function bindOpacity(node: SceneNode, op: PlanOp) {
    if (!op.opacityKey) return;
    const variable = bindable()?.spacing(op.opacityKey);
    try {
      if (!variable) throw new Error("no variable");
      node.setBoundVariable("opacity", variable);
    } catch {
      // The layer keeps its Light opacity; counted with the styles and variables that failed.
      tokens?.failed();
    }
  }

  async function applyBatch(ops: PlanOp[]): Promise<void> {
    if (!active) throw new Error("import not started");
    const run = generation;
    sliceStart = Date.now();
    for (const op of ops) {
      if (overBudget() && !(await breathe(run))) return;
      if (responsive && root && op.buildMode !== undefined && op.buildMode !== builtMode) {
        if (!(await buildIn(op.buildMode, run))) return;
      }
      // Verification can still change a main, and an instance reads what it ends up as.
      if (op.op === "instance" && !(await drain(run))) return;
      await applyOp(op);
      if (run !== generation) return;
    }
    if (await drain(run)) await tick();
  }

  /** Whether a layer shows: it and every layer above it, such as the frame that places it. */
  function showsIn(node: SceneNode, frame: FrameNode): boolean {
    for (let at: BaseNode | null = node; at && at !== frame; at = at.parent) {
      if ("visible" in at && !at.visible) return false;
    }
    return true;
  }

  /**
   * Widens each text whose width a variable holds until it has the lines the page gave it in this
   * breakpoint, as a device frame's text is widened: Figma's font can set wider than the page's.
   * The widened width is that breakpoint's value of the text's own variable. One that still has
   * more lines after the most widening is counted.
   */
  function fitTextsIn(mode: string, frame: FrameNode) {
    const target = tokens?.layerMode("breakpoint", mode);
    if (!target) return;
    for (const { node, op } of fitTexts) {
      const lines = op.fitLines?.[mode];
      if (lines === undefined || !showsIn(node, frame)) continue;
      const variable = op.sizeKeys?.w ? bindable()?.spacing(op.sizeKeys.w) : undefined;
      const base = variable?.valuesByMode[target.modeId];
      if (!variable || typeof base !== "number") continue;
      const height = node.lineHeight;
      const size = typeof node.fontSize === "number" ? node.fontSize : 16;
      const line =
        typeof height === "object" && height.unit === "PIXELS"
          ? height.value
          : Math.max(...op.runs.map((r) => r.lineHeight ?? r.fontSize * 1.2), size * 1.2);
      const limit = (lines + 0.5) * line;
      try {
        for (let step = 1; node.height > limit && step <= MAX_WIDEN_STEPS; step++) {
          variable.setValueForMode(target.modeId, base * (1 + step / 100));
        }
      } catch {
        tokens?.failed();
      }
      if (node.height > limit) tracker.noteRewrapped();
    }
  }

  /** How far a layer is from its frame's corner, through the layers between. */
  function placeIn(node: SceneNode, frame: FrameNode): { x: number; y: number } {
    let [x, y] = [0, 0];
    for (let at: BaseNode | null = node; at && at !== frame; at = at.parent) {
      if ("x" in at) {
        x += at.x;
        y += at.y;
      }
    }
    return { x, y };
  }

  /**
   * Verifies what each remaining breakpoint built, then switches the finished responsive frame
   * through every mode and compares its top layers with the page, and leaves it on `home`.
   */
  async function checkResponsive(
    frame: FrameNode,
    checks: ResponsiveCheck[],
    home: string | null,
    run: number
  ): Promise<ResponsiveResult | null> {
    for (const mode of tracker.waitingModes()) {
      if (setFrameMode(mode)) builtMode = mode;
      await tick();
      if (run !== generation || !(await drain(run))) return null;
    }
    // Whatever a mode the frame could not take left behind.
    if (!(await tracker.drain(overBudget, () => breathe(run)))) return null;
    const off: ResponsiveOff[] = [];
    const unchecked: string[] = [...unbuiltModes];
    const round = (n: number) => Math.round(n * 10) / 10;
    for (const { mode, sections } of checks) {
      if (unbuiltModes.has(mode)) continue;
      if (!setFrameMode(mode)) {
        unchecked.push(mode);
        continue;
      }
      // Measured in Figma: a hugging frame's size read in the same turn as a mode switch is the
      // one before; a turn later it is current.
      await tick();
      if (run !== generation) return null;
      // Measured in Figma: a text follows its width variable's new value in the same turn.
      fitTextsIn(mode, frame);
      await tick();
      if (run !== generation) return null;
      for (const section of sections) {
        const node = nodes.get(section.id);
        if (!node || !("width" in node)) continue;
        if (!showsIn(node, frame)) {
          off.push({ mode, name: section.name, dx: 0, dy: 0, dw: 0, dh: 0, hidden: true });
          continue;
        }
        const at = placeIn(node, frame);
        const d = {
          dx: round(at.x - section.x),
          dy: round(at.y - section.y),
          dw: round(node.width - section.w),
          dh: round(node.height - section.h),
        };
        if (Object.values(d).some((v) => Math.abs(v) > RESPONSIVE_TOLERANCE)) {
          off.push({ mode, name: section.name, ...d });
        }
      }
    }
    // Left on another mode than the one it opens on is said, not passed over.
    if (home !== null) {
      if (setFrameMode(home)) builtMode = home;
      else if (!unchecked.includes(home)) unchecked.push(home);
    }
    return { off, unchecked, bindFailures: visibleFailures };
  }

  /** A set's tokens are the whole set's, so `endSet` gives them and no version does. */
  const tokenCounts = () => (held ? NO_TOKENS : (tokens?.counts() ?? NO_TOKENS));
  /** A device set's shared definitions report with the set, in `endSet`. */
  const componentCounts = () => ({
    componentsCreated,
    instancesCreated,
    overrideFailures,
    overrideFailuresInMains,
    layoutFailures,
    paintFailures,
    resizedFallbacks,
    ...(components?.hoverCounts() ?? { hoverVariants: 0, hoverFailures: 0 }),
    componentNotes: components?.notes() ?? [],
    ...(annotator.counts() ? { a11y: { ...(annotator.counts() as A11yCounts) } } : {}),
  });

  /** Makes the shared sets once the frame that brought them is done, before the next uses them. */
  function finishShared() {
    if (!buildsShared) return;
    try {
      held?.shared?.components.finish();
      held?.shared?.icons?.finish();
    } catch {
      layoutFailures++;
    }
  }

  async function end(): Promise<EndResult> {
    if (!active) throw new Error("import not started");
    const run = generation;
    try {
      const done = root;
      finishShared();
      if (!done) {
        // The root op failed (already counted) or never arrived (count it now).
        if (!rootAttempted) failedOps++;
        // Before the commit: otherwise one undo brings back a section with no page beside it.
        components?.discard();
        components = null;
        if (!held) api.commitUndo();
        return {
          rootId: "",
          failedOps,
          missingImages,
          ...tracker.counts(),
          ...componentCounts(),
          ...tokenCounts(),
        };
      }
      tracker.closeOpen();
      sliceStart = Date.now();
      const checked = responsive
        ? await checkResponsive(done, responsive.checks, deviceModes?.breakpoint ?? null, run)
        : undefined;
      if (checked === null) return CANCELLED;
      if (!(await tracker.drain(overBudget, () => breathe(run)))) return CANCELLED;
      const box = held?.section;
      if (box && held)
        layoutFailures += fitSection(box, [
          ...held.finished.filter((f) => (f.section ?? box) === box).map((f) => f.root),
          done,
        ]);
      try {
        // A device set's frames sit in its section; their mains go under it, on the page.
        const under = box ? { x: box.x + done.x, y: box.y + box.height + VERSION_GAP } : undefined;
        components?.layOut(done, under);
      } catch {
        layoutFailures++;
      }
      if (!held) {
        api.commitUndo();
        select(page ?? api.currentPage, [done]);
      }
      const result = {
        rootId: done.id,
        failedOps,
        missingImages,
        ...tracker.counts(),
        ...componentCounts(),
        ...tokenCounts(),
        ...(checked ? { responsive: checked } : {}),
      };
      if (held) {
        // Kept, but only until the set is: `reset` still removes these.
        held.finished.push({
          root: done,
          components: components as ComponentSet,
          ...(held.section ? { section: held.section } : {}),
          ...(held.fileStructure ? { on: held.page, label: versionLabel } : {}),
          ...(versionElement ? { element: true as const } : {}),
          ...(versionPage ? { page: versionPage, label: versionLabel } : {}),
          ...(versionLinks.length > 0 ? { links: versionLinks } : {}),
        });
        if (deviceModes && modeRefused && versionIndex !== null) held.plain.push(versionIndex);
        held.x = done.x + done.width + VERSION_GAP;
      } else {
        tokens = null; // keep the tokens the layers use
        loneCreated = []; // and the page it went on
      }
      root = null; // keep the layers; reset() would remove them
      components = null; // and the mains
      return result;
    } finally {
      if (run === generation) {
        if (held) clearVersion();
        else reset();
      }
    }
  }

  function select(target: PageNode, frames: (FrameNode | SectionNode)[]) {
    try {
      target.selection = frames;
      api.viewport.scrollAndZoomIntoView(frames);
    } catch {
      // the user may have switched pages; the import itself is done
    }
  }

  /**
   * One row of sections under the tallest frame, each at its frame's x, or further right when the
   * section before it runs on past there: a section can be wider than its frame.
   */
  function placeSections({ finished, section: box, sections, shared }: HeldSet): number {
    let failures = 0;
    try {
      const boxes = sections ?? (box ? [box] : []);
      // A device set's frames sit in its sections, so its mains go under the lowest.
      const bottom =
        boxes.length > 0
          ? Math.max(...boxes.map((b) => b.y + b.height))
          : Math.max(...finished.map(({ root: r }) => r.y + r.height));
      const offset = boxes[0]?.x ?? 0;
      let left = Number.NEGATIVE_INFINITY;
      // The definitions every frame shares come first, under the section's left edge.
      if (shared) {
        const at = { x: offset, y: bottom + VERSION_GAP };
        try {
          shared.components.layOut({ ...at, width: 0 }, at);
        } catch {
          failures++;
        }
        const right = shared.components.moveTo(at.x, at.y);
        if (right !== null) left = right + VERSION_GAP;
      }
      for (const { root: frame, components: section, section: own } of finished) {
        const x = (own?.x ?? offset) + frame.x;
        const right = section.moveTo(Math.max(x, left), bottom + VERSION_GAP);
        if (right !== null) left = right + VERSION_GAP;
      }
      return failures;
    } catch {
      return failures + 1;
    }
  }

  /**
   * A site's links as prototype interactions: a click on a linked layer navigates to the target
   * page's frame with the same label (Laptop to Laptop, Responsive to Responsive). Each page's
   * first frame and its Responsive frame become flow starting points. None for a set that is not
   * a site's.
   */
  async function addInteractions(set: HeldSet): Promise<LinkResult | null> {
    const { finished } = set;
    if (!finished.some((f) => f.page) && !set.fileStructure) return null;
    const pageName = (index: number) =>
      finished.find((f) => f.page?.index === index)?.page?.name ?? `page ${index + 1}`;
    const failures: LinkFailure[] = linkFailures.map((f) => ({
      ...f,
      page: pageName(f.page),
      reason: "not-found",
    }));
    linkFailures = [];
    let made = 0;
    for (const from of finished) {
      for (const link of from.links ?? []) {
        const fail = (reason: LinkFailure["reason"]) =>
          failures.push({
            frame: from.root.name,
            layer: link.name,
            page: pageName(link.page),
            reason,
          });
        const to = finished.find((f) => f.page?.index === link.page && f.label === from.label);
        if (!to) {
          fail("no-frame");
          continue;
        }
        let node: SceneNode;
        try {
          node = current(link, from.root);
        } catch {
          fail("gone");
          continue;
        }
        try {
          const reaction: Reaction = {
            trigger: { type: "ON_CLICK" },
            actions: [
              {
                type: "NODE",
                destinationId: to.root.id,
                navigation: "NAVIGATE",
                transition: null,
                preserveScrollPosition: false,
              } as unknown as Action, // DOM's Navigation type shadows Figma's here
            ],
          };
          if (!("setReactionsAsync" in node)) throw new Error("no reactions");
          await (node as SceneNode & ReactionMixin).setReactionsAsync([reaction]);
          made++;
        } catch {
          fail("refused");
        }
      }
    }
    const result: LinkResult = {
      made,
      failed: failures.length,
      ...(failures.length > 0 ? { failures } : {}),
    };
    // A cancel while the clicks were added took the set back: its frames are gone.
    if (held !== set) return result;
    if (set.fileStructure) {
      setPageFlows(set, set.fileStructure.name);
      return finished.some((f) => f.page) ? result : null;
    }
    const flows: { nodeId: string; name: string }[] = [];
    const pages = [...new Set(finished.flatMap((f) => (f.page ? [f.page.index] : [])))];
    for (const index of pages) {
      const own = finished.filter((f) => f.page?.index === index);
      const name = own[0]?.page?.name ?? "";
      const first = own.find((f) => f.label !== RESPONSIVE_LABEL);
      const responsive = own.find((f) => f.label === RESPONSIVE_LABEL);
      if (first) flows.push({ nodeId: first.root.id, name });
      if (responsive) flows.push({ nodeId: responsive.root.id, name: `${name} — Responsive` });
    }
    try {
      // Measured in Figma: each click added above gave its frame a flow of Figma's own ("Flow 1"),
      // and a list naming a frame twice is refused whole. This import's frames are new, so their
      // flows are Figma's: they give way to the named ones; the file's other flows stay.
      const own = new Set(finished.map((f) => f.root.id));
      const kept = set.page.flowStartingPoints.filter((f) => !own.has(f.nodeId));
      set.page.flowStartingPoints = [...kept, ...flows];
    } catch {
      // The frames and their links stay; the user can start a flow on them by hand.
    }
    return result;
  }

  /**
   * In the File structure placement, one flow per page this import built on, at its first site
   * page's frame, named after the site and the frame's label. The page's other flows stay.
   */
  function setPageFlows(set: HeldSet, name: string): void {
    for (const on of new Set(set.finished.map((f) => f.on))) {
      if (!on) continue;
      // An element page is no view of the site: no flow starts there.
      const own = set.finished.filter((f) => f.on === on && !f.element);
      if (own.length === 0) continue;
      const first = own.reduce((best, f) =>
        (f.page?.index ?? 0) < (best.page?.index ?? 0) ? f : best
      );
      const ids = new Set(own.map((f) => f.root.id));
      try {
        const kept = on.flowStartingPoints.filter((f) => !ids.has(f.nodeId));
        on.flowStartingPoints = [
          ...kept,
          { nodeId: first.root.id, name: `${name} — ${first.label ?? ""}` },
        ];
      } catch {
        // The frames and their links stay; the user can start a flow on them by hand.
      }
    }
  }

  /** Sizes a device set's section to its frames and padding. Gives 1 if Figma refused it. */
  function fitSection(section: SectionNode, frames: FrameNode[]): number {
    try {
      const right = Math.max(...frames.map((f) => f.x + f.width));
      const bottom = Math.max(...frames.map((f) => f.y + f.height));
      section.resizeWithoutConstraints(right + SECTION_PADDING, bottom + SECTION_PADDING);
      return 0;
    } catch {
      return 1;
    }
  }

  /** Keeps the versions that finished, as one undo step. With none, nothing stays, tokens neither. */
  async function endSet(): Promise<SetResult> {
    if (!held) throw new Error("set not started");
    clearVersion();
    const { page: target, finished, section } = held;
    if (finished.length === 0) {
      await cancel();
      return NO_SET;
    }
    const frames = finished.map((f) => f.root);
    // Each section fits its own frames; one left empty by frames that failed goes.
    const boxes = held.sections ?? (section ? [section] : []);
    let layoutFailures = 0;
    const kept: SectionNode[] = [];
    for (const box of boxes) {
      const inIt = finished.filter((f) => (f.section ?? section) === box).map((f) => f.root);
      if (inIt.length === 0) {
        try {
          box.remove();
        } catch {
          // It stays, empty.
        }
        continue;
      }
      layoutFailures += fitSection(box, inIt);
      kept.push(box);
    }
    held.sections = kept;
    const plan = held.fileStructure;
    if (plan) {
      // Each page's frames and mains are laid out on that page, under its own sections.
      // The shared mains and icons sit on their own pages, in this import's row there.
      const shared = held.shared;
      const pages = shared?.pages;
      const toLay = shared
        ? [
            { set: shared.components, on: pages ? pages.mains : null },
            ...(shared.icons ? [{ set: shared.icons, on: pages?.icons ?? null }] : []),
          ]
        : [];
      for (const { set: mains, on } of toLay) {
        const fallback = finished[0]?.on;
        const page_ = on ?? fallback;
        if (!page_) continue;
        const at = { x: 0, y: on ? rowOn(plan, on) : (plan.rows.get(page_) ?? 0) };
        if (!on) {
          // Mains made beside the frames (a set without a Components page) go under them.
          const boxes = kept.filter((b) => b.parent === page_);
          if (boxes.length > 0) at.y = Math.max(...boxes.map((b) => b.y + b.height)) + VERSION_GAP;
        }
        try {
          mains.layOut({ ...at, width: 0 }, at);
          mains.moveTo(at.x, at.y);
        } catch {
          layoutFailures++;
        }
      }
      for (const on of new Set(finished.map((f) => f.on))) {
        const own = finished.filter((f) => f.on === on);
        const boxes = kept.filter((b) => own.some((f) => f.section === b));
        layoutFailures += placeSections({
          ...held,
          finished: own,
          sections: boxes,
          shared: undefined,
        });
      }
    } else {
      layoutFailures += placeSections(held);
    }
    const set = held;
    const links = await addInteractions(set);
    // A cancel while the interactions were added took the set back already.
    if (held !== set) return NO_SET;
    if (plan) {
      // A page made for a device whose frame failed goes; PROTOTYPE stays while it labels a page.
      for (const made of [...plan.created].reverse()) {
        const empty = made.children.length === 0;
        if (!empty || labelsSomething(api, made.name)) continue;
        cleaning = Promise.all([cleaning, dropPage(made, plan.start)]);
      }
    }
    api.commitUndo();
    if (plan) {
      // The user stays where they were; what landed there is selected.
      const here = kept.filter((b) => b.parent === plan.start);
      if (here.length > 0) select(plan.start, here);
    } else {
      select(target, kept.length > 0 ? kept : frames);
    }
    const shared = held.shared?.components;
    const icons = held.shared?.icons;
    const sharedCounts = () => {
      const a = (shared as ComponentSet).hoverCounts();
      const b = icons?.hoverCounts() ?? { hoverVariants: 0, hoverFailures: 0 };
      return {
        hoverVariants: a.hoverVariants + b.hoverVariants,
        hoverFailures: a.hoverFailures + b.hoverFailures,
      };
    };
    const result = {
      ...(tokens?.counts() ?? NO_TOKENS),
      rootIds: frames.map((f) => f.id),
      layoutFailures,
      plainVersions: [...held.plain],
      ...(shared
        ? {
            components: {
              notes: [...shared.notes(), ...(icons?.notes() ?? [])],
              ...sharedCounts(),
            },
          }
        : {}),
      ...(links ? { links } : {}),
    };
    held = null; // keep the frames and the sections
    tokens = null; // and the tokens they use
    reset();
    return result;
  }

  /** Abandon the import: remove the partial root and mains, and restore the undo point. */
  async function cancel(): Promise<void> {
    if (!active && !held) {
      // A device set still opening sees this and stops.
      generation++;
      return;
    }
    const hadTokens = tokens !== null || held?.createdPage !== undefined;
    reset();
    api.commitUndo();
    if (!hadTokens) return;
    await cleaning;
    api.commitUndo();
  }

  return {
    beginSet,
    beginDeviceSet,
    begin,
    importTokens,
    importModes,
    addImage,
    applyBatch,
    end,
    endSet,
    cancel,
    isActive: () => active || held !== null,
  };
}
