import { describe, expect, test } from "bun:test";
import { unpackFrottage, unpackFrottageSet } from "@repo/capture-schema";
import { groupVersions, type LoadedFile, pageKey, siteOrder } from "../versions";
import { captureWithTexts, deviceSetFile, versionFile } from "./helpers";

async function load(file: File): Promise<LoadedFile> {
  const { capture, assets } = unpackFrottage(new Uint8Array(await file.arrayBuffer()));
  return { name: file.name, capture, assets };
}

const names = (files: LoadedFile[]) => files.map((f) => f.name);

describe("groupVersions", () => {
  test("files for one page form one set, in viewport width order, widest first", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "a", width: 834, label: "834" })),
      load(versionFile({ name: "b", width: 1425, label: "1440" })),
      load(versionFile({ name: "c", width: 1512, label: "1512" })),
    ]);
    const sets = groupVersions(files);
    expect(sets).toHaveLength(1);
    expect(names(sets[0]?.versions ?? [])).toEqual(["c", "b", "a"]);
    // The label stays what the user chose, though the client width reads 1425.
    expect(sets[0]?.versions[1]?.capture.version?.label).toBe("1440");
  });

  test("themes follow viewports, and languages follow themes", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "dark", width: 1440, label: "Dark", kind: "theme" })),
      load(versionFile({ name: "narrow", width: 834, label: "834" })),
      load(versionFile({ name: "sv", width: 1440, label: "Svenska", kind: "language" })),
      load(versionFile({ name: "wide", width: 1440, label: "1440" })),
    ]);
    expect(names(groupVersions(files)[0]?.versions ?? [])).toEqual([
      "wide",
      "narrow",
      "dark",
      "sv",
    ]);
  });

  test("a run over four pages at three widths groups into four sets, in the run's order", async () => {
    const urls = ["/", "/pricing", "/about", "/faq"].map((p) => `https://site.example${p}`);
    const pages = urls.map((url) => ({ url }));
    const files = await Promise.all(
      urls.flatMap((url, index) =>
        [1512, 834, 390].map(async (width) => {
          const file = await load(
            versionFile({ name: `${index}-${width}`, url, width, label: String(width) })
          );
          return { ...file, capture: { ...file.capture, site: { pages, index } } };
        })
      )
    );
    const sets = groupVersions(files);
    expect(sets.map((s) => names(s.versions))).toEqual(
      [0, 1, 2, 3].map((i) => [`${i}-1512`, `${i}-834`, `${i}-390`])
    );
  });

  test("a file without a label is labelled by its width", async () => {
    const [set] = groupVersions([await load(versionFile({ name: "a", width: 1280 }))]);
    expect(set?.versions[0]?.capture.version).toEqual({ label: "1280", kind: "viewport" });
  });

  test("pages compare by cleaned URL, ignoring a trailing slash, in first-seen order", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "a", url: "https://one.example/p/" })),
      load(versionFile({ name: "b", url: "https://two.example/" })),
      load(versionFile({ name: "c", url: "https://one.example/p" })),
    ]);
    const sets = groupVersions(files);
    expect(sets.map((s) => names(s.versions))).toEqual([["a", "c"], ["b"]]);
  });

  test("any file order gives one version order: kind, width descending, label", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "sv", width: 1440, label: "Svenska", kind: "language" })),
      load(versionFile({ name: "light", width: 1440, label: "Light", kind: "theme" })),
      load(versionFile({ name: "dark", width: 1440, label: "Dark", kind: "theme" })),
      load(versionFile({ name: "dark-narrow", width: 834, label: "A", kind: "theme" })),
      load(versionFile({ name: "wide", width: 1440, label: "1440" })),
    ]);
    const order = ["wide", "dark", "light", "dark-narrow", "sv"];
    expect(names(groupVersions(files)[0]?.versions ?? [])).toEqual(order);
    expect(names(groupVersions([...files].reverse())[0]?.versions ?? [])).toEqual(order);
  });

  test("the same kind, width and label keep file order", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "first", width: 1440, label: "1440" })),
      load(versionFile({ name: "second", width: 1440, label: "1440" })),
      load(versionFile({ name: "third", width: 1440, label: "1440" })),
    ]);
    expect(names(groupVersions(files)[0]?.versions ?? [])).toEqual(["first", "second", "third"]);
  });

  test("an unlabelled file sorts by width among labelled ones and takes its width as label", async () => {
    const files = await Promise.all([
      load(versionFile({ name: "a", width: 834, label: "Tablet" })),
      load(versionFile({ name: "plain", width: 1280 })),
      load(versionFile({ name: "c", width: 1512, label: "Wide" })),
    ]);
    const versions = groupVersions(files)[0]?.versions ?? [];
    expect(names(versions)).toEqual(["c", "plain", "a"]);
    expect(versions.map((v) => v.capture.version?.label)).toEqual(["Wide", "1280", "Tablet"]);
  });

  test("a language run's captures group by the address the run began at", async () => {
    const at = (name: string, url: string, base?: string) => {
      const capture = captureWithTexts(1);
      capture.source.url = url;
      capture.version = { label: name, kind: "viewport" };
      const code = url.includes("/sv/") ? "sv" : "en";
      capture.language = {
        code,
        name: code,
        url,
        current: code === "en",
        ...(base ? { base } : {}),
      };
      return { name, capture, assets: new Map() };
    };
    const base = "https://example.com/en/";
    const sets = groupVersions([
      at("en", "https://example.com/en/", base),
      at("sv", "https://example.com/sv/", base),
      at("other", "https://example.com/sv/other"),
    ]);
    expect(sets.map((s) => names(s.versions))).toEqual([["en", "sv"], ["other"]]);
    expect(sets[0]?.url).toBe("https://example.com/en");
    // Without the address each language is its own page, as before.
    const older = groupVersions([
      at("en", "https://example.com/en/"),
      at("sv", "https://example.com/sv/"),
    ]);
    expect(older.map((s) => names(s.versions))).toEqual([["en"], ["sv"]]);
  });

  test("pageKey drops query, fragment and trailing slash, and survives a bad URL", () => {
    expect(pageKey("https://example.com/a/?x=1#top")).toBe("https://example.com/a");
    expect(pageKey("https://example.com/a")).toBe(pageKey("https://example.com/a/"));
    expect(pageKey("not a url/")).toBe("not a url");
  });

  test("devices come widest first, and extra breakpoint captures after them", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Phone portrait", width: 390 },
        { name: "Laptop", width: 1512 },
      ],
      extras: [{ breakpoint: "lg", width: 1024 }],
    });
    const { captures, assets } = unpackFrottageSet(new Uint8Array(await file.arrayBuffer()));
    const files = captures.map((capture) => ({
      name: capture.version?.label ?? "",
      capture,
      assets,
    }));
    expect(names(groupVersions(files)[0]?.versions ?? [])).toEqual([
      "Laptop",
      "Phone portrait",
      "1024",
    ]);
  });
});

