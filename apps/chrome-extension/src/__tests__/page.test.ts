import { describe, expect, test } from "bun:test";
import {
  allowAccessAndRecapture,
  applyLanguages,
  applyProbe,
  BREAKPOINT_WAIT_MS,
  canCapture,
  captureCountLine,
  captureFilename,
  captureLabel,
  cleanLanguage,
  cleanSite,
  cleanThemes,
  DEVICE_HEIGHTS,
  DEVICES,
  friendlyError,
  imageAdvice,
  initialLanguages,
  initialThemes,
  isRestrictedUrl,
  LABEL_MAX,
  leftOutLine,
  NO_DARK_HINT,
  NO_LIGHT_HINT,
  NO_THEME_HINT,
  nodeAdvice,
  normaliseVersion,
  otherOrigins,
  pageOrigin,
  pageVersion,
  parseChoices,
  parseWidths,
  popupView,
  rerunRequest,
  runTotal,
  themeHint,
  tickedLanguages,
  viewportAdvice,
  viewportStatusLabel,
} from "../page";

describe("isRestrictedUrl", () => {
  test.each([
    "chrome://extensions",
    "chrome-extension://abc/popup.html",
    "edge://settings",
    "about:blank",
    "https://chromewebstore.google.com/detail/x",
    "https://chrome.google.com/webstore/detail/x",
  ])("%p is restricted", (url) => {
    expect(isRestrictedUrl(url)).toBe(true);
  });

  test.each([
    undefined,
    "",
    "not a url",
    "https://example.com/",
    "http://localhost:3000/",
    "file:///a/landing.html",
  ])("%p is capturable", (url) => {
    expect(isRestrictedUrl(url)).toBe(false);
  });
});

describe("captureFilename", () => {
  const day = new Date(2026, 9, 31, 12);
  test("uses hostname and local date", () => {
    expect(captureFilename("https://www.example.com/a?b", day)).toBe(
      "www.example.com-2026-10-31.frottage"
    );
  });
  test("always the hostname, port or not", () => {
    expect(captureFilename("https://staging.example.com:8443/", day)).toBe(
      "staging.example.com-2026-10-31.frottage"
    );
    expect(captureFilename("http://127.0.0.1:3000/", day)).toBe("127.0.0.1-2026-10-31.frottage");
    expect(captureFilename("http://localhost:8080/", day)).toBe("localhost-2026-10-31.frottage");
    expect(captureFilename("http://[::1]:8080/", day)).toBe("ipv6--1-2026-10-31.frottage");
  });
  test("page for an empty hostname (file:)", () => {
    expect(captureFilename("file:///a/landing.html", day)).toBe("page-2026-10-31.frottage");
  });
  test("page for unparsable URLs", () => {
    expect(captureFilename("not a url", day)).toBe("page-2026-10-31.frottage");
  });
  test("sanitises unsafe characters", () => {
    expect(captureFilename("https://xn--bcher-kva.example/", day)).toBe(
      "xn--bcher-kva.example-2026-10-31.frottage"
    );
    expect(captureFilename("https://a_b%2F..c.test/", day)).not.toMatch(/[/\\%]/);
  });
});

describe("friendlyError", () => {
  test.each([
    "Cannot access a chrome:// URL",
    "The extensions gallery cannot be scripted.",
    "Frame with ID 0 is showing error page",
    "Cannot access contents of the page. Extension manifest must request permission to access the respective host.",
  ])("maps %p to the restricted message", (raw) => {
    expect(friendlyError(raw)).toBe("This page can't be captured.");
  });
  test("explains file URLs", () => {
    expect(friendlyError('Cannot access contents of url "file:///a/b.html".')).toMatch(
      /Allow access to file URLs/
    );
  });
  test("leaves other errors alone", () => {
    expect(friendlyError("disk full")).toBe("disk full");
  });
});

describe("nodeAdvice", () => {
  test("the popup warns at 5,000 nodes", () => {
    expect(nodeAdvice(4_999, false)).toEqual({ warning: null, offerCollapse: false });
    const advice = nodeAdvice(5_000, false);
    expect(advice.warning).toMatch(/5,000 layers/);
    expect(advice.warning).not.toMatch(/DOM/);
    expect(advice.offerCollapse).toBe(false);
  });
  test("at 20,000 nodes the popup offers a capture without wrappers", () => {
    expect(nodeAdvice(20_000, true).offerCollapse).toBe(true);
    expect(nodeAdvice(20_000, true).warning).toMatch(/left out/);
    // Reaching the count without the limit warning is not a stop.
    expect(nodeAdvice(20_000, false).offerCollapse).toBe(true);
  });
});

