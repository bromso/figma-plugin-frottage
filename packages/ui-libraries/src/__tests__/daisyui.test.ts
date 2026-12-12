import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_LIBRARY_TEXT } from "@repo/capture-schema/component-rules";
import { Window } from "happy-dom";
import {
  daisyui,
  daisyuiComponent,
  daisyuiThemeElement,
  daisyuiThemeFromCss,
  isDaisyUI,
} from "../daisyui";

// Markup from the measured table (daisyui.com v5, v4.daisyui.com v4, 2026-12-12); wrong-tag
// elements are built inline.
const FIXTURE = readFileSync(join(import.meta.dir, "fixtures", "daisyui.html"), "utf8");

const fixture = (() => {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = FIXTURE;
  return doc;
})();
const read = (id: string) => daisyuiComponent(fixture.getElementById(id) as Element);
const isColor = (v: string) => /^oklch\(.*\)$/.test(v);

test("buttons", () => {
  expect(read("btn")).toEqual({
    name: "Button",
    props: { variant: "solid", color: "default", size: "md" },
  });
  expect(read("btn-full")).toEqual({
    name: "Button",
    props: { variant: "outline", color: "primary", size: "sm", shape: "circle", active: true },
  });
  expect(read("btn-soft")?.props).toEqual({
    variant: "soft",
    color: "accent",
    size: "xl",
    shape: "wide",
  });
  expect(read("btn-disabled")?.props).toEqual({
    variant: "ghost",
    color: "default",
    size: "md",
    disabled: true,
  });
  expect(read("btn-link")?.props.shape).toBe("block");
  expect(read("btn-summary")).toEqual({
    name: "Button",
    props: { variant: "ghost", color: "default", size: "md" },
  });
});

test("badge, card and its v4 spellings", () => {
  expect(read("badge")).toEqual({
    name: "Badge",
    props: { variant: "dash", color: "info", size: "lg" },
  });
  expect(read("card")?.props).toEqual({ variant: "border", size: "sm", side: true });
  expect(read("card-v4")?.props).toEqual({ variant: "border", size: "md", compact: true });
  expect(read("card-dash")?.props.variant).toBe("dash");
});

test("fields", () => {
  expect(read("input-v4")).toEqual({
    name: "Input",
    props: { variant: "bordered", color: "default", size: "lg" },
  });
  expect(read("input-ghost")?.props.variant).toBe("ghost");
  expect(read("input-v5")?.props).toEqual({ variant: "default", color: "primary", size: "xs" });
  expect(read("textarea")).toEqual({
    name: "Textarea",
    props: { variant: "default", color: "secondary", size: "md" },
  });
  expect(read("select")?.props).toEqual({ variant: "default", color: "warning", size: "sm" });
  expect(read("file")).toEqual({
    name: "FileInput",
    props: { variant: "default", color: "error", size: "md" },
  });
});

test("checkbox, radio, toggle and range", () => {
  expect(read("checkbox")).toEqual({
    name: "Checkbox",
    props: { color: "success", size: "md", checked: true },
  });
  expect(read("radio")?.props).toEqual({ color: "accent", size: "sm" });
  expect(read("toggle")?.props).toEqual({ color: "info", size: "lg", checked: true });
  expect(read("range")).toEqual({
    name: "Range",
    props: { color: "neutral", size: "xs", vertical: true },
  });
});

test("a tab is active by class, aria-selected or a checked radio", () => {
  for (const id of ["tab-active", "tab-aria", "tab-radio"]) {
    expect(read(id)).toEqual({ name: "Tab", props: { active: true } });
  }
  expect(read("tab-plain")).toEqual({ name: "Tab", props: { disabled: true } });
});

test("alert, progress, loading, kbd, avatar, status", () => {
  expect(read("alert")).toEqual({
    name: "Alert",
    props: { variant: "soft", color: "error", vertical: true },
  });
  expect(read("progress")).toEqual({ name: "Progress", props: { color: "success" } });
  expect(read("loading")).toEqual({ name: "Loading", props: { kind: "dots", size: "lg" } });
  expect(read("loading-plain")?.props).toEqual({ kind: "spinner", size: "md" });
  expect(read("kbd")).toEqual({ name: "Kbd", props: { size: "sm" } });
  expect(read("avatar")).toEqual({ name: "Avatar", props: { online: true, placeholder: true } });
  expect(read("status")).toEqual({
    name: "Status",
    props: { color: "success", size: "lg" },
  });
});

