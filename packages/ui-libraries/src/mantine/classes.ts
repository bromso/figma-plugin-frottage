import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

// `code` lists the fiber names whose props are this component's own (`@mantine/core/` left off);
// `colored` marks a component that takes a `color` prop, so its colour defaults to the theme's primary;
// `colorFrom` the fibers above its own whose `color` it uses when its own sets none.
type MantineRow = FlatRow & { code: string[]; colored: boolean; colorFrom?: string[] };
const core = (names: string[]) => names.map((c) => `@mantine/core/${c}`);

// Variant, size and orientation are the part's own `data-*` values; states are Mantine's `data-*` flags.
const variant: FlatProp = { key: "variant", attrValue: "data-variant" };
const size: FlatProp = { key: "size", attrValue: "data-size" };
const orientation: FlatProp = { key: "orientation", attrValue: "data-orientation" };
// Mantine writes a true flag as "true" (Switch also writes `data-checked="false"`).
const flag = (key: string, name: string): FlatProp => ({ key, attr: name, equals: "true" });
// Its presence lets flatComponent read `disabled`, `data-disabled` and `aria-disabled="true"`.
const disabled: FlatProp = { key: "disabled", attr: "disabled" };
const selected = flag("selected", "data-active");
const checked = flag("checked", "data-checked");
const vs = [variant, size];
const button = [variant, size, disabled, flag("loading", "data-loading")];

// `part` is the base class after `mantine-`; by default the component's root.
const row = (
  name: string,
  props: FlatProp[],
  colored = false,
  code = [name],
  part = `${name}-root`
): MantineRow => ({
  name,
  base: [`mantine-${part}`],
  props,
  colored,
  code: core(code),
});

// A row matches only on its own base class, so building blocks (UnstyledButton, InputWrapper,
// Input, Paper) and a wrapper's own classes beside it never decide the name.
const TABLE: MantineRow[] = [
  row("Button", button, true),
  row("ActionIcon", button, true),
  row("CloseButton", vs),
  row("Badge", [...vs, flag("circle", "data-circle")], true),
  row("Checkbox", [...vs, checked], true),
  row("Radio", [...vs, checked], true),
  row("Switch", [size, checked], true),
  row("Chip", vs, true),
  ...["TextInput", "Textarea", "PasswordInput", "NumberInput", "NativeSelect"].map((n) =>
    row(n, vs)
  ),
  // Select's own fiber sits above Combobox's, out of the walk's reach; its InputBase is nearer.
  row("Select", vs, false, ["Select", "InputBase"]),
  row("Tab", [variant, selected, orientation], false, ["TabsTab"], "Tabs-tab"),
  row("SegmentedControl", [size, orientation, disabled], true),
  // A control has no fiber of its own; the nearest is its SegmentedControl.
  row(
    "SegmentedControlItem",
    [selected, orientation],
    false,
    ["SegmentedControl"],
    "SegmentedControl-control"
  ),
  row("Slider", [size, orientation, disabled], true, ["Slider", "SliderRoot"]),
  row("RangeSlider", [size, orientation, disabled], true, ["RangeSlider", "SliderRoot"]),
  row("Progress", [size, orientation], true, ["Progress", "ProgressRoot"]),
  row("Alert", [variant], true),
  row("AccordionItem", [selected], false, ["AccordionItem"], "Accordion-item"),
  row("AccordionControl", [selected, disabled], false, ["AccordionControl"], "Accordion-control"),
  row("Card", [orientation]),
  row("Avatar", vs, true),
  row("Loader", [size], true),
  // Pagination sets the colour on its root, above PaginationItems, Box and Group.
  {
    ...row(
      "PaginationControl",
      [selected, disabled],
      true,
      ["PaginationControl"],
      "Pagination-control"
    ),
    colorFrom: core(["Pagination", "PaginationRoot"]),
  },
  row("NavLink", [variant, selected, flag("expanded", "data-expanded"), disabled], true),
  row("Notification", [], true),
  row("ThemeIcon", vs, true),
  row("Pill", vs),
  row("Rating", [size]),
  row("Kbd", [size]),
  row("Indicator", [], true),
];

export const MANTINE_ROWS: FlatRow[] = TABLE.map(({ name, base, props }) => ({
  name,
  base,
  props,
}));

export type MantineCode = {
  code: readonly string[];
  colored: boolean;
  colorFrom: readonly string[];
};

export const MANTINE_CODE: Record<string, MantineCode> = Object.fromEntries(
  TABLE.map(({ name, code, colored, colorFrom = [] }) => [name, { code, colored, colorFrom }])
);

// Every `@mantine/…` code name: on a Mantine page none is a component unless the table names the element.
export const MANTINE_PRIMITIVES = ["@mantine/*"] as const;

export function mantineComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, MANTINE_ROWS);
}
