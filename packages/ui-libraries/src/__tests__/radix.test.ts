import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { isRadix, radix, radixComponent } from "../radix";

// Measured on radix-ui.com on 2026-12-11: each page's first demo (the multiple-mode toggle group is the
// Toolbar page's "Text formatting" group), plus the docs site's nav links and the Collapsible and
// NavigationMenu demos as negatives. Text, classes and styles stripped; radix- ids shortened.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "radix.html"), "utf8");

const fixture = new Window().document as unknown as Document;
fixture.body.innerHTML = FIXTURE;

const document = new Window().document as unknown as Document;

afterEach(() => {
  document.body.innerHTML = "";
});

const el = (key: string) => {
  const found = fixture.querySelector(`[data-test="${key}"]`);
  if (!found) throw new Error(`no fixture element ${key}`);
  return found as Element;
};
const name = (key: string) => radixComponent(el(key));
const first = () => document.body.firstElementChild as Element;

test("the adapter is headless and named radix", () => {
  expect(radix.id).toBe("radix");
  expect(radix.label).toBe("Radix");
  expect(radix.headless).toBe(true);
  expect(radix.detect).toBe(isRadix);
  expect(radix.component).toBe(radixComponent);
  expect(radix.themeFromCss).toBeUndefined();
  expect(radix.themeFromCode).toBeUndefined();
});

test("Checkbox", () => {
  expect(name("checkbox")).toEqual({ name: "Checkbox", props: { checked: true } });
  expect(name("checkbox-indicator")).toBeNull();
});

test("Switch", () => {
  expect(name("switch")).toEqual({ name: "Switch", props: {} });
});

test("Radio", () => {
  expect(name("radio-on")).toEqual({ name: "Radio", props: { checked: true } });
  expect(name("radio-off")).toEqual({ name: "Radio", props: {} });
  expect(name("radiogroup")).toBeNull();
});

test("Tab", () => {
  expect(name("tab-on")).toEqual({
    name: "Tab",
    props: { selected: true, orientation: "horizontal" },
  });
  expect(name("tab-off")).toEqual({ name: "Tab", props: { orientation: "horizontal" } });
  expect(name("tabpanel")).toBeNull();
  expect(name("tabs-root")).toBeNull();
});

test("Select", () => {
  expect(name("select")).toEqual({ name: "Select", props: { placeholder: true } });
});

test("Slider", () => {
  expect(name("slider")).toEqual({ name: "Slider", props: { orientation: "horizontal" } });
  expect(name("slider-track")).toBeNull();
  expect(name("slider-range")).toBeNull();
  expect(name("slider-thumb")).toBeNull();
});

test("a container holding a slider is not a Slider", () => {
  const slider = el("slider").outerHTML;
  const rows = {
    "accordion-root": `<div data-orientation="vertical">${slider}</div>`,
    "accordion-item": `<div data-state="open" data-orientation="vertical"><h3 data-orientation="vertical" data-state="open"><button type="button" aria-expanded="true" data-state="open" data-orientation="vertical" data-radix-collection-item=""></button></h3><div data-state="open" role="region" data-orientation="vertical">${slider}</div></div>`,
    "tabs-root": `<div dir="ltr" data-orientation="horizontal"><div role="tablist" aria-orientation="horizontal" data-orientation="horizontal"></div><div data-state="active" data-orientation="horizontal" role="tabpanel">${slider}</div></div>`,
  };
  for (const [key, html] of Object.entries(rows)) {
    document.body.innerHTML = html;
    expect({ key, hit: radixComponent(first())?.name ?? null }).not.toEqual({ key, hit: "Slider" });
    // The slider inside is still one.
    expect(radixComponent(document.querySelector('[data-test="slider"]') as Element)?.name).toBe(
      "Slider"
    );
  }
  document.body.innerHTML = rows["accordion-item"];
  expect(radixComponent(first())?.name).toBe("AccordionItem");
});

test("an invalid checkbox", () => {
  document.body.innerHTML = `<button role="checkbox" data-state="unchecked" aria-invalid="true"></button>`;
  expect(radixComponent(first())).toEqual({ name: "Checkbox", props: { invalid: true } });
});

test("Progress", () => {
  expect(name("progress")).toEqual({ name: "Progress", props: { progressing: true } });
  expect(name("progress-indicator")).toBeNull();
});

