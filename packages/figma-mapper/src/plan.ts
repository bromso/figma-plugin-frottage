import type { TokenRefs } from "@repo/capture-schema";

/** Plain-data layer plan. JSON-safe: it crosses postMessage to the sandbox. */

export type FontRef = { family: string; style: string };

export type PlanRgb = { r: number; g: number; b: number };

/** What an accessibility annotation is about: its category in Figma. */
export type A11yCategory = "role" | "image" | "heading" | "focus" | "state" | "contrast" | "issue";
/** Where a page falls short, by kind, for counting. */
export type A11yIssue =
  | "missing-alt"
  | "no-name"
  | "contrast"
  | "not-a-control"
  | "heading-skip"
  | "no-h1"
  | "tabindex"
  | "no-main";
/**
 * One accessibility annotation on a layer. An issue names its kind and the page element it is
 * about (its capture key, else its id), so one shortfall seen in several frames counts once.
 */
export type A11yNote = {
  category: A11yCategory;
  label: string;
  issue?: A11yIssue;
  element?: string;
};

export type PlanPaint =
  | {
      type: "SOLID";
      color: PlanRgb;
      opacity: number;
      /** The color token to bind, when this color became one. */
      colorKey?: string;
    }
  | { type: "IMAGE"; hash: string; fit: "FILL" | "FIT" | "CROP" | "TILE" }
  | {
      type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "GRADIENT_ANGULAR";
      /** Figma's `gradientTransform`: the node's unit square to gradient space. */
      transform: [[number, number, number], [number, number, number]];
      /** Positions run 0 to 1 along the gradient; a stop's `colorKey` is the variable it binds to. */
      stops: { position: number; color: PlanRgb & { a: number }; colorKey?: string }[];
      /** The paint style to link, when this gradient became one. */
      gradientStyleKey?: string;
    };

/** Per-side weights; one color (the most common among drawn sides). */
export type PlanStroke = {
  color: PlanRgb;
  opacity: number;
  /** The color token to bind, when this color became one. */
  colorKey?: string;
  weights: { top: number; right: number; bottom: number; left: number };
};

export type PlanEffect =
  | {
      type: "DROP_SHADOW" | "INNER_SHADOW";
      color: PlanRgb & { a: number };
      offset: { x: number; y: number };
      radius: number;
      spread: number;
    }
  | { type: "LAYER_BLUR" | "BACKGROUND_BLUR"; radius: number };

export type PlanRun = {
  start: number;
  end: number;
  fontName: FontRef;
  fontSize: number;
  /** Pixels; null means AUTO. */
  lineHeight: number | null;
  /** Pixels. */
  letterSpacing: number;
  color: PlanRgb;
  opacity: number;
  decoration: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  textCase: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";
  /** The text style to link, when this run's type became one. */
  styleKey?: string;
  /** The color token to bind, when this color became one. */
  colorKey?: string;
  /**
   * In a responsive frame, the Breakpoint variables this run's size, line height and tracking bind
   * to, where they differ by breakpoint and no text style switches them.
   */
  fontSizeKey?: string;
  lineHeightKey?: string;
  letterSpacingKey?: string;
  /** An http(s) link for this range; absent when the text has none or hyperlinks are off. */
  href?: string;
  /** The text node's token refs, while tokens are extracted; never in a finished plan. */
  refs?: TokenRefs;
};

export type PlanTrack = { type: "FIXED" | "FLEX" | "HUG"; value: number };

/**
 * The spacing tokens a frame's lengths are bound to, by `PlanSpacing.key`. A length with no key
 * stays a plain value. Padding is [top, right, bottom, left].
 */
export type SpacingKeys = {
  itemSpacing?: string;
  counterSpacing?: string;
  rowGap?: string;
  columnGap?: string;
  padding?: [string?, string?, string?, string?];
};

