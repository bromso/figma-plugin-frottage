/** The most pages one run captures, the current one included. */
export const MAX_PAGES = 10;
/** The most suggestions the popup lists. */
export const MAX_SUGGESTIONS = 30;
const TEXT_MAX = 60;

export const OTHER_SITE = "Only pages on this site can be added.";
export const NOT_A_PAGE = "That address is a file, not a page.";
export const NOT_AN_ADDRESS = "That isn't a web address.";
export const PAGES_WITH_LANGUAGES =
  "Several pages can't be captured with several languages yet. Untick the other languages to choose pages.";
export const LANGUAGES_WITH_PAGES =
  "Several languages can't be captured with several pages yet. Untick the other pages to choose languages.";
export const PAGE_LIMIT = "At most 10 pages per run.";

/** A page of the site the popup offers: its address, its path and the link's words. */
export type SitePage = { url: string; path: string; text: string };

const FILE =
  /\.(pdf|zip|png|jpe?g|gif|svg|webp|avif|ico|mp4|webm|mp3|wav|docx?|xlsx?|pptx?|csv|txt|xml|json|rss|dmg|exe|gz|tar|rar|7z)$/i;

const NAV_LINKS = "nav a[href], header a[href], footer a[href], [role='navigation'] a[href]";

function parse(href: string, here: string): URL | null {
  try {
    const url = new URL(href, here);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

const pathOf = (url: URL) =>
  url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") || "/" : url.pathname;

/** Origin + path without a trailing slash; query and fragment dropped. Null when not http(s). */
export function pageKeyOf(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  return `${u.origin}${pathOf(u)}`;
}

const isFile = (url: URL) => FILE.test(url.pathname.split("/").pop() ?? "");

/** The address as a page of `here`'s site, or why not. A path is read against `here`. */
export function pageAddress(input: string, here: string): { url: string } | { error: string } {
  const text = input.trim();
  const site = parse(here, here);
  const url = text ? parse(text, here) : null;
  if (!url || !site || !url.hostname) return { error: NOT_AN_ADDRESS };
  if (url.origin !== site.origin) return { error: OTHER_SITE };
  if (isFile(url)) return { error: NOT_A_PAGE };
  url.hash = "";
  return { url: url.href };
}

function nameOf(a: Element, path: string): string {
  const words = (a.textContent ?? "").replace(/\s+/g, " ").trim();
  const label = a.getAttribute("aria-label")?.replace(/\s+/g, " ").trim();
  return (words || label || path).slice(0, TEXT_MAX);
}

/**
 * The site's other pages the current page links to from its navigation, header or footer: same
 * origin, not a file, not the current page; one per path (ignoring a trailing slash and the
 * query), in document order, at most `MAX_SUGGESTIONS`.
 */
export function findPages(doc: Document, here: string): SitePage[] {
  const site = parse(here, here);
  if (!site) return [];
  const seen = new Set<string>([`${site.origin}${pathOf(site)}`]);
  const found: SitePage[] = [];
  for (const a of doc.querySelectorAll(NAV_LINKS)) {
    if (found.length >= MAX_SUGGESTIONS) break;
    const url = parse(a.getAttribute("href") ?? "", here);
    if (!url || url.origin !== site.origin || isFile(url)) continue;
    const path = pathOf(url);
    const key = `${url.origin}${path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    url.hash = "";
    found.push({ url: url.href, path, text: nameOf(a, path) });
  }
  return found;
}