test("AccordionItem and AccordionTrigger", () => {
  expect(name("accordion-item-open")).toEqual({
    name: "AccordionItem",
    props: { open: true, orientation: "vertical" },
  });
  expect(name("accordion-trigger-open")).toEqual({
    name: "AccordionTrigger",
    props: { open: true, orientation: "vertical" },
  });
  expect(name("accordion-item-closed")).toEqual({
    name: "AccordionItem",
    props: { orientation: "vertical" },
  });
  expect(name("accordion-trigger-closed")).toEqual({
    name: "AccordionTrigger",
    props: { orientation: "vertical" },
  });
  expect(name("accordion-header")).toBeNull();
  expect(name("accordion-region")).toBeNull();
  expect(name("accordion-root")).toBeNull();
});

test("Toggle and toggle-group items", () => {
  expect(name("toggle")).toEqual({ name: "Toggle", props: {} });
  expect(name("toggle-group-single-on")).toEqual({ name: "Toggle", props: { pressed: true } });
  expect(name("toggle-group-single-off")).toEqual({ name: "Toggle", props: {} });
  expect(name("toggle-group-multiple-item")).toEqual({ name: "Toggle", props: {} });
  expect(name("toggle-group-single")).toBeNull();
  expect(name("toggle-group-multiple")).toBeNull();
});

test("a pressed standalone toggle reports pressed", () => {
  document.body.innerHTML = `<button type="button" aria-pressed="true" data-state="on"></button>`;
  expect(radixComponent(first())).toEqual({ name: "Toggle", props: { pressed: true } });
});

test("negatives: nav links, Collapsible, NavigationMenu, a bare role=checkbox", () => {
  expect(name("nav-link-active")).toBeNull();
  expect(name("nav-link-inactive")).toBeNull();
  expect(name("collapsible-root")).toBeNull();
  expect(name("collapsible-trigger")).toBeNull();
  expect(name("navigation-menu-trigger")).toBeNull();
  expect(name("bare-checkbox")).toBeNull();
});

test("disabled", () => {
  document.body.innerHTML = `<button role="checkbox" data-state="unchecked" data-disabled disabled></button>`;
  expect(radixComponent(first())).toEqual({ name: "Checkbox", props: { disabled: true } });
});

test("the fixture page is Radix", () => {
  expect(isRadix(fixture)).toBe(true);
});

test("radix- references count", () => {
  document.body.innerHTML = `<button aria-controls="radix-:r1:"></button>`.repeat(3);
  expect(isRadix(document)).toBe(true);
});

test("data-state alone is not Radix", () => {
  document.body.innerHTML = `<div data-state="checked"></div>`.repeat(3);
  expect(isRadix(document)).toBe(false);
});

test("an Ark/Zag page is not Radix", () => {
  document.body.innerHTML =
    `<button data-scope="checkbox" data-part="root" data-state="checked" id="checkbox::r1:"></button>`.repeat(
      3
    );
  expect(isRadix(document)).toBe(false);
});

test("known limit: Checkbox, Switch and Progress alone carry no Radix mark", () => {
  // The measured demos, unchanged: their ids (c1, airplane-mode) are the site's own, not radix-.
  document.body.innerHTML = ["checkbox", "switch", "progress"]
    .map((key) => el(key).closest("section")?.outerHTML ?? "")
    .join("")
    .repeat(3);
  for (const key of ["checkbox", "switch", "progress"]) {
    expect(document.querySelector(`[data-test="${key}"]`)).not.toBeNull();
  }
  expect(isRadix(document)).toBe(false);
});

test("three marks are enough, two are not", () => {
  document.body.innerHTML = "<span data-radix-collection-item></span>".repeat(2);
  expect(isRadix(document)).toBe(false);
  document.body.innerHTML = "<span data-radix-collection-item></span>".repeat(3);
  expect(isRadix(document)).toBe(true);
});

test("each kind of reference counts", () => {
  document.body.innerHTML = `<div id="radix-a"></div><label for="radix-b"></label><div aria-labelledby="radix-c"></div>`;
  expect(isRadix(document)).toBe(true);
  document.body.innerHTML = `<div aria-describedby="radix-a"></div><div data-radix-scroll-area-viewport></div><div aria-controls="radix-c"></div>`;
  expect(isRadix(document)).toBe(true);
});

test("the scan stops at 5000 elements", () => {
  document.body.innerHTML =
    "<div></div>".repeat(5000) + "<span data-radix-collection-item></span>".repeat(3);
  expect(isRadix(document)).toBe(false);
  document.body.innerHTML =
    "<div></div>".repeat(4990) + "<span data-radix-collection-item></span>".repeat(3);
  expect(isRadix(document)).toBe(true);
});
