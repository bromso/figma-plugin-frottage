import type { CaptureNode } from "@repo/capture-schema";
import type { A11yIssue, A11yNote, PlanOp } from "./plan";

type Semantic = CaptureNode["semantic"];

/** How a role reads in an annotation. */
const ROLE_NAMES: Record<string, string> = {
  link: "Link",
  button: "Button",
  checkbox: "Checkbox",
  radio: "Radio button",
  switch: "Switch",
  textbox: "Text field",
  searchbox: "Search field",
  combobox: "Combo box",
  listbox: "List box",
  slider: "Slider",
  spinbutton: "Number field",
  tab: "Tab",
  menuitem: "Menu item",
  menuitemcheckbox: "Menu item",
  menuitemradio: "Menu item",
  option: "Option",
  treeitem: "Tree item",
  navigation: "Navigation",
  main: "Main",
  banner: "Header",
  contentinfo: "Footer",
  complementary: "Aside",
  search: "Search",
  form: "Form",
  region: "Region",
  dialog: "Dialog",
};

/** Roles a person operates: each needs a name. */
const INTERACTIVE = new Set([
  "link",
  "button",
  "checkbox",
  "radio",
  "switch",
  "textbox",
  "searchbox",
  "combobox",
  "listbox",
  "slider",
  "spinbutton",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "treeitem",
]);

/** Landmarks; a form or region is one only with a name. */
const LANDMARKS = new Set([
  "navigation",
  "main",
  "banner",
  "contentinfo",
  "complementary",
  "search",
  "form",
  "region",
]);

/** Roles whose name comes from their content when nothing else names them. */
const FROM_CONTENT = new Set([
  "link",
  "button",
  "checkbox",
  "radio",
  "switch",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "treeitem",
  "heading",
]);

const INPUT_ROLES: Record<string, string> = {
  checkbox: "checkbox",
  radio: "radio",
  range: "slider",
  number: "spinbutton",
  search: "searchbox",
  button: "button",
  submit: "button",
  reset: "button",
  image: "button",
};

const TAG_ROLES: Record<string, string> = {
  button: "button",
  select: "combobox",
  textarea: "textbox",
  summary: "button",
  nav: "navigation",
  main: "main",
  header: "banner",
  footer: "contentinfo",
  aside: "complementary",
  form: "form",
  section: "region",
  dialog: "dialog",
};

/** The longest name an annotation shows before it is cut with an ellipsis. */
const NAME_MAX = 80;

const isHref = (node: CaptureNode) =>
  node.semantic.href !== undefined ||
  (node.kind === "text" && node.runs.some((r) => r.href !== undefined));

