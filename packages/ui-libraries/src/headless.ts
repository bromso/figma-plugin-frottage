import type { LibraryComponent } from "./types";

export type HeadlessRow = {
  name: string;
  roles: readonly string[];
  states: readonly string[];
  orientation?: boolean;
};

export type HeadlessState = { attr: string; equals?: string };

export type HeadlessDialect = {
  // Row name → CSS selector.
  marks: Readonly<Record<string, string>>;
  // State → how it is written.
  states: Readonly<Record<string, readonly HeadlessState[]>>;
};

const FORM = ["checked", "disabled", "invalid", "readonly"] as const;

export const HEADLESS_ROWS: readonly HeadlessRow[] = [
  { name: "Checkbox", roles: ["checkbox"], states: FORM },
  { name: "Switch", roles: ["switch"], states: FORM },
  { name: "Radio", roles: ["radio"], states: FORM },
  { name: "Toggle", roles: [], states: ["pressed", "disabled"] },
  { name: "Tab", roles: ["tab"], states: ["selected", "disabled"], orientation: true },
  { name: "Select", roles: ["combobox"], states: ["open", "placeholder", "disabled", "invalid"] },
  { name: "Slider", roles: [], states: ["disabled"], orientation: true },
  { name: "Progress", roles: ["progressbar"], states: ["progressing", "complete"] },
  { name: "AccordionItem", roles: [], states: ["open", "disabled"], orientation: true },
  { name: "AccordionTrigger", roles: [], states: ["open", "disabled"], orientation: true },
];

function marked(el: Element, selector: string): boolean {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}

export function headlessComponent(
  el: Element,
  rows: readonly HeadlessRow[],
  dialect: HeadlessDialect
): LibraryComponent | null {
  const role = el.getAttribute("role");
  for (const row of rows) {
    const selector = dialect.marks[row.name];
    if (!selector) continue;
    if (row.roles.length > 0 && !(role !== null && row.roles.includes(role))) continue;
    if (!marked(el, selector)) continue;

    const props: Record<string, string | boolean> = {};
    for (const state of row.states) {
      const written = dialect.states[state] ?? [];
      const on = written.some((s) => {
        const value = el.getAttribute(s.attr);
        return value !== null && (s.equals === undefined || value === s.equals);
      });
      if (on) props[state] = true;
    }
    if (
      row.states.includes("disabled") &&
      (el.hasAttribute("disabled") ||
        el.getAttribute("aria-disabled") === "true" ||
        el.hasAttribute("data-disabled"))
    ) {
      props.disabled = true;
    }
    if (row.orientation) {
      const o = el.getAttribute("data-orientation");
      if (o === "horizontal" || o === "vertical") props.orientation = o;
    }
    return { name: row.name, props };
  }
  return null;
}
