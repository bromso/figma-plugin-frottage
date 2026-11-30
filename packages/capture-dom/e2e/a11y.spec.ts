import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { Capture, CaptureNode } from "@repo/capture-schema";

let walk = "";
test.beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "frottage-a11y-"));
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

test("each element records its accessibility facts as Chrome has them", async ({ page }) => {
  await page.goto("/a11y.html");
  await page.addScriptTag({ content: walk });
  const json = await page.evaluate(() =>
    JSON.stringify(
      (globalThis as unknown as Hooks).__frottageCapture.captureDocument(document, {
        now: () => "2026-01-01T00:00:00.000Z",
        toolVersion: "test",
      })
    )
  );
  expect(json).not.toContain("ada@example.com");
  // A field's text is its value: never in a label or a description.
  expect(json).not.toContain("SECRET");
  const nodes = byId(JSON.parse(json) as Capture);
  const facts = (id: string) => nodes.get(id)?.semantic.a11y;
  expect(facts("menu")).toEqual({ focusable: true, states: { expanded: false } });
  expect(facts("off")).toEqual({ states: { disabled: true } });
  expect(facts("email")).toEqual({
    focusable: true,
    label: "Email address",
    inputType: "email",
    states: { required: true },
  });
  expect(facts("agree")?.states?.checked).toBe("true");
  expect(facts("search")).toEqual({ tabIndex: 0, focusable: true, labelledBy: "Search the docs" });
  expect(facts("card")?.pointer).toBe(true);
  // The link inside the card is its text; only the card, where the pointer starts, records it.
  expect(json.match(/"pointer":true/g)).toHaveLength(1);
  expect(facts("deco")).toEqual({ altEmpty: true });
  expect(facts("msg")?.label).toBe("Message");
  expect(facts("country")?.label).toBe("Country");
  expect(facts("described")?.describedBy).toBe("Hint");
});
