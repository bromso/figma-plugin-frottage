import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Capture, CaptureNode, ElementNode } from "@repo/capture-schema";

// The walker and the component probe, bundled as the extension injects them.
let walk = "";
let probe = "";
const bundle = (entry: string): string => {
  const dir = mkdtempSync(join(tmpdir(), "frottage-states-"));
  const out = join(dir, "out.js");
  execFileSync(
    "bun",
    [
      "build",
      fileURLToPath(new URL(entry, import.meta.url)),
      "--target=browser",
      "--format=iife",
      `--outfile=${out}`,
    ],
    { stdio: "pipe" }
  );
  const code = readFileSync(out, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return code;
};
test.beforeAll(() => {
  walk = bundle("./entry.ts");
  probe = bundle("./probe-entry.ts");
});

type Hooks = {
  __frottageCapture: {
    captureDocument: (doc: Document, env: { now: () => string; toolVersion: string }) => Capture;
  };
  __frottageProbe: (doc: Document) => number;
};

async function capture(page: Page): Promise<Capture> {
  await page.goto("/states.html");
  await page.addScriptTag({ content: probe });
  await page.addScriptTag({ content: walk });
  const json = await page.evaluate(() => {
    const hooks = globalThis as unknown as Hooks;
    hooks.__frottageProbe(document);
    return JSON.stringify(
      hooks.__frottageCapture.captureDocument(document, {
        now: () => "2026-01-01T00:00:00.000Z",
        toolVersion: "test",
      })
    );
  });
  return JSON.parse(json) as Capture;
}

function all(node: CaptureNode, out: ElementNode[] = []): ElementNode[] {
  if (node.kind === "element") {
    out.push(node);
    for (const child of node.children) all(child, out);
  }
  return out;
}
const byClass = (c: Capture, cls: string) => all(c.root).find((n) => n.semantic.className === cls);

/** What Chrome itself paints for `css`, as sRGB in 0–1. */
async function chrome(page: Page, css: string) {
  return page.evaluate((value) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return { r: (r ?? 0) / 255, g: (g ?? 0) / 255, b: (b ?? 0) / 255, a: (a ?? 0) / 255 };
  }, css);
}
const close = (got: Record<string, number> | undefined, want: Record<string, number>) => {
  for (const k of ["r", "g", "b", "a"])
    expect(Math.abs((got?.[k] ?? -1) - (want[k] ?? 0))).toBeLessThan(2 / 255);
};

test("a Tailwind 4 button: hover colour, focus ring and border, disabled opacity", async ({
  page,
}) => {
  const c = await capture(page);
  const primary = byClass(c, "primary")?.states;
  close(
    primary?.hover?.backgroundColor,
    await chrome(page, "color-mix(in oklab, oklch(20.5% 0 0) 90%, transparent)")
  );
  close(primary?.focus?.borderColor, await chrome(page, "oklch(70.8% 0 0)"));
  const ring = primary?.focus?.boxShadows;
  expect(ring).toHaveLength(1);
  expect(ring?.[0]).toMatchObject({ inset: false, x: 0, y: 0, blur: 0, spread: 3 });
  close(
    ring?.[0]?.color,
    await chrome(page, "color-mix(in oklab, oklch(70.8% 0 0) 50%, transparent)")
  );
  expect(primary?.disabled?.opacity).toBe(0.5);
  // `outline-none` keeps the site-wide outline off the button.
  expect(primary?.focus?.outline).toBeUndefined();
});

test("a button with a resting shadow keeps it under the ring", async ({ page }) => {
  const c = await capture(page);
  const shadows = byClass(c, "outline")?.states?.focus?.boxShadows;
  expect(shadows?.map((s) => s.spread)).toEqual([3, 0]);
  expect(shadows?.[1]).toMatchObject({ y: 1, blur: 2 });
});

test("a disabled button records its disabled look too", async ({ page }) => {
  const c = await capture(page);
  expect(byClass(c, "off")?.states?.disabled?.opacity).toBe(0.5);
});

test("focus goes on the focus target only; elements outside components get no states", async ({
  page,
}) => {
  const c = await capture(page);
  // The card's link is its focus target and takes the site-wide outline; the card and its title don't.
  expect(byClass(c, "cta")?.states?.focus?.outline).toMatchObject({
    width: 2,
    style: "solid",
    offset: 2,
  });
  expect(byClass(c, "card")?.states?.focus).toBeUndefined();
  expect(byClass(c, "title")?.states?.focus).toBeUndefined();
  expect(byClass(c, "card")?.states?.hover?.backgroundColor).toBeDefined();
  expect(byClass(c, "plain")?.states).toBeUndefined();
  expect(byClass(c, "loose")?.states).toBeUndefined();
  expect(all(c.root).some((n) => "hover" in n)).toBe(false);
});

test("an outline written one longhand per rule is read whole; outline: none takes it away", async ({
  page,
}) => {
  const c = await capture(page);
  const ring = byClass(c, "legacy")?.states?.focus?.outline;
  expect(ring).toMatchObject({ width: 2, style: "solid", offset: 2 });
  close(ring?.color, await chrome(page, "#4f46e5"));
  expect(byClass(c, "no-ring")?.states?.focus?.outline).toBeUndefined();
});

test("each nested component keeps its own focus target", async ({ page }) => {
  const c = await capture(page);
  const inner = all(c.root).filter((n) => n.semantic.className === "inner");
  expect(inner).toHaveLength(4);
  for (const b of inner) expect(b.states?.focus?.borderColor).toBeDefined();
});