describe("imageAdvice", () => {
  test("says nothing when no image was blocked", () => {
    expect(imageAdvice(0, false)).toBeNull();
  });

  test("counts blocked images and offers access when it is not held", () => {
    const a = imageAdvice(3, false);
    expect(a?.message).toContain("3 images could not be read");
    expect(a?.message).toContain("does not allow");
    expect(a?.offerAccess).toBe(true);
    expect(imageAdvice(1, false)?.message).toContain("1 image could not be read");
  });

  test("offers no button once access is held, because the fallback already ran", () => {
    const a = imageAdvice(2, true);
    expect(a?.message).toContain("2 images could not be fetched");
    expect(a?.message).not.toContain("does not allow");
    expect(a?.offerAccess).toBe(false);
  });
});

describe("allowAccessAndRecapture", () => {
  test("after a grant the capture runs again", async () => {
    let runs = 0;
    expect(
      await allowAccessAndRecapture(
        async () => true,
        () => runs++
      )
    ).toBe(true);
    expect(runs).toBe(1);
  });

  test("a declined request keeps everything as it was", async () => {
    let runs = 0;
    expect(
      await allowAccessAndRecapture(
        async () => false,
        () => runs++
      )
    ).toBe(false);
    expect(runs).toBe(0);
  });

  test("a request that throws changes nothing", async () => {
    let runs = 0;
    const request = async () => {
      throw new Error("no gesture");
    };
    expect(await allowAccessAndRecapture(request, () => runs++)).toBe(false);
    expect(runs).toBe(0);
  });
});

describe("captureFilename with a version", () => {
  const day = new Date(2026, 9, 31, 12);
  test("adds the label to the name", () => {
    expect(captureFilename("https://example.com/", day, "Dark")).toBe(
      "example.com-2026-10-31-Dark.frottage"
    );
    expect(captureFilename("https://example.com/", day, "Svenska")).toBe(
      "example.com-2026-10-31-Svenska.frottage"
    );
  });
  test("a filename stays safe with / and .. in a label", () => {
    const name = captureFilename("https://example.com/", day, "../../etc/passwd\\x\u0000\n");
    expect(name).not.toMatch(/[/\\]/);
    expect([...name].some((c) => (c.codePointAt(0) ?? 0) < 0x20)).toBe(false);
    expect(name).not.toContain("..");
    expect(name.startsWith("example.com-2026-10-31-")).toBe(true);
    expect(name.endsWith(".frottage")).toBe(true);
  });
  test("a label with nothing usable leaves the name as it was", () => {
    expect(captureFilename("https://example.com/", day, "///")).toBe(
      "example.com-2026-10-31.frottage"
    );
    expect(captureFilename("https://example.com/", day, "...")).toBe(
      "example.com-2026-10-31.frottage"
    );
  });
});

describe("normaliseVersion", () => {
  test("a lone surrogate doesn't reach the file", () => {
    const label = normaliseVersion("theme", "Dark\ud83d")?.label ?? "";
    expect(label.isWellFormed()).toBe(true);
    expect(label).toBe("Dark\ufffd");
  });

  test("a cut through a character leaves a well-formed label", () => {
    const label = normaliseVersion("theme", `${"x".repeat(39)}\u{1F600}`)?.label ?? "";
    expect(label.isWellFormed()).toBe(true);
    expect(label.length).toBeLessThanOrEqual(40);
  });

  test("label is trimmed, and blank means no version", () => {
    expect(normaliseVersion("theme", "  Dark  ")).toEqual({ label: "Dark", kind: "theme" });
    expect(normaliseVersion("theme", "   ")).toBeUndefined();
    expect(normaliseVersion("theme", "")).toBeUndefined();
    expect(normaliseVersion("theme", undefined)).toBeUndefined();
  });
  test("an unknown kind means no version", () => {
    expect(normaliseVersion("mood", "Dark")).toBeUndefined();
    expect(normaliseVersion(undefined, "Dark")).toBeUndefined();
  });
  test("a label is cut to 40 characters, keeping the text as typed", () => {
    expect(normaliseVersion("language", "a/b".repeat(20))?.label).toBe(
      "a/b".repeat(20).slice(0, 40)
    );
  });
});

