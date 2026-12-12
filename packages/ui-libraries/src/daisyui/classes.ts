import { type FlatProp, type FlatRow, flatComponent } from "../flat-classes";
import type { LibraryComponent } from "../types";

// Written compactly: this table ships in the component probe, which has a byte budget.
const list = (s: string) => s.split(" ");
const COLORS = list("primary secondary accent neutral info success warning error");
const SIZES = list("xs sm md lg xl");
const BOX = "div section article";
const MARK = "span div kbd";
const DOT = "span div";

const is = (key: string, value: string | true, ...when: string[]): FlatProp => ({
  key,
  when,
  value,
});
const flag = (key: string, ...when: string[]) => is(key, true, ...when);
const from = (key: string, base: string, values: string[]): FlatProp => ({
  key,
  from: [`${base}-{}`],
  values,
});
const or = (key: string, fallback: string): FlatProp => ({ key, fallback });

const styles = (base: string, names: string): FlatProp[] => [
  ...list(names).map((v) => is("variant", v, `${base}-${v}`)),
  or("variant", "solid"),
];
const color = (base: string, values = COLORS) => [
  from("color", base, values),
  or("color", "default"),
];
const size = (base: string) => [from("size", base, SIZES), or("size", "md")];
const paint = (base: string) => [...color(base), ...size(base)];
const disabled = (base: string) => flag("disabled", `${base}-disabled`);

/** A row with the tags it may sit on. */
export type DaisyRow = FlatRow & { tags: string[] };
const row = (base: string, name: string, tags: string, props: FlatProp[]): DaisyRow => ({
  base: [base],
  name,
  tags: list(tags),
  props,
});

// Table order is priority order.
export const DAISYUI_ROWS: DaisyRow[] = [
  row("btn", "Button", "button a input label div", [
    ...styles("btn", "outline dash soft ghost link"),
    ...paint("btn"),
    from("shape", "btn", list("square circle wide block")),
    flag("active", "btn-active"),
    disabled("btn"),
  ]),
  row("badge", "Badge", MARK, [...styles("badge", "outline dash soft ghost"), ...paint("badge")]),
  row("card", "Card", BOX, [
    is("variant", "border", "card-border", "card-bordered"),
    is("variant", "dash", "card-dash"),
    or("variant", "solid"),
    ...size("card"),
    flag("side", "card-side"),
    flag("compact", "card-compact"),
  ]),
  ...[
    ["input", "Input", "input label"],
    ["textarea", "Textarea", "textarea"],
    ["select", "Select", "select label"],
    ["file-input", "FileInput", "input"],
  ].map(([b, name, tags]) =>
    row(b, name, tags, [
      is("variant", "ghost", `${b}-ghost`),
      is("variant", "bordered", `${b}-bordered`),
      or("variant", "default"),
      ...paint(b),
      disabled(b),
    ])
  ),
  ...[
    ["checkbox", "Checkbox"],
    ["radio", "Radio"],
    ["toggle", "Toggle"],
    ["range", "Range"],
  ].map(([b, name]) =>
    row(b, name, "input", [
      ...paint(b),
      b === "range" ? flag("vertical", "range-vertical") : { key: "checked", attr: "checked" },
      disabled(b),
    ])
  ),
  row("tab", "Tab", "a button input div", [
    flag("active", "tab-active"),
    { key: "active", attr: "aria-selected", equals: "true" },
    { key: "active", attr: "checked" },
    disabled("tab"),
  ]),
  // An alert's colours are the last four: info, success, warning and error.
  row("alert", "Alert", BOX, [
    ...styles("alert", "outline dash soft"),
    ...color("alert", COLORS.slice(4)),
    flag("vertical", "alert-vertical"),
  ]),
  row("progress", "Progress", "progress", color("progress")),
  row("loading", "Loading", DOT, [
    from("kind", "loading", list("spinner dots ring ball bars infinity")),
    or("kind", "spinner"),
    ...size("loading"),
  ]),
  row("kbd", "Kbd", MARK, size("kbd")),
  row(
    "avatar",
    "Avatar",
    BOX,
    list("online offline placeholder").map((s) => flag(s, `avatar-${s}`))
  ),
  row("status", "Status", DOT, paint("status")),
];

/** The row whose base class is first present names the element, only when its tag fits that row. */
export function daisyuiComponent(el: Element): LibraryComponent | null {
  const classes = (el.getAttribute("class") ?? "").split(/\s+/);
  const r = DAISYUI_ROWS.find((r) => classes.includes(r.base[0]));
  return r?.tags.includes(el.tagName.toLowerCase()) ? flatComponent(el, [r]) : null;
}
