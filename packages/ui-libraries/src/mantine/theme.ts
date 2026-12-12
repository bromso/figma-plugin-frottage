import {
  LIBRARY_COLOR_NAME,
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

const SCAN_LIMIT = 5000;
const NAME = new RegExp(LIBRARY_COLOR_NAME);
const SCALE = /^--mantine-color-([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)-0$/;
const STEPS = Array.from({ length: 10 }, (_, i) => String(i));
const SEMANTIC = [
  "body",
  "text",
  "dimmed",
  "error",
  "placeholder",
  "anchor",
  "bright",
  "default",
  "default-hover",
  "default-color",
  "default-border",
  "white",
  "black",
];
const PRIMARY = [
  ...STEPS,
  "filled",
  "filled-hover",
  "light",
  "light-hover",
  "light-color",
  "contrast",
];

/** Mantine's colours, read from <html>'s `--mantine-*` custom properties; null without a colour blue-6 or primary filled. */
export function mantineThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  const read = (prop: string): string | null => {
    const value = props[prop];
    if (typeof value !== "string") return null;
    const v = value.trim();
    return v.length > MAX_LIBRARY_TEXT || notAColor(v) || !isColor(v) ? null : v;
  };
  if (read("--mantine-color-blue-6") === null && read("--mantine-primary-color-filled") === null) {
    return null;
  }
  const color = (kind: LibraryColor["kind"], name: string, prop: string): LibraryColor | null => {
    const light = read(prop);
    return light === null || !NAME.test(name) ? null : { name, kind, light };
  };
  const semantic: LibraryColor[] = [];
  for (const name of SEMANTIC) {
    const c = color("semantic", `color/${name}`, `--mantine-color-${name}`);
    if (c) semantic.push(c);
  }
  for (const token of PRIMARY) {
    const c = color("semantic", `primary/${token}`, `--mantine-primary-color-${token}`);
    if (c) semantic.push(c);
  }
  // Every `--mantine-color-<name>-0…9` scale, standard and custom, kept only when all ten steps are
  // colours. Other palettes' variant tokens (`-filled`, `-light`) derive from the scale: left out.
  const palettes: LibraryColor[][] = [];
  let seen = 0;
  for (const prop of Object.keys(props)) {
    if (++seen > SCAN_LIMIT) break;
    const palette = SCALE.exec(prop)?.[1];
    if (!palette) continue;
    const scale = STEPS.map((s) =>
      color("scale", `${palette}/${s}`, `--mantine-color-${palette}-${s}`)
    );
    if (scale.every((c) => c !== null)) palettes.push(scale as LibraryColor[]);
  }
  // Semantic colours first, then whole palettes while each fits under the cap.
  // Stop at the first palette that does not fit, so the result is deterministic and never cuts a palette mid-way.
  const colors = semantic.slice(0, MAX_LIBRARY_COLORS);
  for (const scale of palettes) {
    if (colors.length + scale.length > MAX_LIBRARY_COLORS) break;
    colors.push(...scale);
  }
  return { library: "mantine", label: "Mantine", colors };
}