/** Padding is [top, right, bottom, left], and takes in the CSS border, which Figma does not lay out. */
export type PlanLayout =
  | {
      mode: "NONE";
      /** Why a frame that would have had auto layout stays absolute; the applier counts it. */
      reason?: "transformed-child";
    }
  | {
      mode: "HORIZONTAL" | "VERTICAL";
      wrap: boolean;
      itemSpacing: number;
      /** Positive, or null to follow `itemSpacing`. */
      counterSpacing: number | null;
      padding: [number, number, number, number];
      primaryAlign: "MIN" | "MAX" | "CENTER" | "SPACE_BETWEEN" | "SPACE_AROUND" | "SPACE_EVENLY";
      counterAlign: "MIN" | "MAX" | "CENTER" | "BASELINE";
      sizingH: "FIXED" | "HUG";
      sizingV: "FIXED" | "HUG";
      spacingKeys?: SpacingKeys;
      /**
       * The frame counts its uniform stroke in its layout, as CSS's border-box: `padding` is still
       * the inset from each edge, and Figma's padding is that less the stroke.
       */
      strokesIncluded?: boolean;
    }
  | {
      mode: "GRID";
      rows: PlanTrack[];
      columns: PlanTrack[];
      rowGap: number;
      columnGap: number;
      padding: [number, number, number, number];
      spacingKeys?: SpacingKeys;
      /** As on an auto layout frame. */
      strokesIncluded?: boolean;
    };

export type PlanChildLayout = {
  positioning: "AUTO" | "ABSOLUTE";
  sizingH: "FIXED" | "HUG" | "FILL";
  sizingV: "FIXED" | "HUG" | "FILL";
  /** Zero-based; only under a GRID parent. */
  cell?: { row: number; column: number };
};

/** A difference from the component, on the child at `path`, by index down the expanded tree. */
export type PlanOverride =
  | {
      path: number[];
      kind: "text";
      text: string;
      runs: PlanRun[];
      /**
       * The captured text id this layer shows, in a capture with a language, so the device merge
       * can bind it; the merge removes it.
       */
      source?: string;
      /** The Language variable its characters are bound to, by `PlanVariable.key`. */
      textKey?: string;
    }
  | { path: number[]; kind: "image"; hash: string }
  | { path: number[]; kind: "swap"; key: string }
  /**
   * A label in a row that wraps at the room the row leaves it, where its main's keeps to one line,
   * or the other way round. (Figma cannot resize a layer inside an instance, so no override holds
   * a size.)
   */
  | { path: number[]; kind: "wrap"; wraps: boolean }
  /** A nested instance of a set's variant: its `Label`, `Show icon` and `Icon` values. */
  | { path: number[]; kind: "properties"; properties: PlanPropertyValues }
  /**
   * The padding, as a frame's `layout.padding`, and the effects of the instance at `path` itself,
   * where a static occurrence has its own: Figma keeps both on an instance. An empty path is the
   * instance that carries the override. The rest is there only where it differs from the main,
   * and Figma keeps each as well (measured).
   */
  | {
      path: number[];
      kind: "root";
      padding: [number, number, number, number];
      effects: PlanEffect[];
      /** Every fill of the instance: its main's, then what it draws over them. */
      fills?: PlanPaint[];
      clips?: boolean;
      /** The sides it hugs where its main's are fixed. */
      hugs?: ("w" | "h")[];
      /** It has a width of its own, the instance's `w`, where its main hugs its content. */
      ownWidth?: true;
    };

/** An instance's component property values by property name, as `PlanComponentProperty` names them. */
export type PlanPropertyValues = Record<string, string | boolean>;

/**
 * A property a set's variant defines on the layer at `path`, by index down its expanded tree. A
 * swap's `default` is an icon component's key.
 */
export type PlanComponentProperty =
  | { type: "TEXT"; name: "Label"; path: number[]; default: string }
  | { type: "BOOLEAN"; name: "Show icon"; path: number[]; default: boolean }
  | { type: "INSTANCE_SWAP"; name: "Icon"; path: number[]; default: string };

/**
 * What `:hover` changes on one layer of a definition, at `path` by index down the expanded tree
 * (an empty path is the main itself). Only what differs from the resting look is present.
 */
