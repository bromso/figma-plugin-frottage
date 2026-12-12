import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { baseUi, baseUiComponent, isBaseUi } from "../base-ui";

// Measured on base-ui.com on 2026-12-10: each page's first demo (slider-control: the slider page's demo
// that carries data-base-ui-slider-control), text and site classes stripped.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "base-ui.html"), "utf8");

const fixture = new Window().document as unknown as Document;
fixture.body.innerHTML = FIXTURE;

const document = new Window().document as unknown as Document;

afterEach(() => {
  document.body.innerHTML = "";
});

const demo = (section: string) =>
  fixture.querySelector(`section[data-demo="${section}"]`) as Element;
const pick = (section: string, selector: string, index = 0) =>
  demo(section).querySelectorAll(selector)[index] as Element;
const name = (section: string, selector: string, index = 0) =>
  baseUiComponent(pick(section, selector, index));

test("the adapter is headless and named base-ui", () => {
  expect(baseUi.id).toBe("base-ui");
  expect(baseUi.label).toBe("Base UI");
  expect(baseUi.headless).toBe(true);
  expect(baseUi.detect).toBe(isBaseUi);
  expect(baseUi.component).toBe(baseUiComponent);
});

test("each measured widget is named, with its states: Checkbox", () => {
  expect(name("checkbox", '[role="checkbox"]')).toEqual({
    name: "Checkbox",
    props: { checked: true },
  });
  // The indicator inside carries data-checked but no role.
  expect(name("checkbox", '[role="checkbox"] > span')).toBeNull();
});

test("each measured widget is named, with its states: Switch", () => {
  expect(name("switch", '[role="switch"]')).toEqual({ name: "Switch", props: { checked: true } });
});

test("each measured widget is named, with its states: Radio", () => {
  expect(name("radio", '[role="radio"]', 0)).toEqual({ name: "Radio", props: { checked: true } });
  expect(name("radio", '[role="radio"]', 1)).toEqual({ name: "Radio", props: {} });
  expect(name("radio", '[role="radiogroup"]')).toBeNull();
});

test("each measured widget is named, with its states: Tab", () => {
  expect(name("tabs", '[role="tab"]', 0)).toEqual({
    name: "Tab",
    props: { selected: true, orientation: "horizontal" },
  });
  expect(name("tabs", '[role="tab"]', 1)).toEqual({
    name: "Tab",
    props: { orientation: "horizontal" },
  });
  expect(name("tabs-after-click", '[role="tab"]', 0)).toEqual({
    name: "Tab",
    props: { orientation: "horizontal" },
  });
  expect(name("tabs-after-click", '[role="tab"]', 1)).toEqual({
    name: "Tab",
    props: { selected: true, orientation: "horizontal" },
  });
  expect(name("tabs", '[role="tablist"]')).toBeNull();
  expect(name("tabs", '[role="tabpanel"]')).toBeNull();
});

test("each measured widget is named, with its states: Select", () => {
  expect(name("select", '[role="combobox"]')).toEqual({
    name: "Select",
    props: { placeholder: true },
  });
  expect(name("select-after-click", '[role="combobox"]')).toEqual({
    name: "Select",
    props: { open: true, placeholder: true },
  });
  expect(name("select-after-escape", '[role="combobox"]')).toEqual({
    name: "Select",
    props: { placeholder: true },
  });
  // The open trigger's icon carries data-popup-open but no role.
  expect(name("select-after-click", '[role="combobox"] > span[aria-hidden]')).toBeNull();
});

// Measured on base-ui.com and ui.shadcn.com (2026-12-12): a closed Select with a value carries none
// of Base UI's data attributes; a Combobox input adds aria-autocomplete, as Radix's Select trigger does.
test("a closed Select with a value is a Select; a Combobox input and a Radix trigger are not", () => {
  document.body.innerHTML =
    '<button type="button" role="combobox" aria-expanded="false" aria-haspopup="listbox" data-slot="select-trigger" data-size="default" id="value"></button>' +
    '<input type="text" role="combobox" aria-haspopup="listbox" aria-autocomplete="list" id="combo">' +
    '<button type="button" role="combobox" aria-expanded="false" aria-autocomplete="none" data-state="closed" data-placeholder="" id="radix"></button>';
  const at = (id: string) => baseUiComponent(document.getElementById(id) as Element);
  expect(at("value")).toEqual({ name: "Select", props: {} });
  expect(at("combo")).toBeNull();
  expect(at("radix")).toBeNull();
});

