import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PACKAGES = ["component-probe", "capture-dom", "capture-schema", "figma-mapper"];
const MUI_PATTERN =
  /\bMUI\b|Mui[A-Z]|mui\.|\b[Bb]ootstrap\b|["']--bs-|Ant Design|\bantd\b|ant-btn|["'`]--ant-|Chakra UI|chakra-button|--chakra-|Base UI|data-activation-direction|data-base-ui|Radix|data-radix|Radix Themes|radix-themes|rt-[A-Z]|Mantine|mantine-|HeroUI|heroui|NextUI|nextui|DaisyUI|daisyui|daisyUI/;
const PACKAGES_DIR = join(import.meta.dir, "..", "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      out.push(...sourceFiles(full));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      out.push(full);
    }
  }
  return out;
}

describe("library boundary", () => {
  for (const pkg of PACKAGES) {
    test(`${pkg} source names no UI library`, () => {
      const files = sourceFiles(join(PACKAGES_DIR, pkg, "src"));
      expect(files.length).toBeGreaterThan(0);
      const offenders = files.filter((f) => MUI_PATTERN.test(readFileSync(f, "utf8")));
      expect(offenders).toEqual([]);
    });
  }
});
