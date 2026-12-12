import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { HEADLESS_ROWS, type HeadlessDialect, headlessComponent } from "../headless";

const document = new Window().document as unknown as Document;

afterEach(() => {
  document.body.innerHTML = "";
});

const TEST: HeadlessDialect = {
  marks: {
    Checkbox: "[data-x-check]",
    Tab: "[data-x-tab]",
    AccordionItem: "[data-x-item]:is([data-x-open],[data-x-closed])",
    Slider: ":has(> [data-x-thumb])",
  },
  states: {
    checked: [{ attr: "data-x-check", equals: "on" }],
    selected: [{ attr: "data-x-on" }],
    open: [{ attr: "data-x-open" }],
  },
};

function read(html: string, dialect: HeadlessDialect = TEST) {
  document.body.innerHTML = html;
  return headlessComponent(document.body.firstElementChild as Element, HEADLESS_ROWS, dialect);
}

test("a row needs its role and its mark", () => {
  expect(read('<span role="checkbox" data-x-check="on"></span>')).toEqual({
    name: "Checkbox",
    props: { checked: true },
  });
  expect(read('<span role="checkbox"></span>')).toBeNull();
  expect(read('<span data-x-check="on"></span>')).toBeNull();
});

test("a state's value must match when equals is given", () => {
  expect(read('<span role="checkbox" data-x-check="off"></span>')).toEqual({
    name: "Checkbox",
    props: {},
  });
});

test("disabled is read from the three standard forms", () => {
  for (const attr of ["disabled", 'aria-disabled="true"', "data-disabled"]) {
    const c = read(`<span role="checkbox" data-x-check="on" ${attr}></span>`);
    expect(c?.props.disabled).toBe(true);
  }
  const c = read('<span role="checkbox" data-x-check="on" aria-disabled="false"></span>');
  expect(c).not.toBeNull();
  expect("disabled" in (c as { props: object }).props).toBe(false);
});

test("orientation is horizontal or vertical only", () => {
  expect(
    read('<button role="tab" data-x-tab data-orientation="vertical"></button>')?.props.orientation
  ).toBe("vertical");
  const c = read('<button role="tab" data-x-tab data-orientation="diagonal"></button>');
  expect(c).not.toBeNull();
  expect("orientation" in (c as { props: object }).props).toBe(false);
});

test("a row without roles matches by its selector alone", () => {
  expect(read("<div data-x-item data-x-open></div>")).toEqual({
    name: "AccordionItem",
    props: { open: true },
  });
  expect(read("<div data-x-item></div>")).toBeNull();
});

test("a child mark through :has", () => {
  expect(read('<div role="group"><span data-x-thumb></span></div>')?.name).toBe("Slider");
});

test("a selector that throws matches nothing and throws nothing", () => {
  const bad: HeadlessDialect = {
    marks: { Checkbox: "[[", Tab: "[data-x-tab]" },
    states: TEST.states,
  };
  expect(read('<span role="checkbox" data-x-check="on"></span>', bad)).toBeNull();
  expect(read('<button role="tab" data-x-tab data-x-on></button>', bad)).toEqual({
    name: "Tab",
    props: { selected: true },
  });
});

test("a row the dialect doesn't mark never matches", () => {
  expect(read('<div role="progressbar"></div>')).toBeNull();
});

test("the table", () => {
  expect(HEADLESS_ROWS.map((r) => r.name)).toEqual([
    "Checkbox",
    "Switch",
    "Radio",
    "Toggle",
    "Tab",
    "Select",
    "Slider",
    "Progress",
    "AccordionItem",
    "AccordionTrigger",
  ]);
});

test("a Toggle row names a pressed element when the dialect marks it", () => {
  const dialect: HeadlessDialect = {
    marks: { Toggle: "[data-x=on],[data-x=off]" },
    states: { pressed: [{ attr: "data-x", equals: "on" }] },
  };
  expect(read('<button data-x="on"></button>', dialect)).toEqual({
    name: "Toggle",
    props: { pressed: true },
  });
  expect(read('<button data-x="off"></button>', dialect)).toEqual({ name: "Toggle", props: {} });
});

test("a Slider root with no role matches when the dialect's mark does", () => {
  const dialect: HeadlessDialect = { marks: { Slider: "span[data-orientation]" }, states: {} };
  expect(read('<span data-orientation="vertical"></span>', dialect)).toEqual({
    name: "Slider",
    props: { orientation: "vertical" },
  });
});
