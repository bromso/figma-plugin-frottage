import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  findPages,
  MAX_SUGGESTIONS,
  NOT_A_PAGE,
  NOT_AN_ADDRESS,
  OTHER_SITE,
  pageAddress,
  pageKeyOf,
} from "../pages";

const HERE = "https://site.test/";

function page(body: string) {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = body;
  return doc;
}

describe("findPages", () => {
  test("reads links in nav, header, footer and role=navigation, in document order", () => {
    const doc = page(`
      <header><a href="/about">About</a></header>
      <main><a href="/login">Log in</a></main>
      <nav><a href="/pricing">Pricing</a></nav>
      <div role="navigation"><a href="/faq">FAQ</a></div>
      <footer><a href="/privacy">Privacy</a></footer>`);
    expect(findPages(doc, HERE).map((p) => p.path)).toEqual([
      "/about",
      "/pricing",
      "/faq",
      "/privacy",
    ]);
  });
  test("resolves relative links and dedupes by path without slash or query", () => {
    const doc = page(`<nav>
      <a href="about">About</a>
      <a href="/pricing?plan=pro">Pro</a>
      <a href="/pricing/">Pricing</a>
      <a href="/pricing">Pricing again</a>
    </nav>`);
    const found = findPages(doc, "https://site.test/home/");
    expect(found.map((p) => [p.path, p.url, p.text])).toEqual([
      ["/home/about", "https://site.test/home/about", "About"],
      ["/pricing", "https://site.test/pricing?plan=pro", "Pro"],
    ]);
  });
  test("drops the current page, fragments, other sites, mail links and files", () => {
    const doc = page(`<nav>
      <a href="/#top">Top</a>
      <a href="/">Home</a>
      <a href="#features">Features</a>
      <a href="https://other.test/about">Other</a>
      <a href="mailto:hi@site.test">Mail</a>
      <a href="/brochure.pdf">Brochure</a>
      <a href="/logo.PNG">Logo</a>
      <a href="/contact">Contact</a>
    </nav>`);
    expect(findPages(doc, HERE).map((p) => p.path)).toEqual(["/contact"]);
  });
  test("names a link by its text, then its aria-label, then its path", () => {
    const doc = page(`<nav>
      <a href="/a">  Read
        about us </a>
      <a href="/b" aria-label="Pricing plans"><svg></svg></a>
      <a href="/c"></a>
    </nav>`);
    expect(findPages(doc, HERE).map((p) => p.text)).toEqual([
      "Read about us",
      "Pricing plans",
      "/c",
    ]);
  });
  test("cuts a long name to 60 characters", () => {
    const doc = page(`<nav><a href="/a">${"x".repeat(80)}</a></nav>`);
    expect(findPages(doc, HERE)[0].text.length).toBe(60);
  });
  test(`offers at most ${MAX_SUGGESTIONS}`, () => {
    const links = Array.from({ length: 40 }, (_, i) => `<a href="/p${i}">P${i}</a>`).join("");
    expect(findPages(page(`<nav>${links}</nav>`), HERE)).toHaveLength(MAX_SUGGESTIONS);
  });
});

describe("pageAddress", () => {
  test("takes a path or a full address on this site", () => {
    expect(pageAddress("/about", HERE)).toEqual({ url: "https://site.test/about" });
    expect(pageAddress(" https://site.test/faq ", HERE)).toEqual({ url: "https://site.test/faq" });
  });
  test("refuses another site, a file and something that isn't an address", () => {
    expect(pageAddress("https://other.test/about", HERE)).toEqual({ error: OTHER_SITE });
    expect(pageAddress("/a.pdf", HERE)).toEqual({ error: NOT_A_PAGE });
    expect(pageAddress("http://", HERE)).toEqual({ error: NOT_AN_ADDRESS });
    expect(pageAddress("", HERE)).toEqual({ error: NOT_AN_ADDRESS });
    expect(pageAddress("javascript:alert(1)", HERE)).toEqual({ error: NOT_AN_ADDRESS });
  });
});

describe("pageKeyOf", () => {
  test("ignores a trailing slash, the query and the fragment", () => {
    expect(pageKeyOf("https://site.test/pricing/?a=1#x")).toBe("https://site.test/pricing");
    expect(pageKeyOf("https://site.test/")).toBe("https://site.test/");
    expect(pageKeyOf("ftp://site.test/a")).toBeNull();
    expect(pageKeyOf("nope")).toBeNull();
  });
});
