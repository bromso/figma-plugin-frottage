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