describe("pageVersion", () => {
  test("a viewport capture is labelled with what the page was laid out at", () => {
    expect(pageVersion("", 1440)).toEqual({ label: "1440", kind: "viewport", width: 1440 });
  });

  test("a width label carries the typed label", () => {
    expect(pageVersion("Dark", 1512)?.label).toBe("1512 Dark");
    expect(pageVersion("  ", 1512)?.label).toBe("1512");
  });

  test("a long typed label is cut to fit", () => {
    const label = pageVersion("x".repeat(40), 1512)?.label ?? "";
    expect(label.length).toBeLessThanOrEqual(LABEL_MAX);
    expect(label.startsWith("1512 ")).toBe(true);
  });

  test("the filename has no width, and carries a typed label", () => {
    const day = new Date(2026, 10, 1);
    expect(captureFilename("https://www.volvogroup.com/", day)).toBe(
      "www.volvogroup.com-2026-11-01.frottage"
    );
    expect(captureFilename("https://www.volvogroup.com/", day, "Dark")).toBe(
      "www.volvogroup.com-2026-11-01-Dark.frottage"
    );
  });

  test("a missing label is the width alone, at any width", () => {
    expect(pageVersion(undefined, 393)?.label).toBe("393");
    expect(pageVersion(undefined, 1440)?.label).toBe("1440");
  });
});

describe("pageVersion with a device or breakpoint", () => {
  const laptop = { id: "laptop", name: "Laptop", height: 982 };

  test("a device capture is labelled with the device's name and holds the device", () => {
    expect(pageVersion("", 1512, { device: laptop })).toEqual({
      label: "Laptop",
      kind: "viewport",
      device: laptop,
      width: 1512,
    });
  });

  test("a typed label follows the device's name", () => {
    expect(pageVersion("Dark", 1600, { device: laptop })?.label).toBe("Laptop Dark");
  });

  test("an extra capture is labelled with its breakpoint", () => {
    expect(pageVersion(undefined, 1024, { breakpoint: "lg" })).toEqual({
      label: "lg",
      kind: "viewport",
      breakpoint: "lg",
      width: 1024,
    });
  });

  test("a version records the width the page was laid out at", () => {
    expect(pageVersion(undefined, 1024, { breakpoint: "lg" })?.width).toBe(1024);
    expect(pageVersion("", 1512, { device: laptop })?.width).toBe(1512);
    expect(pageVersion("Dark", 1440)?.width).toBe(1440);
    expect(pageVersion("", 0)?.width).toBeUndefined();
  });

  test("a malformed device is left out, and the width labels the capture", () => {
    expect(pageVersion("", 1440, { device: { id: "x", name: "", height: -1 } })).toEqual({
      label: "1440",
      kind: "viewport",
      width: 1440,
    });
  });
});

describe("DEVICE_HEIGHTS", () => {
  test("every device has its nominal height", () => {
    expect(DEVICE_HEIGHTS).toEqual({
      tv: 2160,
      desktop: 900,
      laptop: 982,
      "tablet-landscape": 834,
      "tablet-portrait": 1194,
      "phone-landscape": 390,
      "phone-portrait": 844,
      watch: 242,
    });
  });
});

describe("pageOrigin", () => {
  test("is the URL's origin and path, without query or fragment", () => {
    expect(pageOrigin("https://example.com/a?b=c#d")).toBe("https://example.com/a");
    expect(pageOrigin("https://example.com/a?z=1")).toBe(pageOrigin("https://example.com/a#y"));
    expect(pageOrigin("https://example.com/a")).not.toBe(pageOrigin("https://example.com/b"));
  });

  test("two local files differ, though every file: URL has the same origin", () => {
    expect(pageOrigin("file:///a.html")).not.toBe(pageOrigin("file:///b.html"));
    expect(pageOrigin("file:///a.html")).toBe(pageOrigin("file:///a.html"));
  });

  test("is null when there is no readable URL", () => {
    expect(pageOrigin(undefined)).toBeNull();
    expect(pageOrigin("not a url")).toBeNull();
  });
});

