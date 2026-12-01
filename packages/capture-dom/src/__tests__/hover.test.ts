import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { analyse, isStateTarget, nestSelectors, normalizeValue, resolveVars } from "../hover";
import { parseAuthoredBoxShadows } from "../styles";

const lookup = (table: Record<string, string>) => (name: string) => table[name];

describe("resolveVars", () => {
  test("substitutes a variable, a chain and a fallback", () => {
    expect(resolveVars("var(--a)", lookup({ "--a": "red" }))).toBe("red");
    expect(resolveVars("var(--a)", lookup({ "--a": "var(--b)", "--b": "#fff" }))).toBe("#fff");
    expect(resolveVars("var(--x, rgb(0 0 0 / .5))", lookup({}))).toBe("rgb(0 0 0 / .5)");
    expect(resolveVars("0 0 0 var(--s, 1px) var(--c)", lookup({ "--c": "red" }))).toBe(
      "0 0 0 1px red"
    );
  });
  test("gives up on a missing value, a cycle, a chain over 8 deep and runaway growth", () => {
    expect(resolveVars("var(--none)", lookup({}))).toBeNull();
    expect(resolveVars("var(--a)", lookup({ "--a": "var(--a)" }))).toBeNull();
    const deep: Record<string, string> = {};
    for (let i = 0; i < 12; i++) deep[`--v${i}`] = `var(--v${i + 1})`;
    deep["--v12"] = "red";
    expect(resolveVars("var(--v0)", lookup(deep))).toBeNull();
    const grow = { "--a": "var(--b) var(--b)", "--b": "var(--c) var(--c)", "--c": "x".repeat(900) };
    expect(resolveVars("var(--a) var(--a)", lookup(grow))).toBeNull();
    expect(resolveVars("var(--a", lookup({}))).toBeNull();
  });
});

describe("analyse", () => {
  test("replaces :hover with a match-anything pseudo-class", () => {
    expect(analyse("a:hover")).toMatchObject({ kind: "ok", selector: "a:is(*)", subject: true });
    expect(analyse(".card:hover .title")).toMatchObject({
      kind: "ok",
      selector: ".card:is(*) .title",
      subject: false,
    });
    expect(analyse(":host(:hover)")).toMatchObject({
      kind: "ok",
      selector: ":host(:is(*))",
      subject: true,
    });
    expect(analyse('[data-x=":hover"]')).toEqual({ kind: "none" });
  });
  test("skips :not(:hover) and counts :has and pseudo-elements as partial", () => {
    expect(analyse("a:not(:hover)")).toEqual({ kind: "skip" });
    expect(analyse("a:has(:hover)")).toEqual({ kind: "partial" });
    expect(analyse("a:hover::after")).toEqual({ kind: "partial" });
    expect(analyse("a:hover:before")).toEqual({ kind: "partial" });
  });
});

describe("analyse: a group needs :hover in every branch", () => {
  test(":is() and :where() with a branch that has no :hover are partial", () => {
    expect(analyse("x-btn:is(.a:hover, .b)")).toEqual({ kind: "partial" });
    expect(analyse(":where(.a, .b:hover) .x")).toEqual({ kind: "partial" });
    expect(analyse(":is(.a:hover, :is(.b:hover, .c)) .x")).toEqual({ kind: "partial" });
  });
  test("a group where every branch has :hover is read, nested or not", () => {
    expect(analyse("x-btn:is(.a:hover, .b:hover)")).toMatchObject({
      kind: "ok",
      selector: "x-btn:is(.a:is(*), .b:is(*))",
      subject: true,
    });
    expect(analyse(":is(:is(a:hover, b:hover), c:hover)").kind).toBe("ok");
    expect(analyse(".card:is(.a, .b):hover .x").kind).toBe("ok");
  });
  test(":is(:not(:hover), .x:hover) is never read as hovered", () => {
    expect(analyse(":is(:not(:hover), .x:hover)").kind).not.toBe("ok");
  });
});

describe("nestSelectors", () => {
  test("keeps each parent branch apart, so a resting branch stays resting", () => {
    const { selectors } = nestSelectors(["& .x"], [".a", ".b:hover"]);
    expect(selectors).toEqual([":is(.a) .x", ":is(.b:hover) .x"]);
    expect(analyse(selectors[0] as string).kind).toBe("none");
    expect(analyse(selectors[1] as string).kind).toBe("ok");
  });
  test("a parent used inside :is() with a resting branch is partial", () => {
    const { selectors } = nestSelectors([":is(&, .y) .x"], [".b:hover"]);
    expect(analyse(selectors[0] as string).kind).toBe("partial");
  });
  test("reports truncation", () => {
    const parents = Array.from({ length: 60 }, (_, i) => `.p${i}:hover`);
    const out = nestSelectors(["& .x"], parents);
    expect(out.truncated).toBe(true);
    expect(out.selectors.length).toBeLessThan(60);
    expect(nestSelectors(["& .x"], [".a"]).truncated).toBe(false);
  });
});

