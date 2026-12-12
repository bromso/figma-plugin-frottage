import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_LIBRARY_COLORS } from "@repo/capture-schema/component-rules";
import { Window } from "happy-dom";
import {
  HEROUI_PRIMITIVES,
  heroui,
  herouiCodeComponent,
  herouiCodeProps,
  herouiThemeElement,
  herouiThemeFromCss,
  isHeroUI,
} from "../heroui";

// Measured on v2.heroui.com on 2026-12-11 (production build): the opening tag of up to four samples
// per row, data-* and aria attributes as measured, classes and children cut; the fiber chains below
// are the measured ones (nearest first), trimmed to the fibers that matter.
// Derived from measured rows (not measured on their own): the loading Button (data-loading="true"
// added), the Button rendered as an `a`, the indeterminate Checkbox, the open
// AccordionItem (data-open="true") and the vertical Slider. Built inline, not measured: the
// wrong-tag elements, the NextUI and site-wrapper chains, and the detection and theme pages.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "heroui.html"), "utf8");

const page = (html: string, style?: string) => {
  const doc = new Window().document as unknown as Document;
  if (style) doc.documentElement.setAttribute("style", style);
  doc.body.innerHTML = html;
  return doc;
};
const fixture = page(FIXTURE);
const el = (key: string) => {
  const found = fixture.querySelector(`[data-test="${key}"]`);
  if (!found) throw new Error(`no fixture element ${key}`);
  return found as Element;
};
const f = (name: string, props: object = {}) => ({ name: `HeroUI.${name}`, props });
const site = (name: string, props: object = {}) => ({ name, props });
const APP = [site("App"), site("rW"), site("rK")];
type Fiber = { name: string; props: object };
const named = (key: string, fibers: Fiber[]) => herouiCodeComponent(fibers, el(key));
const both = (key: string, fibers: Fiber[]) => {
  const found = named(key, fibers);
  return found && { ...found, code: herouiCodeProps(found.name, fibers) };
};

test("the adapter is named heroui and wires its parts", () => {
  expect(heroui.id).toBe("heroui");
  expect(heroui.label).toBe("HeroUI");
  expect(heroui.detect).toBe(isHeroUI);
  expect(heroui.component(el("button-1"))).toBeNull();
  expect(heroui.codeComponent).toBe(herouiCodeComponent);
  expect(heroui.codeProps).toBe(herouiCodeProps);
  expect(heroui.primitives).toBe(HEROUI_PRIMITIVES);
  expect(heroui.themeFromCss).toBe(herouiThemeFromCss);
  expect(heroui.themeElement).toBe(herouiThemeElement);
  expect(herouiThemeElement(fixture)).toBe(fixture.documentElement);
  expect(heroui.headless).toBeUndefined();
  expect(HEROUI_PRIMITIVES).toEqual(["HeroUI.*", "NextUI.*"]);
});

// One test per row.

test("Button: props from its fiber, loading and disabled from attributes", () => {
  const chain = [f("Button", { radius: "full", size: "sm", variant: "flat" }), f("PopoverTrigger")];
  expect(both("button-1", chain)).toEqual({
    name: "Button",
    props: {},
    code: { variant: "flat", size: "sm", color: "default", radius: "full" },
  });
  expect(
    named("button-loading", [f("Button", { variant: "bordered", size: "sm", color: "primary" })])
  ).toEqual({ name: "Button", props: { loading: true } });
  expect(
    both("button-3", [f("Button", { size: "sm", variant: "light", isIconOnly: true })])
  ).toEqual({
    name: "Button",
    props: {},
    code: { variant: "light", size: "sm", color: "default", iconOnly: true },
  });
  expect(named("button-anchor", [f("Button")])).toEqual({ name: "Button", props: {} });
});

test("Chip: props from its fiber, disabled from its fiber's isDisabled", () => {
  expect(both("chip-1", [f("Chip", { color: "default", size: "sm", variant: "flat" })])).toEqual({
    name: "Chip",
    props: {},
    code: { variant: "flat", size: "sm", color: "default", radius: "full" },
  });
  expect(named("chip-4", [f("Chip", { isDisabled: true, color: "primary" }), ...APP])).toEqual({
    name: "Chip",
    props: { disabled: true },
  });
});

