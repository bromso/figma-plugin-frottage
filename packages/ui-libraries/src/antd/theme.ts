import {
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";
import { antdElements, isModernAntd } from "./detect";

const PROPERTY = /^--ant-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SEMANTIC = /^color[A-Z][A-Za-z0-9]*$/;
const SCALE =
  /^(?:blue|purple|cyan|green|magenta|pink|red|orange|yellow|volcano|geekblue|gold|lime)(?:[1-9]|10)$/;
const CONTROL = new Set([
  "controlItemBgHover",
  "controlItemBgActive",
  "controlItemBgActiveHover",
  "controlItemBgActiveDisabled",
  "controlOutline",
  "controlTmpOutline",
  "controlErrorOutline",
  "controlWarningOutline",
]);
const SCAN_LIMIT = 5000;

const camel = (kebab: string) => kebab.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** Ant Design 5 and later's colours, read from its `--ant-*` variables; null when there are none. */
export function antdThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const primary = props["--ant-color-primary"];
  if (
    typeof primary !== "string" ||
    primary.trim().length > MAX_LIBRARY_TEXT ||
    !isColor(primary.trim())
  ) {
    return null;
  }
  const semantic: LibraryColor[] = [];
  const scale: LibraryColor[] = [];
  let scanned = 0;
  for (const prop in props) {
    if (++scanned > SCAN_LIMIT) break;
    const match = PROPERTY.exec(prop);
    const value = props[prop];
    if (!match || typeof value !== "string") continue;
    const name = camel(match[1]);
    const kind = SCALE.test(name)
      ? "scale"
      : SEMANTIC.test(name) || CONTROL.has(name)
        ? "semantic"
        : null;
    if (!kind || name.length > MAX_LIBRARY_TEXT) continue;
    const light = value.trim();
    if (light.length > MAX_LIBRARY_TEXT || notAColor(light) || !isColor(light)) continue;
    (kind === "scale" ? scale : semantic).push({ name, kind, light });
  }
  return {
    library: "antd",
    label: "Ant Design",
    colors: semantic.concat(scale).slice(0, MAX_LIBRARY_COLORS),
  };
}

/** The first element carrying the most-used `css-var-*` class, where Ant's variables are set. */
export function antdThemeElement(doc: Document): Element | null {
  const counts = new Map<string, number>();
  const first = new Map<string, Element>();
  for (const el of antdElements(doc)) {
    for (const c of (el.getAttribute("class") ?? "").split(/\s+/)) {
      if (!c.startsWith("css-var-")) continue;
      counts.set(c, (counts.get(c) ?? 0) + 1);
      if (!first.has(c)) first.set(c, el);
    }
  }
  let best: string | null = null;
  for (const [c, n] of counts) if (best === null || n > (counts.get(best) ?? 0)) best = c;
  return best === null ? null : (first.get(best) ?? null);
}

const SEED_KEYS = [
  "colorPrimary",
  "colorSuccess",
  "colorWarning",
  "colorError",
  "colorInfo",
  "colorLink",
  "colorTextBase",
  "colorBgBase",
];

// Ant's default seed colours.
const ANTD_DEFAULT_SEED = {
  colorPrimary: "#1677ff",
  colorSuccess: "#52c41a",
  colorWarning: "#faad14",
  colorError: "#ff4d4f",
  colorInfo: "#1677ff",
};

/** The `token` of a `ConfigProvider` theme (its `value`): an object with a string `colorPrimary`. */
// Reads the page's objects unguarded: a throw must reach the probe's search, which tells it from "none".
export function antdCodeTheme(props: object): object | undefined {
  const value = (props as { value?: unknown }).value;
  const token = value && typeof value === "object" ? (value as { token?: unknown }).token : null;
  return token &&
    typeof token === "object" &&
    typeof (token as { colorPrimary?: unknown }).colorPrimary === "string"
    ? token
    : undefined;
}

/** The colours of Ant's seed token; null without a valid `colorPrimary`. */
export function antdThemeFromCode(raw: unknown, isColor: IsColor): LibraryTheme | null {
  const colors: LibraryColor[] = [];
  for (const name of SEED_KEYS) {
    try {
      const light = (raw as Record<string, unknown>)[name];
      if (
        typeof light === "string" &&
        light.length > 0 &&
        light.length <= MAX_LIBRARY_TEXT &&
        isColor(light)
      ) {
        colors.push({ name, kind: "semantic", light });
      }
    } catch {}
  }
  return colors[0]?.name === "colorPrimary"
    ? { library: "antd", label: "Ant Design", colors }
    : null;
}

/** Ant 5 and later's default seed, for a page that sets none. */
export function antdDefaultCodeTheme(doc: Document): object | undefined {
  return isModernAntd(doc) ? { ...ANTD_DEFAULT_SEED } : undefined;
}
