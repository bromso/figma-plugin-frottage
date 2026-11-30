import { readBreakpoints, readThemes } from "@repo/capture-dom";
import type { PageLanguage } from "@repo/capture-schema";
import { findLanguages } from "./languages";
import { findPages, MAX_SUGGESTIONS, type SitePage } from "./pages";

/** What the page probe leaves for the worker: the breakpoints (when readable), a dark theme and the languages. */
export type PageProbe = {
  widths?: number[];
  unreadable?: number;
  dark: boolean;
  languages: PageLanguage[];
  /** The site's other pages the page links to from its navigation, header or footer. */
  pages: SitePage[];
};

/**
 * Reads the page for the popup. Each read has its own guard, so one that throws never costs the
 * other: a page whose themes cannot be read still gives its breakpoints.
 */
export function probePage(
  doc: Document,
  root: Element,
  isColor: (value: string) => boolean,
  here: string = doc.location?.href ?? ""
): PageProbe {
  let found: { widths: number[]; unreadable: number } | undefined;
  try {
    found = readBreakpoints(doc);
  } catch {
    // No breakpoints: the popup plans no extra captures.
  }
  let dark = false;
  try {
    dark = (readThemes(doc, root, isColor).themes ?? []).some((t) => t.mode === "Dark");
  } catch {
    // No dark theme found; the popup leaves Dark to the user.
  }
  let languages: PageLanguage[] = [];
  try {
    languages = findLanguages(doc, here);
  } catch {
    // No languages: the popup offers no language capture.
  }
  let pages: SitePage[] = [];
  try {
    pages = findPages(doc, here);
  } catch {
    // No pages: the popup offers only the current one.
  }
  return { ...(found ?? {}), dark, languages, pages };
}

const isPage = (p: unknown): p is SitePage => {
  const { url, path, text } = (p ?? {}) as Record<string, unknown>;
  return (
    typeof url === "string" &&
    /^https?:\/\//.test(url) &&
    url.length <= 2048 &&
    typeof path === "string" &&
    path.length <= 2048 &&
    typeof text === "string" &&
    text.length <= 60
  );
};

/** The worker's reply to the popup from what the probe left: whole-number widths, `dark`, the languages and the pages. */
export function probeReply(found: unknown): {
  breakpoints: number[];
  dark: boolean;
  languages: PageLanguage[];
  pages: SitePage[];
} {
  const { widths, dark, languages, pages } = (found ?? {}) as {
    widths?: unknown;
    dark?: unknown;
    languages?: unknown;
    pages?: unknown;
  };
  return {
    breakpoints: Array.isArray(widths)
      ? widths.filter((w): w is number => Number.isInteger(w))
      : [],
    dark: dark === true,
    languages: Array.isArray(languages) ? (languages as PageLanguage[]) : [],
    pages: Array.isArray(pages) ? pages.filter(isPage).slice(0, MAX_SUGGESTIONS) : [],
  };
}