test("Tab: selected from data-selected, no variant, color or size", () => {
  const chain = [f("Tab"), site("P"), site("X")];
  expect(both("tab-1", chain)).toEqual({ name: "Tab", props: { selected: true }, code: {} });
  expect(named("tab-2", chain)).toEqual({ name: "Tab", props: {} });
});

test("Spinner: its own colour, not the Button's around it", () => {
  const chain = [f("Spinner", { color: "current", size: "sm" }), f("Button", { color: "primary" })];
  expect(both("spinner-1", chain)).toEqual({
    name: "Spinner",
    props: {},
    code: { size: "sm", color: "current" },
  });
});

test("Avatar: size, bordered and its fiber's isDisabled", () => {
  expect(both("avatar-2", [f("Avatar", { size: "sm" }), f("Chip", { variant: "flat" })])).toEqual({
    name: "Avatar",
    props: {},
    code: { size: "sm", color: "default", radius: "full" },
  });
  const chain = [f("Avatar", { isBordered: true, isDisabled: true })];
  expect(both("avatar-1", chain)).toEqual({
    name: "Avatar",
    props: { disabled: true },
    code: { size: "md", color: "default", radius: "full", bordered: true },
  });
});

test("Badge: colour and size from its fiber", () => {
  expect(both("badge-2", [f("Badge", { color: "primary", size: "sm" }), ...APP])).toEqual({
    name: "Badge",
    props: {},
    code: { variant: "solid", size: "sm", color: "primary" },
  });
});

test("Switch: checked and disabled", () => {
  expect(named("switch-1", [f("Switch", { isSelected: true })])).toEqual({
    name: "Switch",
    props: { checked: true },
  });
  expect(both("switch-3", [f("Switch", { isDisabled: true })])).toEqual({
    name: "Switch",
    props: { disabled: true, checked: true },
    code: { size: "md", color: "primary" },
  });
});

test("Checkbox: checked, disabled and indeterminate", () => {
  expect(named("checkbox-1", [f("Checkbox"), ...APP])).toEqual({
    name: "Checkbox",
    props: { checked: true },
  });
  expect(named("checkbox-2", [f("Checkbox", { isDisabled: true })])).toEqual({
    name: "Checkbox",
    props: { disabled: true },
  });
  expect(named("checkbox-indeterminate", [f("Checkbox")])).toEqual({
    name: "Checkbox",
    props: { indeterminate: true },
  });
  expect(herouiCodeProps("Checkbox", [f("Checkbox"), f("CheckboxGroup", { size: "lg" })])).toEqual({
    size: "lg",
    color: "primary",
  });
});

test("Radio: checked, disabled and invalid; colour from its RadioGroup", () => {
  expect(named("radio-1", [f("Radio"), f("RadioGroup")])).toEqual({ name: "Radio", props: {} });
  expect(named("radio-2", [f("Radio"), f("RadioGroup", { isDisabled: true })])).toEqual({
    name: "Radio",
    props: { disabled: true },
  });
  expect(both("radio-3", [f("Radio"), f("RadioGroup", { color: "secondary" })])).toEqual({
    name: "Radio",
    props: { checked: true },
    code: { size: "md", color: "secondary" },
  });
  expect(named("radio-4", [f("Radio"), f("RadioGroup", { isInvalid: true })])).toEqual({
    name: "Radio",
    props: { invalid: true },
  });
});

test("Input, Textarea, NumberInput and InputOtp: the base div, disabled", () => {
  const field = { variant: "flat", size: "md", color: "default" };
  expect(both("input-1", [f("Input"), ...APP])).toEqual({ name: "Input", props: {}, code: field });
  expect(named("input-3", [f("Input", { isDisabled: true })])).toEqual({
    name: "Input",
    props: { disabled: true },
  });
  expect(both("input-4", [f("Input", { isReadOnly: true, variant: "bordered" })])?.code).toEqual({
    ...field,
    variant: "bordered",
  });
  expect(named("textarea-2", [f("Textarea", { isDisabled: true })])).toEqual({
    name: "Textarea",
    props: { disabled: true },
  });
  expect(both("number-input-3", [f("NumberInput", { variant: "bordered" })])).toEqual({
    name: "NumberInput",
    props: {},
    code: { ...field, variant: "bordered" },
  });
  expect(named("input-otp-2", [f("InputOtp", { isDisabled: true })])).toEqual({
    name: "InputOtp",
    props: { disabled: true },
  });
});

