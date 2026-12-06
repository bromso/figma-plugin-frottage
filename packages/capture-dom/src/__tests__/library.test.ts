import { describe, expect, test } from "bun:test";
import { MAX_LIBRARY_COLORS } from "@repo/capture-schema/component-rules";
import { LIBRARY_ATTRIBUTE } from "@repo/component-probe/attribute";
import { Window } from "happy-dom";
import { readLibrary } from "../library";

const isColor = (v: string) =>
  /^(#[0-9a-f]{3,8}|rgba?\(.*\)|inherit|initial|currentcolor|var\(.*\))$/i.test(v);
const THEME = {
  library: "mui",
  label: "MUI",
  colors: [
    { name: "primary/main", kind: "semantic", light: "#1976d2", dark: "#90caf9" },
    { name: "grey/500", kind: "scale", light: "#9e9e9e" },
  ],
};
function page(attribute?: string, html = ""): Document {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = html;
  if (attribute !== undefined) doc.documentElement.setAttribute(LIBRARY_ATTRIBUTE, attribute);
  return doc;
}
const read = (value: unknown) => readLibrary(page(JSON.stringify(value)), {}, isColor);
const withColors = (colors: unknown[]) => ({ ...THEME, colors });

describe("readLibrary", () => {
  test("the probe's attribute is used when valid", () => {
    expect(read(THEME)).toEqual(THEME as never);
  });
  test("a value with too many colours is ignored whole", () => {
    const many = Array.from({ length: MAX_LIBRARY_COLORS + 1 }, (_, i) => ({
      name: `c${i}`,
      kind: "scale",
      light: "#fff",
    }));
    expect(read(withColors(many))).toBeUndefined();
  });
  test("a bad name, kind, label or id is ignored whole", () => {
    expect(read(withColors([{ name: "a b", kind: "scale", light: "#fff" }]))).toBeUndefined();
    expect(read(withColors([{ name: "a//b", kind: "scale", light: "#fff" }]))).toBeUndefined();
    expect(read(withColors([{ name: "a", kind: "other", light: "#fff" }]))).toBeUndefined();
    expect(read({ ...THEME, label: "<b>" })).toBeUndefined();
    expect(read({ ...THEME, library: "MUI" })).toBeUndefined();
  });
  test("a light or dark that is not a colour is ignored whole", () => {
    expect(read(withColors([{ name: "a", kind: "scale", light: "nope" }]))).toBeUndefined();
    expect(
      read(withColors([{ name: "a", kind: "scale", light: "#fff", dark: "nope" }]))
    ).toBeUndefined();
  });
  test("inherit, currentcolor and var() are not colours", () => {
    for (const light of ["inherit", "INITIAL", "currentColor", "var(--x)"]) {
      expect(read(withColors([{ name: "a", kind: "scale", light }]))).toBeUndefined();
    }
  });
  test("invalid JSON is ignored", () => {
    expect(readLibrary(page("{nope"), {}, isColor)).toBeUndefined();
  });
  test("without the attribute, a detected library reads its CSS variables", () => {
    const root = '<div class="MuiButton-root"></div>'.repeat(3);
    const found = readLibrary(
      page(undefined, root),
      { "--mui-palette-primary-main": "#1976d2" },
      isColor
    );
    expect(found?.library).toBe("mui");
    expect(found?.colors).toContainEqual({
      name: "primary/main",
      kind: "semantic",
      light: "#1976d2",
    });
  });
  test("a page no adapter detects has none", () => {
    expect(
      readLibrary(page(undefined, "<p>hi</p>"), { "--mui-palette-primary-main": "#fff" }, isColor)
    ).toBeUndefined();
  });
});