describe("siteOrder", () => {
  const PAGES = [{ url: "https://a.example/" }, { url: "https://a.example/b" }];
  const at = async (url: string, index: number, pages = PAGES) => {
    const file = await load(versionFile({ name: `${index}`, url, label: "1512" }));
    return { ...file, capture: { ...file.capture, site: { pages, index } } };
  };
  test("orders a run's pages by the run, not the file", async () => {
    const sets = groupVersions([
      await at("https://a.example/b", 1),
      await at("https://a.example/", 0),
    ]);
    expect(siteOrder(sets)?.map((s) => s.url)).toEqual([
      "https://a.example",
      "https://a.example/b",
    ]);
  });
  test("two runs dropped together, or one page claimed twice, are not one site", async () => {
    const other = [{ url: "https://b.example/" }, { url: "https://b.example/c" }];
    expect(
      siteOrder(
        groupVersions([
          await at("https://a.example/", 0),
          await at("https://b.example/c", 1, other),
        ])
      )
    ).toBeNull();
    expect(
      siteOrder(
        groupVersions([await at("https://a.example/", 0), await at("https://a.example/b", 0)])
      )
    ).toBeNull();
  });
  test("pages that differ only by query stay two pages of the run", async () => {
    const sets = groupVersions([
      await at("https://a.example/?x=1", 0),
      await at("https://a.example/?x=2", 1),
    ]);
    expect(siteOrder(sets)).toHaveLength(2);
  });
});
