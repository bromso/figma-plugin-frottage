// The page's UI-library theme for `tokens.library`. The component probe, running in the page's own
// world, writes it on <html>; without it, a detected library's adapter reads the CSS variables the
// walk already collected. A page script can write the attribute too, so the value is held by hand
// (Zod stays out of the page script) to the schema's bounds, and a value that fails anywhere is
// ignored whole.
import type { Capture } from "@repo/capture-schema";
import {
  LIBRARY_COLOR_NAME,
  LIBRARY_ID,
  LIBRARY_LABEL,
  MAX_LIBRARY_COLORS,
  MAX_LIBRARY_TEXT,
  notAColor,
} from "@repo/capture-schema/component-rules";
import { LIBRARY_ATTRIBUTE } from "@repo/component-probe/attribute";
import { adapterById, detectLibrary, type LibraryTheme } from "@repo/ui-libraries";

type Library = NonNullable<Capture["tokens"]["library"]>;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function colorOf(v: unknown, isColor: (v: string) => boolean): v is string {
  return (
    typeof v === "string" &&
    v.length > 0 &&
    v.length <= MAX_LIBRARY_TEXT &&
    !notAColor(v) &&
    isColor(v)
  );
}

function validTheme(raw: unknown, isColor: (v: string) => boolean): Library | undefined {
  if (!isRecord(raw)) return undefined;
  const { library, label, colors } = raw;
  if (typeof library !== "string" || !LIBRARY_ID.test(library)) return undefined;
  if (typeof label !== "string" || !LIBRARY_LABEL.test(label)) return undefined;
  // The count first: a forged value must not make the loop long.
  if (!Array.isArray(colors) || colors.length > MAX_LIBRARY_COLORS) return undefined;
  const out: Library["colors"] = [];
  for (const entry of colors) {
    if (!isRecord(entry)) return undefined;
    const { name, kind, light, dark } = entry;
    if (
      typeof name !== "string" ||
      name.length > MAX_LIBRARY_TEXT ||
      !LIBRARY_COLOR_NAME.test(name)
    )
      return undefined;
    if (kind !== "semantic" && kind !== "scale") return undefined;
    if (!colorOf(light, isColor)) return undefined;
    if (dark !== undefined && !colorOf(dark, isColor)) return undefined;
    out.push({ name, kind, light, ...(dark === undefined ? {} : { dark }) });
  }
  return { library, label, colors: out };
}

function fromAttribute(doc: Document, isColor: (v: string) => boolean): Library | undefined {
  const value = doc.documentElement?.getAttribute(LIBRARY_ATTRIBUTE);
  if (value === null || value === undefined) return undefined;
  try {
    return validTheme(JSON.parse(value), isColor);
  } catch {
    return undefined;
  }
}

const MAX_PROPERTIES = 5000;

// The custom properties a style declares, bounded in count and in value length.
export function customProperties(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const view = el.ownerDocument.defaultView;
    const style = view?.getComputedStyle(el);
    if (!style) return out;
    const end = Math.min(style.length, MAX_PROPERTIES);
    for (let i = 0; i < end; i++) {
      const name = style[i];
      if (typeof name !== "string" || !name.startsWith("--")) continue;
      const value = style.getPropertyValue(name).trim();
      if (value.length <= MAX_LIBRARY_TEXT) out[name] = value;
    }
  } catch {
    return {};
  }
  return out;
}

function safely<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

export function readLibrary(
  doc: Document,
  cssCustomProperties: Record<string, string>,
  isColor: (v: string) => boolean
): Library | undefined {
  const adapter = safely(() => detectLibrary(doc));
  const full = adapter ? adapterById(adapter.id) : undefined;
  if (full?.themeElement && full.themeFromCss) {
    const el = safely(() => full.themeElement?.(doc));
    const fromElement = el
      ? safely(() => full.themeFromCss?.(customProperties(el), isColor, doc))
      : undefined;
    const theme = fromElement ? validTheme(fromElement, isColor) : undefined;
    if (theme && theme.colors.length > 0) return theme;
    return fromAttribute(doc, isColor);
  }
  const fromProbe = fromAttribute(doc, isColor);
  if (fromProbe) return fromProbe;
  const theme: LibraryTheme | null | undefined = full?.themeFromCss?.(
    cssCustomProperties,
    isColor,
    doc
  );
  return theme ? validTheme(theme, isColor) : undefined;
}