// Base UI's trigger is always a button: on a page where Base UI runs beside MUI or Mantine, their
// own Select comboboxes (a div, an input) carry the same role and popup and stay theirs.
test("MUI's and Mantine's Select comboboxes and an open Combobox input are not Base UI's Select", () => {
  document.body.innerHTML =
    '<div class="MuiSelect-select" role="combobox" aria-haspopup="listbox" aria-expanded="false" tabindex="0" id="mui"></div>' +
    '<input class="mantine-Select-input" readonly role="combobox" aria-haspopup="listbox" aria-expanded="false" id="mantine">' +
    '<input type="text" role="combobox" aria-haspopup="listbox" aria-autocomplete="list" data-popup-open="" id="open">' +
    '<button type="button" role="combobox" aria-haspopup="listbox" data-placeholder="" id="trigger"></button>';
  const at = (id: string) => baseUiComponent(document.getElementById(id) as Element);
  expect(at("mui")).toBeNull();
  expect(at("mantine")).toBeNull();
  expect(at("open")).toBeNull();
  // A Combobox whose search box is in its popup has a combobox trigger button: it is a Select.
  expect(at("trigger")).toEqual({ name: "Select", props: { placeholder: true } });
});

test("each measured widget is named, with its states: Slider", () => {
  expect(name("slider", '[role="group"]')).toEqual({
    name: "Slider",
    props: { orientation: "horizontal" },
  });
  expect(name("slider-control", '[role="group"]')).toEqual({
    name: "Slider",
    props: { orientation: "horizontal" },
  });
  expect(name("slider", "[data-index]")).toBeNull();
});

test("each measured widget is named, with its states: Progress", () => {
  expect(name("progress", '[role="progressbar"]')).toEqual({
    name: "Progress",
    props: { progressing: true },
  });
  expect(name("progress", '[role="presentation"]')).toBeNull();
});

test("each measured widget is named, with its states: AccordionItem", () => {
  const item = "[data-orientation] > div[data-index]:not([role])";
  expect(name("accordion", item)).toEqual({
    name: "AccordionItem",
    props: { orientation: "vertical" },
  });
  expect(name("accordion-after-click", item)).toEqual({
    name: "AccordionItem",
    props: { open: true, orientation: "vertical" },
  });
  // The header and the panel carry the same index and state.
  expect(name("accordion", "h3")).toBeNull();
  expect(name("accordion-after-click", '[role="region"]')).toBeNull();
});

test("each measured widget is named, with its states: AccordionTrigger", () => {
  expect(name("accordion", "button")).toEqual({
    name: "AccordionTrigger",
    props: { orientation: "vertical" },
  });
  expect(name("accordion-after-click", "button")).toEqual({
    name: "AccordionTrigger",
    props: { open: true, orientation: "vertical" },
  });
});

test("a Collapsible's open trigger is not an AccordionTrigger", () => {
  // Base UI's Collapsible.Trigger also writes data-panel-open when open.
  document.body.innerHTML = "<button data-panel-open></button>";
  expect(baseUiComponent(document.body.firstElementChild as Element)).toBeNull();
  expect(name("accordion-after-click", "button[data-panel-open]")?.name).toBe("AccordionTrigger");
});

test("a site's own role=checkbox is not Base UI's", () => {
  document.body.innerHTML = `<span role="checkbox" aria-checked="true"></span>`;
  expect(baseUiComponent(document.body.firstElementChild as Element)).toBeNull();
});

test("an item is not its trigger, and a Tab's button is not an AccordionTrigger", () => {
  for (const section of ["accordion", "accordion-after-click"]) {
    for (const el of demo(section).querySelectorAll("div[data-index]:not([role])")) {
      expect(baseUiComponent(el)?.name).toBe("AccordionItem");
    }
  }
  document.body.innerHTML = `<button role="tab" data-activation-direction="none"></button>`;
  expect(baseUiComponent(document.body.firstElementChild as Element)?.name).toBe("Tab");
});

test("the fixture page is Base UI", () => {
  expect(isBaseUi(fixture)).toBe(true);
});

test("two distinctive attributes are not enough", () => {
  document.body.innerHTML = "<span data-unchecked></span>".repeat(2);
  expect(isBaseUi(document)).toBe(false);
  document.body.innerHTML = "<span data-unchecked></span>".repeat(3);
  expect(isBaseUi(document)).toBe(true);
});

test("data-checked alone is not Base UI", () => {
  document.body.innerHTML = "<span data-checked data-disabled></span>".repeat(10);
  expect(isBaseUi(document)).toBe(false);
});

test("a data-base-ui-* attribute counts", () => {
  document.body.innerHTML = "<div data-base-ui-slider-control></div>".repeat(3);
  expect(isBaseUi(document)).toBe(true);
});

test("the scan stops at 5000 elements", () => {
  document.body.innerHTML = "<div></div>".repeat(5000) + "<span data-unchecked></span>".repeat(3);
  expect(isBaseUi(document)).toBe(false);
  document.body.innerHTML = "<div></div>".repeat(4990) + "<span data-unchecked></span>".repeat(3);
  expect(isBaseUi(document)).toBe(true);
});
