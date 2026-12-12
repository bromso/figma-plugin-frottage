import {
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

const PROPERTY = /^--chakra-colors-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)$/;
const NUMBERED = /^(.+)-(\d+)$/;
const GROUPS = new Set(["fg", "bg", "border"]);
const SCAN_LIMIT = 5000;

/** Chakra UI's colours, read from its `--chakra-colors-*` root variables; null when there are none. */
export function chakraThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const gray = props["--chakra-colors-gray-500"];
  if (
    typeof gray !== "string" ||
    gray.trim().length > MAX_LIBRARY_TEXT ||
    notAColor(gray.trim()) ||
    !isColor(gray.trim())
  ) {
    return null;
  }
  const matched: { raw: string; value: string }[] = [];
  const palettes = new Set<string>();
  let seen = 0;
  for (const [prop, value] of Object.entries(props)) {
    if (++seen > SCAN_LIMIT) break;
    const match = PROPERTY.exec(prop);
    if (!match || typeof value !== "string") continue;
    const raw = match[1];
    matched.push({ raw, value });
    const numbered = NUMBERED.exec(raw);
    if (numbered && !numbered[1].includes("-")) palettes.add(numbered[1]);
  }
  const semantic: LibraryColor[] = [];
  const scale: LibraryColor[] = [];
  for (const { raw, value } of matched) {
    if (raw.length > MAX_LIBRARY_TEXT || raw.startsWith("color-palette-")) continue;
    const light = value.trim();
    if (light.length > MAX_LIBRARY_TEXT || notAColor(light) || !isColor(light)) continue;
    const numbered = NUMBERED.exec(raw);
    let name = raw;
    if (numbered) {
      name = `${numbered[1]}/${numbered[2]}`;
    } else {
      const dash = raw.indexOf("-");
      if (dash > 0) {
        const first = raw.slice(0, dash);
        if (GROUPS.has(first) || palettes.has(first)) name = `${first}/${raw.slice(dash + 1)}`;
      }
    }
    const isScale = numbered !== null || raw === "white" || raw === "black";
    (isScale ? scale : semantic).push({ name, kind: isScale ? "scale" : "semantic", light });
  }
  const colors = [...semantic, ...scale].slice(0, MAX_LIBRARY_COLORS);
  return { library: "chakra", label: "Chakra UI", colors };
}
