import { describe, expect, test } from "bun:test";
import type { PlanOp } from "@repo/figma-mapper";
import { frameLines, onceForSite, pageA11y, pageLines } from "../a11y-report";

describe("accessibility report lines", () => {
  test("a frame the file refused is said once, and the others still count", () => {
    expect(
      frameLines([
        { label: "Laptop", counts: { annotations: 0, failed: 0, refused: true } },
        { label: "Phone", counts: { annotations: 4, failed: 0, refused: false } },
      ])
    ).toEqual([
      "Accessibility annotations couldn't be added in this file.",
      "Accessibility: 4 annotations on Phone.",
    ]);
  });

  test("frame kinds sum over a site's pages", () => {
    const counts = { annotations: 3, failed: 1, refused: false };
    expect(
      frameLines([
        { label: "Laptop", counts },
        { label: "Phone", counts },
        { label: "Laptop", counts },
      ])
    ).toEqual([
      "Accessibility: 6 annotations on Laptop.",
      "Accessibility: 3 annotations on Phone.",
      "3 annotations couldn't be added in Figma.",
    ]);
  });

  test("a text that fails on some frame is not counted as passing", () => {
    const page = pageA11y("/pricing: ");
    page.facts = true;
    page.issues.set("contrast", new Set(["contrast:Learn more"]));
    page.passed = new Set(["contrast:Learn more", "contrast:Pricing"]);
    expect(pageLines(page)).toEqual([
      "/pricing: Accessibility issues: 1 text below AA contrast.",
      "/pricing: Contrast: 1 text passes AA in every mode.",
    ]);
  });

  test("texts that fail only in a mode their colour wasn't captured for are said apart", () => {
    const page = pageA11y();
    page.facts = true;
    page.passed = new Set(["contrast:Title"]);
    page.unthemed = new Set(["contrast:Body", "contrast:Note"]);
    expect(pageLines(page)).toEqual([
      "Contrast: 1 text passes AA in every mode.",
      "Contrast: 2 texts fail only in a mode their colour wasn't captured for; check them by hand.",
    ]);
  });
});

describe("a site component's notes", () => {
  const inst = (id: string, key: string, label: string): PlanOp =>
    ({
      op: "instance",
      id,
      parent: "root",
      name: id,
      key,
      overrides: [],
      a11yAt: [{ path: [0], notes: [{ category: "role", label }] }],
    }) as unknown as PlanOp;

  test("are said on the first page's instance only; other pages' instances say none", () => {
    const home = [
      inst("h1", "component:Header", "Navigation: Main"),
      inst("b1", "component:Button", "Button: Close"),
    ];
    const about = [
      inst("h2", "component:Header", "Navigation: Main"),
      inst("b2", "component:Button", "Button: Close"),
    ];
    onceForSite(
      [
        { index: 0, ops: home },
        { index: 1, ops: about },
      ],
      new Set(["component:Header"])
    );
    const notes = (op: PlanOp) => (op.op === "instance" ? op.a11yAt : undefined);
    expect(notes(home[0] as PlanOp)).toHaveLength(1);
    expect(notes(about[0] as PlanOp)).toBeUndefined();
    // Not a site component: each page keeps its own.
    expect(notes(about[1] as PlanOp)).toHaveLength(1);
  });
});
