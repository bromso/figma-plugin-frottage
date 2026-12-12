import { HEADLESS_ROWS, type HeadlessDialect, headlessComponent } from "../headless";
import type { LibraryComponent } from "../types";

// Measured on base-ui.com (2026-12-10); see __tests__/fixtures/base-ui.html.
export const BASE_UI_DIALECT: HeadlessDialect = {
  marks: {
    Checkbox: "[data-checked],[data-unchecked]",
    Switch: "[data-checked],[data-unchecked]",
    Radio: "[data-checked],[data-unchecked]",
    Tab: "[data-activation-direction]",
    // A closed trigger with a value has no data attribute, only the listbox popup (measured
    // 2026-12-12); the trigger is always a button, unlike MUI's and Mantine's comboboxes. A
    // Combobox input and Radix's trigger carry aria-autocomplete; this never does.
    Select:
      ":is([data-placeholder],[data-popup-open],button[aria-haspopup=listbox]):not([aria-autocomplete])",
    // Only some sliders carry data-base-ui-slider-control; every one has a thumb (data-index) holding a range input.
    Slider:
      '[role=group][data-orientation]:has([data-base-ui-slider-control], [data-orientation][data-index] > input[type="range"])',
    Progress: "[data-progressing],[data-complete],[data-indeterminate]",
    // The header around the trigger carries the same index and state; it holds the trigger directly.
    AccordionItem:
      "[data-index]:is([data-open],[data-closed]):not([role]):not(button):not(:has(> button))",
    // Not data-panel-open alone: Collapsible.Trigger writes it too.
    AccordionTrigger: ":is([data-index][data-open],[data-index][data-closed]) button[data-index]",
  },
  states: {
    checked: [{ attr: "data-checked" }],
    selected: [{ attr: "data-active" }],
    open: [{ attr: "data-open" }, { attr: "data-panel-open" }, { attr: "data-popup-open" }],
    placeholder: [{ attr: "data-placeholder" }],
    progressing: [{ attr: "data-progressing" }],
    complete: [{ attr: "data-complete" }],
    invalid: [{ attr: "data-invalid" }],
    readonly: [{ attr: "data-readonly" }],
  },
};

export function baseUiComponent(el: Element): LibraryComponent | null {
  return headlessComponent(el, HEADLESS_ROWS, BASE_UI_DIALECT);
}
