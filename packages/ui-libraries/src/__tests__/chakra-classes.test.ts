import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { chakraComponent } from "../chakra/classes";
import { isChakra } from "../chakra/detect";

const document = new Window().document as unknown as Document;

afterEach(() => {
  document.body.innerHTML = "";
});

function read(cls: string, attrs = "") {
  document.body.innerHTML = `<div class="${cls}" ${attrs}></div>`;
  return chakraComponent(document.body.firstElementChild as Element);
}
const many = (cls: string, n: number) => `<div class="${cls}"></div>`.repeat(n);

// Each state: the attribute snippets that turn it on.
const DISABLED = ["disabled", 'data-disabled=""', 'aria-disabled="true"'];
const INVALID = ['data-invalid=""', 'aria-invalid="true"'];
const CHECKED = ['data-state="checked"', 'data-checked=""'];
const OPEN = ['data-state="open"'];
const SELECTED = ['data-selected=""', 'aria-selected="true"'];

const ROWS: { name: string; base: string[]; states: Record<string, string[]> }[] = [
  {
    name: "Button",
    base: ["chakra-button"],
    states: { disabled: DISABLED, loading: ['data-loading=""'] },
  },
  { name: "Badge", base: ["chakra-badge"], states: {} },
  { name: "Tag", base: ["chakra-tag__root", "chakra-tag"], states: {} },
  { name: "Alert", base: ["chakra-alert__root", "chakra-alert"], states: {} },
  { name: "Card", base: ["chakra-card__root", "chakra-card"], states: {} },
  { name: "Avatar", base: ["chakra-avatar__root", "chakra-avatar"], states: {} },
  { name: "Input", base: ["chakra-input"], states: { invalid: INVALID, disabled: DISABLED } },
  { name: "Textarea", base: ["chakra-textarea"], states: { invalid: INVALID, disabled: DISABLED } },
  {
    name: "Select",
    base: ["chakra-native-select__root", "chakra-select"],
    states: { invalid: INVALID, disabled: DISABLED },
  },
  {
    name: "SelectTrigger",
    base: ["chakra-select__trigger"],
    states: { open: OPEN, invalid: INVALID, disabled: DISABLED },
  },
  {
    name: "Checkbox",
    base: ["chakra-checkbox__root", "chakra-checkbox"],
    states: { checked: CHECKED, disabled: DISABLED, invalid: INVALID },
  },
  {
    name: "Radio",
    base: ["chakra-radio-group__item", "chakra-radio"],
    states: { checked: CHECKED, disabled: DISABLED },
  },
  {
    name: "Switch",
    base: ["chakra-switch__root", "chakra-switch"],
    states: { checked: CHECKED, disabled: DISABLED },
  },
  {
    name: "Tab",
    base: ["chakra-tabs__trigger", "chakra-tabs__tab"],
    states: { selected: SELECTED, disabled: DISABLED },
  },
  {
    name: "SegmentItem",
    base: ["chakra-segment-group__item"],
    states: { checked: CHECKED, disabled: DISABLED },
  },
  {
    name: "MenuItem",
    base: ["chakra-menu__item", "chakra-menu__menuitem"],
    states: { disabled: DISABLED, highlighted: ['data-highlighted=""'] },
  },
  { name: "AccordionItem", base: ["chakra-accordion__item"], states: { open: OPEN } },
  { name: "Progress", base: ["chakra-progress__root", "chakra-progress"], states: {} },
  { name: "Spinner", base: ["chakra-spinner"], states: {} },
  {
    name: "BreadcrumbItem",
    base: ["chakra-breadcrumb__item", "chakra-breadcrumb__list-item"],
    states: {},
  },
  { name: "Link", base: ["chakra-link"], states: {} },
];

for (const row of ROWS) {
  for (const base of row.base) {
    test(`${base} is ${row.name}, with each state on and off`, () => {
      expect(read(base)).toEqual({ name: row.name, props: {} });
      for (const [key, attrs] of Object.entries(row.states)) {
        for (const attr of attrs) {
          expect(read(base, attr)).toEqual({ name: row.name, props: { [key]: true } });
        }
      }
    });
  }
}

test("a state attribute with another value leaves the state off", () => {
  expect(read("chakra-checkbox__root", 'data-state="unchecked"')?.props).toEqual({});
  expect(read("chakra-select__trigger", 'data-state="closed"')?.props).toEqual({});
  expect(read("chakra-input", 'aria-invalid="false"')?.props).toEqual({});
  expect(read("chakra-tabs__trigger", 'aria-selected="false"')?.props).toEqual({});
});

test("states a row does not list are not read", () => {
  expect(read("chakra-badge", 'disabled data-state="checked"')?.props).toEqual({});
});

test("priority: a button styled as a link, or a menu trigger, is a Button", () => {
  expect(read("chakra-link chakra-button")?.name).toBe("Button");
  expect(read("chakra-button chakra-menu__trigger")?.name).toBe("Button");
});

test("layout classes are not components", () => {
  expect(read("chakra-stack")).toBeNull();
});

test("three Chakra elements make a Chakra page; two do not", () => {
  document.body.innerHTML = "<div>plain</div>";
  expect(isChakra(document)).toBe(false);
  document.body.innerHTML = many("chakra-button", 2) + many("chakra-stack", 3);
  expect(isChakra(document)).toBe(false);
  document.body.innerHTML = many("chakra-button", 2) + many("chakra-card__root", 1);
  expect(isChakra(document)).toBe(true);
});
