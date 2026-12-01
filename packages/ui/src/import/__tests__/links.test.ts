import { describe, expect, test } from "bun:test";
import type { PlanOp } from "@repo/figma-mapper";
import { resolveLinks } from "../links";

const PAGES = [
  { requested: "https://site.test/", loaded: "https://site.test/" },
  { requested: "https://site.test/pricing", loaded: "https://site.test/pricing/" },
];
/** The run listed /faq too, which wasn't imported. */
const RUN = [...PAGES.map((p) => p.requested), "https://site.test/faq"];

const text = (id: string, link?: string, parent: string | null = "root"): PlanOp =>
  ({ op: "text", id, parent, name: id, ...(link ? { link } : {}) }) as unknown as PlanOp;
const root = { op: "frame", id: "root", parent: null, name: "root" } as unknown as PlanOp;

describe("resolveLinks", () => {
  test("a link to another imported page points at it, by origin and path", () => {
    const ops = [root, text("a", "https://site.test/pricing?ref=nav#top")];
    const counts = resolveLinks(ops, PAGES, RUN, 0);
    expect(ops[1]?.linkPage).toBe(1);
    expect(ops[1]?.link).toBeUndefined();
    expect(counts).toEqual({ linked: 1, elsewhere: 0 });
  });

  test("the page itself, another site and a page not imported get none", () => {
    const ops = [
      root,
      text("self", "https://site.test/"),
      text("other", "https://other.test/pricing"),
      text("faq", "https://site.test/faq/"),
    ];
    const counts = resolveLinks(ops, PAGES, RUN, 0);
    expect(ops.some((o) => o.linkPage !== undefined || o.link !== undefined)).toBe(false);
    expect(counts).toEqual({ linked: 0, elsewhere: 1 });
  });

  test("an instance's links resolve by path; a main's layers keep none", () => {
    const instance = {
      op: "instance",
      id: "i",
      parent: "root",
      name: "i",
      links: [
        { path: [0], url: "https://site.test/pricing" },
        { path: [1], url: "https://other.test/" },
      ],
    } as unknown as PlanOp;
    const main = {
      op: "frame",
      id: "m",
      parent: null,
      name: "m",
      component: { key: "k", name: "k" },
      link: "https://site.test/pricing",
    } as unknown as PlanOp;
    const ops = [main, text("mt", "https://site.test/pricing", "m"), root, instance];
    resolveLinks(ops, PAGES, RUN, 0);
    expect(main.link).toBeUndefined();
    expect(ops[1]?.link).toBeUndefined();
    expect(main.linkPage).toBeUndefined();
    expect((instance as Extract<PlanOp, { op: "instance" }>).links).toEqual([
      { path: [0], url: "https://site.test/pricing", page: 1 },
    ]);
  });
});

describe("a text's own web link", () => {
  const linked = (id: string, href: string, parent = "root"): PlanOp =>
    ({
      op: "text",
      id,
      parent,
      name: id,
      runs: [{ start: 0, end: 4, href }],
    }) as unknown as PlanOp;
  const hrefs = (op: PlanOp | undefined) =>
    op?.op === "text" ? op.runs.map((r) => r.href ?? null) : [];

  test("goes when it points at an imported page, so Present follows the prototype link", () => {
    const main = {
      op: "frame",
      id: "m",
      parent: null,
      name: "m",
      component: { key: "k", name: "k" },
    } as unknown as PlanOp;
    const instance = {
      op: "instance",
      id: "i",
      parent: "root",
      name: "i",
      overrides: [
        {
          path: [0],
          kind: "text",
          text: "Plan",
          runs: [{ start: 0, end: 4, href: "https://site.test/pricing" }],
        },
      ],
    } as unknown as PlanOp;
    const ops = [
      main,
      linked("mt", "https://site.test/pricing/", "m"),
      root,
      linked("a", "https://site.test/pricing?ref=nav"),
      // Its own page is an imported page too: no browser for it either.
      linked("self", "https://site.test/"),
      linked("other", "https://other.test/"),
      linked("faq", "https://site.test/faq"),
      instance,
    ];
    resolveLinks(ops, PAGES, RUN, 0);
    expect(hrefs(ops[1])).toEqual([null]);
    expect(hrefs(ops[3])).toEqual([null]);
    expect(hrefs(ops[4])).toEqual([null]);
    // Another site and a page not imported still open in the browser.
    expect(hrefs(ops[5])).toEqual(["https://other.test/"]);
    expect(hrefs(ops[6])).toEqual(["https://site.test/faq"]);
    const over = (instance as { overrides: { runs: { href?: string }[] }[] }).overrides[0];
    expect(over?.runs[0]?.href).toBeUndefined();
  });
});
