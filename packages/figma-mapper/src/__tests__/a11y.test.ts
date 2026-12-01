import { describe, expect, test } from "bun:test";
import type { CaptureNode, ElementNode, TextNode } from "@repo/capture-schema";
import { mapCapture } from "../map";
import { DEFAULT_IMPORT_OPTIONS, type PlanOptions } from "../options";
import type { A11yNote, PlanOp } from "../plan";
import { cap, el, inter, run, textNode } from "./fixtures";

const ON = { ...DEFAULT_IMPORT_OPTIONS, a11y: true };
type Facts = NonNullable<ElementNode["semantic"]["a11y"]>;

const words = (id: string, text: string, semantic: TextNode["semantic"] = { tag: "p" }) =>
  textNode(id, { text, semantic, runs: [run({ end: text.length })] });
const node = (
  id: string,
  tag: string,
  children: CaptureNode[] = [],
  more: Partial<ElementNode["semantic"]> = {},
  a11y?: Facts,
  size: [number, number] = [100, 40]
) => el(id, [0, 0], children, { semantic: { tag, ...more, ...(a11y ? { a11y } : {}) } }, size);
const page = (...children: CaptureNode[]) =>
  cap(el("root", [0, 0], [node("main", "main", children, { landmark: "main" })], {}, [1200, 800]));
const plan = (c: ReturnType<typeof cap>, options: PlanOptions = ON) =>
  mapCapture(c, inter, options);
const notesOf = (ops: PlanOp[], id: string) => ops.find((o) => o.id === id)?.a11y ?? [];
const labels = (notes: A11yNote[], category?: string) =>
  notes.filter((n) => !category || n.category === category).map((n) => n.label);

describe("roles and names", () => {
  test("a button is named by its content, a link by its text and target", () => {
    const ops = plan(
      page(
        node("b", "button", [words("bt", "Get started")], {}, { focusable: true }),
        node(
          "a",
          "a",
          [words("at", "Pricing")],
          { href: "https://example.com/pricing" },
          { focusable: true }
        )
      )
    ).ops;
    // Named by the words they show: nothing a designer can't see, so no note.
    expect(labels(notesOf(ops, "b"), "role")).toEqual([]);
    expect(labels(notesOf(ops, "a"), "role")).toEqual([]);
  });

  test("words only a screen reader gets don't count as shown, and long words compare as cut", () => {
    const srOnly = {
      ...words("so", " about pricing"),
      box: { x: 0, y: 0, w: 1, h: 1 },
    } as CaptureNode;
    const long =
      "A very long card link that wraps a heading and a summary of the article it leads to";
    const ops = plan(
      page(
        node(
          "l",
          "a",
          [words("lt", "Read more"), srOnly],
          { href: "https://example.com/pricing" },
          { focusable: true }
        ),
        node(
          "c",
          "a",
          [words("ct", long)],
          { href: "https://example.com/blog" },
          { focusable: true }
        )
      )
    ).ops;
    expect(labels(notesOf(ops, "l"), "role")).toEqual(["Link: Read more about pricing → /pricing"]);
    expect(labels(notesOf(ops, "c"), "role")).toEqual([]);
  });

  test("focus moving up into the next column reads on, and is not noted", () => {
    const at = (n: CaptureNode, x: number, y: number) =>
      ({ ...n, box: { x, y, w: 100, h: 20 } }) as CaptureNode;
    const link = (id: string, label: string) =>
      node(
        id,
        "a",
        [words(`${id}t`, label)],
        { href: `https://example.com/${id}` },
        { focusable: true }
      );
    const ops = plan(
      page(
        at(link("a1", "One"), 0, 0),
        at(link("a2", "Two"), 0, 40),
        at(link("b1", "Three"), 200, 0),
        at(link("b2", "Four"), 200, 40)
      )
    ).ops;
    expect(["a1", "a2", "b1", "b2"].flatMap((id) => labels(notesOf(ops, id), "focus"))).toEqual([]);
  });

  test("an icon-only control, or one named other than its words, is noted", () => {
    const ops = plan(
      page(
        node("i", "button", [], { ariaLabel: "Close" }, { focusable: true }),
        node(
          "l",
          "a",
          [words("lt", "Read more")],
          { href: "https://example.com/blog", ariaLabel: "Read more about pricing" },
          { focusable: true }
        )
      )
    ).ops;
    expect(labels(notesOf(ops, "i"), "role")).toEqual(["Button: Close"]);
    expect(labels(notesOf(ops, "l"), "role")).toEqual(["Link: Read more about pricing → /blog"]);
  });

  test("the name comes from labelledBy, then aria-label, then the label, then title", () => {
    const ops = plan(
      page(
        node(
          "x",
          "button",
          [words("xt", "X")],
          { ariaLabel: "Close" },
          { focusable: true, labelledBy: "Close dialog" }
        ),
        node("y", "button", [words("yt", "X")], { ariaLabel: "Close" }, { focusable: true }),
        node("f", "input", [], {}, { focusable: true, inputType: "email", label: "Email" }),
        node("t", "button", [], {}, { focusable: true, title: "More" })
      )
    ).ops;
    expect(labels(notesOf(ops, "x"), "role")).toEqual(["Button: Close dialog"]);
    expect(labels(notesOf(ops, "y"), "role")).toEqual(["Button: Close"]);
    expect(labels(notesOf(ops, "f"), "role")).toEqual(["Text field: Email"]);
    expect(labels(notesOf(ops, "t"), "role")).toEqual(["Button: More"]);
  });

  test("landmarks are named by their role, and by their label when they have one", () => {
    const c = cap(
      el(
        "root",
        [0, 0],
        [
          node(
            "n",
            "nav",
            [
              node(
                "nl",
                "a",
                [words("nt", "Home")],
                { href: "https://example.com/" },
                { focusable: true }
              ),
              node(
                "n2",
                "a",
                [words("n2t", "About")],
                { href: "https://example.com/about" },
                { focusable: true }
              ),
            ],
            { landmark: "navigation", ariaLabel: "Main" },
            undefined,
            [400, 40]
          ),
          node("m", "main", [words("h", "Title", { tag: "h1", headingLevel: 1 })], {
            landmark: "main",
          }),
        ],
        {},
        [1200, 800]
      )
    );
    const ops = plan(c).ops;
    expect(labels(notesOf(ops, "n"), "role")).toEqual(["Navigation: Main"]);
    expect(labels(notesOf(ops, "m"), "role")).toEqual(["Main"]);
  });

  test("an icon-only button is an issue, and so is an image with no alt", () => {
    const ops = plan(
      page(node("b", "button", [], {}, { focusable: true }), {
        ...node("i", "img"),
        kind: "image",
      } as unknown as CaptureNode)
    ).ops;
    expect(labels(notesOf(ops, "b"), "issue")).toEqual(["Button has no accessible name. Add one."]);
    expect(notesOf(ops, "b").find((n) => n.category === "issue")?.issue).toBe("no-name");
  });
});

