import {
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

const PROPERTY = /^--bs-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SCALE =
  /^(?:blue|indigo|purple|pink|red|orange|yellow|green|teal|cyan|white|black|gray-[1-9]00)$/;
// Copies of gray-600 and gray-800.
const COPIES = new Set(["gray", "gray-dark"]);

/** Bootstrap 5's colours, read from its `--bs-*` root variables; null when there are none. */
export function bootstrapThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const primary = props["--bs-primary"];
  if (
    typeof primary !== "string" ||
    primary.trim().length > MAX_LIBRARY_TEXT ||
    !isColor(primary.trim())
  ) {
    return null;
  }
  const colors: LibraryColor[] = [];
  for (const [prop, value] of Object.entries(props)) {
    if (colors.length >= MAX_LIBRARY_COLORS) break;
    const match = PROPERTY.exec(prop);
    if (!match || typeof value !== "string") continue;
    const name = match[1];
    if (name.length > MAX_LIBRARY_TEXT || name.endsWith("-rgb") || COPIES.has(name)) continue;
    const light = value.trim();
    if (light.length > MAX_LIBRARY_TEXT || notAColor(light) || !isColor(light)) continue;
    colors.push({ name, kind: SCALE.test(name) ? "scale" : "semantic", light });
  }
  return { library: "bootstrap", label: "Bootstrap", colors };
}