describe("DEVICES", () => {
  test("lists the eight sizes in order", () => {
    expect(DEVICES.map((d) => d.name)).toEqual([
      "TV",
      "Desktop",
      "Laptop",
      "Tablet landscape",
      "Tablet portrait",
      "Phone landscape",
      "Phone portrait",
      "Watch",
    ]);
    expect(DEVICES.map((d) => d.width)).toEqual([3840, 1440, 1512, 1194, 834, 844, 390, 198]);
    expect(DEVICES.filter((d) => d.on).map((d) => d.name)).toEqual([
      "Laptop",
      "Tablet portrait",
      "Phone portrait",
    ]);
  });

  test("landscape tablets and phones turn their icon", () => {
    expect(DEVICES.filter((d) => d.rotate).map((d) => d.name)).toEqual([
      "Tablet landscape",
      "Phone landscape",
    ]);
  });
});

describe("viewport widths", () => {
  test("parseWidths accepts 120 and 3840, and refuses 119 and 3841", () => {
    expect(parseWidths(["1600", " 900 ", "120", "3840"])).toEqual([1600, 900, 120, 3840]);
    expect(parseWidths(["119", "3841", "0", "-5", "", "abc", "12.5", "1e3"])).toEqual([]);
  });

  test("duplicates collapse, keeping the first position", () => {
    expect(parseWidths(["1440", "834", "1440", "0834"])).toEqual([1440, 834]);
  });

  test("saved choices come back, and anything malformed falls back to the defaults", () => {
    const defaults = parseChoices(null);
    expect(defaults.map((c) => c.text)).toEqual(DEVICES.map((d) => String(d.width)));
    expect(defaults.map((c) => c.on)).toEqual(DEVICES.map((d) => d.on));
    const saved = JSON.stringify(
      defaults.map((c, i) => (i === 0 ? { text: "2560", on: true } : c))
    );
    expect(parseChoices(saved)[0]).toEqual({ text: "2560", on: true });
    expect(parseChoices("not json")).toEqual(defaults);
    expect(parseChoices('[{"text":1}]')).toEqual(defaults);
  });

  test("saved choices in the old five-row shape fall back to the defaults", () => {
    const old = JSON.stringify(
      ["1512", "1440", "834", "393", "390"].map((text) => ({ text, on: true }))
    );
    expect(parseChoices(old)).toEqual(parseChoices(null));
  });
});

describe("captureLabel", () => {
  test("names how many sizes the button captures", () => {
    expect(captureLabel(0)).toBe("Capture");
    expect(captureLabel(1)).toBe("Capture 1 size");
    expect(captureLabel(3)).toBe("Capture 3 sizes");
  });
});

describe("popupView", () => {
  test("a run in progress shows over a page that can't be captured", () => {
    const running = { state: "viewport", index: 1, total: 3, label: "1512" } as const;
    expect(popupView(running, true)).toBe("run");
    expect(popupView(running, null)).toBe("run");
    expect(popupView({ state: "idle" }, true)).toBe("restricted");
    expect(popupView({ state: "idle" }, false)).toBe("sizes");
    expect(popupView({ state: "idle" }, null)).toBe("sizes");
  });
});