test("Card: a div or a pressable button, radius from its fiber", () => {
  expect(both("card-2", [f("Card", { isFooterBlurred: true, radius: "lg" })])).toEqual({
    name: "Card",
    props: {},
    code: { radius: "lg" },
  });
  expect(named("card-4", [f("Card", { isPressable: true, isDisabled: true })])).toEqual({
    name: "Card",
    props: { disabled: true },
  });
});

test("PaginationItem: selected from data-active, prev and next too; props from Pagination", () => {
  const chain = (props: object = {}) => [f("PaginationItem", props), f("Pagination")];
  expect(both("pagination-item-1", chain({ isActive: true }))).toEqual({
    name: "PaginationItem",
    props: { selected: true },
    code: { variant: "flat", size: "md", color: "primary" },
  });
  expect(named("pagination-item-2", chain({ isActive: false }))).toEqual({
    name: "PaginationItem",
    props: {},
  });
  expect(named("pagination-item-4", chain({ isDisabled: true }))).toEqual({
    name: "PaginationItem",
    props: { disabled: true },
  });
  const grouped = [f("PaginationItem"), f("Pagination", { variant: "bordered", color: "danger" })];
  expect(herouiCodeProps("PaginationItem", grouped)).toEqual({
    variant: "bordered",
    size: "md",
    color: "danger",
  });
});

test("Slider: orientation from data-orientation", () => {
  expect(both("slider-3", [f("Slider", { size: "sm" })])).toEqual({
    name: "Slider",
    props: { orientation: "horizontal" },
    code: { size: "sm", color: "primary" },
  });
  expect(named("slider-vertical", [f("Slider")])).toEqual({
    name: "Slider",
    props: { orientation: "vertical" },
  });
});

test("Progress: size and striped", () => {
  expect(both("progress-4", [f("Progress", { size: "lg", isStriped: true })])).toEqual({
    name: "Progress",
    props: {},
    code: { size: "lg", color: "primary", radius: "full", striped: true },
  });
});

test("Alert: colour from its fiber", () => {
  expect(both("alert-3", [f("Alert", { color: "primary" })])).toEqual({
    name: "Alert",
    props: {},
    code: { variant: "flat", color: "primary", radius: "md" },
  });
});

test("AccordionItem: open from data-open; variant from its Accordion", () => {
  const chain = [f("AccordionItem", { isCompact: false }), site("d"), f("Accordion")];
  expect(both("accordion-item-1", chain)).toEqual({
    name: "AccordionItem",
    props: {},
    code: { variant: "light" },
  });
  expect(named("accordion-item-open", chain)).toEqual({
    name: "AccordionItem",
    props: { open: true },
  });
  const shadow = [f("AccordionItem"), site("d"), f("Accordion", { variant: "shadow" })];
  expect(herouiCodeProps("AccordionItem", shadow)).toEqual({ variant: "shadow" });
});

// Cut to keep the probe within its budget: Snippet, Kbd and ListboxItem are no rows.

test("Snippet, Kbd and ListboxItem fibers name nothing", () => {
  const cut = page('<div id="s"></div><kbd id="k"></kbd><li id="l"></li>');
  const at = (id: string) => cut.getElementById(id) as Element;
  expect(herouiCodeComponent([f("Snippet", { size: "sm" })], at("s"))).toBeNull();
  expect(herouiCodeComponent([f("Kbd")], at("k"))).toBeNull();
  expect(herouiCodeComponent([f("ListboxItem", { color: "danger" })], at("l"))).toBeNull();
  expect(herouiCodeProps("ListboxItem", [f("ListboxItem")])).toBeUndefined();
});

// Code names.

test("NextUI.Button names a Button the same way", () => {
  const chain = [{ name: "NextUI.Button", props: { color: "primary" } }];
  expect(both("button-2", chain)).toEqual({
    name: "Button",
    props: {},
    code: { variant: "solid", size: "md", color: "primary" },
  });
});

