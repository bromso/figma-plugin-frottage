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

### Fixed after review

- **Device variants:** a device gets its own variant when the part's look differs between devices, sizes aside: a row on Laptop and a column on Phone, or other padding. Before, the pass only compared child counts.
- **Memory:** signatures are interned across entries. On a synthetic 18-entry site, 2,000-layer pages went from 600 MB to 107 MB, and 5,000-layer pages from about 2 GB to 296 MB (1.2 s).
- **Report:** site parts no longer count as "named by shadcn markers", and get no "variants from the page's code" line.
- **Order and naming:**
  - parts come in page order;
  - an outer part gives way to an inner one that reaches more pages;
  - a wrapper that wins is named by the landmark inside it (`Header`);
  - nothing that holds the page's `<main>` is a part.
- **Still open:**
  - ~~a site part holding a custom-element tag repeated inside it (Astro's `astro-island`, footer columns) can leave an unused structural main in each frame;~~ Checked 2026-12-28, not a defect:
    - a shared main's layers carry its key in their ids, so the structural pass finds no tag for them and makes no component from them (`devices.test.ts`, "a part that repeats a custom element inside it");
    - `astro-island` draws no box (`display: contents`), so the walker never captures it as a layer;
    - nine captures of the Mainline Astro site (home, about and pricing at 1280, 768 and 390 px) mapped as one site gave no definition without a use;
  - the Responsive frame now gets the header as instances, one per device that didn't join.
