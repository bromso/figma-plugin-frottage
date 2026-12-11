// A state the element's own `data-*` attribute holds as "true": [state key, attribute].
export type Flag = readonly [key: string, attr: string];

// `tags` are the root host tags HeroUI renders the row as; `state` the row's own flag beyond the
// shared ones; `group` the fiber above whose variant, size, colour and radius it takes when its own
// sets none; `defaults` HeroUI v2's documented defaults (no radius where it follows the size);
// `look` a boolean prop of its own fiber kept as [key, prop]; `fiberDisabled` reads `isDisabled`
// from its fiber, for a row whose root writes no `data-disabled`; `keys` [] for a row without props.
export type HeroRow = {
  tags: readonly string[];
  defaults: Readonly<Record<string, string>>;
  state?: Flag;
  group?: string;
  look?: Flag;
  fiberDisabled?: true;
  orientation?: true;
  keys?: readonly string[];
};

// Every row reads these; HeroUI writes a true flag as "true".
export const FLAGS: readonly Flag[] = [
  ["disabled", "data-disabled"],
  ["loading", "data-loading"],
  ["invalid", "data-invalid"],
  ["indeterminate", "data-indeterminate"],
];
export const KEYS = ["variant", "size", "color", "radius"] as const;

const DIV = ["div"];
const LABEL = ["label"];
const LI = ["li"];
const solid = { variant: "solid", color: "default", size: "md" };
const flat = { variant: "flat", color: "default", size: "md" };
const primary = { color: "primary", size: "md" };
const checked: Flag = ["checked", "data-selected"];
const selected: Flag = ["selected", "data-selected"];
const field: HeroRow = { tags: DIV, defaults: flat };

export const HEROUI_ROWS: Record<string, HeroRow> = {
  Button: { tags: ["button", "a"], defaults: solid, look: ["iconOnly", "isIconOnly"] },
  Chip: { tags: DIV, defaults: { ...solid, radius: "full" }, fiberDisabled: true },
  Avatar: {
    tags: ["span"],
    defaults: { color: "default", size: "md", radius: "full" },
    look: ["bordered", "isBordered"],
    fiberDisabled: true,
  },
  Badge: { tags: DIV, defaults: solid },
  Checkbox: { tags: LABEL, defaults: primary, state: checked, group: "CheckboxGroup" },
  Radio: { tags: LABEL, defaults: primary, state: checked, group: "RadioGroup" },
  Switch: { tags: LABEL, defaults: primary, state: checked },
  Input: field,
  Textarea: field,
  NumberInput: field,
  InputOtp: field,
  // Tabs' own fiber is unnamed, so a Tab has no group to read.
  Tab: { tags: ["button"], defaults: {}, state: selected, keys: [] },
  PaginationItem: {
    tags: LI,
    defaults: { ...flat, color: "primary" },
    state: ["selected", "data-active"],
    group: "Pagination",
  },
  Slider: { tags: DIV, defaults: primary, orientation: true },
  Progress: { tags: DIV, defaults: { ...primary, radius: "full" }, look: ["striped", "isStriped"] },
  Spinner: { tags: DIV, defaults: primary },
  Alert: { tags: DIV, defaults: { variant: "flat", color: "default", radius: "md" } },
  AccordionItem: {
    tags: DIV,
    defaults: { variant: "light" },
    state: ["open", "data-open"],
    group: "Accordion",
  },
  Card: { tags: ["div", "button"], defaults: { radius: "lg" }, fiberDisabled: true },
  Snippet: field,
  Kbd: { tags: ["kbd"], defaults: {} },
  ListboxItem: { tags: LI, defaults: { variant: "solid", color: "default" }, state: selected },
};

const CODE = /^(?:HeroUI|NextUI)\.([A-Za-z]+)$/;

// The component a HeroUI or NextUI fiber name names (`HeroUI.Button` → `Button`), else null.
export const codeOf = (name: string): string | null => CODE.exec(name)?.[1] ?? null;

export const rowOf = (code: string | null): HeroRow | null =>
  code !== null && Object.hasOwn(HEROUI_ROWS, code) ? HEROUI_ROWS[code] : null;

// Every HeroUI and NextUI code name: on a HeroUI page none is a component unless a row names the element.
export const HEROUI_PRIMITIVES = ["HeroUI.*", "NextUI.*"] as const;
