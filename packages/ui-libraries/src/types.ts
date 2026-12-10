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
  themeFromCss?(props: Record<string, string>, isColor: IsColor): LibraryTheme | null;
  // The props a library's own component fiber holds for an element it names `name`: an object
  // once the walk reaches that fiber (empty when it holds none), undefined to keep walking.
  codeProps?(
    name: string,
    fiberName: string,
    props: object
  ): Record<string, string | boolean> | undefined;
};