export type PlanHoverPatch = {
  path: number[];
  fills?: PlanPaint[];
  strokeColor?: PlanRgb & { a: number };
  /** The token `strokeColor` binds to, where it follows Color Mode. */
  strokeColorKey?: string;
  opacity?: number;
  effects?: PlanEffect[];
  /** Text layers: the color of the runs in `ranges`, or of the whole text without them. */
  textColor?: PlanRgb & { a: number };
  /** The token `textColor` binds to, where it follows Color Mode. */
  textColorKey?: string;
  /** [start, end) character ranges that take `textColor`; the runs with a color of their own stay. */
  ranges?: [number, number][];
  decoration?: PlanRun["decoration"];
  /** A focus ring drawn with `outline`: an outside stroke, or a spread shadow beside a stroke. */
  outline?: { color: PlanRgb & { a: number }; width: number; offset: number };
  /** The token the outline's colour binds to, where it follows the mode. */
  outlineColorKey?: string;
};

export type PlanOp = (
  | {
      op: "frame";
      id: string;
      parent: string | null;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      fills: PlanPaint[];
      strokes: PlanStroke | null;
      /** [topLeft, topRight, bottomRight, bottomLeft]. */
      radius: [number, number, number, number];
      /** The variable each corner is bound to, by `PlanVariable.key`; none stays a plain value. */
      radiusKeys?: [string?, string?, string?, string?];
      opacity: number;
      effects: PlanEffect[];
      /** The effect style to link, when these shadows became one; it replaces `effects`. */
      effectStyleKey?: string;
      clips: boolean;
      layout: PlanLayout;
      /** Clockwise degrees as in CSS, about the box centre; absent when not rotated. */
      rotation?: number;
      /** Direct child ops that follow, so the applier knows when this frame is complete. */
      childCount: number;
      /**
       * A component's slot, made with its component's `createSlot()`: the place an instance fills
       * with its own layers. Always the only child of a layer in a definition.
       */
      slot?: true;
      /**
       * Modes the frame is set to, by collection kind and mode name: an element page's column that
       * shows a colour in one Color Mode, or a device's frame in its Device mode.
       */
      modes?: { collection: PlanCollectionKind; mode: string }[];
      /** Set on the root of a definition, whose `parent` is null. */
      component?: {
        key: string;
        name: string;
        hover?: PlanHoverPatch[];
        /** What focus changes, as `hover`: a `State=Focus` variant. */
        focus?: PlanHoverPatch[];
        /** What disabled changes: a `State=Disabled` variant. */
        disabled?: PlanHoverPatch[];
        /** On a variant of a component set: the set, and this variant's value of each property. */
        set?: { key: string; name: string; values: [string, string][] };
        properties?: PlanComponentProperty[];
      };
    }
  | {
      op: "text";
      id: string;
      parent: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      runs: PlanRun[];
      align: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
      wrap: boolean;
      /**
       * Lines the browser laid the text out on; the applier keeps this count. Limitation: it
       * judges lines by total height, so a block whose runs have very different line heights
       * can pass with a different line count.
       */
      lineCount: number;
      /**
       * In a responsive frame, a text whose width a variable holds: the lines it had in each
       * breakpoint, by mode name. The applier widens it there until it has them again.
       */
      fitLines?: Record<string, number>;
      /** The Language variable its characters are bound to, by `PlanVariable.key`. */
      textKey?: string;
    }
  | {
      op: "image";
      id: string;
      parent: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      hash: string;
      fit: "FILL" | "FIT" | "CROP" | "TILE";
      opacity: number;
      /** [topLeft, topRight, bottomRight, bottomLeft]. */
      radius: [number, number, number, number];
      /** The variable each corner is bound to, by `PlanVariable.key`; none stays a plain value. */
      radiusKeys?: [string?, string?, string?, string?];
      strokes: PlanStroke | null;
      /** Clockwise degrees as in CSS, about the box centre; absent when not rotated. */
      rotation?: number;
    }
  | {
      op: "svg";
      id: string;
      parent: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      /** Self-contained SVG source; the applier rebuilds it with `createNodeFromSvg`. */
      markup: string;
      opacity: number;
      /** Whether the frame clips its content, as browsers clip inline SVG. Absent means yes. */
      clips?: boolean;
      /** Clockwise degrees as in CSS, about the box centre; absent when not rotated. */
      rotation?: number;
    }
  | {
      op: "placeholder";
      id: string;
      parent: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      opacity: number;
      label: string;
    }
  | {
      op: "instance";
      id: string;
      parent: string;
      name: string;
      x: number;
      y: number;
      w: number;
      h: number;
      /** The `component.key` of a definition earlier in `ops`. */
      key: string;
      /** Whether the instance must be set to its own size: the definition's root will not follow. */
      resize: boolean;
      overrides: PlanOverride[];
      /** On an instance of a set's variant: its values of the variant's `properties`. */
      properties?: PlanPropertyValues;
      /**
       * The slots this instance fills, its own and its nested instances', by child-index path in
       * its expanded tree: each is emptied, and the ops whose `parent` is its `id` go in it.
       */
      slots?: { path: number[]; id: string }[];
      /**
       * In a site's import, the links of the layers this instance stands for, by child-index path
       * in its expanded tree (`[]` the instance itself); `page` once the plugin resolved one.
       */
      links?: { path: number[]; url: string; page?: number }[];
      /** The notes of the layers this instance stands for, by child-index path, as `links`. */
      a11yAt?: { path: number[]; notes: A11yNote[] }[];
      /** The occurrence was disabled on the page: the instance shows its set's Disabled state. */
      state?: "Disabled";
    }
) & {
  /** How the node sits in an auto layout parent; absent under a parent with mode NONE. */
  childLayout?: PlanChildLayout;
  /**
   * A component occurrence the page showed disabled, while components are found: its instance
   * takes `state: "Disabled"`. Never on a definition's layers.
   */
  disabledState?: true;
  /** The opacity such an occurrence's layer had, taken off to compare it: a plain layer gets it back. */
  disabledFrom?: number;
  /**
   * What the layer binds to in Dark, while components are found: two occurrences alike in Light
   * but not in Dark differ by it. Never in a finished plan.
   */
  darkLook?: string;
  /** The node's token refs, while tokens are extracted; never in a finished plan. */
  refs?: TokenRefs;
  /**
   * The Theme tokens the layer's width and height bind to, by `PlanVariable.key`: in a
   * component's main, a fixed size that differs by Breakpoint. Each instance then shows the size
   * of the frame it is in, which no override could give it.
   */
  sizeKeys?: { w?: string; h?: string };
  /**
   * The capture node's key, the same for one element at every width of a capture run. Only while
   * plans are merged, where it pairs layers across widths; never in a finished plan. (An instance
   * op's `key` is its component's.)
   */
  nodeKey?: string;
  /**
   * In a site's import, the http(s) address the layer links to: an `<a href>` frame, or a text in
   * one. The plugin turns it into `linkPage` or drops it.
   */
  link?: string;
  /** The imported page of the site this layer links to, by its place in the import. */
  linkPage?: number;
  /** The layer's accessibility notes, which the plugin writes as annotations. */
  a11y?: A11yNote[];
  /**
   * The Breakpoint boolean the layer's visibility binds to, by `PlanVariable.key`: in a responsive
   * frame, a layer only some breakpoints show.
   */
  visibleKey?: string;
  /** The Theme token the layer's opacity binds to, by `PlanVariable.key`: one that differs in Dark. */
  opacityKey?: string;
  /**
   * In a responsive frame, the Breakpoint mode the layer is built in: one of the modes it shows
   * in, so that it is laid out and measured as on the page at that width.
   */
  buildMode?: string;
  /**
   * In a responsive frame, a layer that stands for several breakpoints: its auto layout is what
   * re-lays it between them, so it is never put back to absolute positions.
   */
  keepLayout?: true;
};

