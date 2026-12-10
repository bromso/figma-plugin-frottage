import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { antd } from "../antd";
import {
  antdCodeTheme,
  antdDefaultCodeTheme,
  antdThemeElement,
  antdThemeFromCode,
  antdThemeFromCss,
} from "../antd/theme";

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i.test(v);

const V6: Record<string, string> = {
  "--ant-color-primary": "#1677ff",
  "--ant-color-text": "rgba(0,0,0,0.88)",
  "--ant-color-bg-container": "#ffffff",
  "--ant-blue-6": "#1677ff",
  "--ant-blue": "#1677FF",
  "--ant-blue-10": "#001d66",
  "--ant-control-item-bg-hover": "rgba(0,0,0,0.04)",
  "--ant-button-primary-color": "#fff",
  "--ant-border-radius": "6px",
  "--ant-font-size": "14px",
};

test("v6 variables give Ant's token names, semantics before scales", () => {
  const theme = antdThemeFromCss(V6, isColor);
  expect(theme?.library).toBe("antd");
  expect(theme?.label).toBe("Ant Design");
  expect(theme?.colors.map((c) => c.name)).toEqual([
    "colorPrimary",
    "colorText",
    "colorBgContainer",
    "controlItemBgHover",
    "blue6",
    "blue10",
  ]);
  const kinds = Object.fromEntries((theme?.colors ?? []).map((c) => [c.name, c.kind]));
  expect(kinds.blue6).toBe("scale");
  expect(kinds.blue10).toBe("scale");
  expect(kinds.colorPrimary).toBe("semantic");
});

test("v4's antd.variable.css gives null", () => {
  expect(antdThemeFromCss({ "--ant-primary-color": "#1890ff" }, isColor)).toBeNull();
});

test("a hostile list stays bounded", () => {
  const props: Record<string, string> = { "--ant-color-primary": "#1677ff" };
  for (let i = 0; i < 5000; i++) props[`--ant-color-x${i}`] = "#000";
  expect(antdThemeFromCss(props, isColor)?.colors.length).toBeLessThanOrEqual(300);
  const long = "#".padEnd(10000, "0");
  const seen: string[] = [];
  const spy = (v: string) => {
    seen.push(v);
    return isColor(v);
  };
  expect(antdThemeFromCss({ "--ant-color-primary": long }, spy)).toBeNull();
  expect(seen.some((v) => v.length > 60)).toBe(false);
});

test("the cap keeps semantics first", () => {
  // Scales come first in the input and there are only 130 distinct ones, so the semantics
  // (250) are what push the total past 300; they must all survive and the scales give way.
  const input: Record<string, string> = {};
  const presets =
    "blue purple cyan green magenta pink red orange yellow volcano geekblue gold lime";
  for (const p of presets.split(" "))
    for (let s = 1; s <= 10; s++) input[`--ant-${p}-${s}`] = "#222";
  input["--ant-color-primary"] = "#1677ff";
  for (let i = 0; i < 249; i++) input[`--ant-color-s${i}`] = "#444";
  const theme = antdThemeFromCss(input, isColor);
  expect(theme?.colors.length).toBe(300);
  expect(theme?.colors.filter((c) => c.kind === "semantic").length).toBe(250);
  expect(theme?.colors.slice(0, 250).every((c) => c.kind === "semantic")).toBe(true);
});

test("the theme element is the most-used css-var scope", () => {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML =
    '<button class="ant-btn css-var-a" id="a1"></button><button class="ant-btn css-var-b" id="b1"></button>' +
    '<button class="ant-btn css-var-a"></button><button class="ant-btn css-var-a"></button>';
  expect(antdThemeElement(doc)?.getAttribute("class")).toBe("ant-btn css-var-a");
  expect(antdThemeElement(doc)).toBe(doc.querySelector("#a1") as unknown as Element);
  const plain = new Window().document as unknown as Document;
  plain.body.innerHTML = '<button class="ant-btn"></button>'.repeat(3);
  expect(antdThemeElement(plain)).toBeNull();
});

test("the adapter exposes the theme reader", () => {
  expect(antd.themeFromCss).toBe(antdThemeFromCss);
  expect(antd.themeElement).toBe(antdThemeElement);
});

const SEED = {
  colorPrimary: "#00b96b",
  colorSuccess: "#52c41a",
  colorWarning: "#faad14",
  colorError: "#ff4d4f",
  colorInfo: "#1677ff",
  colorLink: "",
  colorTextBase: "",
  colorBgBase: "",
};

test("the provider's seed gives its five colours", () => {
  const theme = antdThemeFromCode(SEED, isColor);
  expect(theme?.colors.map((c) => c.name)).toEqual([
    "colorPrimary",
    "colorSuccess",
    "colorWarning",
    "colorError",
    "colorInfo",
  ]);
  expect(theme?.colors.every((c) => c.kind === "semantic")).toBe(true);
  expect(theme?.colors[0].light).toBe("#00b96b");
  expect(theme?.library).toBe("antd");
});

test("antdCodeTheme finds value.token and nothing else", () => {
  const token = { colorPrimary: "#000" };
  expect(antdCodeTheme({ value: { token } })).toBe(token);
  expect(antdCodeTheme({ value: {} })).toBeUndefined();
  expect(antdCodeTheme({ theme: { palette: {} } })).toBeUndefined();
  expect(antdCodeTheme({ value: { token: { colorPrimary: 1 } } })).toBeUndefined();
});

test("a throwing token gives no theme", () => {
  const token = {
    get colorPrimary(): string {
      throw new Error("boom");
    },
  };
  expect(antdThemeFromCode(token, isColor)).toBeNull();
  const proxy = new Proxy(
    {},
    {
      get() {
        throw new Error("boom");
      },
    }
  );
  expect(antdThemeFromCode(proxy, isColor)).toBeNull();
});

test("the default seed only on v5 or later", () => {
  const modern = new Window().document as unknown as Document;
  modern.body.innerHTML = '<button class="ant-btn css-1rwa7y7"></button>'.repeat(3);
  const seed = antdDefaultCodeTheme(modern);
  expect(seed).toEqual({
    colorPrimary: "#1677ff",
    colorSuccess: "#52c41a",
    colorWarning: "#faad14",
    colorError: "#ff4d4f",
    colorInfo: "#1677ff",
  });
  const old = new Window().document as unknown as Document;
  old.body.innerHTML = '<button class="ant-btn"></button>'.repeat(3);
  expect(antdDefaultCodeTheme(old)).toBeUndefined();
});
