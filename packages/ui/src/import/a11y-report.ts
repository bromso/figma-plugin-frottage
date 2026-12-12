import type { Capture, CaptureNode } from "@repo/capture-schema";
import type { A11yIssue, A11yNote, PlanOp } from "@repo/figma-mapper";

/** What the sandbox made of one frame's notes. */
export type A11yCounts = { annotations: number; failed: number; refused: boolean };

/** One page's issues and contrast passes, gathered over its device frames. */
export type PageA11y = {
  /** Its lines' prefix: a later page of a site names its path. */
  prefix: string;
  /** Per kind, the page elements that have it: one element counts once however many frames show it. */
  issues: Map<A11yIssue, Set<string>>;
  /** Texts that pass in every mode, by element. */
  passed: Set<string>;
  /**
   * Texts whose colour doesn't follow the mode and that fail only in a mode the capture didn't
   * see: the file's to check by hand, not the site's issue.
   */
  unthemed: Set<string>;
  /** Whether its captures record accessibility facts at all. */
  facts: boolean;
};

export function pageA11y(prefix = ""): PageA11y {
  return { prefix, issues: new Map(), passed: new Set(), unthemed: new Set(), facts: false };
}

/** Whether a capture records accessibility facts: one made before they were captured has none. */
export function hasA11yFacts(capture: Capture): boolean {
  const stack: CaptureNode[] = [capture.root];
  while (stack.length > 0) {
    const node = stack.pop() as CaptureNode;
    if (node.semantic?.a11y) return true;
    if (node.kind === "element") stack.push(...node.children);
  }
  return false;
}

/** Adds a frame's issues and passes to its page's. */
export function noteFrame(
  page: PageA11y,
  ops: PlanOp[],
  passed: Set<string>,
  unthemed: Set<string> = new Set()
): void {
  const add = (notes: A11yNote[] | undefined) => {
    for (const note of notes ?? []) {
      if (!note.issue) continue;
      const seen = page.issues.get(note.issue) ?? new Set<string>();
      seen.add(note.element ?? note.label);
      page.issues.set(note.issue, seen);
    }
  };
  for (const op of ops) {
    add(op.a11y);
    if (op.op === "instance") for (const at of op.a11yAt ?? []) add(at.notes);
  }
  for (const element of passed) page.passed.add(element);
  for (const element of unthemed) page.unthemed.add(element);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How each kind of issue is counted in the report, in the order it lists them. */
const ISSUE_WORDS: [A11yIssue, (n: number) => string][] = [
  ["missing-alt", (n) => `${plural(n, "image", "images")} without alt text`],
  ["no-name", (n) => `${plural(n, "control", "controls")} without a name`],
  ["contrast", (n) => `${plural(n, "text", "texts")} below AA contrast`],
  [
    "not-a-control",
    (n) =>
      `${plural(n, "clickable element", "clickable elements")} that ${n === 1 ? "isn't" : "aren't"} a control`,
  ],
  ["heading-skip", (n) => `${plural(n, "skipped heading level", "skipped heading levels")}`],
  ["no-h1", () => "no level 1 heading"],
  ["tabindex", (n) => `${plural(n, "positive tabindex", "positive tabindexes")}`],
  ["no-main", () => "no main landmark"],
];

/**
 * The annotations per frame kind, summed over a site's pages: `label` is the frame's, or empty for
 * a page imported on its own. Frames where the file refused them are said once.
 */
export function frameLines(frames: FrameCounts[]): string[] {
  const made = new Map<string, number>();
  for (const { label, counts } of frames) {
    if (!counts) continue;
    made.set(label, (made.get(label) ?? 0) + counts.annotations);
  }
  const [refused, failed] = failureParts(frames);
  const lines: string[] = refused ? [refused] : [];
  for (const [label, n] of made) {
    if (n === 0) continue;
    const count = plural(n, "annotation", "annotations");
    lines.push(label ? `Accessibility: ${count} on ${label}.` : `Accessibility: ${count}.`);
  }
  if (failed) lines.push(failed);
  return lines;
}

/** The lines of `frameLines` that say annotations couldn't be added. */
export function frameFailureLines(frames: FrameCounts[]): string[] {
  return failureParts(frames).filter((line): line is string => line !== undefined);
}

type FrameCounts = { label: string; counts?: A11yCounts };

/** The file refused annotations, and how many Figma couldn't add: a line each, or none. */
function failureParts(frames: FrameCounts[]): [string | undefined, string | undefined] {
  const failed = frames.reduce((sum, { counts }) => sum + (counts?.failed ?? 0), 0);
  return [
    frames.some((f) => f.counts?.refused)
      ? "Accessibility annotations couldn't be added in this file."
      : undefined,
    failed === 0
      ? undefined
      : failed === 1
        ? "1 annotation couldn't be added in Figma."
        : `${failed} annotations couldn't be added in Figma.`,
  ];
}

/**
 * A page's issues by kind and its contrast passes. A capture without accessibility facts is still
 * rated for contrast, which needs none, and says how to get the rest.
 */
export function pageLines(page: PageA11y): string[] {
  const lines: string[] = [];
  if (!page.facts) {
    lines.push(
      `${page.prefix}This capture has no accessibility facts, so only contrast is annotated. Capture the page again for the rest.`
    );
  }
  const found = ISSUE_WORDS.flatMap(([kind, words]) => {
    const n = page.issues.get(kind)?.size ?? 0;
    return n > 0 ? [words(n)] : [];
  });
  if (found.length > 0) lines.push(`${page.prefix}Accessibility issues: ${found.join(", ")}.`);
  // A text that fails on one frame doesn't pass in every mode, though it passes on another.
  const failing = page.issues.get("contrast") ?? new Set<string>();
  const n = [...page.passed].filter((e) => !failing.has(e)).length;
  if (n > 0) {
    lines.push(
      `${page.prefix}Contrast: ${plural(n, "text passes", "texts pass")} AA in every mode.`
    );
  }
  const u = page.unthemed.size;
  if (u > 0) {
    lines.push(
      `${page.prefix}Contrast: ${plural(u, "text fails", "texts fail")} only in a mode ${u === 1 ? "its" : "their"} colour wasn't captured for; check ${u === 1 ? "it" : "them"} by hand.`
    );
  }
  return lines;
}

/**
 * A site component (a header, a footer) says the same on every page: its notes stay on the first
 * page's instances, and every later page's instances of it say none. `pages` holds each annotated
 * frame's ops with its page index; `siteKeys` the site components' main keys.
 */
export function onceForSite(
  pages: { index: number; ops: PlanOp[] }[],
  siteKeys: Set<string>
): void {
  if (siteKeys.size === 0) return;
  const first = Math.min(...pages.map((p) => p.index));
  for (const { index, ops } of pages) {
    if (index === first) continue;
    for (const op of ops) {
      if (op.op === "instance" && siteKeys.has(op.key)) delete op.a11yAt;
    }
  }
}
