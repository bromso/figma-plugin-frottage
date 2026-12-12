import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

const COLORS = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const ALERT_COLORS = ["info", "success", "warning", "error"];
const SIZES = ["xs", "sm", "md", "lg", "xl"];
const KINDS = ["spinner", "dots", "ring", "ball", "bars", "infinity"];
const SHAPES = ["square", "circle", "wide", "block"];

const style = (base: string, styles: string[]): FlatProp[] => [
  ...styles.map((s) => ({ key: "variant", when: [`${base}-${s}`], value: s })),
  { key: "variant", fallback: "solid" },
];
const field = (base: string): FlatProp[] => [
  { key: "variant", when: [`${base}-ghost`], value: "ghost" },
  { key: "variant", when: [`${base}-bordered`], value: "bordered" },
  { key: "variant", fallback: "default" },
];
const color = (base: string, values = COLORS): FlatProp[] => [
  { key: "color", from: [`${base}-{}`], values },
  { key: "color", fallback: "default" },
];
const size = (base: string): FlatProp[] => [
  { key: "size", from: [`${base}-{}`], values: SIZES },
  { key: "size", fallback: "md" },
];
const flag = (key: string, ...when: string[]): FlatProp => ({ key, when, value: true });
const disabled = (base: string) => flag("disabled", `${base}-disabled`);
const checked: FlatProp = { key: "checked", attr: "checked" };

// Row: base class, name, tags it may sit on, props. Table order is priority order.
const SPECS: [string, string, string, FlatProp[]][] = [
  [
    "btn",
    "Button",
    "button a input label div",
    [
      ...style("btn", ["outline", "dash", "soft", "ghost", "link"]),
      ...color("btn"),
      ...size("btn"),
      { key: "shape", from: ["btn-{}"], values: SHAPES },
      flag("active", "btn-active"),
      disabled("btn"),
    ],
  ],
  [
    "badge",
    "Badge",
    "span div kbd",
    [...style("badge", ["outline", "dash", "soft", "ghost"]), ...color("badge"), ...size("badge")],
  ],
  [
    "card",
    "Card",
    "div section article",
    [
      { key: "variant", when: ["card-border", "card-bordered"], value: "border" },
      { key: "variant", when: ["card-dash"], value: "dash" },
      { key: "variant", fallback: "solid" },
      ...size("card"),
      flag("side", "card-side"),
      flag("compact", "card-compact"),
    ],
  ],
  ...["input", "textarea", "select", "file-input"].map(
    (b): [string, string, string, FlatProp[]] => [
      b,
      b === "file-input" ? "FileInput" : b[0].toUpperCase() + b.slice(1),
      b === "input"
        ? "input label"
        : b === "select"
          ? "select label"
          : b === "textarea"
            ? "textarea"
            : "input",
      [...field(b), ...color(b), ...size(b), disabled(b)],
    ]
  ),
  ...["checkbox", "radio", "toggle", "range"].map((b): [string, string, string, FlatProp[]] => [
    b,
    b[0].toUpperCase() + b.slice(1),
    "input",
    [
      ...color(b),
      ...size(b),
      ...(b === "range" ? [flag("vertical", "range-vertical")] : [checked]),
      disabled(b),
    ],
  ]),
  [
    "tab",
    "Tab",
    "a button input div",
    [
      flag("active", "tab-active"),
      { key: "active", attr: "aria-selected", equals: "true" },
      { key: "active", attr: "checked" },
      disabled("tab"),
    ],
  ],
  [
    "alert",
    "Alert",
    "div section article",
    [
      ...style("alert", ["outline", "dash", "soft"]),
      ...color("alert", ALERT_COLORS),
      flag("vertical", "alert-vertical"),
    ],
  ],
  ["progress", "Progress", "progress", color("progress")],
  [
    "loading",
    "Loading",
    "span div",
    [
      { key: "kind", from: ["loading-{}"], values: KINDS },
      { key: "kind", fallback: "spinner" },
      ...size("loading"),
    ],
  ],
  ["kbd", "Kbd", "span div kbd", size("kbd")],
  [
    "avatar",
    "Avatar",
    "div section article",
    ["online", "offline", "placeholder"].map((s) => flag(s, `avatar-${s}`)),
  ],
  ["status", "Status", "span div", [...color("status"), ...size("status")]],
];

export const DAISYUI_ROWS: FlatRow[] = SPECS.map(([base, name, , props]) => ({
  base: [base],
  name,
  props,
}));
const TAGS = SPECS.map(([, , tags]) => tags.split(" "));

/** The row whose base class is first present names the element, only when its tag fits that row. */
export function daisyuiComponent(el: Element): LibraryComponent | null {
  const classes = (el.getAttribute("class") ?? "").split(/\s+/);
  const i = DAISYUI_ROWS.findIndex((r) => classes.includes(r.base[0]));
  if (i < 0 || !TAGS[i].includes(el.tagName.toLowerCase())) return null;
  return flatComponent(el, [DAISYUI_ROWS[i]]);
}
