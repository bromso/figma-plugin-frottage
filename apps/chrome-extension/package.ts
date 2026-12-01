// Zips the built extension for the Chrome Web Store: the contents of `dist`, `manifest.json` at the
// zip's root, without the bundle-size reports. The store signs the CRX itself, so this is all an
// upload needs. Writes `tracer-chrome-<version>.zip` beside `dist`.
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import pkg from "./package.json";

const dir = import.meta.dir;
const dist = join(dir, "dist");
if (!existsSync(join(dist, "manifest.json"))) {
  console.error("No built extension in dist: run the build first.");
  process.exit(1);
}
const out = join(dir, `tracer-chrome-${pkg.version}.zip`);
rmSync(out, { force: true });
const zip = Bun.spawnSync(["zip", "-r", "-X", "-q", out, ".", "-x", "meta-*.json", "-x", ".*"], {
  cwd: dist,
  stdout: "inherit",
  stderr: "inherit",
});
if (zip.exitCode !== 0) process.exit(zip.exitCode ?? 1);
console.log(`Wrote ${out}`);
