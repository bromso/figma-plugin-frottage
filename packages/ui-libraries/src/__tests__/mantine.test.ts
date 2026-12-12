import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_LIBRARY_COLORS } from "@repo/capture-schema/component-rules";
import { Window } from "happy-dom";
import {
  isMantine,
  MANTINE_PRIMITIVES,
  mantine,
  mantineCodeProps,
  mantineComponent,
  mantineThemeFromCss,
} from "../mantine";

// Measured on mantine.dev on 2026-12-11 (production build): real markup for every table row, trimmed
// (SVGs emptied, long text and repeated children cut), classes and data-* attributes as measured.
// Derived from measured rows (not measured on their own): the loading Button (data-loading="true"
// added) and the disabled Button (data-disabled="true" and disabled="" added, as the measured
// disabled Pagination control carries them). Built inline in the tests, not measured: the
// Tabs-list, building-block-only and InputClearButton elements and the Mantine 6-like page.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "mantine.html"), "utf8");

const page = (html: string, scheme?: string) => {
  const doc = new Window().document as unknown as Document;
  if (scheme) doc.documentElement.setAttribute("data-mantine-color-scheme", scheme);
  doc.body.innerHTML = html;
  return doc;
};
const fixture = page(FIXTURE, "light");
const el = (key: string) => {
  const found = fixture.querySelector(`[data-test="${key}"]`);
  if (!found) throw new Error(`no fixture element ${key}`);
  return found as Element;
};
const name = (key: string) => mantineComponent(el(key));
const inline = (html: string) => page(html).body.firstElementChild as Element;

test("the adapter is named mantine and wires its parts", () => {
  expect(mantine.id).toBe("mantine");
  expect(mantine.label).toBe("Mantine");
  expect(mantine.detect).toBe(isMantine);
  expect(mantine.component).toBe(mantineComponent);
  expect(mantine.codeProps).toBe(mantineCodeProps);
  expect(mantine.primitives).toBe(MANTINE_PRIMITIVES);
  expect(mantine.themeFromCss).toBe(mantineThemeFromCss);
  expect(mantine.themeElement).toBeUndefined();
  expect(mantine.headless).toBeUndefined();
  expect(MANTINE_PRIMITIVES).toEqual(["@mantine/*"]);
});

// One test per fixture row.

test("Button: variant, size, loading and disabled", () => {
  expect(name("button")).toEqual({ name: "Button", props: { variant: "filled", size: "sm" } });
  expect(name("button-default")).toEqual({ name: "Button", props: { variant: "default" } });
  expect(name("button-block")).toEqual({ name: "Button", props: {} });
  expect(name("button-loading")).toEqual({
    name: "Button",
    props: { variant: "filled", size: "sm", loading: true },
  });
  expect(name("button-disabled")).toEqual({
    name: "Button",
    props: { variant: "filled", size: "sm", disabled: true },
  });
});

test("ActionIcon: variant and size", () => {
  expect(name("action-icon")).toEqual({
    name: "ActionIcon",
    props: { variant: "filled", size: "md" },
  });
});

test("CloseButton: variant and size", () => {
  expect(name("close-button")).toEqual({
    name: "CloseButton",
    props: { variant: "subtle", size: "md" },
  });
  expect(name("alert-close")).toEqual({ name: "CloseButton", props: { variant: "transparent" } });
  expect(name("notification-close")).toEqual({
    name: "CloseButton",
    props: { variant: "subtle" },
  });
});

test("Badge: variant, size and circle", () => {
  expect(name("badge")).toEqual({ name: "Badge", props: { variant: "filled", size: "md" } });
  expect(name("badge-circle")).toEqual({ name: "Badge", props: { size: "xs", circle: true } });
  expect(name("badge-plain")).toEqual({ name: "Badge", props: {} });
});

test("Checkbox: checked from data-checked", () => {
  expect(name("checkbox")).toEqual({
    name: "Checkbox",
    props: { variant: "filled", checked: true },
  });
  expect(name("checkbox-off")).toEqual({ name: "Checkbox", props: { variant: "filled" } });
});

test("Radio: checked from data-checked", () => {
  expect(name("radio")).toEqual({
    name: "Radio",
    props: { variant: "filled", size: "sm", checked: true },
  });
  expect(name("radio-off")).toEqual({ name: "Radio", props: {} });
});

