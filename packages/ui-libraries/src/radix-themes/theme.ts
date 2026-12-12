import {
  LIBRARY_COLOR_NAME,
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import type { IsColor, LibraryColor, LibraryTheme } from "../types";

const SCAN_LIMIT = 5000;
const PALETTE = /^[a-z]+$/;
const NAME = new RegExp(LIBRARY_COLOR_NAME);
const STEPS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const ALPHA = STEPS.map((s) => `a${s}`);
const EXTRAS = ["contrast", "surface"];

/** The element Radix Themes' custom properties are read from: the root theme, else the first one. */
export function radixThemesThemeElement(doc: Document): Element | null {
  return (
    doc.querySelector('.radix-themes[data-is-root-theme="true"]') ??
    doc.querySelector(".radix-themes")
  );
}

// The named palettes the page uses: the root's accent and gray, and each element's own accent.
function usedPalettes(doc: Document): string[] {
  const used = new Set<string>();
  const add = (value: string | null | undefined) => {
    const v = value?.trim();
    if (v && PALETTE.test(v)) used.add(v);
  };
  const root = radixThemesThemeElement(doc);
  add(root?.getAttribute("data-accent-color"));
  add(root?.getAttribute("data-gray-color"));
  const nodes = doc.querySelectorAll("[data-accent-color]");
  const end = Math.min(nodes.length, SCAN_LIMIT);
  for (let i = 0; i < end; i++) add(nodes[i].getAttribute("data-accent-color"));
  return [...used];
}

/** Radix Themes' colours, read from the theme element's custom properties; null without a colour accent and gray. */
export function radixThemesThemeFromCss(
  props: Record<string, string>,
  isColor: IsColor,
  doc?: Document
): LibraryTheme | null {
  const read = (prop: string): string | null => {
    const value = props[prop];
    if (typeof value !== "string") return null;
    const v = value.trim();
    return v.length > MAX_LIBRARY_TEXT || notAColor(v) || !isColor(v) ? null : v;
  };
  if (read("--accent-9") === null || read("--gray-9") === null) return null;
  const semantic: LibraryColor[] = [];
  const palettes: LibraryColor[][] = [];
  const seen = new Set<string>();
  const push = (list: LibraryColor[], kind: LibraryColor["kind"], name: string, prop: string) => {
    const light = read(prop);
    if (light === null || seen.has(name) || !NAME.test(name)) return;
    seen.add(name);
    list.push({ name, kind, light });
  };
  for (const palette of ["accent", "gray"]) {
    for (const step of [...STEPS, ...ALPHA, ...EXTRAS]) {
      push(semantic, "semantic", `${palette}/${step}`, `--${palette}-${step}`);
    }
  }
  for (const name of ["background", "panel-solid", "surface"]) {
    push(semantic, "semantic", `color/${name}`, `--color-${name}`);
  }
  for (const palette of doc ? usedPalettes(doc) : []) {
    const scale: LibraryColor[] = [];
    for (const step of [...STEPS, ...ALPHA]) {
      push(scale, "scale", `${palette}/${step}`, `--${palette}-${step}`);
    }
    if (scale.length > 0) palettes.push(scale);
  }
  // Semantic colours first, then whole palettes while each fits under the cap.
  // Stop at the first palette that does not fit, so the result is deterministic and never cuts a palette mid-way.
  const colors = semantic.slice(0, MAX_LIBRARY_COLORS);
  for (const scale of palettes) {
    if (colors.length + scale.length > MAX_LIBRARY_COLORS) break;
    colors.push(...scale);
  }
  return { library: "radix-themes", label: "Radix Themes", colors };
}