export type ImportReport = {
  nodes: number;
  texts: number;
  images: number;
  placeholders: number;
  /** Images stored smaller than the page had them, to stay within Figma's 4096 px per side. */
  downscaledImages: number;
  substitutedFonts: { from: string; to: string }[];
  warnings: string[];
  components: number;
  /** On the canvas, where one inside a definition counts for the main and for each copy of it. */
  instances: number;
  /** Colors, corners and spacing lengths that bound to no variable, on the layered path. */
  raw?: { colors: number; radii: number; spacing: number };
  /** The Color Mode collection's modes, on the layered path. */
  themeModes?: string[];
};

/** A value worth a variable. `key` is the value, so it stays the same across imports. */
export type PlanColor = {
  key: string;
  /** A proposal: the sandbox keeps it only if the file has room for it. */
  name: string;
  rgba: PlanRgb & { a: number };
  /** The custom property behind it, as `--color-primary`. */
  cssVar?: string;
  /** How many paints use it in this capture. */
  uses: number;
};

/** A type treatment worth a text style. `key` is the value, so it stays the same across imports. */
export type PlanTextStyle = {
  key: string;
  /** A proposal: the sandbox keeps it only if the file has room for it. */
  name: string;
  fontName: FontRef;
  fontSize: number;
  lineHeight: number | null;
  letterSpacing: number;
  decoration: PlanRun["decoration"];
  textCase: PlanRun["textCase"];
  /** How many runs use it in this capture. */
  uses: number;
  /** The variables its fields are bound to, by `PlanVariable.key`, on the layered path. */
  bind?: {
    fontSize?: string;
    lineHeight?: string;
    letterSpacing?: string;
    fontFamily?: string;
    fontWeight?: string;
  };
};

