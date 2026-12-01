// Build-time only: renders the manifest's icon sizes from one source image, so replacing
// `icons/tracer-icon.png` is all it takes to change the icon. Not bundled into the extension.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/** The one icon image, relative to the extension's folder. Square, at least 128 px. */
export const ICON_SOURCE = "icons/tracer-icon.png";

/**
 * Writes each `size → file` icon into `outdir` as a PNG of that size. A size larger than the
 * source is refused, since enlarging would blur it.
 */
export async function renderIcons(
  source: string,
  icons: Record<string, string>,
  outdir: string
): Promise<void> {
  const image = sharp(source);
  const { width = 0, height = 0 } = await image.metadata();
  for (const [size, file] of Object.entries(icons)) {
    const px = Number(size);
    if (px > width || px > height) {
      throw new Error(
        `${source} is ${width}×${height}, too small for the ${px} px icon. Use a square image of at least ${px} px.`
      );
    }
    const out = path.join(outdir, file);
    await mkdir(path.dirname(out), { recursive: true });
    await image
      .clone()
      .resize(px, px, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(out);
  }
}