test("link and stat are not rows, and a wrong tag is not named", () => {
  expect(read("link")).toBeNull();
  expect(read("stat")).toBeNull();
  expect(read("wrong-progress")).toBeNull();
  expect(read("wrong-input")).toBeNull();
  expect(read("wrong-select")).toBeNull();
});

const page = (style?: string) => {
  const doc = new Window().document as unknown as Document;
  if (style) doc.documentElement.setAttribute("style", style);
  return doc;
};
const V5 =
  "--color-base-100: oklch(100% 0 0); --color-primary-content: oklch(96% .018 272); --radius-field: .25rem";
const V4 = "--p: 65.69% .196 275.75; --pc: 100% 0 0; --b1: 100% 0 0; --bc: 20% 0 0";

test("detection", () => {
  expect(isDaisyUI(page(V5))).toBe(true);
  expect(isDaisyUI(page(V4))).toBe(true);
  expect(daisyui.detect(page(V5))).toBe(true);
  expect(
    isDaisyUI(page("--color-red-500: oklch(63% .25 29); --color-primary: oklch(50% .2 270)"))
  ).toBe(false);
  expect(isDaisyUI(page("--p: 1rem; --pc: 1; --b1: 1; --bc: 1"))).toBe(false);
  expect(isDaisyUI(page())).toBe(false);
});

const V5_PROPS: Record<string, string> = {
  "--color-base-100": "oklch(100% 0 0)",
  "--color-primary": "oklch(45% .24 277.023)",
  "--color-error-content": "oklch(98% 0 0)",
  "--radius-field": ".25rem",
  "--border": "1px",
  "--depth": "1",
};

test("v5 colours keep the fixed order and pass values through", () => {
  const theme = daisyuiThemeFromCss(V5_PROPS, isColor);
  expect(theme?.library).toBe("daisyui");
  expect(theme?.label).toBe("DaisyUI");
  expect(theme?.colors).toEqual([
    { name: "base-100", kind: "semantic", light: "oklch(100% 0 0)" },
    { name: "primary", kind: "semantic", light: "oklch(45% .24 277.023)" },
    { name: "error-content", kind: "semantic", light: "oklch(98% 0 0)" },
  ]);
});

test("all 20 names, v4 short names converted to oklch()", () => {
  const short = "p pc s sc a ac n nc b1 b2 b3 bc in inc su suc wa wac er erc".split(" ");
  const props = Object.fromEntries(short.map((s) => [`--${s}`, "65.69% .196 275.75"]));
  const theme = daisyuiThemeFromCss(props, isColor);
  expect(theme?.colors.map((c) => c.name)).toEqual([
    "base-100",
    "base-200",
    "base-300",
    "base-content",
    "primary",
    "primary-content",
    "secondary",
    "secondary-content",
    "accent",
    "accent-content",
    "neutral",
    "neutral-content",
    "info",
    "info-content",
    "success",
    "success-content",
    "warning",
    "warning-content",
    "error",
    "error-content",
  ]);
  expect(theme?.colors.find((c) => c.name === "primary")?.light).toBe("oklch(65.69% .196 275.75)");
});

test("mixed versions take v5's value", () => {
  const theme = daisyuiThemeFromCss(
    { "--color-primary": "oklch(45% .24 277)", "--p": "65.69% .196 275.75", "--s": "50% .1 200" },
    isColor
  );
  expect(theme?.colors).toEqual([
    { name: "primary", kind: "semantic", light: "oklch(45% .24 277)" },
    { name: "secondary", kind: "semantic", light: "oklch(50% .1 200)" },
  ]);
});

test("non-colour variables never enter the palette", () => {
  const theme = daisyuiThemeFromCss(V5_PROPS, isColor);
  expect(theme?.colors.some((c) => /radius|border|depth|size/.test(c.name))).toBe(false);
  expect(daisyuiThemeFromCss({ "--p": "1rem" }, isColor)).toBeNull();
});

test("missing primary gives null, and an over-long value is dropped", () => {
  expect(daisyuiThemeFromCss({ "--color-base-100": "oklch(100% 0 0)" }, isColor)).toBeNull();
  const long = `oklch(${"1".repeat(MAX_LIBRARY_TEXT)})`;
  const theme = daisyuiThemeFromCss(
    { "--color-primary": "oklch(45% .24 277)", "--color-accent": long },
    isColor
  );
  expect(theme?.colors.map((c) => c.name)).toEqual(["primary"]);
});

test("the theme is read from <html>", () => {
  expect(daisyuiThemeElement(fixture)).toBe(fixture.documentElement);
  expect(daisyui.id).toBe("daisyui");
});