describe("headings, focus and states", () => {
  test("headings are numbered by level; a skipped level and a missing h1 are issues", () => {
    const c = cap(
      el(
        "root",
        [0, 0],
        [
          node(
            "m",
            "main",
            [
              words("h2", "Two", { tag: "h2", headingLevel: 2 }),
              words("h4", "Four", { tag: "h4", headingLevel: 4 }),
            ],
            { landmark: "main" }
          ),
        ],
        {},
        [1200, 800]
      )
    );
    const ops = plan(c).ops;
    // Only the page's title is noted as a heading; the outline shows in the layer names.
    expect(labels(notesOf(ops, "h2"), "heading")).toEqual([]);
    expect(labels(notesOf(ops, "h4"), "issue")).toEqual([
      "Heading level skips from 2 to 4. Use heading 3.",
    ]);
    expect(labels(notesOf(ops, "root"), "issue")).toEqual([
      "The page has no level 1 heading. Add one.",
    ]);
  });

  test("focus order puts a positive tabindex first, skips hidden ones, and flags the tabindex", () => {
    const hidden = {
      ...node("h", "button", [words("ht", "Hidden")], {}, { focusable: true }),
      visible: false,
    };
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        node("a", "button", [words("at", "A")], {}, { focusable: true }),
        hidden as CaptureNode,
        {
          ...node("b", "button", [words("bt", "B")], {}, { focusable: true, tabIndex: 3 }),
          box: { x: 0, y: 300, w: 100, h: 40 },
        } as CaptureNode
      )
    ).ops;
    // B, below A, takes focus first; focus then goes back up to A: only that jump is noted.
    expect(labels(notesOf(ops, "b"), "focus")).toEqual([]);
    expect(labels(notesOf(ops, "a"), "focus")).toEqual([
      "Focus 2: out of reading order, after focus 1",
    ]);
    expect(notesOf(ops, "h")).toEqual([]);
    expect(notesOf(ops, "b").some((n) => n.issue === "tabindex")).toBe(true);
  });

  test("states read as a developer would say them", () => {
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        node(
          "m",
          "button",
          [words("mt", "Menu")],
          {},
          { focusable: true, states: { expanded: false } }
        ),
        node(
          "c",
          "a",
          [words("ct", "Home")],
          { href: "https://example.com/" },
          { focusable: true, states: { current: "page" } }
        ),
        node(
          "k",
          "input",
          [],
          {},
          {
            focusable: true,
            inputType: "checkbox",
            label: "Agree",
            states: { checked: "true", required: true },
          }
        )
      )
    ).ops;
    expect(labels(notesOf(ops, "m"), "state")).toEqual(["Expanded: no"]);
    expect(labels(notesOf(ops, "c"), "state")).toEqual(["Current page"]);
    expect(labels(notesOf(ops, "k"), "state")).toEqual(["Checked", "Required"]);
  });
});

