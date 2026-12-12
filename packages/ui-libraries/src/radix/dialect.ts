import { HEADLESS_ROWS, type HeadlessDialect, headlessComponent } from "../headless";
import type { LibraryComponent } from "../types";

// Measured on radix-ui.com (2026-12-11); see __tests__/fixtures/radix.html.
export const RADIX_DIALECT: HeadlessDialect = {
  marks: {
    Checkbox: "[data-state=checked],[data-state=unchecked],[data-state=indeterminate]",
    Switch: "[data-state=checked],[data-state=unchecked],[data-state=indeterminate]",
    Radio: "[data-state=checked],[data-state=unchecked]",
    // The row requires role=tab, which leaves out the docs site's data-state nav links.
    Tab: "[data-state=active],[data-state=inactive]",
    Select: "[aria-autocomplete=none]:is([data-state=open],[data-state=closed])",
    // The root has no role and always writes aria-disabled; its thumb, the only role=slider
    // collection item, sits in a wrapper span that is the root's child. Held to that depth so an
    // accordion or tabs container holding a slider isn't one. (happy-dom reads `:has(> * > x)` as
    // `:has(> *)`, so the unit tests lean on aria-disabled; the e2e checks the depth in Chromium.)
    Slider:
      "[data-orientation][aria-disabled]:not([role]):has(> * > [role=slider][data-radix-collection-item])",
    Progress: "[data-state=loading],[data-state=complete],[data-state=indeterminate]",
    // Relies on Radix's default h3 header: an asChild header with another tag goes unnamed.
    AccordionItem:
      "[data-orientation]:is([data-state=open],[data-state=closed]):not([role]):has(> h3[data-orientation] > button[data-radix-collection-item])",
    // Not aria-expanded alone: Collapsible and NavigationMenu triggers write it too.
    AccordionTrigger:
      "h3[data-orientation] > button[data-radix-collection-item]:is([data-state=open],[data-state=closed])",
    Toggle: ":is([aria-pressed],[data-radix-collection-item]):is([data-state=on],[data-state=off])",
  },
  states: {
    checked: [{ attr: "data-state", equals: "checked" }],
    selected: [{ attr: "data-state", equals: "active" }],
    open: [{ attr: "data-state", equals: "open" }],
    placeholder: [{ attr: "data-placeholder" }],
    progressing: [{ attr: "data-state", equals: "loading" }],
    complete: [{ attr: "data-state", equals: "complete" }],
    pressed: [{ attr: "data-state", equals: "on" }],
    // Radix has no data attribute for it.
    invalid: [{ attr: "aria-invalid", equals: "true" }],
  },
};

export function radixComponent(el: Element): LibraryComponent | null {
  return headlessComponent(el, HEADLESS_ROWS, RADIX_DIALECT);
}
