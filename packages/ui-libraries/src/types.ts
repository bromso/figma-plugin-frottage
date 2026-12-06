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
  themeFromCss?(props: Record<string, string>, isColor: IsColor): LibraryTheme | null;
};
