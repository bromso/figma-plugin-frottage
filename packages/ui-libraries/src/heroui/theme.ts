import { MAX_LIBRARY_COLORS, MAX_LIBRARY_TEXT } from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

// HeroUI keeps a colour as bare HSL components (`212.02 100% 46.67%`).
export const HSL = /^-?\d*\.?\d+(?:deg)?\s+\d*\.?\d+%\s+\d*\.?\d+%$/;
const BRANDS = ["default", "primary", "secondary", "success", "warning", "danger"];
const SEMANTIC = [
  "background",
  "foreground",
  "content1",
  "content2",
  "content3",
  "content4",
  "divider",
  "focus",
  "overlay",
  ...BRANDS.flatMap((b) => [b, `${b}-foreground`]),
];
const SCALES = [...BRANDS, "foreground"];
const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];

// HeroUI's variables sit on <html>.
export const herouiThemeElement = (doc: Document): Element | null => doc.documentElement;

/** HeroUI's colours from <html>'s `--heroui-*` (else `--nextui-*`) properties; null without a colour primary. */
export function herouiThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor
): LibraryTheme | null {
  // The prefix whose primary is a colour, as detection decides it.
  const set = props["--heroui-primary"];
  const prefix = typeof set === "string" && HSL.test(set.trim()) ? "heroui" : "nextui";
  // Only HSL components become a colour, so radius, opacity and font-size values never do.
  const read = (token: string): string | null => {
    const raw = props[`--${prefix}-${token}`];
    const v = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
    if (!HSL.test(v)) return null;
    const color = `hsl(${v})`;
    return color.length > MAX_LIBRARY_TEXT || !isColor(color) ? null : color;
  };
  if (read("primary") === null) return null;
  const colors: LibraryColor[] = [];
  for (const name of SEMANTIC) {
    const light = read(name);
    if (light) colors.push({ name: `color/${name}`, kind: "semantic", light });
  }
  // Then whole scales while each fits under the cap: a scale missing a step is left out, and the
  // first that does not fit stops the list, so a scale is never cut mid-way.
  for (const scale of SCALES) {
    const steps = STEPS.map((s) => read(`${scale}-${s}`));
    if (steps.some((c) => c === null)) continue;
    if (colors.length + steps.length > MAX_LIBRARY_COLORS) break;
    steps.forEach((light, i) => {
      colors.push({ name: `${scale}/${STEPS[i]}`, kind: "scale", light: light as string });
    });
  }
  return { library: "heroui", label: "HeroUI", colors };
}
