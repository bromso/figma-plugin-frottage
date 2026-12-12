import { MAX_LIBRARY_TEXT } from "@repo/capture-schema/component-rules";
import type { LibraryComponent } from "./types";

export type FlatProp =
  // The class matching a template (`{}` is the value) sets `key` to the captured value, if listed in `values`.
  | { key: string; from: string[]; values: readonly string[] }
  // Any listed class present (a trailing `*` matches any rest) sets `key` to `value`.
  | { key: string; when: string[]; value: string | true }
  // Sets `key` when no earlier entry has. It goes last among a key's entries.
  | { key: string; fallback: string | true }
  // The element having attribute `attr` (with value `equals`, if given) sets `key` to true.
  | { key: string; attr: string; equals?: string }
  // The element's attribute `attrValue` sets `key` to its trimmed value; an empty value gives `empty`, if given.
  | { key: string; attrValue: string; empty?: string };
export type FlatRow = { base: string[]; name: string; props: FlatProp[] };

function captured(classes: string[], template: string, values: readonly string[]): string | null {
  const at = template.indexOf("{}");
  const prefix = template.slice(0, at);
  const suffix = template.slice(at + 2);
  for (const c of classes) {
    if (c.length > prefix.length + suffix.length && c.startsWith(prefix) && c.endsWith(suffix)) {
      const v = c.slice(prefix.length, c.length - suffix.length);
      if (values.includes(v)) return v;
    }
  }
  return null;
}

function hasClass(classes: string[], entry: string): boolean {
  if (!entry.endsWith("*")) return classes.includes(entry);
  const head = entry.slice(0, -1);
  return classes.some((c) => c.length > head.length && c.startsWith(head));
}

export function flatComponent(el: Element, rows: readonly FlatRow[]): LibraryComponent | null {
  const classes = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const row = rows.find((r) => r.base.some((b) => classes.includes(b)));
  if (!row) return null;

  const props: Record<string, string | boolean> = {};
  for (const p of row.props) {
    if (p.key in props) continue;
    if ("from" in p) {
      for (const t of p.from) {
        const v = captured(classes, t, p.values);
        if (v !== null) {
          props[p.key] = v;
          break;
        }
      }
    } else if ("fallback" in p) {
      props[p.key] = p.fallback;
    } else if ("attr" in p) {
      if (
        el.hasAttribute(p.attr) &&
        (p.equals === undefined || el.getAttribute(p.attr) === p.equals)
      ) {
        props[p.key] = true;
      }
    } else if ("attrValue" in p) {
      const raw = el.getAttribute(p.attrValue);
      if (raw !== null && raw.length <= MAX_LIBRARY_TEXT) {
        const v = raw.trim();
        if (v) props[p.key] = v;
        else if (p.empty !== undefined) props[p.key] = p.empty;
      }
    } else if (p.when.some((w) => hasClass(classes, w))) {
      props[p.key] = p.value;
    }
  }
  if (
    !("disabled" in props) &&
    row.props.some((p) => p.key === "disabled") &&
    (el.hasAttribute("disabled") ||
      el.hasAttribute("data-disabled") ||
      el.getAttribute("aria-disabled") === "true")
  ) {
    props.disabled = true;
  }
  return { name: row.name, props };
}
