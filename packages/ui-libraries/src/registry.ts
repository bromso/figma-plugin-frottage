import { antd } from "./antd";
import { baseUi } from "./base-ui";
import { bootstrap } from "./bootstrap";
import { chakra } from "./chakra";
import { daisyui } from "./daisyui";
import { heroui } from "./heroui";
import { mantine } from "./mantine";
import { mui } from "./mui";
import { radix } from "./radix";
import { radixThemes } from "./radix-themes";
import type { LibraryAdapter } from "./types";

export const ADAPTERS: LibraryAdapter[] = [
  mui,
  bootstrap,
  antd,
  chakra,
  mantine,
  heroui,
  daisyui,
  baseUi,
  radixThemes,
  radix,
];

export function detectLibrary(doc: Document): LibraryAdapter | null {
  for (const adapter of ADAPTERS) {
    try {
      if (adapter.detect(doc)) return adapter;
    } catch {
      // A broken detector must not hide the others.
    }
  }
  return null;
}

// The page's headless libraries other than its primary one, in registry order: each names the
// parts written in its own dialect. A detector that throws counts as absent.
export function detectHeadless(doc: Document, primary: LibraryAdapter | null): LibraryAdapter[] {
  return ADAPTERS.filter((adapter) => {
    try {
      return adapter.headless === true && adapter !== primary && adapter.detect(doc);
    } catch {
      return false;
    }
  });
}

export function adapterById(id: string): LibraryAdapter | null {
  return ADAPTERS.find((a) => a.id === id) ?? null;
}
