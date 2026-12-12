import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { type FlatRow, flatComponent } from "../flat-classes";

const window = new Window();
const el = (className: string, attrs: Record<string, string> = {}): Element => {
  const e = window.document.createElement("div");
  e.className = className;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e as unknown as Element;
};

const rows: FlatRow[] = [
  {
    base: ["w"],
    name: "Widget",
    props: [
      { key: "color", from: ["w-{}"], values: ["red"] },
      { key: "variant", when: ["w-outline-*"], value: "outline" },
      { key: "variant", when: ["w-red"], value: "solid" },
      { key: "disabled", when: ["w-disabled"], value: true },
    ],
  },
  { base: ["x"], name: "Ex", props: [] },
];

test("the first row in table order names an element with two base classes", () => {
  expect(flatComponent(el("x w"), rows)?.name).toBe("Widget");
});

test("a template captures a listed value and ignores an unlisted one", () => {
  expect(flatComponent(el("w w-red"), rows)?.props.color).toBe("red");
  expect(flatComponent(el("w w-blue"), rows)?.props).not.toHaveProperty("color");
});

test("a template scans every class for a listed value, whatever the order", () => {
  expect(flatComponent(el("w w-blue w-red"), rows)?.props.color).toBe("red");
});

test("a wildcard class sets a fixed value, and the first entry to set a key keeps it", () => {
  expect(flatComponent(el("w w-outline-red w-red"), rows)?.props.variant).toBe("outline");
});

test("disabled comes from the class, the attribute or aria-disabled", () => {
  expect(flatComponent(el("w w-disabled"), rows)?.props.disabled).toBe(true);
  expect(flatComponent(el("w", { disabled: "" }), rows)?.props.disabled).toBe(true);
  expect(flatComponent(el("w", { "aria-disabled": "true" }), rows)?.props.disabled).toBe(true);
  expect(flatComponent(el("w"), rows)?.props).not.toHaveProperty("disabled");
});

test("an element no row names is null", () => {
  expect(flatComponent(el("nope"), rows)).toBeNull();
});

test("a fallback sets a key no earlier entry set", () => {
  const rows: FlatRow[] = [
    {
      base: ["w"],
      name: "W",
      props: [
        { key: "color", when: ["w-red"], value: "red" },
        { key: "color", fallback: "plain" },
      ],
    },
  ];
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = '<div class="w w-red"></div>';
  expect(flatComponent(doc.body.firstElementChild as Element, rows)?.props.color).toBe("red");
  doc.body.innerHTML = '<div class="w"></div>';
  expect(flatComponent(doc.body.firstElementChild as Element, rows)?.props.color).toBe("plain");
});

test("attribute presence sets a state", () => {
  const rows: FlatRow[] = [
    { base: ["x"], name: "X", props: [{ key: "selected", attr: "data-selected" }] },
  ];
  expect(flatComponent(el("x", { "data-selected": "" }), rows)?.props).toEqual({ selected: true });
  expect(flatComponent(el("x"), rows)?.props).toEqual({});
});

test("attribute value must equal when given", () => {
  const rows: FlatRow[] = [
    {
      base: ["x"],
      name: "X",
      props: [
        { key: "checked", attr: "data-state", equals: "checked" },
        { key: "checked", attr: "data-checked" },
      ],
    },
  ];
  expect(flatComponent(el("x", { "data-state": "checked" }), rows)?.props).toEqual({
    checked: true,
  });
  expect(flatComponent(el("x", { "data-state": "unchecked" }), rows)?.props).toEqual({});
  expect(flatComponent(el("x", { "data-checked": "" }), rows)?.props).toEqual({ checked: true });
});

test("data-disabled counts as disabled", () => {
  const rows: FlatRow[] = [
    {
      base: ["x"],
      name: "X",
      props: [{ key: "disabled", when: ["never"], value: true }],
    },
  ];
  expect(flatComponent(el("x", { "data-disabled": "" }), rows)?.props).toEqual({ disabled: true });
});

const attrRows = (empty?: string): FlatRow[] => [
  {
    base: ["a"],
    name: "A",
    props: [{ key: "color", attrValue: "data-accent-color", ...(empty ? { empty } : {}) }],
  },
];

test("attrValue reads the value", () => {
  expect(flatComponent(el("a", { "data-accent-color": "jade" }), attrRows())?.props.color).toBe(
    "jade"
  );
});

test("attrValue uses empty for an empty value", () => {
  expect(flatComponent(el("a", { "data-accent-color": "" }), attrRows("accent"))?.props.color).toBe(
    "accent"
  );
});

test("attrValue without empty skips an empty value", () => {
  expect(flatComponent(el("a", { "data-accent-color": "" }), attrRows())?.props).not.toHaveProperty(
    "color"
  );
});

test("attrValue skips an absent attribute", () => {
  expect(flatComponent(el("a"), attrRows("accent"))?.props).not.toHaveProperty("color");
});

test("attrValue skips a value over MAX_LIBRARY_TEXT", () => {
  expect(
    flatComponent(el("a", { "data-accent-color": "x".repeat(61) }), attrRows())?.props
  ).not.toHaveProperty("color");
});
