import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

type Defaults = Readonly<Record<string, string>>;
// `code` lists the fiber names whose props are this component's; `groups` the fibers above it
// that pass variant, size and colour down through context (a ButtonGroup's Buttons); `defaults`
// are the values Chakra leaves off its props, where v3's recipe defaultVariants and v2's theme
// defaultProps agree. No colour default: v3's colorPalette inherits from any ancestor.
type ChakraRow = FlatRow & { code: string[]; groups?: string[]; defaults: Defaults };

// States are read from the attributes Chakra (Ark/Zag in v3) sets; the first entry that matches wins.
const attr = (key: string, name: string, equals?: string): FlatProp =>
  equals === undefined ? { key, attr: name } : { key, attr: name, equals };
// Its presence lets flatComponent read `disabled`, `data-disabled` and `aria-disabled="true"`.
const disabled = attr("disabled", "disabled");
const invalid = [attr("invalid", "data-invalid"), attr("invalid", "aria-invalid", "true")];
const checked = [attr("checked", "data-state", "checked"), attr("checked", "data-checked")];
const open = attr("open", "data-state", "open");
const selected = [attr("selected", "data-selected"), attr("selected", "aria-selected", "true")];

const field: Defaults = { size: "md", variant: "outline" };
const md: Defaults = { size: "md" };

// Table order is priority order. Base classes: v3 first, then v2.
const TABLE: ChakraRow[] = [
  {
    name: "Button",
    base: ["chakra-button"],
    props: [disabled, attr("loading", "data-loading")],
    code: ["Button"],
    groups: ["ButtonGroup", "Group"],
    defaults: { variant: "solid", size: "md" },
  },
  {
    name: "Badge",
    base: ["chakra-badge"],
    props: [],
    code: ["Badge"],
    defaults: { variant: "subtle" },
  },
  {
    name: "Tag",
    base: ["chakra-tag__root", "chakra-tag"],
    props: [],
    code: ["TagRoot", "Tag"],
    defaults: { size: "md" },
  },
  {
    name: "Alert",
    base: ["chakra-alert__root", "chakra-alert"],
    props: [],
    code: ["AlertRoot", "Alert"],
    defaults: { status: "info", variant: "subtle" },
  },
  {
    name: "Card",
    base: ["chakra-card__root", "chakra-card"],
    props: [],
    code: ["CardRoot", "Card"],
    defaults: md,
  },
  {
    name: "Avatar",
    base: ["chakra-avatar__root", "chakra-avatar"],
    props: [],
    code: ["AvatarRoot", "Avatar"],
    defaults: md,
  },
  {
    name: "Input",
    base: ["chakra-input"],
    props: [...invalid, disabled],
    code: ["Input"],
    defaults: field,
  },
  {
    name: "Textarea",
    base: ["chakra-textarea"],
    props: [...invalid, disabled],
    code: ["Textarea"],
    defaults: field,
  },
  {
    name: "Select",
    base: ["chakra-native-select__root", "chakra-select"],
    props: [...invalid, disabled],
    code: ["NativeSelectRoot", "Select"],
    defaults: field,
  },
  {
    name: "SelectTrigger",
    base: ["chakra-select__trigger"],
    props: [open, ...invalid, disabled],
    code: ["SelectRoot"],
    defaults: field,
  },
  {
    name: "Checkbox",
    base: ["chakra-checkbox__root", "chakra-checkbox"],
    props: [...checked, disabled, ...invalid],
    code: ["CheckboxRoot", "Checkbox"],
    groups: ["CheckboxGroup"],
    defaults: md,
  },
  {
    name: "Radio",
    base: ["chakra-radio-group__item", "chakra-radio"],
    props: [...checked, disabled],
    code: ["RadioGroupRoot", "RadioGroup", "Radio"],
    groups: ["RadioGroup", "RadioGroupRoot"],
    defaults: md,
  },
  {
    name: "Switch",
    base: ["chakra-switch__root", "chakra-switch"],
    props: [...checked, disabled],
    code: ["SwitchRoot", "Switch"],
    defaults: md,
  },
  {
    name: "Tab",
    base: ["chakra-tabs__trigger", "chakra-tabs__tab"],
    props: [...selected, disabled],
    code: ["TabsRoot", "Tabs"],
    defaults: { size: "md", variant: "line" },
  },
  {
    name: "SegmentItem",
    base: ["chakra-segment-group__item"],
    props: [...checked, disabled],
    code: ["SegmentGroupRoot"],
    defaults: md,
  },
  {
    name: "MenuItem",
    base: ["chakra-menu__item", "chakra-menu__menuitem"],
    props: [disabled, attr("highlighted", "data-highlighted")],
    code: [],
    defaults: {},
  },
  {
    name: "AccordionItem",
    base: ["chakra-accordion__item"],
    props: [open],
    code: ["AccordionRoot", "Accordion"],
    defaults: {},
  },
  {
    name: "Progress",
    base: ["chakra-progress__root", "chakra-progress"],
    props: [],
    code: ["ProgressRoot", "Progress"],
    defaults: md,
  },
  { name: "Spinner", base: ["chakra-spinner"], props: [], code: ["Spinner"], defaults: md },
  {
    name: "BreadcrumbItem",
    base: ["chakra-breadcrumb__item", "chakra-breadcrumb__list-item"],
    props: [],
    code: [],
    defaults: {},
  },
  { name: "Link", base: ["chakra-link"], props: [], code: ["Link"], defaults: {} },
];

export const CHAKRA_ROWS: FlatRow[] = TABLE.map(({ name, base, props }) => ({ name, base, props }));

export type ChakraCode = {
  code: readonly string[];
  groups: readonly string[];
  defaults: Defaults;
};

export const CHAKRA_CODE: Record<string, ChakraCode> = Object.fromEntries(
  TABLE.map(({ name, code, groups = [], defaults }) => [name, { code, groups, defaults }])
);

// Chakra's layout and text primitives: style props, not recipe variants, so never components.
export const CHAKRA_PRIMITIVES: readonly string[] = [
  "Box",
  "Flex",
  "Stack",
  "HStack",
  "VStack",
  "Grid",
  "GridItem",
  "SimpleGrid",
  "Wrap",
  "WrapItem",
  "Center",
  "AbsoluteCenter",
  "Square",
  "Circle",
  "Container",
  "Spacer",
  "Group",
  "Text",
  "Heading",
  "Span",
  "Code",
  "Kbd",
  "Icon",
  "List",
  "ListItem",
  "ListRoot",
  "Float",
  "Bleed",
  "AspectRatio",
  "Show",
  "ClientOnly",
];

// Chakra's own components that render a primitive as their root, from @chakra-ui/react 3.38.0's
// source: a displayName where it sets one, else the forwardRef render function's name (`AvatarGroup2`),
// which the prefix entries cover with the plain name.
export const CHAKRA_INTERNALS: readonly string[] = [
  "AvatarGroup*",
  "ButtonGroup",
  "CarouselProgressText*",
  "ColorPickerSliders*",
  "Loader",
  "PaginationPageText*",
  "SkeletonCircle",
  "SkeletonText",
];

export const CHAKRA_BASES: ReadonlySet<string> = new Set(TABLE.flatMap((r) => r.base));

export function chakraComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, CHAKRA_ROWS);
}
