import { type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

const COLORS = [
  "primary",
  "secondary",
  "success",
  "info",
  "warning",
  "danger",
  "light",
  "dark",
] as const;
const SIZES = ["sm", "lg"] as const;
const BUTTON_COLORS = [...COLORS, "link"] as const;

const colorProp = (templates: string[], values: readonly string[] = COLORS) => ({
  key: "color",
  from: templates,
  values,
});
const flag = (key: string, ...when: string[]) => ({ key, when, value: true as const });
const active = flag("active", "active");
const disabled = flag("disabled", "disabled");

// Table order is priority order: `btn` comes before `nav-link` on `<a class="nav-link btn">`.
export const BOOTSTRAP_ROWS: FlatRow[] = [
  {
    base: ["btn"],
    name: "Button",
    props: [
      { key: "variant", when: ["btn-outline-*"], value: "outline" },
      { key: "variant", when: ["btn-link"], value: "link" },
      { key: "variant", when: COLORS.map((c) => `btn-${c}`), value: "solid" },
      colorProp(["btn-{}", "btn-outline-{}"], BUTTON_COLORS),
      { key: "size", from: ["btn-{}"], values: SIZES },
      active,
      disabled,
    ],
  },
  { base: ["btn-close"], name: "CloseButton", props: [disabled] },
  {
    base: ["badge"],
    name: "Badge",
    props: [
      colorProp(["text-bg-{}", "bg-{}", "badge-{}"]),
      flag("pill", "rounded-pill", "badge-pill"),
    ],
  },
  {
    base: ["alert"],
    name: "Alert",
    props: [colorProp(["alert-{}"]), flag("dismissible", "alert-dismissible")],
  },
  { base: ["card"], name: "Card", props: [] },
  {
    base: ["list-group-item"],
    name: "ListGroupItem",
    props: [
      colorProp(["list-group-item-{}"]),
      flag("action", "list-group-item-action"),
      active,
      disabled,
    ],
  },
  { base: ["nav-link"], name: "NavLink", props: [active, disabled] },
  { base: ["dropdown-item"], name: "DropdownItem", props: [active, disabled] },
  { base: ["page-item"], name: "PageItem", props: [active, disabled] },
  { base: ["breadcrumb-item"], name: "BreadcrumbItem", props: [active] },
  { base: ["accordion-button"], name: "AccordionButton", props: [flag("collapsed", "collapsed")] },
  {
    base: ["form-control"],
    name: "Input",
    props: [
      { key: "size", from: ["form-control-{}"], values: SIZES },
      flag("valid", "is-valid"),
      flag("invalid", "is-invalid"),
    ],
  },
  {
    base: ["form-select"],
    name: "Select",
    props: [
      { key: "size", from: ["form-select-{}"], values: SIZES },
      flag("valid", "is-valid"),
      flag("invalid", "is-invalid"),
    ],
  },
  {
    base: ["form-check"],
    name: "Check",
    props: [flag("switch", "form-switch"), flag("inline", "form-check-inline")],
  },
  {
    base: ["spinner-border", "spinner-grow"],
    name: "Spinner",
    props: [
      { key: "variant", when: ["spinner-border"], value: "border" },
      { key: "variant", when: ["spinner-grow"], value: "grow" },
      { key: "size", from: ["spinner-border-{}", "spinner-grow-{}"], values: ["sm"] },
      colorProp(["text-{}"]),
    ],
  },
  { base: ["progress"], name: "Progress", props: [] },
  { base: ["toast"], name: "Toast", props: [] },
];

export function bootstrapComponent(el: Element): LibraryComponent | null {
  return flatComponent(el, BOOTSTRAP_ROWS);
}