test("a site wrapper above the HeroUI fiber keeps the HeroUI name", () => {
  expect(named("button-2", [f("Button"), site("BuyButton")])).toEqual({
    name: "Button",
    props: {},
  });
});

test("a site component inside a HeroUI one is not named after it", () => {
  expect(named("card-1", [site("MySection"), f("Card")])).toBeNull();
  expect(named("button-2", [site("BuyButton"), f("Button")])).toBeNull();
});

test("Review Focus 3: a Tooltip fiber, or a Button fiber on a div, gives no name", () => {
  expect(named("button-4", [f("Tooltip"), f("Button")])).toBeNull();
  expect(named("chip-2", [f("Button"), f("Chip")])).toBeNull();
  expect(named("chip-1", [f("PopoverTrigger"), f("Button")])).toBeNull();
  expect(named("chip-1", [site("App")])).toBeNull();
  expect(named("chip-1", [])).toBeNull();
  expect(named("chip-1", [f("constructor")])).toBeNull();
});

// herouiCodeProps.

test("codeProps: Button with colour, radius and icon-only, defaults for the rest", () => {
  const chain = [f("Button", { color: "danger", radius: "full", isIconOnly: true })];
  expect(herouiCodeProps("Button", chain)).toEqual({
    color: "danger",
    radius: "full",
    iconOnly: true,
    variant: "solid",
    size: "md",
  });
});

test("codeProps: Radio with an empty own fiber takes its RadioGroup's colour", () => {
  const props = herouiCodeProps("Radio", [f("Radio"), f("RadioGroup", { color: "warning" })]);
  expect(props?.color).toBe("warning");
});

test("codeProps: Tab gives no variant, color or size", () => {
  const props = herouiCodeProps("Tab", [f("Tab", { variant: "solid", color: "primary" }), f("X")]);
  expect(props).toEqual({});
});

test("codeProps: a value Tracer can't keep leaves the key out", () => {
  const props = herouiCodeProps("Button", [f("Button", { color: "var(--x)", size: { a: 1 } })]);
  expect(props).toEqual({ variant: "solid" });
  expect(props).not.toHaveProperty("color");
});

test("codeProps: an unknown name or a missing own fiber gives undefined", () => {
  expect(herouiCodeProps("Tooltip", [f("Tooltip")])).toBeUndefined();
  expect(herouiCodeProps("constructor", [f("Button")])).toBeUndefined();
  expect(herouiCodeProps("Button", [f("Chip")])).toBeUndefined();
});

// Detection.

const PRIMARY = "--heroui-primary: 212.02 100% 46.67%";
const taps = (n: number) =>
  Array.from({ length: n }, () => '<button class="a tap-highlight-transparent"></button>').join("");

test("detection: the variables plus 3 tap-highlight-transparent elements", () => {
  expect(isHeroUI(page(taps(3), PRIMARY))).toBe(true);
});

test("detection: the variables plus 2 are not enough", () => {
  expect(isHeroUI(page(taps(2), PRIMARY))).toBe(false);
});

test("detection: 3 such elements without the variables are not enough", () => {
  expect(isHeroUI(page(taps(3)))).toBe(false);
  expect(isHeroUI(page(taps(3), "--heroui-primary: 12px"))).toBe(false);
});

test("detection: --nextui-primary counts too", () => {
  expect(isHeroUI(page(taps(3), "--nextui-primary: 212.02 100% 46.67%"))).toBe(true);
});

test("Review Focus 4: a theme-only page with Radix markers is not HeroUI", () => {
  const radix =
    '<div data-radix-popper-content-wrapper=""></div><button data-state="open"></button>';
  expect(isHeroUI(page(radix + taps(2), PRIMARY))).toBe(false);
});

// Theme.

const isColor = (v: string) => /^hsl\(/.test(v);
const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];
const scale = (prefix: string, name: string) =>
  Object.fromEntries(STEPS.map((s, i) => [`--${prefix}-${name}-${s}`, `${i * 10} 50% 50%`]));

