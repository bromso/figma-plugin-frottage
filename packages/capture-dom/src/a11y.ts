import type { ElementNode } from "@repo/capture-schema";

/** What one element's markup and the browser state about its accessibility. */
export type A11y = NonNullable<ElementNode["semantic"]["a11y"]>;
type States = NonNullable<A11y["states"]>;

/** How long a referenced text, a label or a title may be. */
const TEXT_MAX = 500;

/** Form controls that take focus unless disabled. */
const CONTROLS = new Set(["button", "select", "textarea", "input"]);

export type A11yDeps = {
  /** An element's text as the capture may record it: never a field's value. */
  text: (el: Element) => string;
  /** The element's computed cursor, and its parent's. */
  cursor: string;
  parentCursor: string;
};

const clip = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, TEXT_MAX);

/** The texts of the elements `ids` names, found ones only, joined by a space. */
function referenced(el: Element, ids: string | null, text: A11yDeps["text"]): string {
  if (!ids) return "";
  const tree = el.getRootNode() as Partial<Document>;
  return ids
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => {
      const found = tree.getElementById?.(id);
      return found ? clip(text(found)) : "";
    })
    .filter(Boolean)
    .join(" ")
    .slice(0, TEXT_MAX);
}

function isDisabled(el: Element): boolean {
  try {
    if (el.matches(":disabled")) return true;
  } catch {
    // An older engine: the property below still says.
  }
  return (el as HTMLButtonElement).disabled === true;
}

/** Whether the element takes focus without a `tabindex` of its own. */
function nativelyFocusable(el: Element): boolean {
  const tag = el.localName;
  if ((tag === "a" || tag === "area") && el.hasAttribute("href")) return true;
  if (CONTROLS.has(tag)) {
    if (tag === "input" && (el.getAttribute("type") ?? "").toLowerCase() === "hidden") return false;
    return !isDisabled(el);
  }
  if (tag === "summary") return el.parentElement?.localName === "details";
  if (tag === "iframe") return true;
  if ((tag === "audio" || tag === "video") && el.hasAttribute("controls")) return true;
  const editable = el.getAttribute("contenteditable")?.toLowerCase();
  return editable !== undefined && editable !== "false";
}

/**
 * A form field's `<label>` texts. Browsers list them in `labels`; an engine without it falls back
 * to a wrapping label that names no other field, and the labels that name this one.
 */
function labelOf(el: Element, text: A11yDeps["text"]): string {
  if (!CONTROLS.has(el.localName)) return "";
  const labels = (el as HTMLInputElement).labels;
  let found: Element[] = labels ? Array.from(labels) : [];
  if (!labels) {
    const wrapping = el.closest("label");
    if (wrapping && !wrapping.hasAttribute("for")) found.push(wrapping);
    const id = el.getAttribute("id");
    const tree = el.getRootNode() as Partial<Document>;
    if (id && tree.querySelectorAll) {
      for (const label of Array.from(tree.querySelectorAll("label[for]"))) {
        if (label.getAttribute("for") === id) found.push(label);
      }
    }
    found = [...new Set(found)];
  }
  // A label with `for` names that field only, even around another.
  const id = el.getAttribute("id");
  found = found.filter((label) => !label.hasAttribute("for") || label.getAttribute("for") === id);
  return clip(found.map((label) => text(label)).join(" "));
}

const tristate = (value: string | null): States["checked"] =>
  value === "true" || value === "false" || value === "mixed" ? value : undefined;
const flag = (value: string | null): boolean | undefined =>
  value === "true" ? true : value === "false" ? false : undefined;

function statesOf(el: Element): States | undefined {
  const states: States = {};
  const expanded = flag(el.getAttribute("aria-expanded"));
  if (expanded !== undefined) states.expanded = expanded;
  const selected = flag(el.getAttribute("aria-selected"));
  if (selected !== undefined) states.selected = selected;
  if (
    (CONTROLS.has(el.localName) && isDisabled(el)) ||
    el.getAttribute("aria-disabled") === "true"
  ) {
    states.disabled = true;
  }
  if (el.hasAttribute("required") || el.getAttribute("aria-required") === "true") {
    states.required = true;
  }
  const invalid = el.getAttribute("aria-invalid");
  if (invalid !== null && invalid !== "false") states.invalid = true;
  const type = (el.getAttribute("type") ?? "").toLowerCase();
  if (el.localName === "input" && (type === "checkbox" || type === "radio")) {
    const box = el as HTMLInputElement;
    states.checked = box.indeterminate ? "mixed" : box.checked ? "true" : "false";
  } else {
    const checked = tristate(el.getAttribute("aria-checked"));
    if (checked) states.checked = checked;
  }
  const pressed = tristate(el.getAttribute("aria-pressed"));
  if (pressed) states.pressed = pressed;
  const current = el.getAttribute("aria-current");
  if (current !== null && current !== "false" && current !== "") {
    states.current = current.slice(0, 20);
  }
  return Object.keys(states).length > 0 ? states : undefined;
}

/**
 * What the element's markup and the browser state about its accessibility, for the mapper to work
 * out its name, role, focus order, states and issues. Undefined when there is nothing to record.
 */
export function a11yOf(el: Element, deps: A11yDeps): A11y | undefined {
  const out: A11y = {};
  const rawIndex = el.getAttribute("tabindex");
  const index = rawIndex === null ? Number.NaN : Number.parseInt(rawIndex, 10);
  const explicit = Number.isInteger(index) && Math.abs(index) <= 32767;
  if (explicit) out.tabIndex = index;
  if (
    explicit ? index >= 0 && !(CONTROLS.has(el.localName) && isDisabled(el)) : nativelyFocusable(el)
  ) {
    out.focusable = true;
  }
  const labelledBy = referenced(el, el.getAttribute("aria-labelledby"), deps.text);
  if (labelledBy) out.labelledBy = labelledBy;
  const describedBy = referenced(el, el.getAttribute("aria-describedby"), deps.text);
  if (describedBy) out.describedBy = describedBy;
  const label = labelOf(el, deps.text);
  if (label) out.label = label;
  const title = clip(el.getAttribute("title") ?? "");
  if (title) out.title = title;
  if (el.localName === "input") {
    out.inputType = ((el.getAttribute("type") ?? "").trim().toLowerCase() || "text").slice(0, 20);
  }
  if (el.localName === "img" && el.getAttribute("alt") === "") out.altEmpty = true;
  if (el.getAttribute("aria-hidden") === "true") out.ariaHidden = true;
  if (deps.cursor === "pointer" && deps.parentCursor !== "pointer") out.pointer = true;
  const states = statesOf(el);
  if (states) out.states = states;
  return Object.keys(out).length > 0 ? out : undefined;
}
