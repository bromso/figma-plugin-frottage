import { describe, expect, test } from "bun:test";
import { frameLines, pageA11y, pageLines } from "../a11y-report";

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

  test("texts rated only where they were captured are said apart, not counted as passing", () => {
    const page = pageA11y();
    page.facts = true;
    page.passed = new Set(["contrast:Body", "contrast:Title"]);
    page.unthemed = new Set(["contrast:Body"]);
    expect(pageLines(page)).toEqual([
      "Contrast: 1 text passes AA in every mode.",
      "Contrast: 1 text was rated only in the mode the page was captured in: its colour doesn't follow the mode, so check the others by hand.",
    ]);
  });
});