/**
 * A length a page names with a custom property and uses three times or more. `key` is the property
 * and the value, so it stays the same across imports.
 */
export type PlanSpacing = {
  key: string;
  /** A proposal, `spacing/<name>`: the sandbox keeps it only if the file has room for it. */
  name: string;
  /** The custom property behind it, as `--space-4`. */
  cssVar: string;
  px: number;
};

/** A variable's value in one mode: a color in 0..1, a number, a string, or another variable's key. */
export type PlanVarValue =
  | (PlanRgb & { a: number })
  | number
  | string
  | boolean
  | { alias: string };

/**
 * The collections an import makes, in the order they are created. Device and Breakpoint come only
 * from a set of device captures, and Language from a set captured in several languages.
 */
export type PlanCollectionKind =
  | "palette"
  | "spacing"
  | "radius"
  | "typography"
  | "device"
  | "breakpoint"
  | "colorMode"
  | "language"
  | "theme";

/** One collection: its kind, its name in the file, and its modes. */
export type PlanCollection = {
  kind: PlanCollectionKind;
  name: string;
  /** In display order: Breakpoint's smallest to largest. */
  modes: string[];
  /**
   * Which modes to keep first under a file's mode limit, when that differs from `modes`: the
   * frames' Breakpoint modes lead, so every frame keeps its own.
   */
  priority?: string[];
};

/** PR #7's two collections, as the catalogue and binding build them before they are layered. */
export type StagedCollection = "primitives" | "theme";

/** A variable of PR #7's two collections, as the catalogue builds it. */
export type StagedVariable = PlanVariable<StagedCollection>;

/** One variable of a collection. */
export type PlanVariable<K extends string = PlanCollectionKind> = {
  /** `<collection>:<name>`, so it stays the same across imports. */
  key: string;
  /** As `gray/200`, `radius/lg`, `spacing/4`, `text/sm` or `color/background`. */
  name: string;
  collection: K;
  type: "COLOR" | "FLOAT" | "STRING" | "BOOLEAN";
  /** One per mode of its collection, in that collection's mode order. */
  values: PlanVarValue[];
  /**
   * `From the site: <--property>`, `Inferred: <evidence>`, or on a Theme token
   * `Final theme token; source: <collection name>`.
   */
  description: string;
  /** Figma `VariableScope` names. */
  scopes: string[];
  /** The custom property behind it, as `--card`. */
  cssVar?: string;
  /** The display label of the UI library whose theme named it. */
  library?: string;
};

/** Shadows worth an effect style; each shadow's color binds to the variable in `colorKeys`. */
export type PlanEffectStyle = {
  key: string;
  name: string;
  shadows: PlanEffect[];
  colorKeys: (string | null)[];
};

/** A gradient worth a paint style; each stop's color binds to the variable in `stopKeys`. */
export type PlanGradientStyle = {
  key: string;
  name: string;
  paint: Extract<PlanPaint, { type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "GRADIENT_ANGULAR" }>;
  stopKeys: (string | null)[];
};

