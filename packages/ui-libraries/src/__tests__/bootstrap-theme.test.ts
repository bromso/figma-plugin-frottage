import { expect, test } from "bun:test";
import { bootstrap } from "../bootstrap";
import { bootstrapThemeFromCss } from "../bootstrap/theme";

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i.test(v);

const ROOT_53: Record<string, string> = {
  "--bs-blue": "#0d6efd",
  "--bs-primary": "#0d6efd",
  "--bs-primary-rgb": "13, 110, 253",
  "--bs-gray": "#6c757d",
  "--bs-gray-dark": "#343a40",
  "--bs-gray-100": "#f8f9fa",
  "--bs-white": "#fff",
  "--bs-body-bg": "#fff",
  "--bs-body-color": "#212529",
  "--bs-primary-bg-subtle": "#cfe2ff",
  "--bs-heading-color": "inherit",
  "--bs-border-width": "1px",
  "--bs-font-sans-serif": "system-ui",
};

test("5.3 roots give Bootstrap's names, scales and semantics", () => {
  const theme = bootstrapThemeFromCss(ROOT_53, isColor);
  expect(theme?.library).toBe("bootstrap");
  expect(theme?.label).toBe("Bootstrap");
  expect(theme?.colors.map((c) => c.name)).toEqual([
    "blue",
    "primary",
    "gray-100",
    "white",
    "body-bg",
    "body-color",
    "primary-bg-subtle",
  ]);
  const kinds = Object.fromEntries((theme?.colors ?? []).map((c) => [c.name, c.kind]));
  expect(kinds).toEqual({
    blue: "scale",
    primary: "semantic",
    "gray-100": "scale",
    white: "scale",
    "body-bg": "semantic",
    "body-color": "semantic",
    "primary-bg-subtle": "semantic",
  });
  expect(theme?.colors.some((c) => c.dark !== undefined)).toBe(false);
  expect(theme?.colors[0]).toEqual({ name: "blue", kind: "scale", light: "#0d6efd" });
});

test("a 5.0 root (roles and named colours only) gives a theme", () => {
  const theme = bootstrapThemeFromCss(
    { "--bs-primary": "#0d6efd", "--bs-secondary": "#6c757d", "--bs-success": "#198754" },
    isColor
  );
  expect(theme?.colors.map((c) => c.name)).toEqual(["primary", "secondary", "success"]);
});

test("a Bootstrap 4 root gives null", () => {
  expect(
    bootstrapThemeFromCss({ "--primary": "#007bff", "--secondary": "#6c757d" }, isColor)
  ).toBeNull();
});

test("a hostile root stays bounded", () => {
  const props: Record<string, string> = { "--bs-primary": "#0d6efd" };
  for (let i = 0; i < 5000; i++) props[`--bs-x${i}`] = "#000";
  expect(bootstrapThemeFromCss(props, isColor)?.colors.length).toBeLessThanOrEqual(300);

  let calls = 0;
  const counting = (v: string) => {
    calls++;
    return isColor(v);
  };
  expect(bootstrapThemeFromCss({ "--bs-primary": `#${"0".repeat(10000)}` }, counting)).toBeNull();
  expect(calls).toBe(0);
});

test("a property whose name is too long is skipped", () => {
  const theme = bootstrapThemeFromCss(
    { "--bs-primary": "#fff", [`--bs-${"a".repeat(61)}`]: "#000" },
    isColor
  );
  expect(theme?.colors.map((c) => c.name)).toEqual(["primary"]);
});

test("the adapter reads its theme from CSS", () => {
  expect(bootstrap.themeFromCss).toBe(bootstrapThemeFromCss);
});

test("values a capture can't keep as a colour are skipped, the rest kept", () => {
  // A browser's CSS.supports("color", …) takes all of these.
  const browserIsColor = (v: string) =>
    /^(#[0-9a-f]{3,8}|rgba?\(.*\)|inherit|currentcolor|var\(.*\))$/i.test(v);
  const theme = bootstrapThemeFromCss(
    {
      "--bs-primary": "#0d6efd",
      "--bs-heading-color": "currentcolor",
      "--bs-link-hover-color": "inherit",
      "--bs-emphasis-color": "var(--x)",
      "--bs-body-bg": "#fff",
    },
    browserIsColor
  );
  expect(theme?.colors.map((c) => c.name)).toEqual(["primary", "body-bg"]);
});

test("an -rgb channel list is skipped even when it reads as a colour", () => {
  const theme = bootstrapThemeFromCss(
    { "--bs-primary": "#0d6efd", "--bs-primary-rgb": "rgb(13,110,253)" },
    isColor
  );
  expect(theme?.colors.map((c) => c.name)).toEqual(["primary"]);
});
