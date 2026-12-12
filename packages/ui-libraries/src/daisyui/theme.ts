import { MAX_LIBRARY_TEXT } from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";
import { OKLCH_PARTS } from "./detect";

// [v5 name, v4 short name], in the palette's fixed order.
const NAMES: [string, string][] = [
  ["base-100", "b1"],
  ["base-200", "b2"],
  ["base-300", "b3"],
  ["base-content", "bc"],
  ["primary", "p"],
  ["primary-content", "pc"],
  ["secondary", "s"],
  ["secondary-content", "sc"],
  ["accent", "a"],
  ["accent-content", "ac"],
  ["neutral", "n"],
  ["neutral-content", "nc"],
  ["info", "in"],
  ["info-content", "inc"],
  ["success", "su"],
  ["success-content", "suc"],
  ["warning", "wa"],
  ["warning-content", "wac"],
  ["error", "er"],
  ["error-content", "erc"],
];

// DaisyUI writes its variables on <html>.
export const daisyuiThemeElement = (doc: Document): Element | null => doc.documentElement;

/** The 20 colours: v5's `--color-<name>`, else v4's bare OKLCH short name as `oklch(...)`. Null without primary. */
export function daisyuiThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const get = (k: string) => (typeof props[k] === "string" ? props[k].trim() : "");
  const colors: LibraryColor[] = [];
  for (const [name, short] of NAMES) {
    let v = get(`--color-${name}`);
    if (!v) {
      const bare = get(`--${short}`);
      v = OKLCH_PARTS.test(bare) ? `oklch(${bare})` : "";
    }
    if (v && v.length <= MAX_LIBRARY_TEXT && isColor(v)) {
      colors.push({ name, kind: "semantic", light: v });
    }
  }
  if (!colors.some((c) => c.name === "primary")) return null;
  return { library: "daisyui", label: "DaisyUI", colors };
}
