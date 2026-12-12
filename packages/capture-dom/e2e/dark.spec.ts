import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Capture, CaptureNode, ElementNode } from "@repo/capture-schema";

let walk = "";
test.beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "tracer-dark-"));
  const out = join(dir, "out.js");
  execFileSync(
    "bun",
    [
      "build",
      fileURLToPath(new URL("./entry.ts", import.meta.url)),
      "--target=browser",
      "--format=iife",
      `--outfile=${out}`,
    ],
    { stdio: "pipe" }
  );
  walk = readFileSync(out, "utf8");
  rmSync(dir, { recursive: true, force: true });
});

type Hooks = {
  __tracerCapture: {
    captureDocument: (doc: Document, env: { now: () => string; toolVersion: string }) => Capture;
    darkContext: (doc: Document) => unknown;
    inOtherTheme: (
      doc: Document,
      context: unknown,
      run: () => Capture
    ) => Promise<{ theme: string; value: Capture }>;
  };
};

/** The page's capture, then its pair in the other theme, and `<html>` before and after. */
async function pair(page: Page, path: string, setup?: string) {
  await page.goto(path);
  if (setup && setup !== "fail") await page.evaluate(setup);
  await page.addScriptTag({ content: walk });
  return page.evaluate(async (fail) => {
    const hooks = (globalThis as unknown as Hooks).__tracerCapture;
    const env = { now: () => "2026-01-01T00:00:00.000Z", toolVersion: "test" };
    const html = () => document.documentElement.outerHTML.split(">")[0];
    const before = html();
    const styles = document.querySelectorAll("style").length;
    const twin = hooks.captureDocument(document, env);
    const context = hooks.darkContext(document);
    let other: { theme: string; value: Capture } | null = null;
    let error = "";
    try {
      other = await hooks.inOtherTheme(document, context, () => {
        if (fail) throw new Error("walk failed");
        return hooks.captureDocument(document, env);
      });
    } catch (e) {
      error = String(e);
    }
    return {
      context,
      theme: other?.theme,
      twin: JSON.stringify(twin),
      other: other ? JSON.stringify(other.value) : "",
      same: html() === before && document.querySelectorAll("style").length === styles,
      error,
    };
  }, setup === "fail");
}

function all(node: CaptureNode, out: ElementNode[] = []): ElementNode[] {
  if (node.kind === "element") {
    out.push(node);
    for (const child of node.children) all(child, out);
  }
  return out;
}
const byClass = (c: Capture, cls: string) => all(c.root).find((n) => n.semantic.className === cls);
const textIn = (c: Capture, cls: string) => {
  const el = byClass(c, cls);
  const t = el?.children.find((n) => n.kind === "text");
  return t && t.kind === "text" ? t.runs[0]?.color : undefined;
};

test("a light page's pair is its dark mode: element-level variables, utilities and hiding", async ({
  page,
}) => {
  const r = await pair(page, "/dark.html");
  expect(r.context).toEqual({ kind: "class", name: "dark" });
  expect(r.theme).toBe("Dark");
  expect(r.same).toBe(true);
  const twin = JSON.parse(r.twin) as Capture;
  const dark = JSON.parse(r.other) as Capture;
  // The prose body: #374151 in Light, #d1d5db in Dark.
  expect(textIn(twin, "para")?.r).toBeCloseTo(0x37 / 255, 2);
  expect(textIn(dark, "para")?.r).toBeCloseTo(0xd1 / 255, 2);
  // The button's dark background, read at once: transitions are stopped for the pass.
  expect(byClass(dark, "btn")?.style.backgroundColor.r).toBeCloseTo(0x26 / 255, 2);
  // The moon is scaled to nothing in Light, as Tailwind 4's scale-0 does.
  // Scaled to nothing in Light, with what it holds.
  expect(byClass(twin, "moon")).toBeUndefined();
  expect(JSON.stringify(twin)).not.toContain('"*"');
  expect(byClass(dark, "moon")?.visible).toBe(true);
  // The sun shows only in Light.
  expect(byClass(twin, "sun")?.visible).toBe(true);
  expect(byClass(dark, "sun")?.visible ?? false).toBe(false);
  // The same elements, by key.
  const keys = (c: Capture) =>
    all(c.root)
      .map((n) => n.key)
      .filter(Boolean)
      .sort();
  // Every element pairs but the moon, which shows only in Dark and is dropped from Light.
  const moon = byClass(dark, "moon")?.key;
  expect(keys(dark).filter((k) => !keys(twin).includes(k))).toEqual([moon]);
});

test("a page loaded dark is paired with its Light mode, and stays dark after", async ({ page }) => {
  const r = await pair(page, "/dark.html", "document.documentElement.classList.add('dark')");
  expect(r.theme).toBe("Light");
  expect(r.same).toBe(true);
  expect(textIn(JSON.parse(r.other) as Capture, "para")?.r).toBeCloseTo(0x37 / 255, 2);
});

test("a walk that fails in the other theme leaves the page as it was", async ({ page }) => {
  const r = await pair(page, "/dark.html", "fail");
  expect(r.error).toContain("walk failed");
  expect(r.same).toBe(true);
});

test("a site with dark utilities and no theme variables is switched too", async ({ page }) => {
  const r = await pair(page, "/dark-utilities.html");
  expect(r.context).toEqual({ kind: "class", name: "dark" });
  const dark = JSON.parse(r.other) as Capture;
  expect(byClass(dark, "card")?.style.backgroundColor.r).toBeCloseTo(0x11 / 255, 2);
  expect(r.same).toBe(true);
});

const customProps = (c: Capture) =>
  (c.tokens as unknown as { cssCustomProperties: Record<string, string> }).cssCustomProperties;

test("a Chakra v3 page's layered .dark theme is its Dark mode", async ({ page }) => {
  const r = await pair(page, "/dark-chakra-v3.html");
  expect(r.theme).toBe("Dark");
  expect(r.same).toBe(true);
  const dark = JSON.parse(r.other) as Capture;
  expect(customProps(dark)["--chakra-colors-fg"].toLowerCase()).toBe("#fafafa");
});

test("a Chakra v2 page's [data-theme=dark] theme is its Dark mode", async ({ page }) => {
  const r = await pair(page, "/dark-chakra-v2.html");
  expect(r.theme).toBe("Dark");
  expect(r.same).toBe(true);
  const dark = JSON.parse(r.other) as Capture;
  expect(customProps(dark)["--chakra-colors-chakra-body-text"].replace(/\s/g, "")).toBe(
    "rgba(255,255,255,0.92)"
  );
});

test("a Chakra v2 page's grouped [data-theme] base rule names no mode", async ({ page }) => {
  const r = await pair(page, "/dark-chakra-v2-real.html");
  expect(r.theme).toBe("Dark");
  expect(r.same).toBe(true);
  const twin = JSON.parse(r.twin) as Capture;
  const modes = twin.tokens.themes?.map((t) => t.mode) ?? [];
  expect(modes).not.toContain("Data theme");
  expect(modes).toContain("Dark");
  expect(twin.tokens.activeTheme).toBe("Light");
  const dark = JSON.parse(r.other) as Capture;
  expect(customProps(dark)["--chakra-colors-chakra-body-text"].replace(/\s/g, "")).toBe(
    "rgba(255,255,255,0.92)"
  );
  expect(customProps(dark)["--chakra-colors-gray-500"].toLowerCase()).toBe("#718096");
});
