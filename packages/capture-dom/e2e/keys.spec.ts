import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Capture, CaptureNode } from "@repo/capture-schema";

// The walker bundled as the extension injects it: once per capture, into the same document.
let walk = "";
test.beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "frottage-keys-"));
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
  __frottageCapture: {
    captureDocument: (doc: Document, env: { now: () => string; toolVersion: string }) => Capture;
  };
};

/** One capture, with the walker injected anew, as each width of a run is. */
async function capture(page: Page): Promise<Capture> {
  await page.addScriptTag({ content: walk });
  const json = await page.evaluate(() =>
    JSON.stringify(
      (globalThis as unknown as Hooks).__frottageCapture.captureDocument(document, {
        now: () => "2026-01-01T00:00:00.000Z",
        toolVersion: "test",
      })
    )
  );
  return JSON.parse(json) as Capture;
}

/** Each node's key by what names it: its element id, or its text. */
function keysBy(c: Capture): Map<string, string> {
  const out = new Map<string, string>();
  const go = (n: CaptureNode) => {
    const name = n.kind === "text" ? `text:${n.text}` : n.semantic.id;
    if (name && n.key) out.set(name, n.key);
    if ("children" in n) for (const child of n.children) go(child);
  };
  go(c.root);
  return out;
}

const allKeys = (c: Capture): string[] => {
  const out: string[] = [];
  const go = (n: CaptureNode) => {
    out.push(n.key ?? "");
    if ("children" in n) for (const child of n.children) go(child);
  };
  go(c.root);
  return out;
};

test("captures at two widths of one page share keys, and what is hidden is absent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/keys.html");
  const wide = await capture(page);
  await page.setViewportSize({ width: 390, height: 800 });
  const narrow = await capture(page);

  expect(wide.keys?.document).toBeTruthy();
  expect(narrow.keys?.document).toBe(wide.keys?.document);
  const [w, n] = [keysBy(wide), keysBy(narrow)];
  for (const name of ["title", "one", "two", "text:Two", "text:Keys"]) {
    expect(w.get(name), name).toBeTruthy();
    expect(n.get(name), name).toBe(w.get(name));
  }
  // The navigation shows from 768 px, the menu button below it.
  expect(w.has("nav")).toBe(true);
  expect(n.has("nav")).toBe(false);
  expect(n.has("menu")).toBe(true);
  expect(w.has("menu")).toBe(false);
  // Every node has a key, and no two nodes of one capture share one.
  for (const c of [wide, narrow]) {
    const keys = allKeys(c);
    expect(keys.every((k) => k !== "")).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  }
  // A text block's key is under its parent's.
  expect(w.get("text:Two")).toBe(`${w.get("two")}/t0`);
});

test("after a reload the document is another, so its keys are not taken as shared", async ({
  page,
}) => {
  await page.goto("/keys.html");
  const first = await capture(page);
  await page.reload();
  const second = await capture(page);
  expect(second.keys?.document).toBeTruthy();
  expect(second.keys?.document).not.toBe(first.keys?.document);
});