test("theme: HSL components become hsl() colours, semantic and scales", () => {
  const props = {
    "--heroui-primary": "212.02 100% 46.67%",
    "--heroui-primary-foreground": "0 0% 100%",
    "--heroui-background": "0 0% 100%",
    ...scale("heroui", "primary"),
  };
  const theme = herouiThemeFromCss(props, isColor);
  expect(theme?.library).toBe("heroui");
  expect(theme?.label).toBe("HeroUI");
  const colors = theme?.colors ?? [];
  expect(colors.find((c) => c.name === "color/primary")).toEqual({
    name: "color/primary",
    kind: "semantic",
    light: "hsl(212.02 100% 46.67%)",
  });
  expect(colors.find((c) => c.name === "color/primary-foreground")?.light).toBe("hsl(0 0% 100%)");
  expect(colors.find((c) => c.name === "primary/500")).toEqual({
    name: "primary/500",
    kind: "scale",
    light: "hsl(50 50% 50%)",
  });
});

test("theme: only whole scales, never past the cap", () => {
  const props: Record<string, string> = { "--heroui-primary": "212 100% 46%" };
  for (const n of [
    "default",
    "primary",
    "secondary",
    "success",
    "warning",
    "danger",
    "foreground",
  ]) {
    Object.assign(props, scale("heroui", n));
  }
  for (let i = 0; i < 40; i++) Object.assign(props, scale("heroui", `custom${i}`));
  delete props["--heroui-warning-300"];
  const colors = herouiThemeFromCss(props, isColor)?.colors ?? [];
  expect(colors.length).toBeLessThanOrEqual(MAX_LIBRARY_COLORS);
  const scales = new Map<string, number>();
  for (const c of colors.filter((c) => c.kind === "scale")) {
    const name = c.name.split("/")[0];
    scales.set(name, (scales.get(name) ?? 0) + 1);
  }
  for (const count of scales.values()) expect(count).toBe(10);
  expect([...scales.keys()]).toEqual([
    "default",
    "primary",
    "secondary",
    "success",
    "danger",
    "foreground",
  ]);
});

test("Review Focus 5: non-colour variables never enter the palette", () => {
  const props = {
    "--heroui-primary": "212.02 100% 46.67%",
    "--heroui-radius-medium": "12px",
    "--heroui-disabled-opacity": ".5",
    "--heroui-font-size-small": "0.875rem",
    "--heroui-focus": "12px",
    "--heroui-divider": "var(--x)",
  };
  const colors = herouiThemeFromCss(props, () => true)?.colors ?? [];
  expect(colors.map((c) => c.name)).toEqual(["color/primary"]);
  expect(colors.every((c) => c.light.startsWith("hsl("))).toBe(true);
});

test("theme: a NextUI page reads --nextui-*", () => {
  const props = { "--nextui-primary": "212 100% 46%", "--nextui-background": "0 0% 100%" };
  const theme = herouiThemeFromCss(props, isColor);
  expect(theme?.colors.map((c) => c.name)).toEqual(["color/background", "color/primary"]);
});

test("theme: one prefix per page, HeroUI first", () => {
  const props = { "--heroui-primary": "1 1% 1%", "--nextui-background": "0 0% 100%" };
  expect(herouiThemeFromCss(props, isColor)?.colors.map((c) => c.name)).toEqual(["color/primary"]);
});

// The prefix is chosen as detection chooses it: by which primary is HSL, not which is set.
test("theme: a --heroui-primary that is no HSL leaves the palette to --nextui-*", () => {
  const props = {
    "--heroui-primary": "12px",
    "--heroui-background": "0 0% 0%",
    "--nextui-primary": "212 100% 46%",
    "--nextui-background": "0 0% 100%",
  };
  const theme = herouiThemeFromCss(props, isColor);
  expect(theme?.colors).toEqual([
    { name: "color/background", kind: "semantic", light: "hsl(0 0% 100%)" },
    { name: "color/primary", kind: "semantic", light: "hsl(212 100% 46%)" },
  ]);
});

test("theme: without either prefix's primary the result is null", () => {
  expect(herouiThemeFromCss({ "--heroui-background": "0 0% 100%" }, isColor)).toBeNull();
  expect(herouiThemeFromCss({ "--heroui-primary": "12px" }, isColor)).toBeNull();
  expect(herouiThemeFromCss({}, isColor)).toBeNull();
});
