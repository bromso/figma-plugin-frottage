import { describe, expect, test } from "bun:test";
import { captureSchema } from "@repo/capture-schema";
import { MAX_LIBRARY_COLORS, MAX_LIBRARY_TEXT } from "@repo/capture-schema/component-rules";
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
  test("readLibrary reads a Bootstrap 5 root's theme", () => {
    const doc = page();
    const root = doc.documentElement as unknown as HTMLElement;
    for (const role of ["primary", "secondary", "success"]) {
      root.style.setProperty(`--bs-${role}`, "#0d6efd");
    }
    const found = readLibrary(
      doc,
      { "--bs-primary": "#0d6efd", "--bs-body-bg": "#fff", "--bs-primary-rgb": "13, 110, 253" },
      isColor
    );
    expect(found?.library).toBe("bootstrap");
    expect(found?.label).toBe("Bootstrap");
    expect(found?.colors.map((c) => c.name)).toEqual(["primary", "body-bg"]);
  });
  test("a detected library's value that is no colour is skipped, not the whole theme", () => {
    const doc = page();
    const root = doc.documentElement as unknown as HTMLElement;
    for (const role of ["primary", "secondary", "success"]) {
      root.style.setProperty(`--bs-${role}`, "#0d6efd");
    }
    const found = readLibrary(
      doc,
      { "--bs-primary": "#0d6efd", "--bs-heading-color": "currentcolor", "--bs-body-bg": "#fff" },
      isColor
    );
    expect(found?.colors.map((c) => c.name)).toEqual(["primary", "body-bg"]);
  });
  test("a page no adapter detects has none", () => {
    expect(
      readLibrary(page(undefined, "<p>hi</p>"), { "--mui-palette-primary-main": "#fff" }, isColor)
    ).toBeUndefined();
  });
  test("exactly 60 characters is accepted, 61 refused, in a name and in a value", () => {
    const at = (n: number) => "a".repeat(n);
    expect(read(withColors([{ name: at(60), kind: "scale", light: "#fff" }]))).toBeDefined();
    expect(read(withColors([{ name: at(61), kind: "scale", light: "#fff" }]))).toBeUndefined();
    const long = (n: number) => `rgb(${" ".repeat(n - 10)}0,0,0)`;
    expect(long(MAX_LIBRARY_TEXT)).toHaveLength(60);
    expect(read(withColors([{ name: "a", kind: "scale", light: long(60) }]))).toBeDefined();
    expect(read(withColors([{ name: "a", kind: "scale", light: long(61) }]))).toBeUndefined();
    expect(
      read(withColors([{ name: "a", kind: "scale", light: "#fff", dark: long(61) }]))
    ).toBeUndefined();
  });
  test("what readLibrary accepts, the schema accepts", () => {
    const library = captureSchema.shape.tokens.shape.library;
    const accepted = read(THEME);
    expect(accepted).toBeDefined();
    expect(library?.safeParse(accepted).success).toBe(true);
    const edge = withColors([{ name: "a".repeat(60), kind: "scale", light: "#fff" }]);
    expect(library?.safeParse(read(edge)).success).toBe(true);
  });
});