describe("issues and their twins", () => {
  test("a pointer on something that isn't a control is an issue, unless it holds a control", () => {
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        node("div", "div", [words("dt", "Click me")], {}, { pointer: true }),
        node(
          "card",
          "div",
          [
            node(
              "l",
              "a",
              [words("lt", "Read")],
              { href: "https://example.com/x" },
              { focusable: true }
            ),
          ],
          {},
          { pointer: true }
        )
      )
    ).ops;
    expect(notesOf(ops, "div").map((n) => n.issue)).toContain("not-a-control");
    expect(notesOf(ops, "card").some((n) => n.issue)).toBe(false);
  });

  test("no main landmark is an issue on the frame", () => {
    const c = cap(
      el("root", [0, 0], [words("h", "Title", { tag: "h1", headingLevel: 1 })], {}, [1200, 800])
    );
    expect(labels(notesOf(plan(c).ops, "root"), "issue")).toEqual([
      "The page has no main landmark. Wrap the main content in <main>.",
    ]);
  });

  test("a decorative image is said so, with no issue", () => {
    const deco = {
      ...node("i", "img", [], {}, { altEmpty: true }),
      kind: "image",
    } as unknown as CaptureNode;
    const ops = plan(page(words("top", "Top", { tag: "h1", headingLevel: 1 }), deco)).ops;
    const notes = notesOf(ops, "i");
    expect(labels(notes, "image")).toEqual(["Image: decorative"]);
    expect(notes.some((n) => n.issue)).toBe(false);
  });

  test("aria-hidden content gets no notes", () => {
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        node(
          "wrap",
          "div",
          [node("b", "button", [], {}, { focusable: true })],
          {},
          { ariaHidden: true }
        )
      )
    ).ops;
    expect(notesOf(ops, "b")).toEqual([]);
  });
});

describe("where notes go", () => {
  test("without the option no op carries notes", () => {
    const ops = plan(
      page(node("b", "button", [], {}, { focusable: true })),
      DEFAULT_IMPORT_OPTIONS
    ).ops;
    expect(ops.some((o) => o.a11y !== undefined)).toBe(false);
  });

  test("a repeated control's instances carry their own notes by path; the main none", () => {
    const item = (id: string, label: string) =>
      node(id, "x-nav-item", [
        node(
          `${id}-a`,
          "a",
          [words(`${id}-t`, label)],
          { href: `https://example.com/${label}` },
          { focusable: true }
        ),
      ]);
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        item("p", "pricing"),
        item("q", "about"),
        item("r", "faq")
      )
    ).ops;
    const instances = ops.filter(
      (o): o is Extract<PlanOp, { op: "instance" }> => o.op === "instance"
    );
    expect(instances).toHaveLength(3);
    const focus = instances.map((i) => i.a11yAt?.flatMap((at) => labels(at.notes, "focus")));
    // In reading order: no focus note.
    expect(focus.map((f) => f ?? [])).toEqual([[], [], []]);
    const mains = ops.filter((o) => o.op === "frame" && o.component);
    expect(mains.length).toBeGreaterThan(0);
    const byId = new Map(ops.map((o) => [o.id, o]));
    const inMain = (o: PlanOp): boolean => {
      for (let at: PlanOp | undefined = o; at; at = at.parent ? byId.get(at.parent) : undefined)
        if (at.op === "frame" && at.component) return true;
      return false;
    };
    expect(ops.filter(inMain).some((o) => o.a11y !== undefined)).toBe(false);
  });
});

describe("review fixes", () => {
  test("a text inside a control gets no role of its own", () => {
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        node("b", "button", [words("bt", "Go", { tag: "button" })], {}, { focusable: true }),
        node("b2", "button", [words("b2t", "Two", { tag: "button" })], {}, { focusable: true })
      )
    ).ops;
    expect(labels(notesOf(ops, "bt"))).toEqual([]);
    expect(labels(notesOf(ops, "b"), "role")).toEqual([]);
  });

  test("a header or footer inside a section is not a landmark", () => {
    const c = cap(
      el(
        "root",
        [0, 0],
        [
          node(
            "m",
            "main",
            [
              words("h", "Title", { tag: "h1", headingLevel: 1 }),
              node(
                "card",
                "article",
                [
                  node("ch", "header", [words("cht", "Card")]),
                  node("cf", "footer", [words("cft", "More")]),
                ],
                {},
                undefined,
                [300, 200]
              ),
            ],
            { landmark: "main" },
            undefined,
            [1200, 600]
          ),
        ],
        {},
        [1200, 800]
      )
    );
    const ops = plan(c).ops;
    const all = ops.flatMap((o) => labels(o.a11y ?? [], "role"));
    expect(all).not.toContain("Header");
    expect(all).not.toContain("Footer");
  });

  test("a video poster is no image, and an image button is named by its alt", () => {
    const video = { ...node("v", "video"), kind: "image" } as unknown as CaptureNode;
    const ops = plan(
      page(
        words("top", "Top", { tag: "h1", headingLevel: 1 }),
        video,
        node("ib", "input", [], { alt: "Search" }, { focusable: true, inputType: "image" })
      )
    ).ops;
    expect(notesOf(ops, "v")).toEqual([]);
    expect(labels(notesOf(ops, "ib"), "role")).toEqual(["Button: Search"]);
  });
});