test("Switch: data-checked=false gives no checked key", () => {
  expect(name("switch")).toEqual({ name: "Switch", props: { checked: true } });
  expect(name("switch-off")).toEqual({ name: "Switch", props: {} });
  expect(name("switch-size")).toEqual({ name: "Switch", props: { size: "sm" } });
});

test("Chip: variant and size", () => {
  expect(name("chip")).toEqual({ name: "Chip", props: { variant: "filled", size: "sm" } });
});

test("inputs: named by their own root class, with variant and size", () => {
  expect(name("text-input")).toEqual({
    name: "TextInput",
    props: { variant: "default", size: "sm" },
  });
  expect(name("textarea")).toEqual({ name: "Textarea", props: { size: "sm" } });
  expect(name("select")).toEqual({ name: "Select", props: { variant: "default", size: "sm" } });
  expect(name("password-input")).toEqual({
    name: "PasswordInput",
    props: { variant: "default", size: "sm" },
  });
  expect(name("number-input")).toEqual({ name: "NumberInput", props: { size: "sm" } });
  expect(name("native-select")).toEqual({
    name: "NativeSelect",
    props: { variant: "default", size: "sm" },
  });
});

test("Tab: active is selected, with variant and orientation", () => {
  expect(name("tab")).toEqual({
    name: "Tab",
    props: { variant: "pills", selected: true, orientation: "horizontal" },
  });
  expect(name("tab-inactive")).toEqual({
    name: "Tab",
    props: { variant: "pills", orientation: "horizontal" },
  });
});

test("SegmentedControl and its items", () => {
  expect(name("segmented-control")).toEqual({
    name: "SegmentedControl",
    props: { size: "sm", orientation: "horizontal" },
  });
  expect(name("segmented-item")).toEqual({
    name: "SegmentedControlItem",
    props: { selected: true, orientation: "horizontal" },
  });
  expect(name("segmented-item-off")).toEqual({
    name: "SegmentedControlItem",
    props: { orientation: "horizontal" },
  });
});

test("Slider and RangeSlider: size and orientation", () => {
  expect(name("slider")).toEqual({ name: "Slider", props: { size: "md" } });
  expect(name("slider-vertical")).toEqual({
    name: "Slider",
    props: { size: "md", orientation: "vertical" },
  });
  // Its thumbs carry aria-disabled="false"; the root is not disabled.
  expect(name("range-slider")).toEqual({ name: "RangeSlider", props: { size: "md" } });
});

test("Progress: size and orientation", () => {
  expect(name("progress")).toEqual({ name: "Progress", props: { size: "md" } });
  expect(name("progress-vertical")).toEqual({
    name: "Progress",
    props: { orientation: "vertical" },
  });
});

test("Alert: variant", () => {
  expect(name("alert")).toEqual({ name: "Alert", props: { variant: "light" } });
});

test("Accordion item and control: active is selected", () => {
  expect(name("accordion-item")).toEqual({ name: "AccordionItem", props: { selected: true } });
  expect(name("accordion-item-closed")).toEqual({ name: "AccordionItem", props: {} });
  expect(name("accordion-control")).toEqual({
    name: "AccordionControl",
    props: { selected: true },
  });
  expect(name("accordion-control-closed")).toEqual({ name: "AccordionControl", props: {} });
});

test("Card: its own root class wins over Paper's, with orientation", () => {
  expect(name("card")).toEqual({ name: "Card", props: { orientation: "vertical" } });
});

test("Avatar: variant and size", () => {
  expect(name("avatar")).toEqual({ name: "Avatar", props: { size: "lg" } });
  expect(name("avatar-filled")).toEqual({
    name: "Avatar",
    props: { variant: "filled", size: "md" },
  });
});

test("Loader: size", () => {
  expect(name("loader")).toEqual({ name: "Loader", props: {} });
  expect(name("loader-md")).toEqual({ name: "Loader", props: { size: "md" } });
  expect(name("loader-in-input")).toEqual({ name: "Loader", props: {} });
});

test("Pagination control: active is selected, disabled", () => {
  expect(name("pagination-active")).toEqual({
    name: "PaginationControl",
    props: { selected: true },
  });
  expect(name("pagination-disabled")).toEqual({
    name: "PaginationControl",
    props: { disabled: true },
  });
  expect(name("pagination")).toEqual({ name: "PaginationControl", props: {} });
});