describe("viewportAdvice", () => {
  const base = {
    state: "viewport-done" as const,
    saved: [
      { label: "1440", width: 1440 },
      { label: "834", width: 834 },
    ],
    filename: "www.volvogroup.com-2026-11-01.frottage" as string | undefined,
    request: { widths: [1440, 834], collapseWrappers: false, versionLabel: "" },
    mismatched: [],
    skipped: [] as number[],
    nodes: 0,
    nodeLimit: false,
    blockedImages: 0,
  };

  test("lists what was saved", () => {
    const a = viewportAdvice(base);
    expect(a.saved).toEqual(["1440", "834"]);
    expect(a.summary).toBe("Saved www.volvogroup.com-2026-11-01.frottage with 1440 and 834.");
    expect(a.stopped).toBeNull();
    expect(a.mismatches).toEqual([]);
  });

  test("a run's real widths are listed when one differs", () => {
    const a = viewportAdvice({ ...base, mismatched: [{ requested: 1512, width: 1497 }] });
    expect(a.mismatches).toEqual(["1512 was captured at 1497."]);
  });

  test("a stopped run says why, and a cancelled one says so", () => {
    expect(
      viewportAdvice({ ...base, stopped: "The page changed address, so the run stopped." }).stopped
    ).toBe("The page changed address, so the run stopped.");
    expect(viewportAdvice({ ...base, cancelled: true }).stopped).toBe("You stopped the run.");
  });

  test("a large page gets the layer-count warning as before", () => {
    expect(viewportAdvice({ ...base, nodes: 12_000 }).nodeWarning).toContain("12,000");
  });

  test("a skipped width is named", () => {
    expect(viewportAdvice({ ...base, skipped: [3840] }).skipped).toEqual([
      "3840 couldn't be reached, so it was skipped.",
    ]);
  });

  test("a language left out is named after the skipped widths", () => {
    const line = "Svenska couldn't be loaded, so it was left out.";
    expect(viewportAdvice({ ...base, skipped: [3840], leftOut: [line] }).skipped).toEqual([
      "3840 couldn't be reached, so it was skipped.",
      line,
    ]);
  });

  test("carries the size and image flags", () => {
    const a = viewportAdvice({ ...base, nodeLimit: true, blockedImages: 3 });
    expect(a.nodeWarning).toContain("20,000");
    expect(a.blockedImages).toBe(3);
  });

  test("the saved line names the file and the widths", () => {
    const three = [
      { label: "1512", width: 1512 },
      { label: "834", width: 834 },
      { label: "390", width: 390 },
    ];
    expect(viewportAdvice({ ...base, saved: three }).summary).toBe(
      "Saved www.volvogroup.com-2026-11-01.frottage with 1512, 834 and 390."
    );
    expect(viewportAdvice({ ...base, saved: three.slice(0, 1) }).summary).toBe(
      "Saved www.volvogroup.com-2026-11-01.frottage with 1512."
    );
  });

  test("with no file the line says so, and a stop reason still shows", () => {
    const none = viewportAdvice({ ...base, saved: [], filename: undefined, cancelled: true });
    expect(none.summary).toBe("No file was saved.");
    expect(none.stopped).toBe("You stopped the run.");
    const partial = viewportAdvice({
      ...base,
      stopped: "The page changed address, so the run stopped.",
    });
    expect(partial.summary).toStartWith("Saved www.volvogroup.com-2026-11-01.frottage");
    expect(partial.stopped).toBe("The page changed address, so the run stopped.");
  });
});

describe("rerunRequest", () => {
  const done = {
    state: "viewport-done" as const,
    saved: [],
    mismatched: [],
    skipped: [] as number[],
    nodes: 0,
    nodeLimit: false,
    blockedImages: 0,
    request: { widths: [1512, 390], collapseWrappers: true, versionLabel: "Dark" },
  };

  test("a re-run sends the widths and wrappers setting, and ignores a saved label", () => {
    expect(rerunRequest(done)).toEqual({
      widths: [1512, 390],
      collapseWrappers: true,
    });
  });

  test("a re-run repeats the pages the run was asked", () => {
    const pages = ["https://site.test/", "https://site.test/about"];
    const out = rerunRequest({ ...done, request: { ...done.request, pages } });
    expect(out.pages).toEqual(pages);
    expect("pages" in rerunRequest(done)).toBe(false);
  });

  test("a re-run repeats the themes the run was asked", () => {
    const themes = { light: true, dark: false };
    const out = rerunRequest({ ...done, request: { ...done.request, themes } });
    expect(out.themes).toEqual(themes);
    expect("versionLabel" in out).toBe(false);
  });

  test("a re-run repeats the devices and breakpoints the run was asked", () => {
    const runWidths = [
      { width: 1512, device: { id: "laptop" as const, name: "Laptop", height: 982 } },
      { width: 1024, breakpoint: "lg" },
    ];
    expect(rerunRequest({ ...done, request: { ...done.request, runWidths } })).toEqual({
      widths: [1512, 390],
      runWidths,
      collapseWrappers: true,
    });
  });

  test("a re-run can turn wrappers off or on without losing the rest", () => {
    expect(
      rerunRequest({ ...done, request: { ...done.request, collapseWrappers: false } }, true)
    ).toEqual({ widths: [1512, 390], collapseWrappers: true });
  });
});

