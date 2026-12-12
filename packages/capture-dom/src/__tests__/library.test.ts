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
  test("readLibrary reads a Chakra UI v3 root's colours", () => {
    const chakra =
      '<button class="chakra-button"></button><span class="chakra-badge"></span><div class="chakra-card__root"></div>';
    const P = "--chakra-colors-";
    const found = readLibrary(
      page(undefined, chakra),
      {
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
      },
      isColor
    );
    expect(found?.library).toBe("chakra");
    expect(found?.label).toBe("Chakra UI");
    expect(found?.colors).toContainEqual({
      name: "blue/solid",
      kind: "semantic",
      light: "#2563eb",
    });
  });
  test("readLibrary reads a Mantine page's colours from <html>", () => {
    const roots =
      '<button class="mantine-Button-root"></button><div class="mantine-Badge-root"></div><div class="mantine-Card-root"></div>';
    const doc = page(undefined, roots);
    doc.documentElement.setAttribute("data-mantine-color-scheme", "light");
    const blue = ["#e7f5ff", "#d0ebff", "#a5d8ff", "#74c0fc", "#4dabf7", "#339af0", "#228be6"];
    const scale = Object.fromEntries(
      [...blue, "#1c7ed6", "#1971c2", "#1864ab"].map((v, i) => [`--mantine-color-blue-${i}`, v])
    );
    const found = readLibrary(
      doc,
      {
        ...scale,
        "--mantine-color-body": "#fff",
        "--mantine-primary-color-filled": "#228be6",
        "--mantine-spacing-md": "1rem",
      },
      isColor
    );
    expect(found?.library).toBe("mantine");
    expect(found?.label).toBe("Mantine");
    expect(found?.colors).toContainEqual({ name: "blue/6", kind: "scale", light: "#228be6" });
    expect(found?.colors).toContainEqual({
      name: "primary/filled",
      kind: "semantic",
      light: "#228be6",
    });
  });
  test("readLibrary reads a HeroUI page's colours from <html>'s HSL variables", () => {
    const taps = '<button class="tap-highlight-transparent"></button>'.repeat(3);
    const doc = page(undefined, taps);
    const steps = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];
    const scale = steps.map((s, i) => `--heroui-primary-${s}: 212 100% ${95 - i * 9}%`);
    doc.documentElement.setAttribute(
      "style",
      [
        "--heroui-primary: 212.02 100% 46.67%",
        "--heroui-background: 0 0% 100%",
        "--heroui-radius-medium: 12px",
        ...scale,
      ].join("; ")
    );
    const hsl = (v: string) => isColor(v) || /^hsl\([^()]*\)$/.test(v);
    // Bare HSL components are no token value, so the walk's root variables never hold them.
    const found = readLibrary(doc, { "--heroui-radius-medium": "12px" }, hsl);
    expect(found?.library).toBe("heroui");
    expect(found?.label).toBe("HeroUI");
    expect(found?.colors).toContainEqual({
      name: "color/primary",
      kind: "semantic",
      light: "hsl(212.02 100% 46.67%)",
    });
    expect(found?.colors).toContainEqual({
      name: "primary/500",
      kind: "scale",
      light: "hsl(212 100% 50%)",
    });
    expect(found?.colors.some((c) => c.name.includes("radius"))).toBe(false);
  });
  test("readLibrary reads a DaisyUI v5 page's colours from <html>", () => {
    const doc = page(undefined, '<button class="btn btn-primary"></button>');
    doc.documentElement.setAttribute(
      "style",
      [
        "--color-base-100: oklch(100% 0 0)",
        "--color-primary: oklch(45% .24 277.023)",
        "--color-primary-content: oklch(93% .034 272.788)",
        "--radius-field: .25rem",
        "--border: 1px",
      ].join("; ")
    );
    const oklch = (v: string) => isColor(v) || /^oklch\([^()]*\)$/.test(v);
    const found = readLibrary(doc, { "--radius-field": ".25rem", "--border": "1px" }, oklch);
    expect(found?.library).toBe("daisyui");
    expect(found?.label).toBe("DaisyUI");
    expect(found?.colors).toEqual([
      { name: "base-100", kind: "semantic", light: "oklch(100% 0 0)" },
      { name: "primary", kind: "semantic", light: "oklch(45% .24 277.023)" },
      { name: "primary-content", kind: "semantic", light: "oklch(93% .034 272.788)" },
    ]);
  });
  test("readLibrary reads a DaisyUI v4 page's bare OKLCH colours from <html> as oklch()", () => {
    const doc = page(undefined, '<button class="btn btn-primary"></button>');
    doc.documentElement.setAttribute(
      "style",
      "--p: 65.69% .196 275.75; --pc: 100% 0 0; --b1: 100% 0 0; --bc: 20% .02 240; --rounded-btn: .5rem"
    );
    const oklch = (v: string) => isColor(v) || /^oklch\([^()]*\)$/.test(v);
    // Bare OKLCH components are no token value, so the walk's root variables never hold them.
    const found = readLibrary(doc, { "--rounded-btn": ".5rem" }, oklch);
    expect(found?.library).toBe("daisyui");
    expect(found?.colors).toEqual([
      { name: "base-100", kind: "semantic", light: "oklch(100% 0 0)" },
      { name: "base-content", kind: "semantic", light: "oklch(20% .02 240)" },
      { name: "primary", kind: "semantic", light: "oklch(65.69% .196 275.75)" },
      { name: "primary-content", kind: "semantic", light: "oklch(100% 0 0)" },
    ]);
  });
  test("a Base UI page has no theme of its own: the probe's attribute is used, else none", () => {
    const baseUi =
      '<span data-unchecked></span><div data-activation-direction="none"></div><div data-progressing></div>';
    expect(readLibrary(page(undefined, baseUi), {}, isColor)).toBeUndefined();
    expect(read(THEME)).toEqual(THEME as never);
  });
  test("a Radix page has no theme of its own: the probe's attribute is used, else none", () => {
    const radix = '<button data-radix-collection-item=""></button>'.repeat(3);
    expect(readLibrary(page(undefined, radix), {}, isColor)).toBeUndefined();
    expect(read(THEME)).toEqual(THEME as never);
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

  describe("an adapter with a theme element", () => {
    const BUTTONS = '<button class="ant-btn css-var-a"></button>'.repeat(3);
    const ATTR = JSON.stringify({
      library: "antd",
      label: "Ant Design",
      colors: [{ name: "colorPrimary", kind: "semantic", light: "#111111" }],
    });
    const styleOf = (entries: Record<string, string>) => {
      const names = Object.keys(entries);
      return Object.assign(
        { length: names.length },
        Object.fromEntries(names.map((n, i) => [i, n])),
        { getPropertyValue: (n: string) => entries[n] ?? "" }
      );
    };
    function stub(doc: Document, entries: Record<string, string> | (() => unknown)) {
      const target = doc.querySelector(".css-var-a");
      const view = doc.defaultView as unknown as {
        getComputedStyle: (el: Element) => unknown;
      };
      const original = view.getComputedStyle.bind(view);
      view.getComputedStyle = (el: Element) =>
        el === target
          ? typeof entries === "function"
            ? entries()
            : styleOf(entries)
          : original(el);
    }
    const VARS = { "--ant-color-primary": "#1677ff", "--ant-color-bg-container": "#ffffff" };

    test("an adapter's theme element wins over the probe's attribute", () => {
      // happy-dom's computed style does not list custom properties, so it is stubbed here.
      const doc = page(ATTR, BUTTONS);
      stub(doc, VARS);
      const found = readLibrary(doc, {}, isColor);
      expect(found?.library).toBe("antd");
      expect(found?.colors.map((c) => c.name)).toEqual(["colorPrimary", "colorBgContainer"]);
    });
    test("with no variables, the probe's attribute is used", () => {
      const doc = page(ATTR, BUTTONS);
      expect(readLibrary(doc, {}, isColor)?.colors.map((c) => c.name)).toEqual(["colorPrimary"]);
    });
    test("custom properties are read with bounds", () => {
      const entries: Record<string, string> = {};
      let reads = 0;
      const many = {
        length: 10000,
        getPropertyValue: () => "#fff",
      } as Record<string | number, unknown>;
      for (let i = 0; i < 10000; i++) {
        Object.defineProperty(many, i, {
          get: () => {
            reads++;
            return `--ant-color-n${i}`;
          },
        });
      }
      const doc = page(undefined, BUTTONS);
      stub(doc, () => many);
      readLibrary(doc, {}, isColor);
      expect(reads).toBeLessThanOrEqual(5000);
      expect(reads).toBeGreaterThan(0);
      entries["--ant-color-primary"] = "#1677ff";
      entries["--ant-color-long"] = `#${"0".repeat(60)}`;
      const doc2 = page(undefined, BUTTONS);
      stub(doc2, entries);
      expect(readLibrary(doc2, {}, isColor)?.colors.map((c) => c.name)).toEqual(["colorPrimary"]);
    });
    test("root variables never reach a themeElement adapter's reader", () => {
      const doc = page(ATTR, BUTTONS);
      const found = readLibrary(
        doc,
        { "--ant-color-primary": "#1677ff", "--ant-blue-6": "#1677ff" },
        isColor
      );
      expect(found?.colors.map((c) => c.name)).toEqual(["colorPrimary"]);
      const bare = readLibrary(page(undefined, BUTTONS), VARS, isColor);
      expect(bare).toBeUndefined();
    });
    test("a throwing computed style reads as no variables", () => {
      const doc = page(ATTR, BUTTONS);
      stub(doc, () => {
        throw new Error("boom");
      });
      expect(readLibrary(doc, {}, isColor)?.colors.map((c) => c.name)).toEqual(["colorPrimary"]);
    });
    test("a Radix Themes page's palette is read from its root theme and includes the used scale", () => {
      const doc = page(
        undefined,
        '<div class="radix-themes" data-is-root-theme="true" data-accent-color="indigo" data-gray-color="slate">' +
          '<button class="rt-Button" data-accent-color=""></button><span class="rt-Badge" data-accent-color="jade"></span><div class="rt-Card"></div></div>'
      );
      const root = doc.querySelector(".radix-themes");
      const view = doc.defaultView as unknown as { getComputedStyle: (el: Element) => unknown };
      const original = view.getComputedStyle.bind(view);
      view.getComputedStyle = (el: Element) =>
        el === root
          ? styleOf({
              "--accent-9": "#3e63dd",
              "--gray-9": "#8b8d98",
              "--indigo-9": "#3e63dd",
              "--jade-9": "#29a383",
              "--slate-9": "#8b8d98",
            })
          : original(el);
      const found = readLibrary(doc, {}, isColor);
      expect(found?.library).toBe("radix-themes");
      expect(found?.label).toBe("Radix Themes");
      expect(found?.colors).toContainEqual({
        name: "accent/9",
        kind: "semantic",
        light: "#3e63dd",
      });
      expect(found?.colors).toContainEqual({ name: "jade/9", kind: "scale", light: "#29a383" });
      expect(found?.colors).toContainEqual({ name: "slate/9", kind: "scale", light: "#8b8d98" });
    });
  });
});
