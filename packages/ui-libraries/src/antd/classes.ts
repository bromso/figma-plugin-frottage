import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

const PRESETS = [
  "blue",
  "purple",
  "cyan",
  "green",
  "magenta",
  "pink",
  "red",
  "orange",
  "yellow",
  "volcano",
  "geekblue",
  "gold",
  "lime",
] as const;
const SIZES = ["lg", "sm"] as const;
const VARIANTS = ["outlined", "filled", "borderless", "underlined"] as const;
const STATUSES = ["error", "warning"] as const;

// Class names are written without Ant's `ant-` prefix; the helpers and the table add it.
const ant = (name: string) => `ant-${name}`;
const flag = (key: string, ...when: string[]): FlatProp => ({
  key,
  when: when.map(ant),
  value: true,
});
const from = (key: string, template: string, values: readonly string[]): FlatProp => ({
  key,
  from: [ant(template)],
  values,
});
const when = (key: string, cls: string, value: string): FlatProp => ({
  key,
  when: [ant(cls)],
  value,
});
// An empty `when` still reads the attribute: flatComponent sets disabled from it.
const attrDisabled = flag("disabled");

function field(block: string, extra: FlatProp[] = []): FlatProp[] {
  return [
    from("size", `${block}-{}`, SIZES),
    from("variant", `${block}-{}`, VARIANTS),
    from("status", `${block}-status-{}`, STATUSES),
    ...extra,
    flag("disabled", `${block}-disabled`),
  ];
}

function toggle(base: string): FlatProp[] {
  return [flag("checked", `${base}-checked`), flag("disabled", `${base}-disabled`)];
}

// Table order is priority order.
const ROWS: FlatRow[] = [
  {
    base: ["btn"],
    name: "Button",
    props: [
      from("variant", "btn-variant-{}", ["solid", "outlined", "dashed", "filled", "text", "link"]),
      when("variant", "btn-primary", "solid"),
      when("variant", "btn-dashed", "dashed"),
      when("variant", "btn-text", "text"),
      when("variant", "btn-link", "link"),
      { key: "variant", fallback: "outlined" },
      when("color", "btn-dangerous", "danger"),
      when("color", "btn-color-dangerous", "danger"),
      from("color", "btn-color-{}", ["default", "primary", "link", ...PRESETS]),
      when("color", "btn-primary", "primary"),
      when("color", "btn-link", "link"),
      { key: "color", fallback: "default" },
      from("size", "btn-{}", SIZES),
      from("shape", "btn-{}", ["circle", "round"]),
      flag("ghost", "btn-background-ghost"),
      flag("block", "btn-block"),
      attrDisabled,
    ],
  },
  {
    base: ["tag"],
    name: "Tag",
    props: [
      when("color", "tag-has-color", "custom"),
      from("color", "tag-{}", ["success", "processing", "error", "warning", "default", ...PRESETS]),
      flag("borderless", "tag-borderless"),
    ],
  },
  {
    base: ["alert"],
    name: "Alert",
    props: [
      from("type", "alert-{}", ["success", "info", "warning", "error"]),
      flag("banner", "alert-banner"),
      flag("noicon", "alert-no-icon"),
    ],
  },
  { base: ["input-number"], name: "InputNumber", props: field("input-number") },
  { base: ["input"], name: "Input", props: field("input") },
  {
    base: ["select"],
    name: "Select",
    props: field("select", [from("mode", "select-{}", ["single", "multiple"])]),
  },
  { base: ["checkbox-wrapper"], name: "Checkbox", props: toggle("checkbox-wrapper") },
  { base: ["radio-wrapper"], name: "Radio", props: toggle("radio-wrapper") },
  {
    base: ["radio-button-wrapper"],
    name: "RadioButton",
    props: toggle("radio-button-wrapper"),
  },
  {
    base: ["switch"],
    name: "Switch",
    props: [
      flag("checked", "switch-checked"),
      when("size", "switch-small", "small"),
      flag("disabled", "switch-disabled"),
      flag("loading", "switch-loading"),
    ],
  },
  {
    base: ["card"],
    name: "Card",
    props: [when("size", "card-small", "small"), flag("bordered", "card-bordered")],
  },
  {
    base: ["menu-item"],
    name: "MenuItem",
    props: [flag("selected", "menu-item-selected"), flag("disabled", "menu-item-disabled")],
  },
  {
    base: ["tabs-tab"],
    name: "Tab",
    props: [flag("active", "tabs-tab-active"), flag("disabled", "tabs-tab-disabled")],
  },
  {
    base: ["pagination-item"],
    name: "PaginationItem",
    props: [flag("active", "pagination-item-active")],
  },
  {
    base: ["segmented-item"],
    name: "SegmentedItem",
    props: [
      flag("selected", "segmented-item-selected"),
      flag("disabled", "segmented-item-disabled"),
    ],
  },
  {
    base: ["avatar"],
    name: "Avatar",
    props: [from("shape", "avatar-{}", ["circle", "square"]), from("size", "avatar-{}", SIZES)],
  },
  { base: ["spin"], name: "Spin", props: [from("size", "spin-{}", SIZES)] },
  {
    base: ["progress"],
    name: "Progress",
    props: [
      from("type", "progress-{}", ["line", "circle", "dashboard"]),
      from("status", "progress-status-{}", ["normal", "success", "exception", "active"]),
    ],
  },
  { base: ["breadcrumb-item"], name: "BreadcrumbItem", props: [] },
  { base: ["badge"], name: "Badge", props: [flag("status", "badge-status")] },
];

export const ANTD_ROWS: FlatRow[] = ROWS.map((row) => ({ ...row, base: row.base.map(ant) }));

export function antdComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, ANTD_ROWS);
}