describe("viewportStatusLabel", () => {
  test("names the width and place in the run", () => {
    expect(viewportStatusLabel({ state: "viewport", index: 2, total: 3, label: "1440" })).toBe(
      "Capturing 1440 (2 of 3)…"
    );
  });

  test("names the device", () => {
    expect(viewportStatusLabel({ state: "viewport", index: 1, total: 6, label: "Laptop" })).toBe(
      "Capturing Laptop (1 of 6)…"
    );
  });
});

describe("a label in a filename", () => {
  const nameFor = (label: string) =>
    captureFilename("https://example.com/", new Date(2026, 10, 1), label);
  const part = (label: string) => nameFor(label).replace("example.com-2026-11-01", "");

  test.each([
    ["a zero-width space", "Da\u200brk"],
    ["a soft hyphen", "Da\u00adrk"],
    ["a joiner", "Da\u200drk"],
    ["a right-to-left override", "\u202eDark"],
    ["a byte order mark", "\ufeffDark"],
  ])("%s goes", (_, label) => {
    expect(part(label)).toBe("-Dark.frottage");
  });

  test.each([
    ["a line separator", "Dark\u2028mode"],
    ["a paragraph separator", "Dark\u2029mode"],
    ["a C1 control", "Dark\u0085mode"],
    ["a tilde", "Dark~mode"],
  ])("%s separates words", (_, label) => {
    expect(part(label)).toBe("-Dark-mode.frottage");
  });
});

describe("canCapture", () => {
  const ready = {
    restricted: false,
    tabId: 1,
    sizes: 3,
    breakpointsRead: true,
    themes: { light: true, dark: false },
  };

  test("waits for the page's breakpoints, for at most 1.5 s", () => {
    expect(canCapture(ready)).toBe(true);
    expect(canCapture({ ...ready, breakpointsRead: false })).toBe(false);
    expect(BREAKPOINT_WAIT_MS).toBe(1500);
  });

  test("needs a tab that can be captured and a size", () => {
    expect(canCapture({ ...ready, restricted: null })).toBe(false);
    expect(canCapture({ ...ready, tabId: null })).toBe(false);
    expect(canCapture({ ...ready, sizes: 0 })).toBe(false);
  });
});

describe("canCapture with themes", () => {
  const ready = {
    restricted: false,
    tabId: 1,
    sizes: 3,
    breakpointsRead: true,
    themes: { light: true, dark: false },
  };

  test("needs Light, Dark or both ticked", () => {
    expect(canCapture({ ...ready, themes: { light: true, dark: false } })).toBe(true);
    expect(canCapture({ ...ready, themes: { light: false, dark: true } })).toBe(true);
    expect(canCapture({ ...ready, themes: { light: false, dark: false } })).toBe(false);
  });
});

describe("initialThemes", () => {
  test("Light is ticked, and Dark when the page has a dark theme", () => {
    expect(initialThemes({ ok: true, dark: true })).toEqual({
      themes: { light: true, dark: true },
      darkEnabled: true,
    });
  });

  test("a page with no dark theme leaves Dark unticked and disabled", () => {
    expect(initialThemes({ ok: true, dark: false })).toEqual({
      themes: { light: true, dark: false },
      darkEnabled: false,
    });
  });

  test("a failed or missing probe leaves Dark unticked and enabled", () => {
    const failed = { themes: { light: true, dark: false }, darkEnabled: true };
    expect(initialThemes(undefined)).toEqual(failed);
    expect(initialThemes({ ok: false })).toEqual(failed);
    expect(initialThemes({ ok: true })).toEqual(failed);
  });
});

describe("applyProbe", () => {
  const off = { light: false, dark: true };

  test("untouched boxes take the defaults", () => {
    expect(applyProbe(off, false, { ok: true, dark: false })).toEqual(
      initialThemes({ ok: true, dark: false })
    );
    expect(applyProbe(off, false, { ok: true, dark: true }).themes).toEqual({
      light: true,
      dark: true,
    });
  });

  test("boxes the user changed are kept", () => {
    expect(applyProbe({ light: false, dark: true }, true, { ok: true, dark: true })).toEqual({
      themes: { light: false, dark: true },
      darkEnabled: true,
    });
    expect(applyProbe({ light: false, dark: false }, true, { ok: false })).toEqual({
      themes: { light: false, dark: false },
      darkEnabled: true,
    });
  });

  test("a touched Dark is cleared on a page with no dark theme", () => {
    expect(applyProbe({ light: true, dark: true }, true, { ok: true, dark: false })).toEqual({
      themes: { light: true, dark: false },
      darkEnabled: false,
    });
  });
});

