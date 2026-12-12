import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import { radixComponent } from "../radix";
import type { LibraryComponent } from "../types";

const VARIANTS = ["solid", "soft", "surface", "outline", "ghost", "classic"] as const;
const FIELD = ["classic", "surface", "soft"] as const;
const sizes = (...n: string[]): FlatProp => ({ key: "size", from: ["rt-r-size-{}"], values: n });
const variants = (...v: readonly string[]): FlatProp => ({
  key: "variant",
  from: ["rt-variant-{}"],
  values: v,
});
// An element's own `data-accent-color`; empty when it inherits the theme's accent.
const color: FlatProp = { key: "color", attrValue: "data-accent-color", empty: "accent" };
const radius: FlatProp = { key: "radius", attrValue: "data-radius" };
const attr = (key: string, name: string, equals?: string): FlatProp =>
  equals === undefined ? { key, attr: name } : { key, attr: name, equals };
// Its presence lets flatComponent read `disabled`, `data-disabled` and `aria-disabled="true"`.
const disabled = attr("disabled", "disabled");
const checked = attr("checked", "data-state", "checked");
const button: FlatProp[] = [
  variants(...VARIANTS),
  sizes("1", "2", "3", "4"),
  { key: "highContrast", when: ["rt-high-contrast"], value: true },
  { key: "loading", when: ["rt-loading"], value: true },
  color,
  disabled,
];
const field = (...n: string[]): FlatProp[] => [variants(...FIELD), sizes(...n)];

// Table order is priority order. The table reads Radix Themes' `rt-` classes and the `data-*`
// attributes of the Radix Primitives under them.
const TABLE: FlatRow[] = [
  { name: "Button", base: ["rt-Button"], props: button },
  {
    name: "IconButton",
    base: ["rt-IconButton"],
    props: button.map((p) => (p.key === "size" ? sizes("1", "2", "3") : p)),
  },
  {
    name: "Badge",
    base: ["rt-Badge"],
    props: [variants("solid", "soft", "surface", "outline"), sizes("1", "2"), color, radius],
  },
  {
    name: "Card",
    base: ["rt-Card"],
    props: [variants("surface", "classic", "ghost"), sizes("1", "2", "3", "4")],
  },
  {
    name: "Callout",
    base: ["rt-CalloutRoot"],
    props: [variants("soft", "surface", "outline"), sizes("2"), color],
  },
  { name: "TextField", base: ["rt-TextFieldRoot"], props: field("2") },
  { name: "TextArea", base: ["rt-TextAreaRoot"], props: field("2") },
  {
    name: "Select",
    base: ["rt-SelectTrigger"],
    props: [
      variants("classic", "surface", "soft", "ghost"),
      sizes("2"),
      attr("open", "data-state", "open"),
      attr("placeholder", "data-placeholder"),
      disabled,
    ],
  },
  {
    name: "Checkbox",
    base: ["rt-CheckboxRoot"],
    props: [...field("2"), checked, disabled],
  },
  // A native input: it has no `data-state`, so its state is the `checked` attribute.
  {
    name: "Radio",
    base: ["rt-RadioRoot"],
    props: [...field("2"), attr("checked", "checked"), disabled],
  },
  { name: "Switch", base: ["rt-SwitchRoot"], props: [...field("2"), checked, disabled] },
  { name: "Slider", base: ["rt-SliderRoot"], props: [...field("2"), disabled] },
  {
    name: "Progress",
    base: ["rt-ProgressRoot"],
    props: [
      ...field("2"),
      attr("progressing", "data-state", "loading"),
      attr("complete", "data-state", "complete"),
    ],
  },
  { name: "Tab", base: ["rt-TabsTrigger"], props: [attr("selected", "data-state", "active")] },
  { name: "TabNavLink", base: ["rt-TabNavLink"], props: [attr("selected", "data-active")] },
  {
    name: "SegmentedControlItem",
    base: ["rt-SegmentedControlItem"],
    props: [attr("selected", "data-state", "on")],
  },
  // A label: its state is on the inner checkbox button, which Radix names.
  { name: "CheckboxCard", base: ["rt-CheckboxCardsItem"], props: [] },
  { name: "RadioCard", base: ["rt-RadioCardsItem"], props: [checked] },
  {
    name: "Avatar",
    base: ["rt-AvatarRoot"],
    props: [variants("solid", "soft"), sizes("3", "4", "5"), color],
  },
  { name: "Spinner", base: ["rt-Spinner"], props: [sizes("1", "2", "3")] },
];

// Code names that are never components on a Radix Themes page: layout, text, the theme root and the internal parts of its components.
export const RADIX_THEMES_PRIMITIVES: readonly string[] = [
  "Box",
  "Flex",
  "Grid",
  "Container",
  "Section",
  "Text",
  "Heading",
  "Link",
  "Code",
  "Kbd",
  "Em",
  "Strong",
  "Quote",
  "Blockquote",
  "Inset",
  "Theme",
  "ThemeImpl",
  "Table.Root",
  "Table.Header",
  "Table.Body",
  "Table.Row",
  "Table.Cell",
  "Table.RowHeaderCell",
  "Table.ColumnHeaderCell",
  "DataList.Root",
  "DataList.Item",
  "DataList.Label",
  "DataList.Value",
  "ScrollArea",
  "ScrollAreaScrollbar",
  "ScrollAreaThumb",
  "VisuallyHidden",
  "Popper",
  "Tabs",
  "TabsList",
  "TabsContent",
  "ToggleGroup",
  "CheckboxGroup",
  "RadioGroup",
  "NavigationMenu",
  "NavigationMenuList",
  "NavigationMenuItem",
  "SwitchThumb",
  "AvatarFallback",
  "AvatarImage",
  "SelectValue",
  "SelectIcon",
  "SliderTrack",
  "SliderRange",
  "SliderThumb",
  "Callout.Icon",
  "ProgressIndicator",
  "Separator",
  "Skeleton",
  "AspectRatio",
  "ThemeRoot",
];

// Themes' own components, from the display names in @radix-ui/themes 3.3.0's source: every
// namespaced part (several render Text, Heading, Grid, Theme or ScrollArea as their root, like
// `Callout.Text`) and the unnamespaced ones that render a primitive as their root.
export const RADIX_THEMES_INTERNALS: readonly string[] = [
  "AlertDialog.*",
  "Callout.*",
  "CheckboxCards.*",
  "CheckboxGroup.*",
  "ContextMenu.*",
  "Dialog.*",
  "DropdownMenu.*",
  "HoverCard.*",
  "Popover.*",
  "RadioCards.*",
  "RadioGroup.*",
  "SegmentedControl.*",
  "Select.*",
  "TabNav.*",
  "Tabs.*",
  "TextField.*",
  "Spinner",
  "Tooltip",
];

// The Themes table first; an element it has no row for is a Radix Primitive, named as Radix names it.
export function radixThemesComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, TABLE) ?? radixComponent(el);
}
