import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { Capture, CaptureNode } from "@repo/capture-schema";

let walk = "";
test.beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "frottage-transformed-"));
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

function byId(c: Capture): Map<string, CaptureNode> {
  const out = new Map<string, CaptureNode>();
  const go = (n: CaptureNode) => {
    if (n.semantic.id) out.set(n.semantic.id, n);
    if ("children" in n) for (const child of n.children) go(child);
  };
  go(c.root);
  return out;
}

test("an element moved by a transform keeps its true size, not a whole number of pixels", async ({
  page,
}) => {
  await page.goto("/transformed.html");
  await page.addScriptTag({ content: walk });
  const json = await page.evaluate(() =>
    JSON.stringify(
      (globalThis as unknown as Hooks).__frottageCapture.captureDocument(document, {
        now: () => "2026-01-01T00:00:00.000Z",
        toolVersion: "test",
      })
    )
  );
  const nodes = byId(JSON.parse(json) as Capture);
  const [a, b, c] = ["a", "b", "c"].map((id) => nodes.get(id)?.box) as {
    x: number;
    w: number;
  }[];
  // A third of 1000 px each: side by side they fill the row, with no gap left by rounding.
  expect(a?.w).toBeCloseTo(333.33, 1);
  expect(b?.x).toBeCloseTo((a?.x ?? 0) + (a?.w ?? 0), 1);
  expect((c?.x ?? 0) + (c?.w ?? 0)).toBeCloseTo(1000, 1);
  // A turned element still reports its own size, not its bounding box's.
  const turned = nodes.get("turned")?.box;
  expect(turned?.w).toBeCloseTo(200.5, 1);
  expect(turned?.h).toBeCloseTo(80, 1);
});