/** The element's role: its own `role`, else the one its tag and type give it. */
export function roleOf(node: CaptureNode): string | undefined {
  const s: Semantic = node.semantic;
  const explicit = s.role?.trim().split(/\s+/)[0]?.toLowerCase();
  if (explicit) return explicit;
  const facts = s.a11y;
  // A text carries its element's tag; the element has the role, the text none of its own.
  if (node.kind === "text") return s.headingLevel ? "heading" : undefined;
  if (s.tag === "img") return facts?.altEmpty ? "presentation" : "img";
  // A video's poster is an image node, but no image a person reads.
  if (node.kind === "image") return undefined;
  if (s.headingLevel) return "heading";
  if (s.tag === "a") return isHref(node) || facts?.focusable ? "link" : undefined;
  if (s.tag === "input") {
    const type = facts?.inputType ?? "text";
    if (type === "hidden") return undefined;
    return INPUT_ROLES[type] ?? "textbox";
  }
  return TAG_ROLES[s.tag];
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const cut = (text: string) =>
  text.length > NAME_MAX ? `${text.slice(0, NAME_MAX - 1).trimEnd()}…` : text;

/** What a node's content says: its texts, and its images' and drawings' names. */
function contentOf(node: CaptureNode): string {
  if (node.semantic.a11y?.ariaHidden) return "";
  if (node.kind === "text") return node.text;
  if (node.kind === "image") return node.semantic.alt ?? "";
  if (node.kind === "svg") return node.semantic.ariaLabel ?? "";
  if (node.kind !== "element") return "";
  if (node.semantic.ariaLabel && node.semantic.tag !== "a") return node.semantic.ariaLabel;
  return node.children.map(contentOf).join(" ");
}

/**
 * The words a node shows on screen: its texts only, no alt or aria-label, and none a screen reader
 * alone gets (hidden, or clipped to a pixel, as `sr-only` does).
 */
function visibleText(node: CaptureNode): string {
  if (node.semantic.a11y?.ariaHidden || !node.visible) return "";
  if (node.box.w <= 1 || node.box.h <= 1) return "";
  if (node.kind === "text") return node.text;
  if (node.kind !== "element") return "";
  return node.children.map(visibleText).join(" ");
}

/**
 * The accessible name, in the order browsers look: `aria-labelledby`, `aria-label`, a field's
 * label, an image's alt, the content for roles named by it, then `title`.
 */
export function nameOf(node: CaptureNode, role = roleOf(node)): string {
  const s = node.semantic;
  const facts = s.a11y;
  const found =
    facts?.labelledBy ||
    s.ariaLabel ||
    facts?.label ||
    (role === "img" || facts?.inputType === "image" ? s.alt : undefined) ||
    (role && FROM_CONTENT.has(role) ? tidy(contentOf(node)) : "") ||
    facts?.title ||
    "";
  return cut(tidy(found));
}

/** A link's target as a developer reads it: the path on the page's own site, else the address. */
function targetOf(href: string, page: string): string {
  try {
    const url = new URL(href);
    const here = new URL(page);
    return url.origin === here.origin ? url.pathname : `${url.host}${url.pathname}`;
  } catch {
    return href;
  }
}

function statesOf(node: CaptureNode): string[] {
  const states = node.semantic.a11y?.states;
  if (!states) return [];
  const out: string[] = [];
  if (states.expanded !== undefined) out.push(`Expanded: ${states.expanded ? "yes" : "no"}`);
  if (states.checked !== undefined) {
    out.push(
      states.checked === "true" ? "Checked" : states.checked === "mixed" ? "Mixed" : "Not checked"
    );
  }
  if (states.pressed !== undefined) {
    out.push(
      states.pressed === "true" ? "Pressed" : states.pressed === "mixed" ? "Mixed" : "Not pressed"
    );
  }
  if (states.selected) out.push("Selected");
  if (states.disabled) out.push("Disabled");
  if (states.required) out.push("Required");
  if (states.invalid) out.push("Invalid");
  if (states.current !== undefined) {
    out.push(states.current === "page" ? "Current page" : `Current: ${states.current}`);
  }
  return out;
}

const issue = (kind: A11yIssue, label: string, element: string): A11yNote => ({
  category: "issue",
  label,
  issue: kind,
  element,
});

/**
 * Works out the page's accessibility notes from its capture and puts each on the op of the layer
 * it is about: role and name, images, headings, focus order, states and issues. A node that became
 * no layer of its own, such as a heading folded into its text, gives its notes to the first layer
 * below it. Hidden content, and what `aria-hidden` covers, gets none.
 */
export function addA11y(root: CaptureNode, ops: PlanOp[], page: string): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  type Seen = { node: CaptureNode; role?: string; interactive: boolean; inControl: boolean };
  /** Elements a header or footer inside is no page landmark in. */
  const SECTIONING = new Set(["article", "aside", "main", "nav", "section"]);
  const shown: Seen[] = [];
  /** Whether a node holds a control below it. */
  const holdsControl = new Map<CaptureNode, boolean>();
  const visit = (
    node: CaptureNode,
    inControl: boolean,
    inSection = false,
    inHeading = false
  ): boolean => {
    if (!node.visible || node.semantic.a11y?.ariaHidden) return false;
    let role = roleOf(node);
    // A heading's own text is no second heading.
    if (role === "heading" && node.kind === "text" && inHeading) role = undefined;
    // A header or footer inside a section is that section's, not the page's.
    if ((role === "banner" || role === "contentinfo") && inSection && !node.semantic.role) {
      role = undefined;
    }
    const interactive =
      (role !== undefined && INTERACTIVE.has(role)) || node.semantic.a11y?.focusable === true;
    shown.push({ node, ...(role ? { role } : {}), interactive, inControl });
    let below = false;
    if (node.kind === "element") {
      const section = inSection || SECTIONING.has(node.semantic.tag);
      const heading = inHeading || role === "heading";
      for (const child of node.children) {
        below = visit(child, inControl || interactive, section, heading) || below;
      }
    }
    holdsControl.set(node, below);
    return below || interactive;
  };
  visit(root, false);

  const notes = new Map<CaptureNode, A11yNote[]>();
  const add = (node: CaptureNode, note: A11yNote) => {
    const list = notes.get(node) ?? [];
    list.push(note);
    notes.set(node, list);
  };
  const keyOf = (node: CaptureNode) => node.key ?? node.id;

  // Focus order: a positive tabindex first, by its value, then the rest in document order.
  const focusable = shown.filter((s) => s.node.semantic.a11y?.focusable);
  const positive = focusable
    .filter((s) => (s.node.semantic.a11y?.tabIndex ?? 0) > 0)
    .sort((a, b) => (a.node.semantic.a11y?.tabIndex ?? 0) - (b.node.semantic.a11y?.tabIndex ?? 0));
  const order = [...positive, ...focusable.filter((s) => !positive.includes(s))];
  const focusAt = new Map(order.map((s, i) => [s.node, i + 1]));
  /**
   * Where focus goes back against reading order: to a layer above the last one, or to its left on
   * the same line. Only those are noted; a focus order that reads as the page does needs no note.
   */
  const boxOf = (node: CaptureNode): { x: number; y: number; w: number; h: number } | null => {
    let op = byId.get(node.id);
    if (!op && node.kind === "element") {
      const stack = [...node.children];
      for (let at = stack.shift(); at && !op; at = stack.shift()) {
        op = byId.get(at.id);
        if (!op && at.kind === "element") stack.push(...at.children);
      }
    }
    if (!op || !("w" in op)) return null;
    let x = op.x;
    let y = op.y;
    for (let up = op.parent === null ? undefined : byId.get(op.parent); up; ) {
      if ("x" in up) {
        x += up.x;
        y += up.y;
      }
      up = up.parent === null ? undefined : byId.get(up.parent);
    }
    return { x, y, w: op.w, h: op.h };
  };
  const jumps = new Set<CaptureNode>();
  for (let i = 1; i < order.length; i++) {
    const a = boxOf((order[i - 1] as Seen).node);
    const b = boxOf((order[i] as Seen).node);
    if (!a || !b) continue;
    // Up into the next column to the right reads on, as footer columns and card rows do.
    const nextColumn = b.x >= a.x + a.w - 1;
    const above = b.y + b.h <= a.y + 1 && !nextColumn;
    const sameLine = b.y < a.y + a.h && a.y < b.y + b.h;
    const left = sameLine && b.x + b.w <= a.x + 1;
    if (above || left) jumps.add((order[i] as Seen).node);
  }

  let hasH1 = false;
  let hasMain = false;
  let lastLevel = 0;
  for (const seen of shown) {
    const { node, role, interactive, inControl } = seen;
    const s = node.semantic;
    const element = keyOf(node);
    if (role === "main") hasMain = true;
    if (role && (INTERACTIVE.has(role) || LANDMARKS.has(role))) {
      const name = nameOf(node, role);
      const said = ROLE_NAMES[role] ?? role;
      const landmarkNeedsName = role === "form" || role === "region";
      if (INTERACTIVE.has(role)) {
        const href =
          role === "link"
            ? (s.href ?? (node.kind === "text" ? node.runs.find((r) => r.href)?.href : undefined))
            : undefined;
        const to = href ? ` → ${targetOf(href, page)}` : "";
        // A control named by the words it shows says nothing a designer can't see: only an icon,
        // a name other than its words, or none is noted.
        // Cut as the name is, so long words compare as they are noted.
        const shows = cut(tidy(visibleText(node))).toLowerCase();
        if (!name || shows !== name.toLowerCase()) {
          add(node, { category: "role", label: name ? `${said}: ${name}${to}` : `${said}${to}` });
        }
        if (!name) {
          add(node, issue("no-name", `${said} has no accessible name. Add one.`, element));
        }
      } else if (!landmarkNeedsName || name) {
        add(node, { category: "role", label: name ? `${said}: ${name}` : said });
      }
    }
    if (role === "img" || role === "presentation") {
      if (role === "presentation" || s.a11y?.altEmpty) {
        add(node, { category: "image", label: "Image: decorative" });
      } else if (s.alt) {
        add(node, { category: "image", label: `Image: ${cut(tidy(s.alt))}` });
      } else if (node.kind === "image" || s.tag === "img") {
        add(node, { category: "image", label: "Image: no alt text" });
        add(
          node,
          issue(
            "missing-alt",
            'Image has no alt text. Add a description, or alt="" if it is decorative.',
            element
          )
        );
      }
    }
    if (role === "heading") {
      const level = s.headingLevel ?? 2;
      // The outline shows in the layer names; the page's own title and what is wrong are noted.
      if (level === 1) add(node, { category: "heading", label: "Heading 1" });
      if (level === 1) hasH1 = true;
      if (lastLevel > 0 && level > lastLevel + 1) {
        add(
          node,
          issue(
            "heading-skip",
            `Heading level skips from ${lastLevel} to ${level}. Use heading ${lastLevel + 1}.`,
            element
          )
        );
      }
      lastLevel = level;
    }
    for (const state of statesOf(node)) add(node, { category: "state", label: state });
    const focus = focusAt.get(node);
    if (focus !== undefined && jumps.has(node)) {
      add(node, {
        category: "focus",
        label: `Focus ${focus}: out of reading order, after focus ${focus - 1}`,
      });
    }
    if ((s.a11y?.tabIndex ?? 0) > 0) {
      add(
        node,
        issue(
          "tabindex",
          "A positive tabindex changes the focus order. Use 0 and order the markup instead.",
          element
        )
      );
    }
    if (
      s.a11y?.pointer &&
      !interactive &&
      !inControl &&
      !holdsControl.get(node) &&
      s.tag !== "label"
    ) {
      add(
        node,
        issue(
          "not-a-control",
          "This looks clickable but isn't a control. Use a button or a link.",
          element
        )
      );
    }
  }

  const rootOp = byId.get(root.id) ?? ops.find((op) => op.parent === null);
  const pageNotes: A11yNote[] = [];
  if (!hasH1)
    pageNotes.push(issue("no-h1", "The page has no level 1 heading. Add one.", keyOf(root)));
  if (!hasMain) {
    pageNotes.push(
      issue(
        "no-main",
        "The page has no main landmark. Wrap the main content in <main>.",
        keyOf(root)
      )
    );
  }

  /** The op a node's notes go on: its own, else the first layer below it. */
  const opFor = (node: CaptureNode): PlanOp | undefined => {
    const stack = [node];
    for (let at = stack.pop(); at; at = stack.pop()) {
      const op = byId.get(at.id);
      if (op) return op;
      if (at.kind === "element")
        for (let i = at.children.length - 1; i >= 0; i--) stack.push(at.children[i] as CaptureNode);
    }
    return undefined;
  };
  for (const [node, list] of notes) {
    const op = opFor(node);
    if (op) op.a11y = [...(op.a11y ?? []), ...list];
  }
  if (rootOp && pageNotes.length > 0) rootOp.a11y = [...(rootOp.a11y ?? []), ...pageNotes];
}
