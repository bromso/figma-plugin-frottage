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

type Occurrence = {
  top: ElementNode;
  /** The elements it holds, not those of a component inside it. */
  inside: ElementNode[];
  /** It sits inside another component's occurrence. */
  nested: boolean;
};

/** Each component occurrence, by its code name. */
function occurrencesOf(root: CaptureNode): Map<string, Occurrence[]> {
  const out = new Map<string, Occurrence[]>();
  const stack: { node: CaptureNode; within: boolean }[] = [{ node: root, within: false }];
  for (let at = stack.pop(); at; at = stack.pop()) {
    const { node, within } = at;
    if (node.kind !== "element") continue;
    for (const child of node.children) {
      stack.push({ node: child, within: within || node.component !== undefined });
    }
    if (!node.component) continue;
    const inside: ElementNode[] = [];
    const down: CaptureNode[] = [...node.children];
    for (let next = down.pop(); next; next = down.pop()) {
      if (next.kind !== "element" || next.component) continue;
      inside.push(next);
      down.push(...next.children);
    }
    const list = out.get(node.component.name) ?? [];
    list.push({ top: node, inside, nested: within });
    out.set(node.component.name, list);
  }
  return out;
}

const disabledFact = (n: ElementNode) => n.semantic.a11y?.states?.disabled === true;

/**
 * Folds Disabled into State, for each component whose occurrences have Disabled rules: its
 * `disabled` prop leaves its props in `named`, so it is no variant property.
 *
 * An occurrence the page showed disabled (the element its disabled rules sit on is disabled, by
 * its prop or its markup, and looks it) is marked `disabledState`, for its instance, and the
 * captured disabled opacity comes off its layers so it looks like, and joins, the enabled ones.
 * The opacity it had stays in `disabledFrom`: `settleDisabled` gives it back to a layer that did not
 * become an instance. Only an occurrence on the page itself folds: one inside another component
 * keeps its look, which that component's occurrences then differ by.
 */
export function foldDisabled(
  root: CaptureNode,
  ops: PlanOp[],
  named: Map<string, FoundComponent>
): void {
  const byId = new Map(ops.map((op) => [op.id, op]));
  const carriersOf = ({ top, inside }: Occurrence) =>
    [top, ...inside].filter((n) => n.states?.disabled);
  const looks = (n: ElementNode) => {
    const opacity = n.states?.disabled?.opacity;
    return opacity === undefined || Math.abs(n.opacity - opacity) < 0.001;
  };
  for (const list of occurrencesOf(root).values()) {
    if (!list.some((o) => carriersOf(o).length > 0)) continue;
    for (const occurrence of list) {
      const { top, nested } = occurrence;
      const found = named.get(top.id);
      const prop = found?.props.disabled === true;
      if (found && "disabled" in found.props) {
        const { disabled: _folded, ...props } = found.props;
        named.set(top.id, { ...found, props });
      }
      if (nested) continue;
      const carriers = carriersOf(occurrence);
      // Disabled where the rules sit, and showing it: a disabled submit beside an enabled field
      // does not make the field disabled.
      const shown = carriers.length > 0 && carriers.every(looks);
      if (!shown || !(prop || carriers.some(disabledFact))) continue;
      const own = byId.get(top.id);
      if (own) own.disabledState = true;
      for (const node of carriers) {
        const op = byId.get(node.id);
        if (!op || !("opacity" in op) || node.opacity >= 1) continue;
        op.disabledFrom = op.opacity;
        op.opacity = 1;
      }
    }
  }
}

/**
 * Ops as the plan keeps them once components are made: a layer that stayed plain gets back the
 * opacity its disabled occurrence had, and the fold's marks go. Changed ops are copies, as the
 * ops may be shared with a device merge's input.
 */
export function settleDisabled(ops: PlanOp[]): PlanOp[] {
  return ops.map((op) => {
    if (op.disabledFrom === undefined && op.disabledState === undefined && !op.darkLook) return op;
    // The dark look only told occurrences apart; it goes with the fold's marks.
    const { disabledFrom, disabledState: _instanceOnly, darkLook: _compared, ...rest } = op;
    return (disabledFrom !== undefined ? { ...rest, opacity: disabledFrom } : rest) as PlanOp;
  });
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
