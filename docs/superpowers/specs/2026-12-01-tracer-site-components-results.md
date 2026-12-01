# Tracer site components: results

## Stage 1

- **The pass:** `findSiteParts` (figma-mapper `site.ts`) signs every entry's frames with the structural pass's helpers. It groups the frames of at least 5 layers by device and look, and keeps the looks on two or more pages, once per frame. The largest wins unless an inner part reaches more pages.
- **Across devices:** the same part is joined by element key. When its shape differs between devices, each occurrence carries `{ device }`.
- **The merge:** `mergeSite` adds the parts to each entry's named components before `shareComponents`. `shareVariantSets` lets a site name qualify with two occurrences in all (`siteNames`), and forces the `device` prop as an axis.
- **The report:** `Site components: Header (2 pages).` and `Header: a variant per device (its layout changes between them).`
- **Tests:** `site.test.ts`, and the site merge tests in `devices.test.ts`.

### Not yet run on Mainline

No capture file was at hand. The owner re-imports Mainline to check goals 1–4.

### Rulings during the build

- Signing lives in `site.ts`, built from the structural pass's exported helpers. The structural pass is unchanged.
- A nested named component's layers count fully toward the 5-layer minimum, since the inputs aren't extracted yet.
- The `device` prop is forced as an axis for site parts: a frame holds one header, so it never varies within an entry.
