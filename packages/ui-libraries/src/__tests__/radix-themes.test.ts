import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_LIBRARY_COLORS } from "@repo/capture-schema/component-rules";
import { Window } from "happy-dom";
import { radixComponent } from "../radix";
import {
  isRadixThemes,
  RADIX_THEMES_PRIMITIVES,
  radixThemes,
  radixThemesComponent,
  radixThemesThemeElement,
  radixThemesThemeFromCss,
} from "../radix-themes";

// Measured on radix-ui.com/themes/playground on 2026-12-11 (production build): one element per table
// row, plus a bare Radix Primitives accordion copied from fixtures/radix.html. SVGs and long text trimmed.
// Derived from measured rows by changing one attribute (not measured on their own): Select open, Radio
// checked/unchecked, inactive Tab, inactive TabNavLink, SegmentedControlItem off, and the jade Button.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "radix-themes.html"), "utf8");
const PRIMITIVES = readFileSync(join(import.meta.dir, "fixtures", "radix.html"), "utf8");

const page = (html: string) => {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = html;
  return doc;
};
const fixture = page(FIXTURE);
const el = (key: string) => {
  const found = fixture.querySelector(`[data-test="${key}"]`);
  if (!found) throw new Error(`no fixture element ${key}`);
  return found as Element;
};
const name = (key: string) => radixThemesComponent(el(key));

test("the adapter is named radix-themes and names the element itself", () => {
  expect(radixThemes.id).toBe("radix-themes");
  expect(radixThemes.label).toBe("Radix Themes");
  expect(radixThemes.component).toBe(radixThemesComponent);
  expect(radixThemes.headless).toBeUndefined();
  expect(radixThemes.codeProps?.("Button", [])).toBeUndefined();
  expect(radixThemes.primitives).toBe(RADIX_THEMES_PRIMITIVES);
  expect(radixThemes.themeElement).toBe(radixThemesThemeElement);
  expect(radixThemes.themeFromCss).toBe(radixThemesThemeFromCss);
});

test("the primitives list the internal parts and none of the table's names", () => {
  for (const part of [
    "Table.Root",
    "Table.Header",
    "Table.Body",
    "Table.Row",
    "Table.Cell",
    "Table.RowHeaderCell",
    "Table.ColumnHeaderCell",
    "DataList.Root",
    "DataList.Item",
    "DataList.Label",
    "DataList.Value",
    "ScrollArea",
    "ScrollAreaScrollbar",
    "ScrollAreaThumb",
    "VisuallyHidden",
    "Popper",
    "Tabs",
    "TabsList",
    "TabsContent",
    "ToggleGroup",
    "CheckboxGroup",
    "RadioGroup",
    "NavigationMenu",
    "NavigationMenuList",
    "NavigationMenuItem",
    "SwitchThumb",
    "AvatarFallback",
    "AvatarImage",
    "SelectValue",
    "SelectIcon",
    "SliderTrack",
    "SliderRange",
    "SliderThumb",
    "Callout.Icon",
    "ProgressIndicator",
    "Separator",
    "Skeleton",
    "AspectRatio",
    "ThemeRoot",
  ]) {
    expect(RADIX_THEMES_PRIMITIVES).toContain(part);
  }
  for (const row of [
    "Button",
    "IconButton",
    "Badge",
    "Card",
    "Callout",
    "TextField",
    "TextArea",
    "Select",
    "Checkbox",
    "Radio",
    "Switch",
    "Slider",
    "Progress",
    "Tab",
    "TabNavLink",
    "SegmentedControlItem",
    "CheckboxCard",
    "RadioCard",
    "Avatar",
    "Spinner",
  ]) {
    expect(RADIX_THEMES_PRIMITIVES).not.toContain(row);
  }
});

test("Button", () => {
  expect(name("button")).toEqual({
    name: "Button",
    props: { variant: "solid", size: "2", color: "accent" },
  });
  expect(name("button-gray")?.props.color).toBe("gray");
  expect(name("button-jade")).toEqual({
    name: "Button",
    props: { variant: "soft", size: "2", color: "jade" },
  });
});

test("a loading Button is also disabled", () => {
  expect(name("button-loading")).toEqual({
    name: "Button",
    props: { variant: "classic", size: "2", loading: true, color: "accent", disabled: true },
  });
});

