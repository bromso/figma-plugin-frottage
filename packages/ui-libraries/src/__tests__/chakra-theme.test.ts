import { expect, test } from "bun:test";
import { LIBRARY_COLOR_NAME } from "@repo/capture-schema/component-rules";
import { chakra } from "../chakra";
import { chakraThemeFromCss } from "../chakra/theme";

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i.test(v);
const P = "--chakra-colors-";

const V3: Record<string, string> = {
  [`${P}gray-500`]: "#71717a",
  [`${P}blue-500`]: "#3b82f6",
  [`${P}blue-solid`]: "#2563eb",
  [`${P}blue-focus-ring`]: "#3b82f6",
  [`${P}fg`]: "#09090B",
  [`${P}fg-muted`]: "#52525b",
  [`${P}bg-subtle`]: "#fafafa",
  [`${P}border-error`]: "#ef4444",
  [`${P}black-alpha-50`]: "rgba(0, 0, 0, 0.04)",
  [`${P}white`]: "#FFFFFF",
  [`${P}color-palette-500`]: "#71717a",
  "--chakra-spacing-4": "1rem",
};

test("v3 sample gives semantics first, then scales", () => {
  const theme = chakraThemeFromCss(V3, isColor);
  expect(theme?.library).toBe("chakra");
  expect(theme?.label).toBe("Chakra UI");
  expect(theme?.colors.map((c) => [c.name, c.kind])).toEqual([
    ["blue/solid", "semantic"],
    ["blue/focus-ring", "semantic"],
    ["fg", "semantic"],
    ["fg/muted", "semantic"],
    ["bg/subtle", "semantic"],
    ["border/error", "semantic"],
    ["gray/500", "scale"],
    ["blue/500", "scale"],
    ["black-alpha/50", "scale"],
    ["white", "scale"],
  ]);
  expect(theme?.colors.find((c) => c.name === "fg")?.light).toBe("#09090B");
});

test("v2 sample", () => {
  const theme = chakraThemeFromCss(
    {
      [`${P}gray-500`]: "#718096",
      [`${P}blackAlpha-700`]: "rgba(0, 0, 0, 0.64)",
      [`${P}chakra-body-text`]: "#1A202C",
      [`${P}accent`]: "#123456",
    },
    isColor
  );
  const by = Object.fromEntries((theme?.colors ?? []).map((c) => [c.name, c.kind]));
  expect(by["blackAlpha/700"]).toBe("scale");
  expect(by["chakra-body-text"]).toBe("semantic");
  expect(by.accent).toBe("semantic");
});

test("custom palettes are split, lone first segments are not", () => {
  const theme = chakraThemeFromCss(
    {
      [`${P}gray-500`]: "#718096",
      [`${P}brand-500`]: "#111111",
      [`${P}brand-solid`]: "#222222",
      [`${P}accent-emphasis`]: "#333333",
    },
    isColor
  );
  const names = theme?.colors.map((c) => c.name);
  expect(names).toContain("brand/500");
  expect(names).toContain("brand/solid");
  expect(names).toContain("accent-emphasis");
});

test("no theme gives null", () => {
  expect(chakraThemeFromCss({ [`${P}blue-500`]: "#3b82f6" }, isColor)).toBeNull();
});

test("cap keeps all semantics", () => {
  const props: Record<string, string> = { [`${P}gray-500`]: "#718096" };
  for (let i = 0; i < 130; i++) props[`${P}s${i}-${i + 1}`] = "#111111";
  for (let i = 0; i < 250; i++) props[`${P}sem${i}`] = "#222222";
  const theme = chakraThemeFromCss(props, isColor);
  expect(theme?.colors.length).toBe(300);
  expect(theme?.colors.filter((c) => c.kind === "semantic").length).toBe(250);
});

test("names match the schema pattern and the adapter exposes it", () => {
  for (const c of chakraThemeFromCss(V3, isColor)?.colors ?? []) {
    expect(c.name).toMatch(new RegExp(LIBRARY_COLOR_NAME));
  }
  expect(chakra.themeFromCss).toBe(chakraThemeFromCss);
});
