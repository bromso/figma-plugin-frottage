import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import manifest from "../../chrome.manifest";
import { ICON_SOURCE, renderIcons } from "../icons";

const source = path.resolve(import.meta.dir, "../..", ICON_SOURCE);

describe("renderIcons", () => {
  test("renders every manifest size from the one source icon", async () => {
    const out = mkdtempSync(path.join(tmpdir(), "tracer-icons-"));
    await renderIcons(source, manifest.icons, out);
    for (const [size, file] of Object.entries(manifest.icons)) {
      const written = path.join(out, file);
      expect(existsSync(written)).toBe(true);
      const meta = await sharp(readFileSync(written)).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["png", Number(size), Number(size)]);
      expect(meta.hasAlpha).toBe(true);
    }
  });

  test("the source icon is square and at least as large as the largest size", async () => {
    const meta = await sharp(readFileSync(source)).metadata();
    const largest = Math.max(...Object.keys(manifest.icons).map(Number));
    expect(meta.width).toBe(meta.height);
    expect(meta.width ?? 0).toBeGreaterThanOrEqual(largest);
  });

  test("refuses a source smaller than a size it would have to enlarge", async () => {
    const small = await sharp({
      create: { width: 32, height: 32, channels: 4, background: "#ff0000" },
    })
      .png()
      .toBuffer();
    const dir = mkdtempSync(path.join(tmpdir(), "tracer-icons-"));
    const file = path.join(dir, "small.png");
    await Bun.write(file, small);
    await expect(renderIcons(file, { "48": "icons/icon-48.png" }, dir)).rejects.toThrow("48 px");
  });
});