test("a high-contrast Button", () => {
  expect(name("button-high-contrast")).toEqual({
    name: "Button",
    props: { variant: "classic", size: "2", highContrast: true, color: "accent" },
  });
});

test("a disabled Button", () => {
  expect(name("button-disabled")?.props.disabled).toBe(true);
});

test("IconButton carries no open state from a Tooltip trigger", () => {
  expect(name("icon-button")).toEqual({
    name: "IconButton",
    props: { variant: "ghost", size: "3", color: "gray" },
  });
});

test("Badge", () => {
  expect(name("badge")).toEqual({
    name: "Badge",
    props: { variant: "soft", size: "1", color: "jade", radius: "full" },
  });
  expect(name("badge-inherited")).toEqual({
    name: "Badge",
    props: { variant: "solid", size: "1", color: "accent" },
  });
});

test("Card has no colour", () => {
  expect(name("card")).toEqual({ name: "Card", props: { variant: "surface", size: "4" } });
});

test("Callout", () => {
  expect(name("callout")).toEqual({
    name: "Callout",
    props: { variant: "soft", size: "2", color: "accent" },
  });
});

test("TextField and TextArea", () => {
  expect(radixThemesComponent(el("text-field-input").parentElement as Element)).toEqual({
    name: "TextField",
    props: { variant: "surface", size: "2" },
  });
  expect(radixThemesComponent(el("text-area"))).toEqual({
    name: "TextArea",
    props: { variant: "classic", size: "2" },
  });
  expect(name("text-field-input")).toBeNull();
});

test("Select", () => {
  expect(name("select")).toEqual({ name: "Select", props: { variant: "classic", size: "2" } });
  expect(name("select-open")?.props.open).toBe(true);
  expect(name("select-placeholder")?.props.placeholder).toBe(true);
});

test("Checkbox", () => {
  expect(name("checkbox")).toEqual({
    name: "Checkbox",
    props: { variant: "classic", size: "2", checked: true },
  });
  expect(name("checkbox-disabled")).toEqual({
    name: "Checkbox",
    props: { variant: "classic", size: "2", disabled: true },
  });
});

test("Radio reads the native checked attribute", () => {
  expect(name("radio")).toEqual({
    name: "Radio",
    props: { variant: "classic", size: "2", checked: true },
  });
  expect(name("radio-off")).toEqual({ name: "Radio", props: { variant: "classic", size: "2" } });
});

test("Switch, Slider and Progress", () => {
  expect(name("switch")).toEqual({
    name: "Switch",
    props: { variant: "classic", size: "2", checked: true },
  });
  expect(name("slider")).toEqual({ name: "Slider", props: { variant: "classic", size: "2" } });
  expect(name("slider-thumb")).toBeNull();
  expect(name("progress")).toEqual({
    name: "Progress",
    props: { variant: "classic", size: "2", progressing: true },
  });
  expect(name("progress-indicator")).toBeNull();
});

test("a completed Progress", () => {
  const doc = page(
    '<div role="progressbar" data-state="complete" class="rt-ProgressRoot rt-r-size-2 rt-variant-soft"></div>'
  );
  expect(radixThemesComponent(doc.body.firstElementChild as Element)?.props).toEqual({
    variant: "soft",
    size: "2",
    complete: true,
  });
});

test("Tab", () => {
  expect(name("tab")).toEqual({ name: "Tab", props: { selected: true } });
  expect(name("tab-inactive")).toEqual({ name: "Tab", props: {} });
  expect(name("tab-inner")).toBeNull();
});

test("TabNavLink", () => {
  expect(name("tab-nav-link")).toEqual({ name: "TabNavLink", props: { selected: true } });
  expect(name("tab-nav-link-inactive")).toEqual({ name: "TabNavLink", props: {} });
});

test("SegmentedControlItem", () => {
  expect(name("segmented-item")).toEqual({
    name: "SegmentedControlItem",
    props: { selected: true },
  });
  expect(name("segmented-item-off")).toEqual({ name: "SegmentedControlItem", props: {} });
});

test("CheckboxCard has no state of its own; its inner button is named by Radix", () => {
  expect(radixThemesComponent(el("checkbox-card-checkbox").parentElement as Element)).toEqual({
    name: "CheckboxCard",
    props: {},
  });
  expect(name("checkbox-card-checkbox")).toEqual({ name: "Checkbox", props: { checked: true } });
});