describe("parseAuthoredBoxShadows", () => {
  test("reads hex, named and function colors", () => {
    expect(parseAuthoredBoxShadows("0 2px 4px #000")?.[0]?.color).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 1,
    });
    expect(parseAuthoredBoxShadows("inset 1px 1px rgb(255 0 0 / .5)")?.[0]).toMatchObject({
      inset: true,
      color: { r: 1, a: 0.5 },
    });
    expect(parseAuthoredBoxShadows("none")).toEqual([]);
  });
  test("refuses what it would have to guess", () => {
    expect(parseAuthoredBoxShadows("0 0 1em #000")).toBeNull();
    expect(parseAuthoredBoxShadows("0 0 2px")).toBeNull(); // currentcolor
    expect(parseAuthoredBoxShadows("0 0 2px currentcolor")).toBeNull();
    expect(parseAuthoredBoxShadows("0 0 calc(1px + 1px) #000")).toBeNull();
  });
});

describe("analyse: focus and disabled", () => {
  test("every disabled form is read, and only for the disabled state", () => {
    for (const sel of [
      ".b:disabled",
      ".b[disabled]",
      ".b[aria-disabled=true]",
      '.b[aria-disabled="true"]',
      ".b[data-disabled]",
      '.b[data-disabled=""]',
      "button[data-disabled='true']",
    ]) {
      expect(analyse(sel, "disabled")).toMatchObject({ kind: "ok", subject: true });
      expect(analyse(sel, "hover").kind).toBe("none");
    }
    expect(analyse('.b[aria-disabled="false"]', "disabled").kind).toBe("none");
    expect(analyse(".b[data-state=open]", "disabled").kind).toBe("none");
  });
  test(":hover:not(:disabled) is a hover, and nothing when read for disabled", () => {
    expect(analyse(".b:hover:not(:disabled)", "hover")).toMatchObject({
      kind: "ok",
      selector: ".b:is(*):not(:disabled)",
    });
    expect(analyse(".b:hover:not(:disabled)", "disabled").kind).toBe("skip");
    expect(analyse(".x:not(:focus-visible)", "focus").kind).toBe("skip");
  });
  test(":focus-visible is the ring; :focus alone is marked plain", () => {
    expect(analyse(".b:focus-visible", "focus")).toMatchObject({
      kind: "ok",
      selector: ".b:is(*)",
      subject: true,
    });
    expect(analyse(".b:focus", "focus")).toMatchObject({ kind: "ok", plainFocus: true });
    expect(analyse(".b:focus-visible svg", "focus")).toMatchObject({
      kind: "ok",
      subject: false,
      scope: ".b:is(*)",
    });
    expect(analyse(".a .b:focus-visible > .c", "focus")).toMatchObject({ scope: ".a .b:is(*)" });
    expect(analyse(".card > .b:focus-visible", "focus")).toMatchObject({ subject: true });
  });
});

describe("normalizeValue", () => {
  test("splits tokens a `)` runs into, and works out calc() of px", () => {
    expect(normalizeValue("0 0 0 calc(3px + 0px)red")).toBe("0 0 0 3px red");
    expect(normalizeValue("calc(2px*1.5) calc((4px - 1px) / 3)")).toBe("3px 1px");
    expect(normalizeValue("color-mix(in oklab,oklch(0.5 0 0)50%,transparent)")).toBe(
      "color-mix(in oklab,oklch(0.5 0 0) 50%,transparent)"
    );
    expect(normalizeValue("calc(0.25rem*2)")).toBeNull();
    expect(normalizeValue("calc(1px/0)")).toBeNull();
    expect(normalizeValue("calc(calc(2px*2) + 1px)")).toBe("5px");
    expect(normalizeValue("-webkit-calc(2px)")).toBeNull();
  });
  test("an empty var() fallback is nothing", () => {
    expect(resolveVars("var(--tw-ring-inset,)0 0 0 1px red", lookup({}))).toBe("0 0 0 1px red");
  });
});

describe("isStateTarget", () => {
  const el = (html: string) => {
    const d = new Window().document.createElement("div");
    d.innerHTML = html;
    return d.firstElementChild as unknown as Element;
  };
  test("controls, links with an href, tabindex and interactive roles take focus", () => {
    expect(isStateTarget(el("<button></button>"))).toBe(true);
    expect(isStateTarget(el('<a href="/x"></a>'))).toBe(true);
    expect(isStateTarget(el("<a></a>"))).toBe(false);
    expect(isStateTarget(el('<div tabindex="-1"></div>'))).toBe(true);
    expect(isStateTarget(el('<div role="tab"></div>'))).toBe(true);
    expect(isStateTarget(el('<div role="region"></div>'))).toBe(false);
    expect(isStateTarget(el("<span></span>"))).toBe(false);
  });
});