describe("theme hints", () => {
  test("say it exactly", () => {
    expect(NO_DARK_HINT).toBe("This page has no dark theme.");
    expect(NO_THEME_HINT).toBe("Tick Light, Dark or both.");
  });
});

describe("themeHint", () => {
  test("says nothing while a box is ticked", () => {
    expect(themeHint({ light: true, dark: false }, true)).toBeNull();
    expect(themeHint({ light: false, dark: true }, false)).toBeNull();
  });
  test("asks for Light alone when Dark can't be ticked", () => {
    expect(NO_LIGHT_HINT).toBe("Tick Light.");
    expect(themeHint({ light: false, dark: false }, false)).toBe("Tick Light.");
  });
  test("asks for Light, Dark or both when Dark can be ticked", () => {
    expect(themeHint({ light: false, dark: false }, true)).toBe(NO_THEME_HINT);
  });
});

describe("cleanThemes", () => {
  test("keeps a pair of booleans", () => {
    expect(cleanThemes({ light: false, dark: true, extra: 1 })).toEqual({
      light: false,
      dark: true,
    });
  });
  test("anything else is no choice", () => {
    expect(cleanThemes(undefined)).toBeUndefined();
    expect(cleanThemes({ light: "yes", dark: true })).toBeUndefined();
    expect(cleanThemes({ light: true })).toBeUndefined();
    expect(cleanThemes(null)).toBeUndefined();
  });
});

describe("cleanSite", () => {
  const pages = [{ url: "https://example.com/" }, { url: "https://example.com/about" }];
  test("keeps the run's pages and the capture's index", () => {
    expect(cleanSite({ pages, index: 1, extra: 2 })).toEqual({ pages, index: 1 });
  });
  test("anything out of bounds is no site", () => {
    expect(cleanSite(undefined)).toBeUndefined();
    expect(cleanSite({ pages, index: 2 })).toBeUndefined();
    expect(cleanSite({ pages, index: -1 })).toBeUndefined();
    expect(cleanSite({ pages, index: 0.5 })).toBeUndefined();
    expect(cleanSite({ pages: pages.slice(0, 1), index: 0 })).toBeUndefined();
    expect(cleanSite({ pages: [...pages, { url: 3 }], index: 0 })).toBeUndefined();
    const eleven = Array.from({ length: 11 }, (_, i) => ({ url: `https://example.com/${i}` }));
    expect(cleanSite({ pages: eleven, index: 0 })).toBeUndefined();
  });
});

describe("cleanLanguage", () => {
  const SV = { code: "sv", name: "Svenska", url: "https://example.com/sv/", current: false };
  test("keeps a language as the format stores it", () => {
    expect(cleanLanguage({ ...SV, extra: 1 })).toEqual(SV);
  });
  test("keeps the address the run began at, when it is one", () => {
    const base = "https://example.com/en/";
    expect(cleanLanguage({ ...SV, base })).toEqual({ ...SV, base });
    expect(cleanLanguage({ ...SV, base: 1 })).toEqual(SV);
  });
  test("anything else, or anything too long, is no language", () => {
    expect(cleanLanguage(undefined)).toBeUndefined();
    expect(cleanLanguage(null)).toBeUndefined();
    expect(cleanLanguage({ ...SV, current: "no" })).toBeUndefined();
    expect(cleanLanguage({ ...SV, code: "" })).toBeUndefined();
    expect(cleanLanguage({ ...SV, code: "x".repeat(21) })).toBeUndefined();
    expect(cleanLanguage({ ...SV, name: "x".repeat(41) })).toBeUndefined();
    expect(cleanLanguage({ ...SV, url: "x".repeat(2049) })).toBeUndefined();
    expect(cleanLanguage({ ...SV, base: "x".repeat(2049) })).toBeUndefined();
  });
});

