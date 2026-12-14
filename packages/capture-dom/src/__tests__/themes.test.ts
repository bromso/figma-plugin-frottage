import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { darkContext, inOtherTheme, readThemes, SWITCH_HAD_NO_EFFECT } from "../themes";

const isColor = (v: string) => /^(#[0-9a-f]{3,8}|rgba?\(.*\)|oklch\(.*\)|red)$/i.test(v);

function read(css: string, rootClass = "", scheme: "light" | "dark" = "light") {
  const win = new Window({ settings: { device: { prefersColorScheme: scheme } } });
  const doc = win.document as unknown as Document;
  doc.head.innerHTML = `<style>${css}</style>`;
  doc.documentElement.className = rootClass;
  return readThemes(doc, doc.documentElement, isColor);
}

const themes = (css: string, rootClass = "") => read(css, rootClass).themes;

describe("readThemes", () => {
  test("reads a class context", () => {
    expect(themes(".dark{--background:oklch(14.5% 0 0)}")).toEqual([
      { context: ".dark", mode: "Dark", properties: { "--background": "oklch(14.5% 0 0)" } },
    ]);
  });

  test("reads a root attribute context", () => {
    expect(themes(':root[data-theme="dark"]{--bg:#000}')).toEqual([
      { context: ':root[data-theme="dark"]', mode: "Dark", properties: { "--bg": "#000" } },
    ]);
  });

  test("reads a prefers-color-scheme block", () => {
    expect(themes("@media (prefers-color-scheme: dark){:root{--bg:#000}}")).toEqual([
      {
        context: "@media (prefers-color-scheme: dark)",
        mode: "Dark",
        properties: { "--bg": "#000" },
      },
    ]);
  });

  test("names other modes in sentence case", () => {
    const found = themes(".theme-blue{--a:#00f}.light{--a:#fff}");
    expect(found?.map((t) => t.mode)).toEqual(["Theme blue", "Light"]);
  });

  test("ignores a rule that does not target the root", () => {
    expect(themes(".card{--x:1px}")).toBeUndefined();
    expect(themes(".a .dark{--x:1px}")).toBeUndefined();
  });

  test("Tailwind's color-scheme utilities are no themes", () => {
    // As Lightning CSS compiles them, with its light-dark() switches. A browser takes `initial`
    // as a color.
    const css =
      ":root{--lightningcss-light:initial;--lightningcss-dark: ;--bg:#fff}" +
      ".scheme-dark{--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark}" +
      ".scheme-light{--lightningcss-light:initial;--lightningcss-dark: ;color-scheme:light}" +
      ".scheme-only-dark{--lightningcss-light: ;--lightningcss-dark:initial}";
    const win = new Window();
    const doc = win.document as unknown as Document;
    doc.head.innerHTML = `<style>${css}</style>`;
    const browser = (v: string) => isColor(v) || v === "initial";
    expect(readThemes(doc, doc.documentElement, browser).themes).toBeUndefined();
  });

  test("matches whole words only", () => {
    expect(
      themes(".highlight{--x:#fff}.lightbox{--x:#fff}.modern{--x:#fff}.nightly{--x:#fff}")
    ).toBeUndefined();
    const found = themes(".high-contrast{--x:#fff}.color-scheme-dark{--x:#000}");
    expect(found?.map((t) => t.mode)).toEqual(["High contrast", "Color scheme dark"]);
  });

  test("a bare class that sets none of the root's own variables is no theme", () => {
    const found = themes(
      ":root{--x-body-bg:#fff}[data-x-theme=dark]{--x-body-bg:#000}.table-light{--x-table-bg:#f8f9fa}.btn-dark{--x-btn-bg:#212529}"
    );
    expect(found?.map((t) => t.mode)).toEqual(["Dark"]);
  });

  test("a bare class that restyles a root variable is still a theme", () => {
    const found = themes(":root{--background:#fff}.dark{--background:#000}");
    expect(found).toEqual([
      { context: ".dark", mode: "Dark", properties: { "--background": "#000" } },
    ]);
  });

  test("a bare class that sets only new variables takes none of the eight places", () => {
    const fake = Array.from({ length: 8 }, (_, i) => `.x${i}-light{--x${i}:#fff}`).join("");
    const found = themes(`:root{--bg:#fff}${fake}.dark{--bg:#000}`);
    expect(found?.map((t) => t.mode)).toEqual(["Dark"]);
  });

  test("with a root attribute context, a bare class is no theme even when it restyles the root", () => {
    const found = themes(
      ":root{--x-body-bg:#fff;--x-emphasis:#000}[data-x-theme=dark]{--x-body-bg:#212529}" +
        ".btn-outline-light{--x-emphasis:#f8f9fa}.carousel-dark{--x-body-bg:#000}"
    );
    expect(found?.map((t) => t.mode)).toEqual(["Dark"]);
  });

  test("with a :root class context, a bare class is no theme", () => {
    const found = themes(":root{--bg:#fff}:root.dark{--bg:#000}.theme-sepia{--bg:#f4ecd8}");
    expect(found?.map((t) => t.mode)).toEqual(["Dark"]);
  });

  test("a prefers-color-scheme block alone leaves bare classes as they were", () => {
    const found = themes(
      ":root{--bg:#fff}@media (prefers-color-scheme: dark){:root{--bg:#000}}.theme-sepia{--bg:#f4ecd8}"
    );
    expect(found?.map((t) => t.mode)).toEqual(["Dark", "Theme sepia"]);
  });

  test("a :root prefix makes any class a context", () => {
    expect(themes(":root.anything{--x:#fff}")?.[0]?.mode).toBe("Anything");
  });

  test("ignores theme rules under print, width and feature conditions", () => {
    expect(
      themes(
        "@media print{.dark{--x:#fff}}@media (min-width: 800px){.dark{--x:#fff}}@supports not (display:grid){.dark{--x:#fff}}"
      )
    ).toBeUndefined();
  });

  test("a plain root rule is no theme", () => {
    expect(themes(":root{--bg:#000}")).toBeUndefined();
    expect(read(":root{--bg:#000}").activeTheme).toBeUndefined();
  });

  test("a context the root matches is a theme, and the active one", () => {
    const found = read(":root{--bg:#fff;--fg:#000;--r:4px}.dark{--bg:#000;--fg:#fff}", "dark");
    expect(found.themes).toEqual([
      { context: ".dark", mode: "Dark", properties: { "--bg": "#000", "--fg": "#fff" } },
    ]);
    expect(found.activeTheme).toBe("Dark");
    // Light is what the root sets outside the context, for what the context changes.
    expect(found.base).toEqual({ "--bg": "#fff", "--fg": "#000" });
  });

  test("a bare attribute grouped with :root is the base, not a theme", () => {
    const readOn = (css: string, value: string) => {
      const win = new Window();
      const doc = win.document as unknown as Document;
      doc.head.innerHTML = `<style>${css}</style>`;
      doc.documentElement.setAttribute("data-theme", value);
      return readThemes(doc, doc.documentElement, isColor);
    };
    const css =
      ':host, :root, [data-theme] { --a: #fff; --b: #000 } :root[data-theme="dark"] { --a: #111 }';
    const light = readOn(css, "light");
    expect(light.themes).toEqual([
      { context: ':root[data-theme="dark"]', mode: "Dark", properties: { "--a": "#111" } },
    ]);
    expect(light.activeTheme).toBeUndefined();
    // In Dark, Light's value for what Dark changes comes from the grouped base rule.
    const dark = readOn(css, "dark");
    expect(dark.themes?.map((t) => t.mode)).toEqual(["Dark"]);
    expect(dark.activeTheme).toBe("Dark");
    expect(dark.base).toEqual({ "--a": "#fff" });
    // On `html` or `:root` too, presence alone names no mode.
    for (const selector of ["html[data-theme]", ":root[data-theme]"]) {
      expect(readOn(`${selector}{--a:#fff}`, "light").themes).toBeUndefined();
    }
  });

  test("an attribute named for a mode value still names that mode", () => {
    expect(themes(":root{--a:#fff} html[dark]{--a:#000}")).toEqual([
      { context: "html[dark]", mode: "Dark", properties: { "--a": "#000" } },
    ]);
    const found = themes(
      ":root{--a:#fff}[data-dark]{--a:#000}[light]{--a:#eee}[night]{--a:#111}[high-contrast]{--a:#222}"
    );
    expect(found?.map((t) => t.mode)).toEqual(["Data dark", "Light", "Night", "High contrast"]);
  });

  test("an attribute naming a value beside the axis still names that mode", () => {
    expect(themes(":root{--a:#fff} html[dark-theme]{--a:#000}")).toEqual([
      { context: "html[dark-theme]", mode: "Dark theme", properties: { "--a": "#000" } },
    ]);
    const found = themes(":root{--a:#fff}[data-dark-mode]{--a:#000}[light-mode]{--a:#eee}");
    expect(found?.map((t) => t.mode)).toEqual(["Data dark mode", "Light mode"]);
  });

  test("an attribute named for the axis names no mode", () => {
    expect(themes(":root, [data-mode] { --a: #fff }")).toBeUndefined();
    expect(
      themes(
        ":root{--a:#fff}[theme]{--a:#000}[data-color-scheme]{--a:#000}[data-bs-theme]{--a:#000}"
      )
    ).toBeUndefined();
  });

  test("an applying prefers-color-scheme block is the active theme", () => {
    const found = read(
      ":root{--bg:#fff;--fg:#000}@media (prefers-color-scheme: dark){:root{--bg:#000}}",
      "",
      "dark"
    );
    expect(found.themes?.map((t) => t.mode)).toEqual(["Dark"]);
    expect(found.activeTheme).toBe("Dark");
    expect(found.base).toEqual({ "--bg": "#fff" });
  });

  test("an inactive context records no active theme or base", () => {
    const found = read(":root{--bg:#fff}.dark{--bg:#000}");
    expect(found.activeTheme).toBeUndefined();
    expect(found.base).toBeUndefined();
  });

  test("the base value follows the cascade: specificity, then order", () => {
    const found = read(
      ":root{--x:#111} html{--x:#222} :root{--y:#333} :root{--y:#444} .dark{--x:#000;--y:#000}",
      "dark"
    );
    expect(found.base).toEqual({ "--x": "#111", "--y": "#444" });
  });

  test("base values pass the token filter and skip other conditions that don't hold", () => {
    const found = read(
      ':root{--a:#fff;--u:#fff}@media print{:root{--a:#123}}:root{--u:url("x.png")}.dark{--a:#000;--u:#000}',
      "dark"
    );
    expect(found.base).toEqual({ "--a": "#fff" });
  });

  test("merges contexts with one mode, later rules winning", () => {
    const found = themes(".dark{--a:#111;--b:#222}[data-theme=dark]{--a:#333}");
    expect(found).toHaveLength(1);
    expect(found?.[0]?.properties).toEqual({ "--a": "#333", "--b": "#222" });
  });

  test("keeps authored text and drops unsafe values", () => {
    const found = themes(
      '.dark{--r:calc(var(--radius) - 2px);--u:url("x.png");--tw-ring:1px;--c:var(--base)}'
    );
    expect(found?.[0]?.properties).toEqual({
      "--r": "calc(var(--radius) - 2px)",
      "--c": "var(--base)",
    });
  });

  test("keeps eight contexts of nine", () => {
    const css = Array.from({ length: 9 }, (_, i) => `.theme-${i}{--a:#00${i}}`).join("");
    expect(themes(css)).toHaveLength(8);
  });

  test("a context with nothing usable takes none of the eight places", () => {
    const empty = Array.from({ length: 8 }, (_, i) => `.theme-e${i}{--u:url(x.png)}`).join("");
    const found = themes(`${empty}.dark{--a:#000}`);
    expect(found?.map((t) => t.mode)).toEqual(["Dark"]);
  });

  test("a mode name over 40 characters or a context over 200 is skipped, not the ones after", () => {
    const longMode = `.theme-${"x".repeat(40)}{--a:#111}`;
    const longContext = `:root[data-theme="${"y".repeat(200)}"]{--a:#222}`;
    const rest = Array.from({ length: 8 }, (_, i) => `.theme-${i}{--a:#00${i}}`).join("");
    const found = themes(`${longMode}${longContext}${rest}`);
    expect(found).toHaveLength(8);
    expect(found?.every((t) => t.mode.length <= 40 && t.context.length <= 200)).toBe(true);
  });

  test("keeps 2,000 properties of a context", () => {
    const body = Array.from({ length: 2100 }, (_, i) => `--p${i}:1px`).join(";");
    const found = themes(`.dark{${body}}`);
    expect(Object.keys(found?.[0]?.properties ?? {})).toHaveLength(2000);
  });
});

describe("darkContext", () => {
  const page = (css: string, rootClass = "") => {
    const doc = new Window().document as unknown as Document;
    doc.head.innerHTML = `<style>${css}</style>`;
    doc.documentElement.className = rootClass;
    return doc;
  };
  const found = (css: string) => darkContext(page(css));

  test("a theme block gives its class or attribute", () => {
    expect(found(".dark{--background:#000}")).toEqual({ kind: "class", name: "dark" });
    expect(found(':root[data-theme="dark"]{--bg:#000}')).toEqual({
      kind: "attribute",
      name: "data-theme",
      value: "dark",
    });
  });

  test("dark utilities alone give it too", () => {
    expect(found(".dark .card{background:#111}")).toEqual({ kind: "class", name: "dark" });
    expect(found(":is(.dark *){color:#fff}")).toEqual({ kind: "class", name: "dark" });
    expect(found("[data-mode=dark] *{color:#fff}")).toEqual({
      kind: "attribute",
      name: "data-mode",
      value: "dark",
    });
  });

  test("other names and a page without dark rules give nothing", () => {
    expect(found(".darkness .x{color:red}")).toBeNull();
    expect(found("[data-theme=dim] .x{color:red}")).toBeNull();
    expect(found(".dark\\:bg-x{color:red}")).toBeNull();
    expect(found("body{color:red}")).toBeNull();
  });
});

const DARK_CSS = "html{background:#fff}.dark,[data-theme=dark]{background:#000}";

describe("inOtherTheme", () => {
  const page = (rootClass: string, attrs: Record<string, string> = {}, css = DARK_CSS) => {
    const doc = new Window().document as unknown as Document;
    doc.head.innerHTML = `<style>${css}</style>`;
    doc.documentElement.className = rootClass;
    for (const [k, v] of Object.entries(attrs)) doc.documentElement.setAttribute(k, v);
    return doc;
  };

  test("adds the context to a light page, and puts the page back word for word", async () => {
    const doc = page("a b", { style: "color-scheme: light" });
    const seen = await inOtherTheme(doc, { kind: "class", name: "dark" }, () => ({
      cls: doc.documentElement.className,
      styles: doc.querySelectorAll("style[data-tracer-pass]").length,
    }));
    expect(seen).toEqual({ theme: "Dark", value: { cls: "a b dark", styles: 1 } });
    expect(doc.documentElement.getAttribute("class")).toBe("a b");
    expect(doc.documentElement.getAttribute("style")).toBe("color-scheme: light");
    expect(doc.querySelectorAll("style[data-tracer-pass]").length).toBe(0);
  });

  test("a dark page is captured in Light; the class keeps its place after", async () => {
    const doc = page("dark a");
    const seen = await inOtherTheme(
      doc,
      { kind: "class", name: "dark" },
      () => doc.documentElement.className
    );
    expect(seen).toEqual({ theme: "Light", value: "a" });
    expect(doc.documentElement.getAttribute("class")).toBe("dark a");
  });

  test("an attribute context, and a run that throws, put everything back", async () => {
    const doc = page("", { "data-theme": "light" });
    await expect(
      inOtherTheme(doc, { kind: "attribute", name: "data-theme", value: "dark" }, () => {
        expect(doc.documentElement.getAttribute("data-theme")).toBe("dark");
        throw new Error("walk failed");
      })
    ).rejects.toThrow("walk failed");
    expect(doc.documentElement.getAttribute("data-theme")).toBe("light");
    expect(doc.querySelectorAll("style[data-tracer-pass]").length).toBe(0);
  });

  test("next-themes' light class comes off while dark, and the inline colour scheme follows", async () => {
    const doc = page("light", { style: "color-scheme: light" });
    const seen = await inOtherTheme(doc, { kind: "class", name: "dark" }, () => ({
      cls: doc.documentElement.className,
      scheme: doc.documentElement.style.colorScheme,
    }));
    expect(seen.value).toEqual({ cls: "dark", scheme: "dark" });
    expect(doc.documentElement.getAttribute("class")).toBe("light");
    expect(doc.documentElement.getAttribute("style")).toBe("color-scheme: light");
  });

  test("a switch that changes nothing the page shows is refused, and nothing is left", async () => {
    const doc = page("", {}, "html{background:#fff}");
    await expect(
      inOtherTheme(doc, { kind: "class", name: "dark" }, () => "walked")
    ).rejects.toThrow(SWITCH_HAD_NO_EFFECT);
    expect(doc.documentElement.getAttribute("class")).toBe("");
    expect(doc.querySelectorAll("style[data-tracer-pass]").length).toBe(0);
  });
});
