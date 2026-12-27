import type { LibraryComponent } from "../types";

const ROOT = /^Mui([A-Z][A-Za-z0-9]*)-root$/;
const VARIANTS = new Set([
  "text",
  "contained",
  "outlined",
  "filled",
  "standard",
  "elevation",
  "rounded",
  "square",
  "circular",
]);
const STATES: Record<string, string> = {
  "Mui-disabled": "disabled",
  "Mui-checked": "checked",
  "Mui-selected": "selected",
};
const NOT_COMPONENTS = new Set([
  "Box",
  "Stack",
  "Grid",
  "Grid2",
  "Container",
  "Typography",
  "SvgIcon",
  "TouchRipple",
  "Collapse",
  "Fade",
  "Grow",
  "Backdrop",
  // The unstyled button under every MUI control: a Switch's thumb is one, and so is whatever a
  // site builds on it, so the name says nothing about what the element is.
  "ButtonBase",
  // MUI X: trees, gauges and date-picker parts are drawn pieces, not components to reuse.
  "RichTreeView",
  "SimpleTreeView",
  "TreeItem",
  "TreeItem2",
  "Gauge",
  "SparkLineChart",
  "DateCalendar",
  "DayCalendar",
]);
// MUI X prefixes and suffixes: charts (`ChartsAxis`, `LineChart`), the data grid, picker parts.
const NOT_PREFIXES = ["Charts", "DataGrid", "Pickers"];
const NOT_SUFFIXES = ["Chart"];

// Code names that are no component on a MUI page, where a site's own component above one is.
export const MUI_PRIMITIVES: readonly string[] = ["ButtonBase"];

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

export function isMuiComponentName(name: string): boolean {
  return (
    !NOT_COMPONENTS.has(name) &&
    !NOT_PREFIXES.some((p) => name.startsWith(p)) &&
    !NOT_SUFFIXES.some((s) => name.endsWith(s))
  );
}

export function muiComponent(el: Element): LibraryComponent | null {
  const classes = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  let name: string | null = null;
  for (const c of classes) {
    const m = ROOT.exec(c);
    if (m) name = m[1];
  }
  if (!name || !isMuiComponentName(name)) return null;

  const prefix = `Mui${name}-`;
  const props: Record<string, string | boolean> = {};
  for (const c of classes) {
    const state = STATES[c];
    if (state) {
      props[state] = true;
      continue;
    }
    if (!c.startsWith(prefix)) continue;
    const mod = c.slice(prefix.length);
    if (VARIANTS.has(mod)) {
      if (!("variant" in props)) props.variant = mod;
    } else if (/^size[A-Z][A-Za-z0-9]*$/.test(mod)) {
      props.size = lowerFirst(mod.slice(4));
    } else if (/^color[A-Z][A-Za-z0-9]*$/.test(mod)) {
      props.color = lowerFirst(mod.slice(5));
    }
  }
  return { name, props };
}