describe("languages", () => {
  const en = { code: "en", name: "English", url: "https://site.test/", current: true };
  const sv = { code: "sv", name: "Svenska", url: "https://sv.site.test/", current: false };
  const de = { code: "de", name: "Deutsch", url: "https://site.test/de/", current: false };

  test("initialLanguages lists the probe's languages with the current one ticked", () => {
    expect(initialLanguages({ ok: true, languages: [en, sv] })).toEqual({
      languages: [en, sv],
      ticked: ["en"],
    });
  });

  test("initialLanguages shows nothing for fewer than two, or a failed probe", () => {
    const none = { languages: [], ticked: [] };
    expect(initialLanguages({ ok: true, languages: [en] })).toEqual(none);
    expect(initialLanguages({ ok: true })).toEqual(none);
    expect(initialLanguages({ ok: false })).toEqual(none);
    expect(initialLanguages(undefined)).toEqual(none);
  });

  test("applyLanguages keeps boxes the user changed", () => {
    const reply = { ok: true, languages: [en, sv, de] };
    expect(applyLanguages(["en", "sv"], false, reply).ticked).toEqual(["en"]);
    expect(applyLanguages(["en", "sv"], true, reply).ticked).toEqual(["en", "sv"]);
    expect(applyLanguages(["en", "xx"], true, reply).ticked).toEqual(["en"]);
  });

  test("tickedLanguages puts the current language first and keeps the page's order after it", () => {
    const fr = { code: "fr", name: "Francais", url: "https://site.test/fr/", current: false };
    expect(tickedLanguages([sv, en, de, fr], ["fr", "sv"]).map((l) => l.code)).toEqual([
      "en",
      "sv",
      "fr",
    ]);
    expect(tickedLanguages([en, sv], []).map((l) => l.code)).toEqual(["en"]);
  });

  test("captureCountLine counts every capture and says how", () => {
    expect(captureCountLine(3, 2, 2)).toBe(
      "8 captures: 3 devices × 2 languages, plus 2 for breakpoints"
    );
    expect(captureCountLine(1, 2, 0)).toBe("2 captures: 1 device × 2 languages");
    expect(captureCountLine(2, 3, 1)).toBe(
      "7 captures: 2 devices × 3 languages, plus 1 for breakpoints"
    );
  });

  test("captureCountLine counts every page's captures", () => {
    expect(captureCountLine(3, 1, 0, 4)).toBe("12 captures: 3 devices × 4 pages");
    expect(captureCountLine(3, 1, 2, 4)).toBe("20 captures: 3 devices and 2 breakpoints × 4 pages");
    expect(captureCountLine(1, 1, 1, 2)).toBe("4 captures: 1 device and 1 breakpoint × 2 pages");
    expect(captureCountLine(3, 1, 2, 1)).toBeNull();
  });

  test("runTotal counts every width on every page", () => {
    const asked = [{ width: 1512 }, { width: 390 }, { width: 1024, breakpoint: "lg" }];
    expect(runTotal(asked, undefined, 4)).toBe(12);
    expect(runTotal(asked)).toBe(3);
  });

  test("captureCountLine says nothing for one language", () => {
    expect(captureCountLine(3, 1, 2)).toBeNull();
    expect(captureCountLine(3, 0, 0)).toBeNull();
  });

  test("otherOrigins names each other origin once, and none for the page's own", () => {
    const sv2 = { ...sv, code: "sv-fi", url: "https://sv.site.test/fi/" };
    expect(otherOrigins([en, de], "https://site.test/")).toEqual([]);
    expect(otherOrigins([en, sv, sv2, de], "https://site.test/")).toEqual([
      "https://sv.site.test/*",
    ]);
  });

  test("otherOrigins ignores a language whose address can't be read", () => {
    expect(otherOrigins([{ ...sv, url: "nope" }], "https://site.test/")).toEqual([]);
  });

  test("leftOutLine says it exactly", () => {
    expect(leftOutLine(sv)).toBe("Svenska needs access to sv.site.test, so it was left out.");
  });

  test("rerunRequest repeats the languages the run was asked, and none from an older build", () => {
    const done = {
      state: "viewport-done" as const,
      saved: [],
      mismatched: [],
      skipped: [] as number[],
      nodes: 0,
      nodeLimit: false,
      blockedImages: 0,
      request: { widths: [1512], collapseWrappers: false, versionLabel: "" },
    };
    expect("languages" in rerunRequest(done)).toBe(false);
    const out = rerunRequest({ ...done, request: { ...done.request, languages: [en, sv] } });
    expect(out.languages).toEqual([en, sv]);
  });
});
