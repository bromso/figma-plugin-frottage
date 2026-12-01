import type { CaptureNode, ElementNode } from "@repo/capture-schema";
import type { PlanOp } from "./plan";
import type { FoundComponent } from "./variants";

/** Tags and roles whose elements take focus: a component of one with no state rules is named. */
const INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea", "summary"]);
const INTERACTIVE_ROLES = new Set([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "switch",
  "menuitem",
  "option",
]);

/** Each component occurrence, by its code name, with the elements it holds (not nested ones). */
function occurrencesOf(
  root: CaptureNode
): Map<string, { top: ElementNode; inside: ElementNode[] }[]> {
  const out = new Map<string, { top: ElementNode; inside: ElementNode[] }[]>();
  const stack: CaptureNode[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node.kind !== "element") continue;
    stack.push(...node.children);
    if (!node.component) continue;
    const inside: ElementNode[] = [];
    const down: CaptureNode[] = [...node.children];
    for (let at = down.pop(); at; at = down.pop()) {
      if (at.kind !== "element" || at.component) continue;
      inside.push(at);
      down.push(...at.children);
    }
    const list = out.get(node.component.name) ?? [];
    list.push({ top: node, inside });
    out.set(node.component.name, list);
  }
  return out;
}

const disabledFact = (n: ElementNode) => n.semantic.a11y?.states?.disabled === true;

/**
 * Folds Disabled into State, for each component whose occurrences have Disabled rules: its
 * `disabled` prop leaves its props in `named`, so it is no variant property; a disabled
 * occurrence's root op is marked `disabledState`, for its instance; and the captured disabled
 * opacity is taken off its layers, so it looks like, and joins, the enabled occurrences. Another
 * difference in its look still keeps it apart.
 */
export function foldDisabled(
  root: CaptureNode,
  ops: PlanOp[],
  named: Map<string, FoundComponent>
): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  for (const list of occurrencesOf(root).values()) {
    const ruled = list.some(({ top, inside }) => [top, ...inside].some((n) => n.states?.disabled));
    if (!ruled) continue;
    for (const { top, inside } of list) {
      const found = named.get(top.id);
      if (found && "disabled" in found.props) {
        const { disabled: _folded, ...props } = found.props;
        named.set(top.id, { ...found, props });
      }
      const all = [top, ...inside];
      const disabled = found?.props.disabled === true || all.some(disabledFact);
      if (!disabled) continue;
      const own = byId.get(top.id);
      if (own) own.disabledState = true;
      for (const node of all) {
        const opacity = node.states?.disabled?.opacity;
        const op = byId.get(node.id);
        if (opacity === undefined || !op || !("opacity" in op)) continue;
        if (node.opacity < 1 && Math.abs(node.opacity - opacity) < 0.001) op.opacity = 1;
      }
    }
  }
}

/** The report's lines on states: how many components got each, and which look interactive without. */
export function stateLines(root: CaptureNode, finished: PlanOp[]): string[] {
  const lines: string[] = [];
  const counts = {
    hover: new Set<string>(),
    focus: new Set<string>(),
    disabled: new Set<string>(),
  };
  for (const op of finished) {
    if (op.op !== "frame" || !op.component) continue;
    const name = op.component.set?.name ?? op.component.name;
    for (const state of ["hover", "focus", "disabled"] as const) {
      if (op.component[state]?.length) counts[state].add(name);
    }
  }
  const parts = (["hover", "focus", "disabled"] as const).flatMap((state) => {
    const n = counts[state].size;
    return n > 0 ? [{ n, label: `${state.charAt(0).toUpperCase()}${state.slice(1)}` }] : [];
  });
  if (parts.length > 0) {
    const said = parts.map(({ n, label }, i) =>
      i === 0 ? `${n} component${n === 1 ? "" : "s"} with ${label}` : `${n} with ${label}`
    );
    lines.push(`States: ${said.join(", ")}.`);
  }
  const without: string[] = [];
  for (const [name, list] of occurrencesOf(root)) {
    const interactive = list.some(({ top }) => {
      const role = top.semantic.role?.toLowerCase();
      return (
        INTERACTIVE_TAGS.has(top.semantic.tag) ||
        (role !== undefined && INTERACTIVE_ROLES.has(role))
      );
    });
    const stated = list.some(({ top, inside }) =>
      [top, ...inside].some((x) => x.states || x.hover)
    );
    if (interactive && !stated) without.push(name);
  }
  if (without.length > 0) {
    lines.push(
      `No state rules were found for ${without.join(", ")}; their states may be drawn by script.`
    );
  }
  return lines;
}