test("RadioCard", () => {
  expect(radixThemesComponent(el("radio-card"))).toEqual({
    name: "RadioCard",
    props: { checked: true },
  });
});

test("Avatar and Spinner", () => {
  expect(radixThemesComponent(el("avatar-image").parentElement as Element)).toEqual({
    name: "Avatar",
    props: { variant: "solid", size: "3", color: "accent" },
  });
  expect(name("avatar-image")).toBeNull();
  expect(radixThemesComponent(el("spinner"))).toEqual({ name: "Spinner", props: { size: "2" } });
  expect(name("spinner-in-button")).toEqual({ name: "Spinner", props: { size: "2" } });
});

test("layout and text are not components", () => {
  expect(radixThemesComponent(el("flex"))).toBeNull();
  expect(radixThemesComponent(el("text-link"))).toBeNull();
  expect(radixThemesComponent(el("link"))).toBeNull();
  expect(radixThemesComponent(el("root"))).toBeNull();
});

test("a Radix Primitive Themes does not style keeps the name Radix gives it", () => {
  expect(name("accordion-item-open")).toEqual({
    name: "AccordionItem",
    props: { open: true, orientation: "vertical" },
  });
  expect(name("accordion-trigger-closed")?.name).toBe("AccordionTrigger");
});

test("the Primitives fixture's rows are named the same through the Themes adapter", () => {
  const doc = page(PRIMITIVES);
  for (const key of ["checkbox", "switch", "radio-on", "tab-on", "select", "toggle"]) {
    const node = doc.querySelector(`[data-test="${key}"]`) as Element;
    expect(radixThemesComponent(node)).toEqual(radixComponent(node));
    expect(radixComponent(node)).not.toBeNull();
  }
});

test("detection needs a theme root and rt- classes", () => {
  expect(isRadixThemes(fixture)).toBe(true);
  expect(isRadixThemes(page(PRIMITIVES))).toBe(false);
  expect(
    isRadixThemes(
      page(
        '<div class="rt-Button"></div><div class="rt-Badge"></div><div class="rt-Card"></div><div class="rt-Flex"></div>'
      )
    )
  ).toBe(false);
  expect(
    isRadixThemes(
      page('<div class="radix-themes"><div class="rt-Button"></div><b class="rt-Flex"></b></div>')
    )
  ).toBe(false);
  expect(
    isRadixThemes(
      page(
        '<div class="radix-themes"><i class="rt-Button"></i><b class="rt-Flex"></b><u class="rt-Card"></u></div>'
      )
    )
  ).toBe(true);
});

test("the theme element is the root theme, not an earlier nested one", () => {
  const doc = page(
    '<div class="radix-themes" data-test="nested"></div><div class="radix-themes" data-is-root-theme="true" data-test="root"></div>'
  );
  expect(radixThemesThemeElement(doc)?.getAttribute("data-test")).toBe("root");
  const lone = page('<div class="radix-themes" data-test="only"></div>');
  expect(radixThemesThemeElement(lone)?.getAttribute("data-test")).toBe("only");
  expect(radixThemesThemeElement(page("<div></div>"))).toBeNull();
});

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\)|color\(.*\))$/i.test(v);
function scales(...names: string[]): Record<string, string> {
  const props: Record<string, string> = {};
  for (const n of names) {
    for (let i = 1; i <= 12; i++) {
      props[`--${n}-${i}`] = "#336699";
      props[`--${n}-a${i}`] = "rgba(51, 102, 153, 0.5)";
    }
  }
  return props;
}
const PROPS: Record<string, string> = {
  ...scales("accent", "gray", "jade", "indigo", "slate", "ruby"),
  "--accent-contrast": "#ffffff",
  "--accent-surface": "rgba(0, 0, 255, 0.1)",
  "--gray-contrast": "#ffffff",
  "--color-background": "#ffffff",
  "--color-panel-solid": "#fefefe",
  "--color-surface": "rgba(255, 255, 255, 0.8)",
  "--space-3": "12px",
};

