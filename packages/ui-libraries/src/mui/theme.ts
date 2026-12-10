import { boundTheme, flattenPalette, MAX_PALETTE_KEYS } from "../palette";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

// The palette groups in the order a designer expects; any other lowercase group follows.
const GROUP_ORDER = [
  "primary",
  "secondary",
  "error",
  "warning",
  "info",
  "success",
  "text",
  "background",
  "divider",
  "action",
  "grey",
  "common",
];
const SCALE_GROUPS = new Set(["grey", "common"]);
const CSS_VAR = /^--(?:[\w-]+?-)?palette-(.+)$/;

// Uppercase-first groups (`Alert`, `Button`) are per-component colours, not the theme palette.
const componentGroup = (group: string): boolean => /^[A-Z]/.test(group);

function groupRank(name: string): number {
  const at = GROUP_ORDER.indexOf(name.split("/")[0]);
  return at === -1 ? GROUP_ORDER.length : at;
}

function kindOf(name: string): LibraryColor["kind"] {
  const parts = name.split("/");
  return SCALE_GROUPS.has(parts[0]) || /^\d+$/.test(parts[parts.length - 1]) ? "scale" : "semantic";
}

function build(light: Map<string, string>, dark: Map<string, string> | null): LibraryTheme | null {
  const colors: LibraryColor[] = [];
  for (const [name, value] of light) {
    const color: LibraryColor = { name, kind: kindOf(name), light: value };
    const other = dark?.get(name);
    if (other !== undefined) color.dark = other;
    colors.push(color);
  }
  // Stable: group order first, then semantic names before scale steps within a group.
  const key = (c: LibraryColor) => groupRank(c.name) * 2 + (c.kind === "scale" ? 1 : 0);
  colors.sort((a, b) => key(a) - key(b));
  const theme = boundTheme({ library: "mui", label: "MUI", colors });
  return theme.colors.length > 0 ? theme : null;
}

// The palette without its component groups; a key that throws on reading is skipped.
function themePalette(palette: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof palette !== "object" || palette === null) return out;
  for (const key of Object.keys(palette).slice(0, MAX_PALETTE_KEYS)) {
    if (componentGroup(key)) continue;
    try {
      out[key] = (palette as Record<string, unknown>)[key];
    } catch {}
  }
  return out;
}

export function muiThemeFromCode(raw: unknown, isColor: IsColor): LibraryTheme | null {
  const read = (scheme: unknown): Map<string, string> | null => {
    try {
      const palette = (scheme as { palette?: unknown } | null)?.palette;
      return palette ? flattenPalette(themePalette(palette), isColor) : null;
    } catch {
      return null;
    }
  };
  try {
    const schemes = (raw as { colorSchemes?: { light?: unknown; dark?: unknown } } | null)
      ?.colorSchemes;
    const light = read(schemes?.light) ?? read(raw);
    if (!light) return null;
    return build(light, read(schemes?.dark));
  } catch {
    return null;
  }
}

export function muiThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const light = new Map<string, string>();
  for (const [prop, value] of Object.entries(props)) {
    const match = CSS_VAR.exec(prop);
    if (!match || typeof value !== "string") continue;
    const path = match[1];
    if (componentGroup(path) || !isColor(value.trim())) continue;
    const name = path.split("-").join("/");
    if (!light.has(name)) light.set(name, value.trim());
  }
  return build(light, null);
}

// The `theme` prop of a provider: an object holding a palette.
export function muiCodeTheme(props: object): object | undefined {
  const theme = (props as { theme?: unknown }).theme;
  return theme && typeof theme === "object" && "palette" in theme ? theme : undefined;
}