test("NavLink: variant, active and disabled", () => {
  expect(name("nav-link")).toEqual({ name: "NavLink", props: {} });
  expect(name("nav-link-disabled")).toEqual({ name: "NavLink", props: { disabled: true } });
  expect(name("nav-link-active")).toEqual({
    name: "NavLink",
    props: { variant: "subtle", selected: true },
  });
});

test("Notification, ThemeIcon, Pill, Rating, Kbd and Indicator", () => {
  expect(name("notification")).toEqual({ name: "Notification", props: {} });
  expect(name("theme-icon")).toEqual({
    name: "ThemeIcon",
    props: { variant: "filled", size: "md" },
  });
  expect(name("pill")).toEqual({ name: "Pill", props: { variant: "default", size: "md" } });
  expect(name("rating")).toEqual({ name: "Rating", props: { size: "sm" } });
  expect(name("kbd")).toEqual({ name: "Kbd", props: { size: "sm" } });
  expect(name("indicator")).toEqual({ name: "Indicator", props: {} });
});

// Review Focus 1: building blocks.

test("an element with a row's root class is that row, beside a building block's class", () => {
  expect(mantineComponent(el("text-input"))?.name).toBe("TextInput");
  expect(name("action-icon-code")).toEqual({ name: "ActionIcon", props: { variant: "none" } });
  expect(name("password-toggle")).toEqual({ name: "ActionIcon", props: { variant: "subtle" } });
});

test("an element with only a building block's root class is null", () => {
  expect(
    mantineComponent(inline('<div class="m_46b77525 mantine-InputWrapper-root" data-size="sm">'))
  ).toBeNull();
  expect(
    mantineComponent(
      inline('<button class="mantine-focus-auto m_87cf2631 mantine-UnstyledButton-root">')
    )
  ).toBeNull();
  expect(
    mantineComponent(
      inline(
        '<button class="mantine-InputClearButton-root mantine-UnstyledButton-root" data-size="sm">'
      )
    )
  ).toBeNull();
});

// Review Focus 2: parts.

test("part classes are not components", () => {
  expect(name("button-label")).toBeNull();
  expect(name("button-inner")).toBeNull();
  expect(name("checkbox-input")).toBeNull();
  expect(name("text-input-wrapper")).toBeNull();
  expect(name("text-input-input")).toBeNull();
  expect(name("card-section")).toBeNull();
  expect(
    mantineComponent(inline('<div class="m_89d33d6d mantine-Tabs-list" role="tablist">'))
  ).toBeNull();
});

test("layout and text are not components", () => {
  expect(name("group")).toBeNull();
  expect(name("text")).toBeNull();
});

// Code props (Review Focus 3).

const f = (fiberName: string, props: object) => ({ name: `@mantine/core/${fiberName}`, props });

test("Button reads color and radius from its own fiber only", () => {
  const chain = (button: object) => [
    f("Box", { variant: "filled" }),
    f("UnstyledButton", {}),
    f("Button", button),
  ];
  expect(mantineCodeProps("Button", chain({ color: "teal", radius: "xl" }))).toEqual({
    color: "teal",
    radius: "xl",
  });
  expect(mantineCodeProps("Button", chain({ radius: "xl" }))).toEqual({
    color: "primary",
    radius: "xl",
  });
  expect(mantineCodeProps("Button", chain({}))).toEqual({ color: "primary" });
});

test("rows without a colour prop never get a color key", () => {
  expect(
    mantineCodeProps("TextInput", [
      f("Box", {}),
      f("InputWrapper", {}),
      f("InputBase", {}),
      f("TextInput", { color: "red", radius: "md" }),
    ])
  ).toEqual({ radius: "md" });
  expect(mantineCodeProps("Card", [f("Box", {}), f("Paper", {}), f("Card", {})])).toEqual({});
  expect(mantineCodeProps("Card", [f("Card", { color: "red" })])).toEqual({});
});

