import { expect, test } from "bun:test";
import { boundTheme, flattenPalette } from "../palette";
import type { LibraryColor } from "../types";

const isColor = (v: string) => /^(#|rgb|hsl)/.test(v);

test("flattenPalette walks nested objects into path/name keys, keeps only colours, in key order", () => {
  const raw = {
    mode: "light",
    primary: { main: "#1976d2", contrastText: "#fff", mainChannel: "25 118 210" },
    grey: { 50: "#fafafa" },
    contrastThreshold: 3,
    getContrastText: () => "#000",
  };
  expect([...flattenPalette(raw, isColor)]).toEqual([
    ["primary/main", "#1976d2"],
    ["primary/contrastText", "#fff"],
    ["grey/50", "#fafafa"],
  ]);
});

test("flattenPalette stops at maxDepth, survives a cycle and a throwing getter", () => {
  const raw: Record<string, unknown> = { a: { b: { c: { d: "#000" } } }, ok: "#111" };
  raw.self = raw;
  Object.defineProperty(raw, "bad", {
    enumerable: true,
    get() {
      throw new Error("x");
    },
  });
  expect([...flattenPalette(raw, isColor)]).toEqual([["ok", "#111"]]);
});

test("boundTheme keeps the first 300 colours and drops names or values over 60 chars or with characters outside [A-Za-z0-9/]", () => {
  const colors: LibraryColor[] = Array.from({ length: 310 }, (_, i) => ({
    name: `c/${i}`,
    kind: "scale",
    light: "#000",
  }));
  colors[0] = { name: "x".repeat(61), kind: "semantic", light: "#000" };
  colors[1] = { name: "a b", kind: "semantic", light: "#000" };
  const out = boundTheme({ library: "t", label: "T", colors });
  expect(out.colors.length).toBe(300);
  expect(out.colors[0]?.name).toBe("c/2");
});