test("the theme gives semantic accent and gray, and the scales the page uses", () => {
  const theme = radixThemesThemeFromCss(PROPS, isColor, fixture);
  expect(theme?.library).toBe("radix-themes");
  expect(theme?.label).toBe("Radix Themes");
  const by = Object.fromEntries((theme?.colors ?? []).map((c) => [c.name, c.kind]));
  for (const n of [
    "accent/9",
    "accent/a9",
    "gray/9",
    "gray/a12",
    "accent/contrast",
    "accent/surface",
    "gray/contrast",
    "color/background",
    "color/panel-solid",
    "color/surface",
  ]) {
    expect(by[n]).toBe("semantic");
  }
  expect(by["jade/9"]).toBe("scale");
  expect(by["jade/a1"]).toBe("scale");
  expect(by["indigo/9"]).toBe("scale");
  expect(by["slate/9"]).toBe("scale");
  expect(by["ruby/9"]).toBeUndefined();
  expect(by["gray/surface"]).toBeUndefined();
  expect(theme?.colors.length).toBeLessThanOrEqual(MAX_LIBRARY_COLORS);
});

test("without the page there are no scales", () => {
  const theme = radixThemesThemeFromCss(PROPS, isColor);
  expect(theme?.colors.some((c) => c.kind === "scale")).toBe(false);
  expect(theme?.colors.some((c) => c.name === "accent/9")).toBe(true);
});

test("the theme is null without an accent or a gray colour", () => {
  const { "--accent-9": _a, ...noAccent } = PROPS;
  const { "--gray-9": _g, ...noGray } = PROPS;
  expect(radixThemesThemeFromCss(noAccent, isColor, fixture)).toBeNull();
  expect(radixThemesThemeFromCss(noGray, isColor, fixture)).toBeNull();
  expect(radixThemesThemeFromCss({ ...PROPS, "--accent-9": "not a color" }, isColor)).toBeNull();
});

test("the cap holds", () => {
  const names = Array.from(
    { length: 30 },
    (_, i) =>
      `p${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`
  );
  const html = names.map((n) => `<b data-accent-color="${n}"></b>`).join("");
  const doc = page(
    `<div class="radix-themes" data-is-root-theme="true" data-accent-color="indigo">${html}</div>`
  );
  const props = { ...PROPS };
  for (const n of names) Object.assign(props, scales(n));
  const theme = radixThemesThemeFromCss(props, isColor, doc);
  expect(theme?.colors.length).toBeLessThanOrEqual(MAX_LIBRARY_COLORS);
});

test("the cap keeps whole palettes and drops one that does not fit", () => {
  const names = Array.from({ length: 14 }, (_, i) => `q${String.fromCharCode(97 + i)}`);
  const html = names.map((n) => `<b data-accent-color="${n}"></b>`).join("");
  const doc = page(
    `<div class="radix-themes" data-is-root-theme="true" data-accent-color="indigo">${html}</div>`
  );
  const props = { ...PROPS };
  for (const n of names) Object.assign(props, scales(n));
  const theme = radixThemesThemeFromCss(props, isColor, doc);
  const colors = theme?.colors ?? [];
  expect(colors.length).toBeLessThanOrEqual(MAX_LIBRARY_COLORS);
  const semantic = colors.filter((c) => c.kind === "semantic").length;
  expect(semantic).toBeGreaterThan(50);
  const perPalette = new Map<string, number>();
  for (const c of colors) {
    if (c.kind === "scale") {
      const palette = c.name.split("/")[0];
      perPalette.set(palette, (perPalette.get(palette) ?? 0) + 1);
    }
  }
  expect(perPalette.size).toBeGreaterThan(0);
  for (const count of perPalette.values()) expect(count).toBe(24);
});

test("only the base size is read, not a responsive one", () => {
  const button = (classes: string) =>
    page(`<button class="${classes}"></button>`).body.firstElementChild as Element;
  expect(
    radixThemesComponent(
      button("rt-reset rt-BaseButton rt-r-size-1 md:rt-r-size-3 rt-variant-solid rt-Button")
    )?.props.size
  ).toBe("1");
  const responsive = radixThemesComponent(
    button("rt-reset rt-BaseButton md:rt-r-size-3 rt-variant-solid rt-Button")
  );
  expect(responsive?.name).toBe("Button");
  expect(responsive?.props).not.toHaveProperty("size");
});