test("a colour or radius Tracer can't keep leaves the key out", () => {
  // As measured: ColorSwatch-style CSS values, the Loader inside a Button, a theme path.
  expect(
    mantineCodeProps("Loader", [
      f("Box", {}),
      f("Dots", {}),
      f("Box", {}),
      f("Loader", { color: "var(--button-color)" }),
    ])
  ).toEqual({});
  expect(
    mantineCodeProps("Badge", [f("Badge", { color: "var(--mantine-color-gray-filled)" })])
  ).toEqual({});
  expect(mantineCodeProps("ThemeIcon", [f("ThemeIcon", { color: "lime.4" })])).toEqual({});
  expect(mantineCodeProps("Button", [f("Button", { radius: { base: "sm" } })])).toEqual({
    color: "primary",
  });
  expect(mantineCodeProps("Button", [f("Button", { radius: 8 })])).toEqual({
    color: "primary",
  });
});

test("a name not in the table, or no own fiber, gives undefined", () => {
  expect(mantineCodeProps("Group", [f("Group", { color: "red" })])).toBeUndefined();
  expect(mantineCodeProps("toString", [])).toBeUndefined();
  expect(mantineCodeProps("Button", [f("Box", {}), f("Group", {})])).toBeUndefined();
});

test("each row reads its measured own fiber", () => {
  expect(
    mantineCodeProps("Tab", [f("Box", {}), f("UnstyledButton", {}), f("TabsTab", { color: "red" })])
  ).toEqual({});
  expect(
    mantineCodeProps("Slider", [
      f("Box", {}),
      f("SliderRoot", { radius: "xl" }),
      f("Slider", { color: "blue", radius: "xl" }),
    ])
  ).toEqual({ color: "blue", radius: "xl" });
  expect(mantineCodeProps("Progress", [f("Box", {}), f("ProgressRoot", { radius: "md" })])).toEqual(
    {
      color: "primary",
      radius: "md",
    }
  );
  expect(
    mantineCodeProps("SegmentedControlItem", [
      f("Box", {}),
      f("Box", {}),
      f("SegmentedControl", { radius: "md" }),
    ])
  ).toEqual({ radius: "md" });
  expect(
    mantineCodeProps("AccordionControl", [
      f("Box", {}),
      f("UnstyledButton", {}),
      f("AccordionControl", {}),
      f("Box", {}),
      f("AccordionItem", {}),
    ])
  ).toEqual({});
  // Select's own fiber sits above the walk's reach; its InputBase holds the radius.
  expect(
    mantineCodeProps("Select", [
      f("Box", {}),
      f("InputWrapper", {}),
      f("InputBase", { radius: "md" }),
      f("PopoverTarget", {}),
    ])
  ).toEqual({ radius: "md" });
});

// Detection (Review Focus 4).

test("Pagination control: colour from the Pagination root when its own fiber sets none", () => {
  // As measured: PaginationItems, Box and Group sit between the control and the Pagination root.
  const chain = (root: object, control: object = {}) => [
    f("Box", {}),
    f("UnstyledButton", {}),
    f("PaginationControl", control),
    f("PaginationItems", {}),
    f("Box", {}),
    f("Group", {}),
    f("PaginationRoot", root),
    f("Pagination", {}),
  ];
  expect(mantineCodeProps("PaginationControl", chain({ color: "teal" }))).toEqual({
    color: "teal",
  });
  expect(mantineCodeProps("PaginationControl", chain({}, { radius: "xl" }))).toEqual({
    color: "primary",
    radius: "xl",
  });
  expect(mantineCodeProps("PaginationControl", chain({ color: "var(--x)" }))).toEqual({});
  expect(mantineCodeProps("PaginationControl", chain({ color: "teal" }, { color: "red" }))).toEqual(
    { color: "red" }
  );
  // The root's radius is not the control's.
  expect(mantineCodeProps("PaginationControl", chain({ radius: "xl" }))).toEqual({
    color: "primary",
  });
  expect(
    mantineCodeProps("PaginationControl", [
      f("PaginationControl", {}),
      f("Group", {}),
      f("Pagination", { color: "grape" }),
    ])
  ).toEqual({ color: "grape" });
});

test("a Mantine page is detected", () => {
  expect(isMantine(fixture)).toBe(true);
});

test("two root-class elements are not enough", () => {
  expect(
    isMantine(
      page(
        '<button class="mantine-Button-root"></button><div class="mantine-Badge-root"></div><span class="mantine-Button-label"></span>',
        "light"
      )
    )
  ).toBe(false);
});

test("exactly three root-class elements are enough", () => {
  expect(
    isMantine(
      page(
        '<button class="mantine-Button-root"></button><div class="mantine-Badge-root"></div><kbd class="mantine-Kbd-root"></kbd>',
        "light"
      )
    )
  ).toBe(true);
});

