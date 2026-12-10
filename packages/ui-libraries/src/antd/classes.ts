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

const flag = (key: string, ...when: string[]): FlatProp => ({ key, when, value: true });
const from = (key: string, template: string, values: readonly string[]): FlatProp => ({
  key,
  from: [template],
  values,
});
const when = (key: string, cls: string, value: string): FlatProp => ({
  key,
  when: [cls],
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
export const ANTD_ROWS: FlatRow[] = [
  {
    base: ["ant-btn"],
    name: "Button",
    props: [
      from("variant", "ant-btn-variant-{}", [
        "solid",
        "outlined",
        "dashed",
        "filled",
        "text",
        "link",
      ]),
      when("variant", "ant-btn-primary", "solid"),
      when("variant", "ant-btn-dashed", "dashed"),
      when("variant", "ant-btn-text", "text"),
      when("variant", "ant-btn-link", "link"),
      { key: "variant", fallback: "outlined" },
      when("color", "ant-btn-dangerous", "danger"),
      when("color", "ant-btn-color-dangerous", "danger"),
      from("color", "ant-btn-color-{}", ["default", "primary", "link", ...PRESETS]),
      when("color", "ant-btn-primary", "primary"),
      when("color", "ant-btn-link", "link"),
      { key: "color", fallback: "default" },
      from("size", "ant-btn-{}", SIZES),
      from("shape", "ant-btn-{}", ["circle", "round"]),
      flag("ghost", "ant-btn-background-ghost"),
      flag("block", "ant-btn-block"),
      attrDisabled,
    ],
  },
  {
    base: ["ant-tag"],
    name: "Tag",
    props: [
      when("color", "ant-tag-has-color", "custom"),
      from("color", "ant-tag-{}", [
        "success",
        "processing",
        "error",
        "warning",
        "default",
        ...PRESETS,
      ]),
      flag("borderless", "ant-tag-borderless"),
    ],
  },
  {
    base: ["ant-alert"],
    name: "Alert",
    props: [
      from("type", "ant-alert-{}", ["success", "info", "warning", "error"]),
      flag("banner", "ant-alert-banner"),
      flag("noicon", "ant-alert-no-icon"),
    ],
  },
  { base: ["ant-input-number"], name: "InputNumber", props: field("ant-input-number") },
  { base: ["ant-input"], name: "Input", props: field("ant-input") },
  {
    base: ["ant-select"],
    name: "Select",
    props: field("ant-select", [from("mode", "ant-select-{}", ["single", "multiple"])]),
  },
  { base: ["ant-checkbox-wrapper"], name: "Checkbox", props: toggle("ant-checkbox-wrapper") },
  { base: ["ant-radio-wrapper"], name: "Radio", props: toggle("ant-radio-wrapper") },
  {
    base: ["ant-radio-button-wrapper"],
    name: "RadioButton",
    props: toggle("ant-radio-button-wrapper"),
  },
  {
    base: ["ant-switch"],
    name: "Switch",
    props: [
      flag("checked", "ant-switch-checked"),
      when("size", "ant-switch-small", "small"),
      flag("disabled", "ant-switch-disabled"),
      flag("loading", "ant-switch-loading"),
    ],
  },
  {
    base: ["ant-card"],
    name: "Card",
    props: [when("size", "ant-card-small", "small"), flag("bordered", "ant-card-bordered")],
  },
  {
    base: ["ant-menu-item"],
    name: "MenuItem",
    props: [flag("selected", "ant-menu-item-selected"), flag("disabled", "ant-menu-item-disabled")],
  },
  {
    base: ["ant-tabs-tab"],
    name: "Tab",
    props: [flag("active", "ant-tabs-tab-active"), flag("disabled", "ant-tabs-tab-disabled")],
  },
  {
    base: ["ant-pagination-item"],
    name: "PaginationItem",
    props: [flag("active", "ant-pagination-item-active")],
  },
  {
    base: ["ant-segmented-item"],
    name: "SegmentedItem",
    props: [
      flag("selected", "ant-segmented-item-selected"),
      flag("disabled", "ant-segmented-item-disabled"),
    ],
  },
  {
    base: ["ant-avatar"],
    name: "Avatar",
    props: [
      from("shape", "ant-avatar-{}", ["circle", "square"]),
      from("size", "ant-avatar-{}", SIZES),
    ],
  },
  { base: ["ant-spin"], name: "Spin", props: [from("size", "ant-spin-{}", SIZES)] },
  {
    base: ["ant-progress"],
    name: "Progress",
    props: [
      from("type", "ant-progress-{}", ["line", "circle", "dashboard"]),
      from("status", "ant-progress-status-{}", ["normal", "success", "exception", "active"]),
    ],
  },
  { base: ["ant-breadcrumb-item", "ant-breadcrumb-link"], name: "BreadcrumbItem", props: [] },
  { base: ["ant-badge"], name: "Badge", props: [flag("status", "ant-badge-status")] },
];

export function antdComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, ANTD_ROWS);
}
