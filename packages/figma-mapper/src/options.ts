export type ImportOptions = {
  autoLayout: boolean;
  tokens: boolean;
  useLocalStyles: boolean;
  hyperlinks: boolean;
  htmlNames: boolean;
  components: boolean;
  hoverComponents: boolean;
  /**
   * With a page captured on several devices: one more frame whose Breakpoint mode re-lays the
   * page, beside the frame per device.
   */
  responsiveFrame: boolean;
  /** Each device frame, and a page imported on its own, annotated for accessibility. */
  a11yAnnotations: boolean;
};

/** What a plan is made with: the user's options, and what the import works out for itself. */
export type PlanOptions = ImportOptions & {
  /**
   * Fewest uses in this capture that make a token proposal. A set asks for 1, as `mergeVersions`
   * then counts uses across its versions.
   */
  tokenFloor?: number;
  /**
   * Tokens as a Primitives and a Theme collection, with layers bound to the token the site used.
   * Only a page imported on its own asks for it; a set of versions keeps the single collection.
   */
  layers?: boolean;
  /**
   * The themes Color Mode is made with. Overrides the capture's own `themeChoice`; with neither,
   * every theme the page defines.
   */
  themes?: { light: boolean; dark: boolean };
  /**
   * A site's import: each layer a link was recorded on carries its target (`link`), and an
   * instance the links of the layers it stands for, so the plugin can add prototype interactions.
   */
  links?: boolean;
  /** Each layer carries its accessibility notes (`a11y`), for the plugin's annotations. */
  a11y?: boolean;
  /**
   * The page in its other theme, from the capture's dark pass: on the layered path, each colour,
   * opacity and visibility that differs there becomes a Color Mode value. This capture is Light.
   */
  darkPair?: import("@repo/capture-schema").Capture;
};

/**
 * Everything on, except layer names stay readable rather than `tag.class`, and hover variants stay
 * off.
 */
export const DEFAULT_IMPORT_OPTIONS: ImportOptions = {
  autoLayout: true,
  tokens: true,
  useLocalStyles: true,
  hyperlinks: true,
  htmlNames: false,
  components: true,
  hoverComponents: true,
  responsiveFrame: true,
  a11yAnnotations: true,
};
