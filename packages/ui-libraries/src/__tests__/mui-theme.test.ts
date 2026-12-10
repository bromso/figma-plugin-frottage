import { expect, test } from "bun:test";
import { mui } from "../mui";
import { muiCodeTheme, muiThemeFromCode, muiThemeFromCss } from "../mui/theme";

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i.test(v);

test("colorSchemes give light and dark; order is primary, secondary, error, warning, info, success, text, background, divider, action, grey, common", () => {
  const theme = {
    colorSchemes: {
      light: {
        palette: {
          common: { white: "#fff" },
          primary: { main: "#1976d2", 400: "#1976d2" },
          text: { primary: "rgba(0,0,0,0.87)" },
        },
      },
      dark: {
        palette: {
          common: { white: "#fff" },
          primary: { main: "#90caf9" },
          text: { primary: "#fff" },
        },
      },
    },
  };
  expect(muiThemeFromCode(theme, isColor)?.colors).toEqual([
    { name: "primary/main", kind: "semantic", light: "#1976d2", dark: "#90caf9" },
    { name: "primary/400", kind: "scale", light: "#1976d2" },
    { name: "text/primary", kind: "semantic", light: "rgba(0,0,0,0.87)", dark: "#fff" },
    { name: "common/white", kind: "scale", light: "#fff", dark: "#fff" },
  ]);
});

test("without colorSchemes, palette gives light values only", () => {
  const theme = { palette: { primary: { main: "#1976d2" }, divider: "#ddd" } };
  const result = muiThemeFromCode(theme, isColor);
  expect(result).toMatchObject({ library: "mui", label: "MUI" });
  expect(result?.colors).toEqual([
    { name: "primary/main", kind: "semantic", light: "#1976d2" },
    { name: "divider", kind: "semantic", light: "#ddd" },
  ]);
});

test("a name with a numeric last part, and grey/* and common/*, is scale; the rest semantic", () => {
  const theme = {
    palette: {
      grey: { A100: "#eee", 50: "#fafafa" },
      common: { black: "#000" },
      success: { 500: "#0a0", main: "#0b0" },
    },
  };
  const kinds = Object.fromEntries(
    muiThemeFromCode(theme, isColor)?.colors.map((c) => [c.name, c.kind]) ?? []
  );
  expect(kinds).toEqual({
    "success/main": "semantic",
    "success/500": "scale",
    "grey/A100": "scale",
    "grey/50": "scale",
    "common/black": "scale",
  });
});

test("Uppercase component groups and Channel values are skipped, on a palette shaped like the real one", () => {
  const theme = {
    palette: {
      mode: "light",
      primary: { main: "#1976d2", mainChannel: "25 118 210" },
      text: { primary: "rgba(0, 0, 0, 0.87)" },
      background: { default: "#fff" },
      grey: { 50: "#fafafa" },
      Alert: { errorColor: "#f00", errorFilledBg: "#e00" },
      Button: { inheritContainedBg: "#eee" },
      dividerChannel: "0 0 0",
    },
  };
  expect(muiThemeFromCode(theme, isColor)?.colors.map((c) => c.name)).toEqual([
    "primary/main",
    "text/primary",
    "background/default",
    "grey/50",
  ]);
});

test("a throwing getter and a cycle leave the readable colours", () => {
  const primary: Record<string, unknown> = { main: "#1976d2" };
  primary.self = primary;
  const palette = {
    primary,
    get secondary() {
      throw new Error("no");
    },
    text: { primary: "#111" },
  };
  expect(muiThemeFromCode({ palette }, isColor)?.colors.map((c) => c.name)).toEqual([
    "primary/main",
    "text/primary",
  ]);
});

test("themeFromCss reads --<prefix>-palette-*, skips Channel values and Uppercase component groups", () => {
  const props = {
    "--mui-palette-primary-main": "#1976d2",
    "--mui-palette-primary-mainChannel": "25 118 210",
    "--muidocs-palette-grey-50": "#fafafa",
    "--mui-palette-Alert-errorColor": "#f00",
    "--other": "#000",
  };
  expect(muiThemeFromCss(props, isColor)?.colors.map((c) => c.name)).toEqual([
    "primary/main",
    "grey/50",
  ]);
});

test("the first of --mui- and --muidocs- for one name wins", () => {
  const props = { "--mui-palette-primary-main": "#111", "--muidocs-palette-primary-main": "#222" };
  expect(muiThemeFromCss(props, isColor)?.colors).toEqual([
    { name: "primary/main", kind: "semantic", light: "#111" },
  ]);
});

test("a theme with no colours is null", () => {
  expect(muiThemeFromCode({ palette: {} }, isColor)).toBeNull();
  expect(muiThemeFromCode(null, isColor)).toBeNull();
  expect(muiThemeFromCss({ "--x": "#fff" }, isColor)).toBeNull();
});

test("the adapter exposes both readers", () => {
  expect(mui.themeFromCode).toBe(muiThemeFromCode);
  expect(mui.themeFromCss).toBe(muiThemeFromCss);
});

test("muiCodeTheme takes a theme prop with a palette and nothing else", () => {
  const theme = { palette: {} };
  expect(muiCodeTheme({ theme })).toBe(theme);
  expect(muiCodeTheme({ theme: { spacing: 8 } })).toBeUndefined();
  expect(muiCodeTheme({ theme: "x" })).toBeUndefined();
  expect(muiCodeTheme({})).toBeUndefined();
  expect(mui.codeTheme).toBe(muiCodeTheme);
});
