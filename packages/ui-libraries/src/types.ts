export type LibraryComponent = {
  name: string;
  props: Record<string, string | boolean>;
};

export type LibraryColor = {
  name: string;
  kind: "semantic" | "scale";
  light: string;
  dark?: string;
};

export type LibraryTheme = {
  library: string;
  label: string;
  colors: LibraryColor[];
};

export type IsColor = (value: string) => boolean;

export type LibraryAdapter = {
  id: string;
  label: string;
  detect(doc: Document): boolean;
  component(el: Element): LibraryComponent | null;
  themeFromCode?(raw: unknown, isColor: IsColor): LibraryTheme | null;
  // The element whose computed style holds the theme's CSS variables, when not <html>.
  themeElement?(doc: Document): Element | null;
  // The theme a component's props carry, if they carry one.
  codeTheme?(props: object): object | undefined;
  // A theme to fall back on when the page's code names none, read where the library keeps its defaults.
  defaultCodeTheme?(doc: Document): object | undefined;
  // `doc` is the page, for a library whose palette depends on what the page uses.
  themeFromCss?(
    props: Record<string, string>,
    isColor: IsColor,
    doc?: Document
  ): LibraryTheme | null;
  // The library is headless: an element with a `data-slot` marker belongs to the site's own components.
  headless?: true;
  // Code names that are this library's layout or text primitives: on its pages they are never components.
  // An entry ending in `*` matches a prefix: `"@lib/*"` covers every name starting `@lib/`.
  primitives?: readonly string[];
  // Code names of the library's own components that render a primitive as their root, matched
  // as `primitives` are: on an element where the walk passes over a primitive, reaching one of these
  // leaves the element a plain layer instead of naming it after the library's internal.
  internals?: readonly string[];
  // The props the library's own component fibers hold for an element it names `name`. `fibers` are
  // the named, non-pass-through fibers above the element, nearest first, within the walk's bound.
  codeProps?(
    name: string,
    fibers: readonly { name: string; props: object }[]
  ): Record<string, string | boolean> | undefined;
  // The library's name for an element its classes don't name, read from its code: `fibers` as
  // `codeProps` gets them. Asked only for an element that is the root of its nearest named
  // component, so an inner element of the library's component is never named after it.
  codeComponent?(
    fibers: readonly { name: string; props: object }[],
    el: Element
  ): LibraryComponent | null;
};