/**
 * The page's tokens as layered collections: raw values (Palette, Spacing, Border radius,
 * Typography), the switching Color Mode, and the final Theme that layers bind to.
 */
export type PlanLayers = {
  hostname: string;
  /** Color Mode's modes: `["Light", ...theme modes]`; `["Light"]` when there are none. */
  modes: string[];
  /** The Color Mode the page was captured in, which a page opens in. Light when absent. */
  activeMode?: string;
  themeSource: "site" | "inferred" | "none";
  /** In creation order; an empty collection is left out, except Theme. */
  collections: PlanCollection[];
  /** Grouped by collection, in `collections` order. */
  variables: PlanVariable[];
  effectStyles: PlanEffectStyle[];
  gradientStyles: PlanGradientStyle[];
  /**
   * Opaque colors no variable took that repeat: the sandbox links their paints to the user's
   * matching solid paint style, with local styles on, and leaves them plain otherwise.
   */
  styleColors?: PlanStyleColor[];
  /** Near twins by key; the inferred roles' names; primitives left out. */
  notes: { twins: [string, string][]; inferred: string[]; droppedPrimitives: number };
};

/** The layers as PR #7's Primitives and Theme collections, before `layerCollections`. */
export type StagedLayers = Omit<PlanLayers, "collections" | "variables"> & {
  variables: PlanVariable<StagedCollection>[];
};

/** A raw color a user's paint style may hold. `key` is `paint:#rrggbb`, as its paints have it. */
export type PlanStyleColor = { key: string; rgba: PlanRgb & { a: number }; uses: number };

export type PlanTokens = {
  textStyles: PlanTextStyle[];
  colors: PlanColor[];
  /** Absent in a plan from before spacing tokens. */
  spacing?: PlanSpacing[];
  /** Spacing values that qualified past the cap and stayed plain. */
  spacingOver?: number;
  /** Some spacing token came from a `rem` value, read as 16 px per rem. */
  spacingRem?: boolean;
  /** The variable collection, named after the page's hostname. */
  collection: string;
  /** The layered collections; absent on the single-collection path. */
  layers?: PlanLayers;
};

/** One mode's value. `mode` is the version's index; a mode with none reads the first mode's. */
export type ModeValue<T> = { mode: number; value: T };

/** A color across versions. `key` is its values by mode plus its name. */
export type PlanModeColor = {
  key: string;
  /** From the first version that has it. A proposal, as on `PlanColor`. */
  name: string;
  cssVar?: string;
  values: ModeValue<PlanRgb & { a: number }>[];
  /** Per version, the single-version token key this replaces. */
  from: (string | null)[];
};

/** A type treatment across versions: its size, line height and letter spacing vary by mode. */
export type PlanModeType = {
  key: string;
  /** From the first version that has it. A proposal, as on `PlanTextStyle`. */
  name: string;
  fontName: FontRef;
  decoration: PlanRun["decoration"];
  textCase: PlanRun["textCase"];
  letterSpacing: ModeValue<number>[];
  fontSize: ModeValue<number>[];
  /** Null means AUTO, in every mode or none: a float variable can't hold it. */
  lineHeight: ModeValue<number | null>[];
  /** Per version, the single-version token key this replaces. */
  from: (string | null)[];
};

/** A spacing token across versions, joined by its custom property. */
export type PlanModeSpacing = {
  key: string;
  /** From the first version. A proposal, as on `PlanSpacing`. */
  name: string;
  cssVar: string;
  values: ModeValue<number>[];
  /** Per version, the single-version token key this replaces. */
  from: (string | null)[];
};

/** The tokens of a set of versions, with one mode per version. */
export type PlanVersionTokens = {
  collection: string;
  /** Unique, in version order. */
  modes: string[];
  colors: PlanModeColor[];
  textStyles: PlanModeType[];
  spacing?: PlanModeSpacing[];
};

export type LayerPlan = {
  ops: PlanOp[];
  tokens: PlanTokens;
  fonts: FontRef[];
  assetHashes: string[];
  report: ImportReport;
};