test("a Mantine 6-like page (no data-mantine-color-scheme) is not detected", () => {
  expect(isMantine(page(FIXTURE))).toBe(false);
});

// Theme.

const steps = (prefix: string, value: (i: number) => string) =>
  Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${prefix}-${i}`, value(i)]));
const isColor = (v: string) => /^#[0-9a-f]{6}$/i.test(v) || /^rgb/.test(v);
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

test("theme: semantic, primary and whole palettes; other palettes' variant tokens left out", () => {
  const props = {
    ...steps("--mantine-color-blue", (i) => hex(0x1000 + i)),
    ...steps("--mantine-color-teal", (i) => hex(0x2000 + i)),
    "--mantine-color-body": "#ffffff",
    "--mantine-color-text": "#000000",
    "--mantine-color-dimmed": "var(--mantine-color-gray-6)",
    ...steps("--mantine-primary-color", (i) => hex(0x1000 + i)),
    "--mantine-primary-color-filled": "#228be6",
    "--mantine-color-blue-filled": "#228be6",
  };
  const theme = mantineThemeFromCss(props, isColor);
  expect(theme?.library).toBe("mantine");
  expect(theme?.label).toBe("Mantine");
  const byName = new Map(theme?.colors.map((c) => [c.name, c]));
  expect(byName.get("color/body")).toEqual({
    name: "color/body",
    kind: "semantic",
    light: "#ffffff",
  });
  expect(byName.get("color/text")?.light).toBe("#000000");
  expect(byName.get("primary/6")).toEqual({
    name: "primary/6",
    kind: "semantic",
    light: hex(0x1006),
  });
  expect(byName.get("primary/filled")?.light).toBe("#228be6");
  expect(byName.get("blue/6")).toEqual({ name: "blue/6", kind: "scale", light: hex(0x1006) });
  expect(byName.get("teal/0")?.light).toBe(hex(0x2000));
  expect(byName.has("blue/filled")).toBe(false);
  expect(byName.has("color/dimmed")).toBe(false);
  // Semantic colours come before the scales.
  const kinds = theme?.colors.map((c) => c.kind) ?? [];
  expect(kinds.lastIndexOf("semantic")).toBeLessThan(kinds.indexOf("scale"));
});

test("theme: null without a colour blue-6 or primary filled", () => {
  expect(mantineThemeFromCss({ "--mantine-color-body": "#ffffff" }, isColor)).toBeNull();
  expect(
    mantineThemeFromCss(
      { "--mantine-color-blue-6": "var(--x)", "--mantine-color-body": "#fff" },
      isColor
    )
  ).toBeNull();
  expect(
    mantineThemeFromCss({ "--mantine-primary-color-filled": "#228be6" }, isColor)
  ).not.toBeNull();
  expect(mantineThemeFromCss({ "--mantine-color-blue-6": "#228be6" }, isColor)).not.toBeNull();
});

test("theme: whole palettes only, under the cap", () => {
  const props: Record<string, string> = {
    "--mantine-color-body": "#ffffff",
    "--mantine-primary-color-filled": "#228be6",
    ...steps("--mantine-primary-color", (i) => hex(i)),
  };
  for (let p = 0; p < 40; p++)
    Object.assign(
      props,
      steps(`--mantine-color-c${p}`, (i) => hex(p * 16 + i))
    );
  // A palette missing a step is left out whole.
  Object.assign(props, {
    "--mantine-color-part-0": "#000001",
    "--mantine-color-part-1": "#000002",
  });
  const theme = mantineThemeFromCss(props, isColor);
  const colors = theme?.colors ?? [];
  expect(colors.length).toBeLessThanOrEqual(MAX_LIBRARY_COLORS);
  const counts = new Map<string, number>();
  for (const c of colors.filter((c) => c.kind === "scale")) {
    const palette = c.name.split("/")[0];
    counts.set(palette, (counts.get(palette) ?? 0) + 1);
  }
  expect(counts.size).toBeGreaterThan(0);
  for (const n of counts.values()) expect(n).toBe(10);
  expect(counts.has("part")).toBe(false);
  // The first palettes are kept, in order, and the cap stops whole palettes.
  expect(counts.has("c0")).toBe(true);
  expect(counts.has("c39")).toBe(false);
});
