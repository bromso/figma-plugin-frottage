import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as schema from "@repo/capture-schema";
import { type Capture, type CaptureNode, packTracer, TracerFileError } from "@repo/capture-schema";
import * as mapper from "@repo/figma-mapper";
import { DEFAULT_IMPORT_OPTIONS, type ImportOptions, type PlanOp } from "@repo/figma-mapper";
import {
  failureHeading,
  failuresHeading,
  type ImportState,
  isTwin,
  linkLines,
  mergeMissing,
  messageForError,
  type ReviewDecision,
  type ReviewSession,
  runImports,
  sanitizeOptions,
  yieldToPaint,
} from "../import-flow";
import {
  addButtons,
  captureWithTexts,
  deviceSetFile,
  fakePort,
  fontFile,
  imageFile,
  languageSetFile,
  namedFile,
  repeatedFile,
  setFile,
  setFileWithImage,
  siteFile,
  tracerFile,
  versionFile,
} from "./helpers";

async function run(file: File, port = fakePort()) {
  const states: ImportState[] = [];
  await runImports([file], port, (s) => states.push(s));
  return { port, states };
}

describe("messageForError", () => {
  test("too-large names both limits, so oversized page data is not told only 256 MB", () => {
    const text = messageForError(new TracerFileError("too-large"));
    expect(text).toContain("256 MB");
    expect(text).toContain("64 MB");
  });
});

describe("yieldToPaint", () => {
  const original = globalThis.requestAnimationFrame;
  afterEach(() => {
    globalThis.requestAnimationFrame = original;
  });

  test("moves on when the hidden iframe never fires requestAnimationFrame", async () => {
    globalThis.requestAnimationFrame = () => 0;
    const outcome = await Promise.race([
      yieldToPaint().then(() => "resumed"),
      new Promise((r) => setTimeout(() => r("stalled"), 1000)),
    ]);
    expect(outcome).toBe("resumed");
  });

  test("resumes soon after a frame without waiting out the fallback", async () => {
    globalThis.requestAnimationFrame = (fn) => {
      queueMicrotask(() => fn(0));
      return 0;
    };
    const start = performance.now();
    await yieldToPaint();
    expect(performance.now() - start).toBeLessThan(80);
  });
});

describe("runImports", () => {
  test.each([
    ["Pricing | Acme", "https://acme.example/pricing", "Pricing | Acme"],
    ["  Spaced  ", "https://acme.example/", "Spaced"],
    ["", "https://acme.example/pricing", "acme.example"],
    ["   ", "http://localhost:4173/a", "localhost"],
    ["", "file:///a/b.html", "Tracer import"],
    ["", "not a url", "Tracer import"],
  ])("title %p at %s names the root %p", async (title, url, name) => {
    const { port } = await run(namedFile(title, url));
    expect(port.beginMeta?.name).toBe(name);
  });

  test("sends images before ops, and ops in batches of 50", async () => {
    const port = fakePort();
    await runImports([tracerFile(119)], port, () => {});
    expect(port.log[0]).toBe("listFonts");
    expect(port.batchSizes).toEqual([50, 50, 20]);
    expect(port.log.indexOf("begin")).toBeLessThan(port.log.indexOf("batch"));
  });

  test("sends the tokens after begin and before any image or batch", async () => {
    const { port } = await run(await imageFile(true));
    expect(port.log.indexOf("tokens")).toBe(port.log.indexOf("begin") + 1);
    expect(port.log.indexOf("tokens")).toBeLessThan(port.log.indexOf("image"));
    expect(port.tokensSent?.collection).toBe(new URL("https://example.com").hostname);
  });

  test("the done state carries the token counts", async () => {
    const port = fakePort();
    port.endResult = {
      ...port.endResult,
      stylesCreated: 1,
      stylesReused: 2,
      variablesCreated: 3,
      variablesReused: 4,
      tokenFailures: 5,
    };
    const states: ImportState[] = [];
    await runImports([tracerFile(1)], port, (s) => states.push(s));
    expect(states.at(-1)).toMatchObject({
      step: "done",
      stylesCreated: 1,
      stylesReused: 2,
      variablesCreated: 3,
      variablesReused: 4,
      tokenFailures: 5,
    });
  });

  test("a lone capture in a language sends no captured text ids", async () => {
    const port = fakePort();
    const language = { code: "en", name: "English", url: "https://example.com/", current: true };
    await runImports([repeatedFile(3, language)], port, () => {});
    const ops = port.batches.flat();
    const overrides = ops.flatMap((op) => (op.op === "instance" ? op.overrides : []));
    expect(overrides.some((o) => o.kind === "text")).toBe(true);
    expect(JSON.stringify(ops)).not.toContain('"source"');
  });

  test("the done state carries the component counts", async () => {
    const port = fakePort();
    port.endResult = {
      ...port.endResult,
      componentsCreated: 2,
      instancesCreated: 4,
      overrideFailures: 3,
      overrideFailuresInMains: 1,
      layoutFailures: 1,
    };
    const states: ImportState[] = [];
    await runImports([tracerFile(1)], port, (s) => states.push(s));
    expect(states.at(-1)).toMatchObject({
      componentsCreated: 2,
      instancesCreated: 4,
      overrideFailures: 3,
      overrideFailuresInMains: 1,
      layoutFailures: 1,
    });
  });

  test("the done state carries the hover counts", async () => {
    const port = fakePort();
    port.endResult = { ...port.endResult, hoverVariants: 3, hoverFailures: 2 };
    const states: ImportState[] = [];
    await runImports([tracerFile(1)], port, (s) => states.push(s));
    expect(states.at(-1)).toMatchObject({ hoverVariants: 3, hoverFailures: 2 });
  });

  test("sends each image before the first batch", async () => {
    const { port } = await run(await imageFile(true));
    expect(port.log.indexOf("image")).toBeGreaterThan(-1);
    expect(port.log.indexOf("image")).toBeLessThan(port.log.indexOf("batch"));
  });

  test("a newer file says to update and creates nothing", async () => {
    const { port, states } = await run(tracerFile(1, 2));
    expect(states.at(-1)).toEqual({
      step: "error",
      message: "This file needs a newer version of Tracer. Update the plugin and try again.",
    });
    expect(port.log).not.toContain("begin");
  });

  test("a corrupt asset fails before begin", async () => {
    const { port, states } = await run(await imageFile(false));
    expect(states.at(-1)).toMatchObject({ step: "error" });
    expect(port.log).not.toContain("begin");
    expect(port.log).not.toContain("image");
  });

  test("an intact asset passes the hash check", async () => {
    const { states } = await run(await imageFile(true));
    expect(states.at(-1)?.step).toBe("done");
  });

  test("verifies images where crypto.subtle is unavailable", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis.crypto, "subtle");
    Object.defineProperty(globalThis.crypto, "subtle", { value: undefined, configurable: true });
    try {
      const { states } = await run(await imageFile(true));
      expect(states.at(-1)?.step).toBe("done");
    } finally {
      if (original) Object.defineProperty(globalThis.crypto, "subtle", original);
    }
  });

  test("progress counts ops and finishes at the total", async () => {
    const { states } = await run(tracerFile(119));
    const working = states.filter((s) => s.step === "working");
    expect(working.at(-1)).toMatchObject({ step: "working", done: 120, total: 120 });
    expect(working.map((s) => s.done)).toContain(50);
  });

  test("done carries the report and failed counts", async () => {
    const port = fakePort();
    port.endResult = {
      rootId: "1:2",
      failedOps: 3,
      missingImages: 1,
      rewrappedTexts: 4,
      textDriftCount: 6,
      autoLayoutFrames: 5,
      fallbackFrames: 2,
    };
    const { states } = await run(tracerFile(2), port);
    const last = states.at(-1);
    expect(last).toMatchObject({
      step: "done",
      failedOps: 3,
      missingImages: 1,
      rewrappedTexts: 4,
      textDriftCount: 6,
      autoLayoutFrames: 5,
      fallbackFrames: 2,
    });
    if (last?.step === "done") expect(last.report.texts).toBe(2);
  });

  test("a failing batch cancels and shows the generic message", async () => {
    const port = fakePort();
    port.failOn = "batch";
    const { states } = await run(tracerFile(3), port);
    expect(port.log).toContain("cancel");
    expect(states.at(-1)).toEqual({
      step: "error",
      message: "Something went wrong importing this file. Nothing was added to your file.",
    });
  });

  test("an empty rootId is a failure and cancels", async () => {
    const port = fakePort();
    port.endResult = { rootId: "", failedOps: 0 };
    const { states } = await run(tracerFile(1), port);
    expect(states.at(-1)?.step).toBe("error");
    expect(port.log).toContain("cancel");
  });

  test("a file over 300 MB is refused before reading", async () => {
    const big = {
      size: 300 * 1024 * 1024 + 1,
      arrayBuffer: () => Promise.reject(new Error("read")),
    };
    const { port, states } = await run(big as unknown as File);
    expect(states.at(-1)).toMatchObject({ step: "error" });
    expect((states.at(-1) as { message: string }).message).toContain("256 MB");
    expect(port.log).toEqual([]);
  });

  test("garbage with a wrong extension gets the container check", async () => {
    const { states } = await run(new File([new Uint8Array([1, 2, 3])], "x.txt"));
    expect(states.at(-1)).toEqual({
      step: "error",
      message:
        "This isn't a Tracer file. Capture a page with the extension, then choose its .tracer file.",
    });
  });
});

describe("messageForError", () => {
  test("a non-tracer file gets a clear message", () => {
    expect(messageForError(new TracerFileError("not-a-tracer-file"))).toBe(
      "This isn't a Tracer file. Capture a page with the extension, then choose its .tracer file."
    );
  });
  test("too large names the limit", () => {
    expect(messageForError(new TracerFileError("too-large"))).toContain("256 MB");
  });
  test("every code has a plain sentence without technical detail", () => {
    const codes = [
      "not-a-tracer-file",
      "too-large",
      "too-many-nodes",
      "too-deep",
      "invalid-capture",
      "newer-version",
      "missing-asset",
      "corrupt-asset",
    ] as const;
    for (const code of codes) {
      const msg = messageForError(new TracerFileError(code, "ZodError at root.children[3]"));
      expect(msg).not.toContain("Zod");
      expect(msg.endsWith(".")).toBe(true);
    }
  });
  test("other errors get the generic message", () => {
    expect(messageForError(new Error("secret"))).toBe(
      "Something went wrong importing this file. Nothing was added to your file."
    );
  });
});

const fonts = [
  { family: "Inter", style: "Regular" },
  { family: "Roboto", style: "Regular" },
];

/** Two side-by-side texts in a flex row, the first one linked. */
function linkedFlexFile(): File {
  const capture = captureWithTexts(2);
  const root = capture.root as unknown as {
    layout: { display: string };
    children: { box: { x: number; w: number }; runs: { href?: string }[] }[];
  };
  root.layout.display = "flex";
  for (const [i, child] of root.children.entries()) child.box = { ...child.box, x: i * 50, w: 50 };
  if (root.children[0]?.runs[0]) root.children[0].runs[0].href = "https://example.com/x";
  return new File([packTracer(capture, new Map()) as BlobPart], "p.tracer");
}

function confirm(decision: ReviewDecision | null, forceReview = false) {
  const session: ReviewSession & { asked: number } = {
    forceReview,
    asked: 0,
    async decide() {
      session.asked += 1;
      return decision;
    },
  };
  return session;
}

async function runWith(file: File, port: ReturnType<typeof fakePort>, session: ReviewSession) {
  const states: ImportState[] = [];
  await runImports([file], port, (s) => states.push(s), session);
  return states;
}

describe("DEFAULT_IMPORT_OPTIONS", () => {
  test("defaults match the design", () => {
    expect(DEFAULT_IMPORT_OPTIONS).toMatchObject({
      autoLayout: true,
      htmlNames: false,
      components: true,
      hoverComponents: true,
    });
  });
});

describe("the review step", () => {
  test("no missing fonts means no review step", async () => {
    const port = fakePort(fonts);
    const session = confirm(null);
    const states = await runWith(tracerFile(1), port, session);
    expect(session.asked).toBe(0);
    expect(states.some((s) => s.step === "review")).toBe(false);
    expect(states.at(-1)?.step).toBe("done");
    expect(port.tokensOptions).toEqual(DEFAULT_IMPORT_OPTIONS);
  });

  test("missing fonts show the nearest match pre-filled", async () => {
    const port = fakePort(fonts);
    const states = await runWith(fontFile("Nimbus Sans"), port, confirm(null));
    const review = states.find((s) => s.step === "review");
    expect(review).toMatchObject({
      step: "review",
      hostname: "example.com",
      missing: [{ family: "Nimbus Sans", choice: "Inter" }],
      families: ["Inter", "Roboto"],
      options: DEFAULT_IMPORT_OPTIONS,
    });
  });

  test("Import works with the pre-filled choice and never blocks", async () => {
    const port = fakePort(fonts);
    const states = await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map() })
    );
    expect(states.at(-1)?.step).toBe("done");
    expect(port.beginMeta?.fonts).toEqual([{ family: "Inter", style: "Regular" }]);
  });

  test("a chosen font flows into the plan", async () => {
    const port = fakePort(fonts);
    await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map([["Nimbus Sans", "Roboto"]]) })
    );
    expect(port.beginMeta?.fonts).toEqual([{ family: "Roboto", style: "Regular" }]);
  });

  test("a font choice is remembered per family", async () => {
    const port = fakePort(fonts);
    await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map([["Nimbus Sans", "Roboto"]]) })
    );
    expect(port.prefs.get("font:Nimbus Sans")).toBe("Roboto");
    const states = await runWith(fontFile("Nimbus Sans"), port, confirm(null));
    expect(states.find((s) => s.step === "review")).toMatchObject({
      missing: [{ family: "Nimbus Sans", choice: "Roboto" }],
    });
  });

  test("a stored font that is no longer available is ignored", async () => {
    const port = fakePort(fonts);
    port.prefs.set("font:Nimbus Sans", "Gone");
    port.prefs.set("font:Other", 42);
    const states = await runWith(fontFile("Nimbus Sans"), port, confirm(null));
    expect(states.find((s) => s.step === "review")).toMatchObject({
      missing: [{ family: "Nimbus Sans", choice: "Inter" }],
    });
  });

  test("options are remembered per domain", async () => {
    const port = fakePort(fonts);
    const chosen = { ...DEFAULT_IMPORT_OPTIONS, autoLayout: false, htmlNames: true };
    await runWith(tracerFile(1), port, confirm({ options: chosen, fonts: new Map() }, true));
    expect(port.prefs.get("options:example.com")).toEqual(chosen);
    expect(port.tokensOptions).toEqual(chosen);
    // A plain drop uses them without asking.
    const session = confirm(null);
    await runWith(tracerFile(1), port, session);
    expect(session.asked).toBe(0);
    expect(port.tokensOptions).toEqual(chosen);
    // Another domain keeps the defaults.
    await runWith(fontFile("Inter", "https://other.example/"), port, confirm(null));
    expect(port.tokensOptions).toEqual(DEFAULT_IMPORT_OPTIONS);
  });

  test("malformed stored options are ignored field by field", async () => {
    const port = fakePort(fonts);
    port.prefs.set("options:example.com", { autoLayout: "no", htmlNames: true, extra: 1 });
    await runWith(tracerFile(1), port, confirm(null));
    expect(port.tokensOptions).toEqual({ ...DEFAULT_IMPORT_OPTIONS, htmlNames: true });
    port.prefs.set("options:example.com", "garbage");
    await runWith(tracerFile(1), port, confirm(null));
    expect(port.tokensOptions).toEqual(DEFAULT_IMPORT_OPTIONS);
  });

  test("failing prefs never block an import", async () => {
    const port = fakePort(fonts);
    port.getPrefs = async () => {
      throw new Error("no storage");
    };
    port.setPrefs = async () => {
      throw new Error("no storage");
    };
    const states = await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map() })
    );
    expect(states.at(-1)?.step).toBe("done");
  });

  test("opening options reviews even with no missing fonts", async () => {
    const port = fakePort(fonts);
    const states = await runWith(tracerFile(1), port, confirm(null, true));
    expect(states.find((s) => s.step === "review")).toMatchObject({ missing: [] });
  });

  test("cancel returns to idle and creates nothing", async () => {
    const port = fakePort(fonts);
    const states = await runWith(fontFile("Nimbus Sans"), port, confirm(null));
    expect(states.at(-1)).toEqual({ step: "idle" });
    expect(port.log).not.toContain("begin");
    expect(port.log.some((l) => l.startsWith("setPrefs"))).toBe(false);
  });

  test("an accepted prefilled font is applied but not remembered", async () => {
    const port = fakePort(fonts);
    const states = await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map([["Nimbus Sans", "Inter"]]) })
    );
    expect(states.at(-1)?.step).toBe("done");
    expect(port.log.some((l) => l.startsWith("setPrefs font:"))).toBe(false);
  });

  test("a stored choice accepted unchanged keeps its pref", async () => {
    const port = fakePort(fonts);
    port.prefs.set("font:Nimbus Sans", "Roboto");
    await runWith(
      fontFile("Nimbus Sans"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map([["Nimbus Sans", "Roboto"]]) })
    );
    expect(port.prefs.get("font:Nimbus Sans")).toBe("Roboto");
    expect(port.beginMeta?.fonts).toEqual([{ family: "Roboto", style: "Regular" }]);
  });

  test("families named like Object members keep their choice", async () => {
    const port = fakePort(fonts);
    await runWith(
      fontFile("constructor"),
      port,
      confirm({ options: DEFAULT_IMPORT_OPTIONS, fonts: new Map([["constructor", "Roboto"]]) })
    );
    expect(port.beginMeta?.fonts).toEqual([{ family: "Roboto", style: "Regular" }]);
    expect(port.prefs.get("font:constructor")).toBe("Roboto");
  });

  test("switching options off changes the plan, not only the options", async () => {
    const run = async (over: Partial<typeof DEFAULT_IMPORT_OPTIONS>) => {
      const port = fakePort(fonts);
      const ops: unknown[] = [];
      port.batch = async (b) => {
        ops.push(...b);
      };
      await runWith(
        linkedFlexFile(),
        port,
        confirm({ options: { ...DEFAULT_IMPORT_OPTIONS, ...over }, fonts: new Map() }, true)
      );
      return JSON.stringify(ops);
    };
    const base = await run({});
    expect(await run({ htmlNames: true })).not.toBe(base);
    expect(await run({ autoLayout: false })).not.toBe(base);
    expect(await run({ hyperlinks: false })).not.toBe(base);
  });
});

describe("sanitizeOptions", () => {
  test("a preference stored before Components existed takes the defaults for them", () => {
    const stored = { autoLayout: false, tokens: true };
    expect(sanitizeOptions(stored)).toEqual({ ...DEFAULT_IMPORT_OPTIONS, autoLayout: false });
  });

  test("a stored components: false is respected", () => {
    expect(sanitizeOptions({ components: false }).components).toBe(false);
  });

  test("accessibility annotations are on by default, and for a domain stored before them", () => {
    expect(DEFAULT_IMPORT_OPTIONS.a11yAnnotations).toBe(true);
    expect(sanitizeOptions({ autoLayout: false }).a11yAnnotations).toBe(true);
    expect(sanitizeOptions({ a11yAnnotations: false }).a11yAnnotations).toBe(false);
  });

  test("component states keep the stored hover choice, and are on without one", () => {
    expect(sanitizeOptions({}).hoverComponents).toBe(true);
    expect(sanitizeOptions({ hoverComponents: false }).hoverComponents).toBe(false);
  });
});

describe("a user Cancel", () => {
  test("during begin waits for it, then cancels the sandbox and goes idle", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const begin = port.begin.bind(port);
    port.begin = async (meta) => {
      controller.abort();
      await new Promise((r) => setTimeout(r, 5));
      await begin(meta);
    };
    const states: ImportState[] = [];
    await runImports([tracerFile(1)], port, (s) => states.push(s), undefined, controller.signal);
    expect(port.log.indexOf("begin")).toBeLessThan(port.log.indexOf("cancel"));
    expect(port.log).not.toContain("batch");
    expect(port.log).not.toContain("end");
    expect(states.at(-1)).toEqual({ step: "idle" });
  });

  test("between batches stops the loop", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const batch = port.batch.bind(port);
    port.batch = async (ops) => {
      await batch(ops);
      controller.abort();
    };
    const states: ImportState[] = [];
    await runImports([tracerFile(120)], port, (s) => states.push(s), undefined, controller.signal);
    expect(port.batchSizes).toHaveLength(1);
    expect(port.log).toContain("cancel");
    expect(states.at(-1)).toEqual({ step: "idle" });
  });
});

describe("runImports with several files", () => {
  async function runMany(files: File[], port = fakePort(), session?: ReviewSession) {
    const states: ImportState[] = [];
    await runImports(files, port, (s) => states.push(s), session);
    return { port, states };
  }

  test("files from one page import one after another, widest first", async () => {
    const { port, states } = await runMany([
      versionFile({ name: "narrow", width: 834, label: "834" }),
      versionFile({ name: "wide", width: 1512, label: "1512" }),
    ]);
    expect(port.log.filter((l) => l === "begin")).toHaveLength(2);
    const done = states.at(-1);
    if (done?.step !== "done") throw new Error("not done");
    expect(done.versions.map((v) => v.name)).toEqual(["wide", "narrow"]);
    expect(done.versions.map((v) => v.label)).toEqual(["1512", "834"]);
    const files = states.flatMap((s) => (s.step === "working" ? [s.file.index] : []));
    expect(files).toContain(2);
  });

  test("files from two pages import as two sets", async () => {
    const { port, states } = await runMany([
      versionFile({ name: "a", url: "https://one.example/" }),
      versionFile({ name: "b", url: "https://two.example/" }),
    ]);
    expect(port.log.filter((l) => l === "end")).toHaveLength(2);
    expect(states.at(-1)).toMatchObject({ step: "done" });
  });

  test("a bad file is reported by name and the rest import", async () => {
    const { port, states } = await runMany([
      new File([new Uint8Array([1, 2, 3])], "junk.txt"),
      versionFile({ name: "good", label: "1280" }),
    ]);
    expect(port.log.filter((l) => l === "begin")).toHaveLength(1);
    const done = states.at(-1);
    if (done?.step !== "done") throw new Error("not done");
    expect(done.failures.map((f) => f.name)).toEqual(["junk.txt"]);
    expect(done.versions).toHaveLength(1);
  });

  test("a set with no good file reports only the failures", async () => {
    const { port, states } = await runMany([
      new File([new Uint8Array([1])], "a.txt"),
      new File([new Uint8Array([2])], "b.txt"),
    ]);
    expect(port.log).toEqual([]);
    const last = states.at(-1);
    expect(last?.step).toBe("error");
    expect((last as { message: string }).message).toContain("a.txt");
    expect((last as { message: string }).message).toContain("b.txt");
  });

  test("the review step shows once, with missing fonts across all files", async () => {
    let decided = 0;
    const session: ReviewSession = {
      forceReview: false,
      decide: async () => {
        decided += 1;
        return { options: DEFAULT_IMPORT_OPTIONS, fonts: new Map() };
      },
    };
    const { states } = await runMany(
      [
        versionFile({ name: "a", width: 1512, label: "1512", family: "Brand Sans" }),
        versionFile({ name: "b", width: 834, label: "834", family: "Brand Serif" }),
        versionFile({ name: "c", width: 600, label: "600", family: "Brand Sans" }),
      ],
      fakePort(),
      session
    );
    const reviews = states.filter((s) => s.step === "review");
    expect(reviews).toHaveLength(1);
    expect(decided).toBe(1);
    const review = reviews[0];
    if (review?.step !== "review") throw new Error("no review");
    expect(review.missing.map((m) => m.family).sort()).toEqual(["Brand Sans", "Brand Serif"]);
  });

  test("the report lists each version", async () => {
    const { states } = await runMany([
      versionFile({ name: "a", width: 1512, label: "1512" }),
      versionFile({ name: "b", width: 834, label: "834" }),
    ]);
    const done = states.at(-1);
    if (done?.step !== "done") throw new Error("not done");
    expect(done.versions).toHaveLength(2);
    expect(done.versions[0]?.report.texts).toBe(1);
  });

  test("more than 8 files are refused before reading", async () => {
    let reads = 0;
    const many = Array.from({ length: 9 }, () => {
      const file = versionFile({ name: "x" });
      file.arrayBuffer = () => {
        reads += 1;
        return Promise.resolve(new ArrayBuffer(0));
      };
      return file;
    });
    const { port, states } = await runMany(many);
    expect(reads).toBe(0);
    expect(port.log).toEqual([]);
    expect((states.at(-1) as { message: string }).message).toContain("8 files");
  });

  test("total bytes over the limit are refused before reading", async () => {
    const read = () => Promise.reject(new Error("read"));
    const big = (n: number) => ({ size: n, arrayBuffer: read }) as unknown as File;
    const { port, states } = await runMany([big(300 * 1024 * 1024), big(300 * 1024 * 1024 + 1)]);
    expect(port.log).toEqual([]);
    expect((states.at(-1) as { message: string }).message).toContain("600 MB");
  });

  test("Cancel stops the run and undoes the set in hand", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const batch = port.batch.bind(port);
    port.batch = async (ops) => {
      await batch(ops);
      controller.abort();
    };
    const states: ImportState[] = [];
    await runImports(
      [
        versionFile({ name: "a", width: 1512, label: "1512" }),
        versionFile({ name: "b", label: "834", width: 834 }),
      ],
      port,
      (s) => states.push(s),
      undefined,
      controller.signal
    );
    expect(port.log.filter((l) => l === "begin")).toHaveLength(1);
    expect(port.log).toContain("cancel");
    expect(states.at(-1)).toEqual({ step: "idle" });
  });

  function counting(file: File) {
    const counter = { reads: 0 };
    const original = file.arrayBuffer.bind(file);
    file.arrayBuffer = () => {
      counter.reads += 1;
      return original();
    };
    return counter;
  }

  test("a version that fails at import time is named and the others carry on", async () => {
    const port = fakePort();
    const begin = port.begin.bind(port);
    let calls = 0;
    port.begin = async (meta) => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      await begin(meta);
    };
    const { states } = await runMany(
      [
        versionFile({ name: "wide", width: 1512, label: "1512" }),
        versionFile({ name: "narrow", width: 834, label: "834" }),
      ],
      port
    );
    const done = states.at(-1);
    if (done?.step !== "done") throw new Error("not done");
    expect(done.failures.map((f) => f.name)).toEqual(["1512 · wide"]);
    expect(done.versions.map((v) => v.name)).toEqual(["narrow"]);
    expect(port.log).not.toContain("cancel");
  });

  test("in a multi-file drop each file is read again and its images are sent", async () => {
    const withImage = await imageFile(true);
    const other = versionFile({ name: "other", width: 100, label: "100" });
    const reads = counting(withImage);
    const { port, states } = await runMany([withImage, other]);
    expect(reads.reads).toBe(2);
    expect(port.log).toContain("image");
    expect(states.at(-1)).toMatchObject({ step: "done" });
  });

  test("a file that changed between the two reads fails by name", async () => {
    const changing = await imageFile(true);
    const original = changing.arrayBuffer.bind(changing);
    const plain = await tracerFile(1).arrayBuffer();
    let reads = 0;
    changing.arrayBuffer = () => {
      reads += 1;
      return reads === 1 ? original() : Promise.resolve(plain);
    };
    const { states } = await runMany([changing, versionFile({ name: "ok", width: 100 })]);
    const done = states.at(-1);
    if (done?.step !== "done") throw new Error("not done");
    expect(done.failures.map((f) => f.name)).toEqual(["1280 · img.tracer"]);
    expect(done.versions.map((v) => v.name)).toEqual(["ok"]);
  });

  test("Cancel between files stops before the next begin and reports what stayed", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const end = port.end.bind(port);
    port.end = async () => {
      const result = await end();
      controller.abort();
      return result;
    };
    const states: ImportState[] = [];
    await runImports(
      [
        versionFile({ name: "a", url: "https://one.example/" }),
        versionFile({ name: "b", url: "https://two.example/" }),
      ],
      port,
      (s) => states.push(s),
      undefined,
      controller.signal
    );
    expect(port.log.filter((l) => l === "begin")).toHaveLength(1);
    expect(port.log).not.toContain("cancel");
    expect(states.at(-1)?.step).toBe("done");
  });

  test("file.index counts the versions through pass 2, of the dropped total", async () => {
    const { states } = await runMany([
      versionFile({ name: "a", width: 1512, label: "1512" }),
      versionFile({ name: "b", width: 1000, label: "1000" }),
      versionFile({ name: "c", width: 834, label: "834" }),
    ]);
    const withLayers = states.flatMap((s) => (s.step === "working" && s.total > 0 ? [s.file] : []));
    const seen = [...new Map(withLayers.map((f) => [f.index, f])).values()];
    expect(seen.map((f) => [f.index, f.total, f.name])).toEqual([
      [1, 3, "a"],
      [2, 3, "b"],
      [3, 3, "c"],
    ]);
  });

  test("options come from the first page's hostname, and only it is written back", async () => {
    const port = fakePort();
    port.prefs.set("options:one.example", { autoLayout: false });
    port.prefs.set("options:two.example", { components: false });
    const session: ReviewSession = {
      forceReview: true,
      decide: async () => ({
        options: { ...DEFAULT_IMPORT_OPTIONS, htmlNames: true },
        fonts: new Map(),
      }),
    };
    const { states } = await runMany(
      [
        versionFile({ name: "a", url: "https://one.example/" }),
        versionFile({ name: "b", url: "https://two.example/" }),
      ],
      port,
      session
    );
    const review = states.find((s) => s.step === "review");
    if (review?.step !== "review") throw new Error("no review");
    expect(review.hostname).toBe("one.example");
    expect(review.options.autoLayout).toBe(false);
    expect(port.log).toContain("getPrefs options:one.example");
    expect(port.log).not.toContain("getPrefs options:two.example");
    expect(port.log.filter((l) => l.startsWith("setPrefs options:"))).toEqual([
      "setPrefs options:one.example",
    ]);
    expect(port.prefs.get("options:two.example")).toEqual({ components: false });
  });

  test("the progress screen replaces the review before anything is saved or planned", async () => {
    const port = fakePort();
    const session: ReviewSession = {
      forceReview: true,
      decide: async () => ({
        options: { ...DEFAULT_IMPORT_OPTIONS, htmlNames: true },
        fonts: new Map(),
      }),
    };
    const states: ImportState[] = [];
    const logAt: string[][] = [];
    await runImports(
      [tracerFile(1), tracerFile(1, 1, "b.tracer")],
      port,
      (s) => {
        states.push(s);
        logAt.push([...port.log]);
      },
      session
    );
    const at = states.findIndex((s) => s.step === "review");
    expect(states[at + 1]?.step).toBe("working");
    expect(logAt[at + 1]?.some((l) => l.startsWith("setPrefs"))).toBe(false);
  });

  test("a drop where every file fails lists them under the same heading as a partial one", async () => {
    const { states } = await runMany([
      new File([new Uint8Array([1])], "a.txt"),
      new File([new Uint8Array([2])], "b.txt"),
    ]);
    const message = (states.at(-1) as { message: string }).message;
    expect(message.split("\n")[0]).toBe(failureHeading(2));
    expect(failureHeading(1)).toBe("1 file could not be imported");
  });
});

describe("mergeMissing", () => {
  test("merges by family and keeps the first nearest", () => {
    const into = new Map<string, string>();
    mergeMissing(into, [{ family: "Brand", nearest: "Inter" }]);
    mergeMissing(into, [
      { family: "Brand", nearest: "Roboto" },
      { family: "Other", nearest: "Roboto" },
    ]);
    expect([...into]).toEqual([
      ["Brand", "Inter"],
      ["Other", "Roboto"],
    ]);
  });
});

describe("a set of versions", () => {
  // Theme versions keep the Stage 3 path: one collection, a mode per version.
  const theme = { kind: "theme" } as const;
  const wide = (over = {}) =>
    versionFile({ name: "wide", width: 1512, label: "1512", ...theme, ...over });
  const mid = (over = {}) =>
    versionFile({ name: "mid", width: 1000, label: "1000", ...theme, ...over });
  const narrow = (over = {}) =>
    versionFile({ name: "narrow", width: 834, label: "834", ...theme, ...over });

  async function runSet(files: File[], port = fakePort(), controller = new AbortController()) {
    const states: ImportState[] = [];
    await runImports(files, port, (s) => states.push(s), undefined, controller.signal);
    return { port, states, last: states.at(-1) as ImportState };
  }
  function doneOf(state: ImportState) {
    if (state.step !== "done") throw new Error(`not done: ${state.step}`);
    return state;
  }
  /** Aborts when the port makes the call, once its work is done. */
  function abortOn(port: ReturnType<typeof fakePort>, name: "beginSet" | "importModes") {
    const controller = new AbortController();
    const call = port[name].bind(port) as () => Promise<never>;
    (port[name] as unknown) = async (...args: []) => {
      const result = await call(...args);
      controller.abort();
      return result;
    };
    return controller;
  }

  test("uses count across the set: one text in each of three versions is a text style", async () => {
    const { port } = await runSet([wide(), mid(), narrow()]);
    expect(port.modesSent?.textStyles).toHaveLength(1);
  });

  test("two uses across the set stay plain", async () => {
    const { port } = await runSet([wide(), narrow()]);
    expect(port.modesSent?.textStyles).toEqual([]);
  });

  test("a single file keeps the floor of 3 for each token", async () => {
    const { port } = await runSet([tracerFile(2)]);
    expect(port.tokensSent?.textStyles).toEqual([]);
  });

  test("the set's floor isn't remembered with the options", async () => {
    const port = fakePort();
    const session = { forceReview: true, decide: async () => ({ options: {}, fonts: new Map() }) };
    await runImports([wide(), narrow()], port, () => {}, session as never);
    const stored = port.prefs.get("options:example.com");
    expect(stored).toBeDefined();
    expect(stored).not.toHaveProperty("tokenFloor");
  });

  test("runs merge, begin set, modes, each version, end set, in that order", async () => {
    const { port } = await runSet([narrow(), wide()]);
    expect(port.log.filter((l) => !l.startsWith("getPrefs") && l !== "listFonts")).toEqual([
      "beginSet",
      "modes",
      "begin",
      "batch",
      "end",
      "begin",
      "batch",
      "end",
      "endSet",
    ]);
    expect(port.modesSent?.modes).toEqual(["1512", "834"]);
  });

  test("a page on its own is mapped with layers, a set's versions without", async () => {
    const spy = spyOn(mapper, "mapCaptureParts");
    try {
      await runSet([tracerFile(2)]);
      expect(spy.mock.calls.length).toBeGreaterThan(0);
      expect(spy.mock.calls.every((call) => call[2]?.layers === true)).toBe(true);
      spy.mockClear();
      await runSet([wide(), narrow()]);
      expect(spy.mock.calls.length).toBeGreaterThan(0);
      expect(spy.mock.calls.some((call) => call[2]?.layers)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  test("a page on its own sends the Primitives and Theme collections", async () => {
    const { port } = await runSet([tracerFile(2)]);
    expect(port.tokensSent?.layers?.modes).toEqual(["Light"]);
    expect(port.prefs.get("options:example.com") ?? {}).not.toHaveProperty("layers");
  });

  test("port.tokens never runs: a set's plans have none of their own", async () => {
    const { port } = await runSet([wide(), narrow()]);
    expect(port.log).not.toContain("tokens");
  });

  test("a single file uses today's flow, with its own keys", async () => {
    const { port, last } = await runSet([wide()]);
    expect(port.log).toContain("tokens");
    expect(port.log).not.toContain("beginSet");
    expect(port.log).not.toContain("modes");
    expect(port.log).not.toContain("endSet");
    expect(port.beginMeta?.version).toBeUndefined();
    expect(doneOf(last).sets).toEqual([]);
  });

  test("a lone file beside a set takes today's flow too", async () => {
    const { port } = await runSet([
      wide(),
      narrow(),
      versionFile({ name: "other", url: "https://other.example/", label: "1280" }),
    ]);
    expect(port.log.filter((l) => l === "beginSet")).toHaveLength(1);
    expect(port.log.filter((l) => l === "tokens")).toHaveLength(1);
    expect(port.begins.map((b) => b.version?.index)).toEqual([0, 1, undefined]);
  });

  test("each version begins with its index and its unique label", async () => {
    const { port } = await runSet([wide(), wide({ name: "again" })]);
    expect(port.begins.map((b) => b.version)).toEqual([
      { index: 0, label: "1512" },
      { index: 1, label: "1512 (2)" },
    ]);
    expect(port.begins.map((b) => b.name)).toEqual(["Example", "Example"]);
  });

  test("only dropped versions lose their tokens, before their batches", async () => {
    const port = fakePort();
    port.droppedVersions = [1];
    await runSet([wide({ texts: 3 }), mid({ texts: 3 }), narrow({ texts: 3 })], port);
    const keys = port.batches.map((ops) => JSON.stringify(ops).includes("colorKey"));
    expect(keys).toEqual([true, false, true]);
  });

  test("progress counts all versions' ops and never goes back", async () => {
    const { states } = await runSet([wide({ texts: 3 }), narrow({ texts: 2 })]);
    const steps = states.flatMap((s) => (s.step === "working" && s.total > 0 ? [s] : []));
    expect(new Set(steps.map((s) => s.total))).toEqual(new Set([7]));
    const dones = steps.map((s) => s.done);
    expect(dones).toEqual([...dones].sort((a, b) => a - b));
    expect(dones.at(-1)).toBe(7);
  });

  test("Cancel inside set 2 keeps set 1 and reports it", async () => {
    const other = { url: "https://other.example/" };
    const port = fakePort();
    const controller = new AbortController();
    const begin = port.begin;
    port.begin = async (meta) => {
      await begin(meta);
      if (port.begins.length === 4) controller.abort();
    };
    const files = [wide(), narrow(), wide(other), narrow(other)];
    const { last } = await runSet(files, port, controller);
    const done = doneOf(last);
    expect(done.versions.map((v) => v.name)).toEqual(["wide", "narrow"]);
    expect(done.sets).toHaveLength(1);
    expect(port.log.filter((l) => l === "cancel")).toHaveLength(1);
    expect(port.log.filter((l) => l === "endSet")).toHaveLength(1);
  });

  test("Cancel before set 2 opens reports set 1", async () => {
    const other = { url: "https://other.example/" };
    const port = fakePort();
    const controller = new AbortController();
    const endSet = port.endSet;
    port.endSet = async () => {
      const result = await endSet();
      controller.abort();
      return result;
    };
    const files = [wide(), narrow(), wide(other), narrow(other)];
    const { last } = await runSet(files, port, controller);
    expect(doneOf(last).versions.map((v) => v.name)).toEqual(["wide", "narrow"]);
    expect(port.log).not.toContain("cancel");
  });

  test("Cancel inside a file after a set reports the set", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const begin = port.begin;
    port.begin = async (meta) => {
      await begin(meta);
      if (port.begins.length === 3) controller.abort();
    };
    const other = { url: "https://other.example/", label: "" };
    const { last } = await runSet([wide(), narrow(), wide(other)], port, controller);
    expect(doneOf(last).versions.map((v) => v.name)).toEqual(["wide", "narrow"]);
  });

  test("Cancel inside the first set, with nothing kept, goes idle", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const begin = port.begin;
    port.begin = async (meta) => {
      await begin(meta);
      controller.abort();
    };
    const { last } = await runSet([wide(), narrow()], port, controller);
    expect(last.step).toBe("idle");
  });

  test("Cancel on version 3 undoes the whole set, once", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const begin = port.begin.bind(port);
    port.begin = async (meta) => {
      await begin(meta);
      if (meta.version?.index === 2) controller.abort();
    };
    const { last } = await runSet([wide(), mid(), narrow()], port, controller);
    expect(port.log.filter((l) => l === "cancel")).toHaveLength(1);
    expect(port.log).not.toContain("endSet");
    expect(last).toEqual({ step: "idle" });
  });

  test("Cancel between versions undoes the whole set", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const end = port.end.bind(port);
    port.end = async () => {
      const result = await end();
      controller.abort();
      return result;
    };
    const { last } = await runSet([wide(), narrow()], port, controller);
    expect(port.log.filter((l) => l === "cancel")).toHaveLength(1);
    expect(port.log.filter((l) => l === "begin")).toHaveLength(1);
    expect(last).toEqual({ step: "idle" });
  });

  test("Cancel after the last version undoes the set", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const end = port.end.bind(port);
    port.end = async () => {
      const result = await end();
      if (port.begins.length === 2) controller.abort();
      return result;
    };
    await runSet([wide(), narrow()], port, controller);
    expect(port.log).toContain("cancel");
    expect(port.log).not.toContain("endSet");
  });

  test.each(["beginSet", "importModes"] as const)("Cancel during %s undoes it", async (name) => {
    const port = fakePort();
    const { last } = await runSet([wide(), narrow()], port, abortOn(port, name));
    expect(port.log.at(-1)).toBe("cancel");
    expect(port.log).not.toContain("begin");
    expect(last).toEqual({ step: "idle" });
  });

  test("Cancel in a later set leaves the first one", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const endSet = port.endSet.bind(port);
    port.endSet = async () => {
      const result = await endSet();
      controller.abort();
      return result;
    };
    const other = { url: "https://other.example/" };
    await runSet([wide(), narrow(), wide(other), narrow(other)], port, controller);
    expect(port.log.filter((l) => l === "beginSet")).toHaveLength(1);
    expect(port.log).not.toContain("cancel");
  });

  test("a failed version is named, the others stay, and nothing is cancelled", async () => {
    const port = fakePort();
    port.failVersion = 1;
    const { last } = await runSet([wide(), mid(), narrow()], port);
    const done = doneOf(last);
    expect(done.failures.map((f) => f.name)).toEqual(["1000 · mid"]);
    expect(done.versions.map((v) => v.name)).toEqual(["wide", "narrow"]);
    expect(port.log).not.toContain("cancel");
    expect(port.log.at(-1)).toBe("endSet");
  });

  test("a version whose file can't be read again fails the same way", async () => {
    const file = mid();
    const original = file.arrayBuffer.bind(file);
    let reads = 0;
    file.arrayBuffer = () => {
      reads += 1;
      return reads === 1 ? original() : Promise.reject(new Error("gone"));
    };
    const { last } = await runSet([wide(), file, narrow()]);
    const done = doneOf(last);
    expect(done.failures.map((f) => f.name)).toEqual(["1000 · mid"]);
    expect(done.versions).toHaveLength(2);
  });

  test("a failed version's ops still count, so progress reaches the end", async () => {
    const port = fakePort();
    port.failVersion = 0;
    const { states } = await runSet([wide(), narrow()], port);
    const steps = states.flatMap((s) => (s.step === "working" && s.total > 0 ? [s] : []));
    expect(steps.at(-1)?.done).toBe(steps.at(-1)?.total);
  });

  test("when every version fails it reads as a failed import", async () => {
    const port = fakePort();
    port.failOn = "batch";
    const { last } = await runSet([wide(), narrow()], port);
    expect(last.step).toBe("error");
    expect((last as { message: string }).message).toContain("wide");
    expect((last as { message: string }).message).toContain("narrow");
    expect(port.log.at(-1)).toBe("endSet");
  });

  test("a set that can't open fails all its versions and the next set runs", async () => {
    const port = fakePort();
    const beginSet = port.beginSet.bind(port);
    let calls = 0;
    port.beginSet = async () => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      await beginSet();
    };
    const other = { url: "https://other.example/" };
    const { last } = await runSet(
      [wide(), narrow(), wide({ ...other, name: "w2" }), narrow({ ...other, name: "n2" })],
      port
    );
    const done = doneOf(last);
    expect(done.failures.map((f) => f.name)).toEqual(["1512 · wide", "834 · narrow"]);
    expect(done.versions.map((v) => v.name)).toEqual(["w2", "n2"]);
    expect(port.log.filter((l) => l === "cancel")).toHaveLength(1);
  });

  test("a set that can't close takes its versions back and names them", async () => {
    const port = fakePort();
    port.failOn = "endSet";
    const { last } = await runSet([wide(), narrow()], port);
    expect(last.step).toBe("error");
    expect(port.log.at(-1)).toBe("cancel");
  });

  test("a set that can't close names each version once", async () => {
    const port = fakePort();
    port.failOn = "endSet";
    port.failVersion = 1;
    const { last } = await runSet([wide(), mid(), narrow()], port);
    const lines = (last as { message: string }).message.split("\n");
    expect(lines.slice(1).map((l) => l.split(":")[0])).toEqual([
      "1000 · mid",
      "1512 · wide",
      "834 · narrow",
    ]);
  });

  test("two sets run one after another, each opened and closed", async () => {
    const other = { url: "https://other.example/" };
    const { port, last } = await runSet([wide(), narrow(), wide(other), narrow(other)]);
    expect(port.log.filter((l) => /^(beginSet|endSet)$/.test(l))).toEqual([
      "beginSet",
      "endSet",
      "beginSet",
      "endSet",
    ]);
    expect(doneOf(last).sets).toHaveLength(2);
  });

  test("the set's report carries its modes and what fell back", async () => {
    const port = fakePort();
    port.droppedVersions = [1, 2];
    port.failVersion = 2;
    port.setResult = { modes: 1, modesDropped: 2, variablesCreated: 4 };
    const { last } = await runSet([wide(), mid(), narrow()], port);
    expect(doneOf(last).sets[0]).toMatchObject({
      name: "Example",
      modes: 1,
      modesDropped: 2,
      plainFrames: 1,
      variablesCreated: 4,
    });
  });
});

describe("a file holding several captures", () => {
  async function runAll(files: File[], port = fakePort()) {
    const states: ImportState[] = [];
    await runImports(files, port, (s) => states.push(s));
    return { port, states, last: states.at(-1) as ImportState };
  }
  function doneOf(state: ImportState) {
    if (state.step !== "done") throw new Error(`not done: ${state.step}`);
    return state;
  }

  test("one file with three captures imports as one set of three versions", async () => {
    const { port, last } = await runAll([setFile({ widths: [834, 1512, 1000] })]);
    const done = doneOf(last);
    expect(done.versions).toHaveLength(3);
    expect(done.versions.map((v) => v.label)).toEqual(["1512", "1000", "834"]);
    expect(done.sets).toHaveLength(1);
    // Widths alone are devices, named by width.
    expect(port.log.filter((l) => l === "beginDeviceSet")).toHaveLength(1);
    expect(port.log.filter((l) => l === "begin")).toHaveLength(3);
  });

  test("a one-capture file keeps its file name as the version's name", async () => {
    const { last } = await runAll([setFile({ name: "mine.tracer", widths: [1280] })]);
    expect(doneOf(last).versions[0]?.name).toBe("mine.tracer");
  });

  test("versions from one file are named by label and page, not a repeated file name", async () => {
    const { last } = await runAll([setFile({ name: "set.tracer", widths: [1512, 834] })]);
    const names = doneOf(last).versions.map((v) => v.name);
    expect(names).toEqual(["Home | Volvo Group", "Home | Volvo Group"]);
    expect(names.some((n) => n.includes("set.tracer"))).toBe(false);
    const headings = doneOf(last).versions.map((v) => `${v.label} · ${v.name}`);
    expect(headings).toEqual(["1512 · Home | Volvo Group", "834 · Home | Volvo Group"]);
  });

  test("images are read again per version, and a file that changed is refused", async () => {
    const file = setFileWithImage([1512, 834]);
    const reads = { n: 0 };
    const original = file.arrayBuffer.bind(file);
    file.arrayBuffer = () => {
      reads.n += 1;
      return original();
    };
    const first = await runAll([file]);
    expect(reads.n).toBe(3);
    expect(first.port.log).toContain("image");
    expect(doneOf(first.last).versions).toHaveLength(2);

    const changing = setFileWithImage([1512, 834]);
    const again = changing.arrayBuffer.bind(changing);
    const plain = await setFile({ widths: [1512, 834] }).arrayBuffer();
    let n = 0;
    changing.arrayBuffer = () => {
      n += 1;
      return n === 1 ? again() : Promise.resolve(plain);
    };
    const { last } = await runAll([changing]);
    expect(last.step).toBe("error");
    const message = (last as { message: string }).message;
    expect(message.split("\n")[0]).toBe("2 sizes could not be imported");
    expect(message).toContain("Home | Volvo Group");
  });

  test("two files of three captures each import as one set of six", async () => {
    const { last } = await runAll([
      setFile({ name: "a.tracer", widths: [1512, 1000, 834] }),
      setFile({
        name: "b.tracer",
        widths: [1600, 700, 400],
      }),
    ]);
    const done = doneOf(last);
    expect(done.versions).toHaveLength(6);
    expect(done.sets).toHaveLength(1);
    expect(done.versions.map((v) => v.label)).toEqual([
      "1600",
      "1512",
      "1000",
      "834",
      "700",
      "400",
    ]);
  });

  test("a drop over 16 captures is refused before anything is created", async () => {
    const widths = (from: number) => Array.from({ length: 9 }, (_, i) => from + i * 10);
    const { port, last } = await runAll([
      setFile({ widths: widths(1000) }),
      setFile({ widths: widths(300) }),
    ]);
    expect(port.log.filter((l) => l === "begin" || l === "beginSet")).toEqual([]);
    expect(last).toEqual({
      step: "error",
      message: "Tracer imports up to 16 sizes at a time. Choose fewer files and try again.",
    });
  });

  test("a corrupt capture in a set fails that file by name", async () => {
    const bad = setFile({ name: "bad.tracer", widths: [1512, 834] });
    const broken = new File([new Uint8Array(await bad.arrayBuffer()).slice(0, 40)], "bad.tracer");
    const { last } = await runAll([broken, versionFile({ name: "ok", width: 100 })]);
    const done = doneOf(last);
    expect(done.failures.map((f) => f.name)).toEqual(["bad.tracer"]);
    expect(done.versions.map((v) => v.name)).toEqual(["ok"]);
  });

  test("a lone good-looking file beside a failed one still has its images checked", async () => {
    const { port, last } = await runAll([
      new File([new Uint8Array([1, 2, 3])], "junk.txt"),
      await imageFile(false),
    ]);
    expect(last.step).toBe("error");
    expect(port.log).not.toContain("image");
    expect(port.log).not.toContain("batch");
  });
});

describe("a failed size", () => {
  async function runAll(files: File[], port = fakePort()) {
    const states: ImportState[] = [];
    await runImports(files, port, (s) => states.push(s));
    return { port, states, last: states.at(-1) as ImportState };
  }

  test("one failed size of a one-file set is named by its size, and worded as a size", async () => {
    const port = fakePort();
    port.failVersion = 1;
    const { last } = await runAll([setFile({ widths: [1512, 834, 390] })], port);
    if (last.step !== "done") throw new Error("not done");
    expect(last.failures.map((f) => f.name)).toEqual(["834 · Home | Volvo Group"]);
    expect(failuresHeading(last.failures)).toBe("1 size could not be imported");
  });

  test("a whole set that fails lists each size under a size heading", async () => {
    const port = fakePort();
    port.failOn = "beginSet";
    const { last } = await runAll([setFile({ widths: [1512, 834] })], port);
    expect(last.step).toBe("error");
    const lines = (last as { message: string }).message.split("\n");
    expect(lines[0]).toBe("2 sizes could not be imported");
    expect(lines[1]).toStartWith("1512 · ");
    expect(lines[2]).toStartWith("834 · ");
  });

  test("file failures keep the word file", async () => {
    const { last } = await runAll([
      new File([new Uint8Array([1])], "a.txt"),
      versionFile({ name: "ok", width: 100 }),
    ]);
    if (last.step !== "done") throw new Error("not done");
    expect(failuresHeading(last.failures)).toBe("1 file could not be imported");
    expect(failureHeading(3)).toBe("3 files could not be imported");
  });
});

describe("the progress count's unit", () => {
  async function units(files: File[]) {
    const states: ImportState[] = [];
    await runImports(files, fakePort(), (s) => states.push(s));
    return states.flatMap((s) => (s.step === "working" ? [s.file.unit] : []));
  }

  test("one dropped file counts sizes", async () => {
    const got = await units([setFile({ widths: [1512, 834, 390] })]);
    expect(got.length).toBeGreaterThan(0);
    expect(new Set(got)).toEqual(new Set(["size"]));
  });

  test("several dropped files count files", async () => {
    const got = await units([
      versionFile({ name: "a", width: 1512, label: "1512" }),
      versionFile({ name: "b", width: 834, label: "834" }),
    ]);
    expect(new Set(got)).toEqual(new Set(["file"]));
  });
});

describe("images between files", () => {
  test("a two-file drop lets each file's images go before the next file is read", async () => {
    const first = setFileWithImage([1512, 834], true, "first.tracer");
    const second = setFile({
      name: "second.tracer",
      widths: [400],
      url: "https://other.example/",
    });
    const maps: Map<string, Uint8Array>[] = [];
    const unpack = schema.unpackTracerSet;
    const spy = spyOn(schema, "unpackTracerSet").mockImplementation(((bytes: Uint8Array) => {
      const result = unpack(bytes);
      maps.push(result.assets);
      return result;
    }) as typeof schema.unpackTracerSet);
    let heldWhenSecondRead = -1;
    const read = second.arrayBuffer.bind(second);
    second.arrayBuffer = () => {
      heldWhenSecondRead = maps[0]?.size ?? -1;
      return read();
    };
    try {
      await runImports([first, second], fakePort(), () => {});
    } finally {
      spy.mockRestore();
    }
    expect(maps.length).toBeGreaterThan(0);
    expect(heldWhenSecondRead).toBe(0);
  });
});

describe("a device set", () => {
  /** Laptop, Tablet portrait and Phone portrait, and an extra capture for lg. */
  const devicesFile = () =>
    deviceSetFile({
      devices: [
        { name: "Tablet portrait", width: 834, height: 1194 },
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      extras: [{ breakpoint: "lg", width: 1024 }],
      breakpoints: [640, 768, 1024, 1400],
    });
  type Review = Extract<ImportState, { step: "review" }>;
  /** Runs the drop, deciding the review with `edit` applied to what it showed. */
  async function runDevices(
    files: File[],
    port = fakePort(),
    edit: (review: Review, decision: ReviewDecision) => ReviewDecision = (_, d) => d,
    signal?: AbortSignal
  ) {
    const states: ImportState[] = [];
    let review: Review | undefined;
    const session: ReviewSession = {
      forceReview: false,
      async decide() {
        review = states.find((s): s is Review => s.step === "review");
        if (!review) throw new Error("no review");
        const contents = review.contents;
        const decision: ReviewDecision = {
          options: review.options,
          fonts: new Map(),
          ...(contents
            ? {
                contents: {
                  devices: contents.devices.map((d) => d.on),
                  extras: contents.extras.map((e) => e.on),
                  placement: contents.placement,
                },
              }
            : {}),
        };
        return edit(review, decision);
      },
    };
    await runImports(files, port, (s) => states.push(s), session, signal);
    return { port, states, review, last: states.at(-1) as ImportState };
  }

  test("each device frame is planned with its own dark pair, into shared Color Mode values", async () => {
    const keyed = (capture: Capture) => {
      const stamp = (node: CaptureNode) => {
        (node as CaptureNode & { key?: string }).key = node.id;
        if (node.kind === "element") for (const child of node.children) stamp(child);
      };
      stamp(capture.root);
      capture.themeChoice = { light: true, dark: true };
      (capture.root as Extract<CaptureNode, { kind: "element" }>).style.backgroundColor = {
        r: 1,
        g: 1,
        b: 1,
        a: 1,
      };
    };
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      breakpoints: [640],
      edit: keyed,
      pairs: true,
      darkEdit: (twin) => {
        const root = twin.root as Extract<CaptureNode, { kind: "element" }>;
        root.style.backgroundColor = { r: 0.05, g: 0.05, b: 0.05, a: 1 };
      },
    });
    const { port } = await runDevices([file]);
    const variables = port.deviceSetMeta?.layers.variables ?? [];
    expect(variables.filter((v) => v.key.startsWith("colorMode:pair/"))).toHaveLength(1);
    const roots = port.batches
      .flat()
      .filter((op) => op.op === "frame" && op.parent === null && !op.component);
    for (const root of roots.slice(0, 2)) {
      expect(
        root.op === "frame" && root.fills[0]?.type === "SOLID" && root.fills[0].colorKey
      ).toMatch(/^theme:color\//);
    }
  });

  /** One capture and its pair, keyed, with their roots painted: `first` is what was captured first. */
  const pairFile = (first: "Light" | "Dark") => {
    const make = (bg: number) => {
      const c = captureWithTexts(1);
      const stamp = (node: CaptureNode) => {
        (node as CaptureNode & { key?: string }).key = node.id;
        if (node.kind === "element") for (const child of node.children) stamp(child);
      };
      stamp(c.root);
      c.themeChoice = { light: true, dark: true };
      (c.root as Extract<CaptureNode, { kind: "element" }>).style.backgroundColor = {
        r: bg,
        g: bg,
        b: bg,
        a: 1,
      };
      return c;
    };
    const lightOne = make(1);
    const darkOne = make(0.05);
    const [main, pair] =
      first === "Light"
        ? [lightOne, { ...darkOne, pairOf: { theme: "Dark" as const } }]
        : [darkOne, { ...lightOne, pairOf: { theme: "Light" as const } }];
    return new File([schema.packTracerSet([main, pair], new Map()) as BlobPart], "page.tracer");
  };
  const rootFill = (port: ReturnType<typeof fakePort>) => {
    const root = port.batches.flat().find((op) => op.op === "frame" && op.parent === null);
    return root?.op === "frame" ? root.fills[0] : undefined;
  };

  test("a page captured dark is built from its Light pair, with Dark laid on", async () => {
    const { port } = await run(pairFile("Dark"));
    const fill = rootFill(port);
    expect(fill?.type === "SOLID" && fill.color.r).toBeCloseTo(1, 2);
    expect(fill?.type === "SOLID" && fill.colorKey).toMatch(/^theme:color\/dark\//);
  });

  test("a page captured light pairs the same way", async () => {
    const { port } = await run(pairFile("Light"));
    const fill = rootFill(port);
    expect(fill?.type === "SOLID" && fill.color.r).toBeCloseTo(1, 2);
    expect(fill?.type === "SOLID" && fill.colorKey).toMatch(/^theme:color\/dark\//);
  });

  test("a twin is the same page, version, language and site page", () => {
    const base = captureWithTexts(1);
    base.version = { label: "Laptop", kind: "viewport" };
    const twin = { ...structuredClone(base), pairOf: { theme: "Dark" as const } };
    expect(isTwin(base, twin)).toBe(true);
    expect(isTwin(base, { ...twin, version: { label: "Phone", kind: "viewport" } })).toBe(false);
  });

  test("one size and its dark pair keep their images", async () => {
    const plain = await imageFile(true);
    const { captures, assets } = schema.unpackTracerSet(new Uint8Array(await plain.arrayBuffer()));
    const [only] = captures as [Capture];
    const bytes = schema.packTracerSet(
      [only, { ...structuredClone(only), pairOf: { theme: "Dark" as const } }],
      assets
    );
    const { port } = await run(new File([bytes as BlobPart], "img.tracer"));
    expect(port.log).toContain("image");
  });

  test("a file with dark pairs imports as the same file without them, for now", async () => {
    const file = (pairs: boolean) =>
      deviceSetFile({
        devices: [
          { name: "Laptop", width: 1512, height: 982 },
          { name: "Phone portrait", width: 390, height: 844 },
        ],
        breakpoints: [640],
        pairs,
      });
    const plain = await runDevices([file(false)]);
    const paired = await runDevices([file(true)]);
    expect(paired.port.begins.map((b) => b.version?.label)).toEqual(
      plain.port.begins.map((b) => b.version?.label)
    );
    const report = (r: typeof plain) => (r.last.step === "done" ? r.last.sets[0]?.notes : []);
    expect(report(paired)).toEqual(report(plain));
  });

  describe("accessibility notes", () => {
    test("the widest device frame's layers carry notes; the others and the Responsive frame none", async () => {
      const stamp = (node: { id: string; key?: string; children?: unknown[] }) => {
        node.key = node.id;
        for (const child of (node.children ?? []) as (typeof node)[]) stamp(child);
      };
      const file = siteFile([{ path: "/", title: "Home" }], (capture) => {
        stamp(capture.root as unknown as Parameters<typeof stamp>[0]);
        capture.keys = { document: "doc" };
        capture.site = undefined;
      });
      const { port } = await runDevices([file]);
      const frames = port.begins.map((b) => b.version?.label);
      expect(frames).toEqual(["Laptop", "Phone", "Responsive"]);
      // The batches go frame by frame: each frame's root op opens its own batch run.
      const roots = port.batches
        .flat()
        .filter((op) => op.parent === null && !(op.op === "frame" && op.component));
      expect(roots).toHaveLength(3);
      // A page with no main landmark says so on its widest frame only.
      const issues = roots.map((op) => (op.a11y ?? []).map((n) => n.issue));
      expect(issues[0]).toContain("no-main");
      expect(issues[1]).toEqual([]);
      expect(issues[2]).toEqual([]);
    });

    test("no main reaches the sandbox with notes", async () => {
      const file = deviceSetFile({
        devices: [
          { name: "Laptop", width: 1512, height: 982 },
          { name: "Phone portrait", width: 390, height: 844 },
        ],
        breakpoints: [640],
        edit: addButtons,
      });
      const { port } = await runDevices([file]);
      const ops = port.batches.flat();
      const byId = new Map(ops.map((op) => [op.id, op]));
      const inMain = (op: (typeof ops)[number]): boolean => {
        for (
          let at: (typeof ops)[number] | undefined = op;
          at;
          at = at.parent ? byId.get(at.parent) : undefined
        )
          if (at.op === "frame" && at.component) return true;
        return false;
      };
      expect(ops.filter(inMain).some((op) => op.a11y || (op.op === "instance" && op.a11yAt))).toBe(
        false
      );
    });

    test("a page imported on its own carries notes too", async () => {
      const states: ImportState[] = [];
      const port = fakePort();
      await runImports([versionFile({ name: "one", width: 1280 })], port, (s) => states.push(s));
      const root = port.batches.flat().find((op) => op.parent === null);
      expect(root?.a11y?.some((n) => n.issue === "no-main")).toBe(true);
    });

    /** A capture that records accessibility facts, as one made since stage 1 does. */
    const withFacts = (capture: Capture) => {
      capture.root.semantic = { tag: "div", a11y: { title: "Page" } };
    };
    const COUNTS = { annotations: 5, failed: 0, refused: false };
    const devices = () =>
      deviceSetFile({
        devices: [
          { name: "Laptop", width: 1512, height: 982 },
          { name: "Phone portrait", width: 390, height: 844 },
        ],
        breakpoints: [640],
        edit: withFacts,
      });
    const notesOf = (last: ImportState) =>
      last.step === "done" ? (last.sets[0]?.notes ?? []) : [];

    test("only a page's widest frame is annotated, and each issue is said once per page", async () => {
      const port = fakePort();
      port.endResult = { ...port.endResult, a11y: COUNTS };
      const { last } = await runDevices([devices()], port);
      const notes = notesOf(last);
      expect(notes).toContain("Accessibility: 5 annotations on Laptop.");
      // The Phone frame says the same again: it carries none.
      expect(notes.some((n) => n.includes("on Phone portrait"))).toBe(false);
      const phone = port.begins.findIndex((b) => b.version?.label === "Phone portrait");
      expect(port.batches[phone]?.some((op) => op.a11y !== undefined)).toBe(false);
      expect(notes.some((n) => n.includes("on Responsive"))).toBe(false);
      // Both frames lack a main: one issue, the page's.
      expect(notes.filter((n) => n.startsWith("Accessibility issues:"))).toEqual([
        expect.stringMatching(/no main landmark\.$/),
      ]);
    });

    test("a frame that failed to import adds no issues to its page", async () => {
      // The Laptop frame alone holds an image without alt text.
      const noAlt = (capture: Capture) => {
        withFacts(capture);
        if (capture.root.kind !== "element" || capture.source.viewport.w < 1000) return;
        capture.root.children.push({
          ...capture.root,
          id: "pic",
          key: "pic",
          children: [],
          semantic: { tag: "img" },
        } as CaptureNode);
      };
      const file = () =>
        deviceSetFile({
          devices: [
            { name: "Laptop", width: 1512, height: 982 },
            { name: "Phone portrait", width: 390, height: 844 },
          ],
          breakpoints: [640],
          edit: noAlt,
        });
      const both = notesOf((await runDevices([file()])).last);
      expect(both.find((n) => n.startsWith("Accessibility issues:"))).toContain("without alt text");
      const port = fakePort();
      port.failVersion = 0;
      // The widest frame carries the page's notes: when it fails, the narrower ones have none.
      const phoneOnly = notesOf((await runDevices([file()], port)).last);
      expect(phoneOnly.some((n) => n.startsWith("Accessibility issues:"))).toBe(false);
    });

    test("an issue only a narrower frame has is noted there, and nothing else is", async () => {
      // The Phone frame alone holds an image without alt text.
      const phoneNoAlt = (capture: Capture) => {
        withFacts(capture);
        if (capture.root.kind !== "element" || capture.source.viewport.w >= 1000) return;
        capture.root.children.push({
          ...capture.root,
          id: "pic",
          key: "pic",
          children: [],
          semantic: { tag: "img" },
        } as CaptureNode);
      };
      const file = deviceSetFile({
        devices: [
          { name: "Laptop", width: 1512, height: 982 },
          { name: "Phone portrait", width: 390, height: 844 },
        ],
        breakpoints: [640],
        edit: phoneNoAlt,
      });
      const port = fakePort();
      const { last } = await runDevices([file], port);
      const phone = port.begins.findIndex((b) => b.version?.label === "Phone portrait");
      const notes = (port.batches[phone] ?? []).flatMap((op) => op.a11y ?? []);
      expect(notes.map((n) => n.issue)).toEqual(["missing-alt"]);
      expect(notesOf(last).find((n) => n.startsWith("Accessibility issues:"))).toContain(
        "without alt text"
      );
    });

    test("refused and failed annotations are reported", async () => {
      const port = fakePort();
      port.endResult = { ...port.endResult, a11y: { annotations: 3, failed: 2, refused: false } };
      // The widest frame alone is annotated: its 2 failures.
      expect(notesOf((await runDevices([devices()], port)).last)).toContain(
        "2 annotations couldn't be added in Figma."
      );
      const refusing = fakePort();
      refusing.endResult = {
        ...refusing.endResult,
        a11y: { annotations: 0, failed: 0, refused: true },
      };
      const notes = notesOf((await runDevices([devices()], refusing)).last);
      expect(notes).toContain("Accessibility annotations couldn't be added in this file.");
      expect(notes.some((n) => n.startsWith("Accessibility: "))).toBe(false);
    });

    test("with the option off, no layer carries notes and nothing is reported", async () => {
      const port = fakePort();
      const off = (_: Review, d: ReviewDecision): ReviewDecision => ({
        ...d,
        options: { ...d.options, a11yAnnotations: false },
      });
      const { last } = await runDevices([devices()], port, off);
      const ops = port.batches.flat();
      expect(ops.some((op) => op.a11y || (op.op === "instance" && op.a11yAt))).toBe(false);
      expect(notesOf(last).some((n) => /ccessibility|Contrast/.test(n))).toBe(false);
    });

    test("a page on its own reports its lines; a capture without facts says so", async () => {
      const run = async (file: File, options?: Partial<ImportOptions>) => {
        const states: ImportState[] = [];
        const port = fakePort();
        port.endResult = { ...port.endResult, a11y: COUNTS };
        if (options)
          port.prefs.set("options:example.com", { ...DEFAULT_IMPORT_OPTIONS, ...options });
        await runImports([file], port, (s) => states.push(s));
        const last = states.at(-1) as ImportState;
        return { port, lines: last.step === "done" ? (last.versions[0]?.a11yLines ?? []) : [] };
      };
      const capture = captureWithTexts(1);
      withFacts(capture);
      const facts = new File([packTracer(capture, new Map()) as BlobPart], "page.tracer");
      const { lines } = await run(facts);
      expect(lines).toEqual([
        "Accessibility: 5 annotations.",
        "Accessibility issues: no level 1 heading, no main landmark.",
        "Contrast: 1 text passes AA in every mode.",
      ]);
      const old = await run(versionFile({ name: "one", width: 1280 }));
      expect(old.lines).toContain(
        "This capture has no accessibility facts, so only contrast is annotated. Capture the page again for the rest."
      );
      const off = await run(facts, { a11yAnnotations: false });
      expect(off.lines).toEqual([]);
      expect(off.port.batches.flat().some((op) => op.a11y)).toBe(false);
    });
  });

  describe("a site", () => {
    const PAGES = [
      { path: "/", title: "Home" },
      { path: "/pricing", title: "Pricing" },
    ];

    test("imports as one device set, each frame with its page, in the run's order", async () => {
      // Pricing's captures first in the file: the run's list orders the pages.
      const pages = PAGES.map((p) => ({ url: `https://example.com${p.path}` }));
      const file = siteFile([...PAGES].reverse(), (capture, page) => {
        capture.site = { pages, index: 1 - page };
      });
      const { port, last, review } = await runDevices([file]);
      expect(last.step).toBe("done");
      expect(port.log.filter((l) => l.startsWith("beginDeviceSet"))).toHaveLength(1);
      expect(port.deviceSetMeta?.name).toBe("example.com");
      expect(port.begins.map((b) => [b.page?.index, b.page?.name, b.version?.label])).toEqual([
        [0, "Home", "Laptop"],
        [0, "Home", "Phone"],
        [1, "Pricing", "Laptop"],
        [1, "Pricing", "Phone"],
      ]);
      expect(review?.contents?.pages).toEqual([
        { name: "Home", path: "/", on: true },
        { name: "Pricing", path: "/pricing", on: true },
      ]);
      if (last.step !== "done") throw new Error("not done");
      expect(last.sets).toHaveLength(1);
      expect(last.sets[0]?.name).toBe("example.com");
      expect(last.sets[0]?.notes).toContain("Pages: Home, Pricing");
    });

    test("each page gets its Responsive frame after its device frames", async () => {
      const stamp = (node: { id: string; key?: string; children?: unknown[] }) => {
        node.key = node.id;
        for (const child of (node.children ?? []) as (typeof node)[]) stamp(child);
      };
      const file = siteFile(PAGES, (capture, page) => {
        stamp(capture.root as unknown as Parameters<typeof stamp>[0]);
        capture.keys = { document: `doc${page}` };
      });
      const { port, last } = await runDevices([file]);
      expect(port.begins.map((b) => [b.page?.index, b.version?.label])).toEqual([
        [0, "Laptop"],
        [0, "Phone"],
        [0, "Responsive"],
        [1, "Laptop"],
        [1, "Phone"],
        [1, "Responsive"],
      ]);
      if (last.step !== "done") throw new Error("not done");
      expect(last.versions).toHaveLength(6);
    });

    test("pages that share a title are named by their paths", async () => {
      const same = PAGES.map((p) => ({ ...p, title: "Mainline" }));
      const { port, last } = await runDevices([siteFile(same)]);
      expect(port.begins.map((b) => [b.page?.name, b.name])).toEqual([
        ["/", "/"],
        ["/", "/"],
        ["/pricing", "/pricing"],
        ["/pricing", "/pricing"],
      ]);
      if (last.step !== "done") throw new Error("not done");
      expect(last.sets[0]?.notes).toContain("Pages: /, /pricing");
    });

    test("Home's link to Pricing reaches the sandbox as a page, and no address does", async () => {
      const file = siteFile(PAGES, (capture, page) => {
        if (page !== 0) return;
        const stack = [
          capture.root as unknown as {
            kind: string;
            runs?: { href?: string }[];
            children?: unknown[];
          },
        ];
        for (let node = stack.pop(); node; node = stack.pop()) {
          if (node.kind === "text" && node.runs?.[0]) {
            node.runs[0].href = "https://example.com/pricing";
            break;
          }
          stack.push(...((node.children ?? []) as (typeof stack)[number][]));
        }
      });
      const { port } = await runDevices([file]);
      const ops = port.batches.flat();
      expect(ops.filter((o) => o.linkPage === 1).length).toBe(2);
      expect(ops.some((o) => o.link !== undefined)).toBe(false);
    });

    test("an unticked page makes no frames", async () => {
      const { port } = await runDevices([siteFile(PAGES)], fakePort(), (_, d) => ({
        ...d,
        contents: d.contents && { ...d.contents, pages: [true, false] },
      }));
      expect(port.begins.every((b) => b.page?.index === 0)).toBe(true);
      expect(port.begins.length).toBeGreaterThan(0);
    });

    test("a site captured at one size still lists its pages", async () => {
      const file = siteFile(PAGES, (capture) => {
        if (capture.version?.device?.id === "phone") capture.site = undefined;
      });
      // Keep only the Laptop captures: drop the Phones, which lost their site.
      const { packTracerSet, unpackTracerSet } = await import("@repo/capture-schema");
      const { captures } = unpackTracerSet(new Uint8Array(await file.arrayBuffer()));
      const laptops = captures.filter((c) => c.site !== undefined);
      const one = new File([packTracerSet(laptops, new Map()) as BlobPart], "one.tracer");
      const { review, port } = await runDevices([one]);
      expect(review?.contents?.pages?.map((p) => p.name)).toEqual(["Home", "Pricing"]);
      expect(port.begins.map((b) => b.page?.index)).toEqual([0, 1]);
    });

    test("progress counts only the ticked pages' frames", async () => {
      const { states } = await runDevices([siteFile(PAGES)], fakePort(), (_, d) => ({
        ...d,
        contents: d.contents && { ...d.contents, pages: [true, false] },
      }));
      const totals = states.flatMap((s) => (s.step === "working" ? [s.file.total] : []));
      expect(totals.at(-1)).toBe(2);
    });

    test("an unticked device is left out on every page", async () => {
      const { port } = await runDevices([siteFile(PAGES)], fakePort(), (_, d) => ({
        ...d,
        contents: d.contents && { ...d.contents, devices: [true, false] },
      }));
      expect(port.begins.map((b) => b.version?.label)).toEqual(["Laptop", "Laptop"]);
    });

    test("pages without a run's list import page by page, as before", async () => {
      const file = siteFile(PAGES, (capture) => {
        delete capture.site;
      });
      const { port } = await runDevices([file]);
      expect(port.log.filter((l) => l.startsWith("beginDeviceSet"))).toHaveLength(2);
      expect(port.begins.some((b) => b.page !== undefined)).toBe(false);
    });
  });

  test("a page's named components reach the merge, so every frame shares them", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      breakpoints: [640],
      edit: addButtons,
    });
    const { port, last } = await runDevices([file]);
    expect(last.step).toBe("done");
    // Two frames, each with its two Button instances, and one Button main for both: the merge
    // holds that, which it could only make from the component input it was handed. The first
    // frame brings it, ahead of its own ops, to be made on the widest frame's modes.
    const keys = (ops: PlanOp[]) => ops.flatMap((op) => (op.op === "instance" ? [op.key] : []));
    const mains = (ops: PlanOp[]) =>
      ops.filter((op) => op.op === "frame" && op.component?.key === "component:Button");
    const ops = port.batches.flat();
    expect(keys(ops)).toEqual([
      "component:Button",
      "component:Button",
      "component:Button",
      "component:Button",
    ]);
    expect(mains(ops)).toHaveLength(1);
    expect(ops[0]).toBe(mains(ops)[0] as PlanOp);
    expect(port.begins.map((b) => b.components)).toEqual([
      {
        keys: ["component:Button"],
        device: { mode: "Laptop", breakpoint: expect.any(String) },
        icons: [],
      },
      undefined,
    ]);
  });

  test("when the frame that brings the shared components fails, the next brings them", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Tablet portrait", width: 834, height: 1194 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      breakpoints: [640],
      edit: addButtons,
    });
    const port = fakePort();
    port.failVersion = 0;
    const { last } = await runDevices([file], port);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.versions.map((v) => v.label)).toEqual(["Tablet portrait", "Phone portrait"]);
    const carried = port.begins.map((b) => b.components?.keys);
    expect(carried).toEqual([["component:Button"], ["component:Button"], undefined]);
    // Which shared mains are icons goes with them: a Button isn't one.
    expect(port.begins[0]?.components?.icons).toEqual([]);
    // The Tablet's ops start with the Button main again, and its frame holds instances of it.
    const tablet = port.batches.slice(1).flat();
    expect(tablet[0]).toMatchObject({ op: "frame", component: { key: "component:Button" } });
    expect(tablet.some((op) => op.op === "instance" && op.key === "component:Button")).toBe(true);
  });

  test("the shared components' notes from endSet go into the set's notes", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      breakpoints: [640],
      edit: addButtons,
    });
    const port = fakePort();
    port.setResult = {
      components: {
        notes: ["Button's variants couldn't be combined, so they stay separate components."],
        hoverVariants: 2,
        hoverFailures: 1,
      },
    };
    const { last } = await runDevices([file], port);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.sets[0]?.notes).toEqual(
      expect.arrayContaining([
        "Button's variants couldn't be combined, so they stay separate components.",
        "State variants: 2.",
        "1 component could not get a state variant and stays as imported.",
      ])
    );
    // The failures are also the set's problems, which the report shows in red; "State variants" isn't.
    expect(last.sets[0]?.problems).toEqual([
      "Button's variants couldn't be combined, so they stay separate components.",
      "1 component could not get a state variant and stays as imported.",
    ]);
    for (const v of last.versions) {
      expect(v.report.warnings).not.toContain(
        "Button's variants couldn't be combined, so they stay separate components."
      );
    }
  });

  test("always reviews, listing devices widest first, then the extras, all ticked", async () => {
    const { review } = await runDevices([devicesFile()]);
    expect(review?.contents?.devices).toEqual([
      { name: "Laptop", width: 1512, on: true },
      { name: "Tablet portrait", width: 834, on: true },
      { name: "Phone portrait", width: 390, on: true },
    ]);
    expect(review?.contents?.extras).toEqual([{ breakpoint: "lg", width: 1024, on: true }]);
    expect(review?.contents?.placement).toBe("file-structure");
    expect(review?.contents?.collections).toMatch(/^Device 3 modes · Breakpoint 4 · /);
    expect(review?.contents?.collections).toMatch(/Theme$/);
    expect(review?.contents?.overLimit).toEqual([]);
  });

  test("the review lists the themes the file holds, ticked from its choice, and the decision's apply", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512 },
        { name: "Phone portrait", width: 390 },
      ],
      edit: (c) => {
        c.tokens = {
          cssCustomProperties: { "--surface": "#ffffff" },
          themes: [{ context: ".dark", mode: "Dark", properties: { "--surface": "#000000" } }],
        };
        c.themeChoice = { light: true, dark: true };
      },
    });
    const { review, port } = await runDevices([file], fakePort(), (_, d) => ({
      ...d,
      ...(d.contents ? { contents: { ...d.contents, themes: { light: true, dark: false } } } : {}),
    }));
    expect(review?.contents?.themes).toEqual({ light: { on: true }, dark: { on: true } });
    expect(review?.contents?.collections).toContain("Color Mode 2");
    expect(port.deviceSetMeta?.layers.modes).toEqual(["Light"]);
    const plain = await runDevices([devicesFile()]);
    expect(plain.review?.contents?.themes).toEqual({ light: { on: true } });
  });

  test("the review shows the widths the captures were laid out at", async () => {
    const file = deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512 },
        { name: "Phone portrait", width: 390 },
      ],
      extras: [{ breakpoint: "lg", width: 1024 }],
      breakpoints: [640, 768, 1024, 1400],
      scrollbar: 15,
    });
    const { review } = await runDevices([file]);
    expect(review?.contents?.devices.map((d) => d.width)).toEqual([1512, 390]);
    expect(review?.contents?.extras).toEqual([{ breakpoint: "lg", width: 1024, on: true }]);
  });

  /** The devices file as a capture run makes it: every node keyed, all in one document. */
  const keyedFile = () =>
    deviceSetFile({
      devices: [
        { name: "Laptop", width: 1512, height: 982 },
        { name: "Phone portrait", width: 390, height: 844 },
      ],
      extras: [{ breakpoint: "lg", width: 1024 }],
      breakpoints: [640, 768, 1024, 1400],
      edit(capture) {
        const stamp = (node: CaptureNode) => {
          node.key = node.id;
          if ("children" in node) for (const child of node.children) stamp(child);
        };
        stamp(capture.root);
        capture.keys = { document: "run1" };
      },
    });
  const finished = (state: ImportState | undefined) => {
    if (state?.step !== "done") throw new Error(state?.step ?? "no state");
    return state;
  };
  const notesOf = (state: ImportState | undefined) => finished(state).sets[0]?.notes ?? [];

  test("captures with keys add the responsive frame after the devices, on the widest breakpoint", async () => {
    const { port, last } = await runDevices([keyedFile()]);
    expect(port.begins.map((b) => b.version?.label)).toEqual([
      "Laptop",
      "Phone portrait",
      "Responsive",
    ]);
    const frame = port.begins.at(-1);
    // No Device mode: Device holds reference sizes only.
    expect(frame?.device).toEqual({ mode: "", breakpoint: "min 1400" });
    expect(frame?.responsive?.checks.map((c) => c.mode)).toEqual(["min 1400", "lg", "base"]);
    expect(port.begins.slice(0, 2).some((b) => b.responsive)).toBe(false);
    expect(finished(last).versions.map((v) => v.label)).toEqual([
      "Laptop",
      "Phone portrait",
      "Responsive",
    ]);
    expect(
      notesOf(last).some((n) =>
        /^Responsive frame: \d+ of \d+ layers shared across 3 breakpoints\.$/.test(n)
      )
    ).toBe(true);
  });

  test("what the sandbox found off the page in a mode is said, with the layer and the mode", async () => {
    const port = fakePort();
    port.endResult = {
      ...port.endResult,
      responsive: {
        off: [
          { mode: "lg", name: "Pricing", dx: 0, dy: 3, dw: 0, dh: 14 },
          { mode: "base", name: "Navigation", dx: 0, dy: 0, dw: 0, dh: 0, hidden: true },
        ],
        unchecked: ["sm"],
        bindFailures: 2,
      },
    };
    const { last } = await runDevices([keyedFile()], port);
    const notes = notesOf(last);
    expect(notes).toContain("Responsive frame: in lg, Pricing is 14 px taller than on the page.");
    expect(notes).toContain(
      "Responsive frame: in base, Navigation is hidden where the page shows it."
    );
    expect(notes).toContain("Responsive frame: not checked in sm.");
    expect(notes).toContain(
      "Responsive frame: 2 layers couldn't be switched by breakpoint and show in every one."
    );
  });

  test("with the option off there is no responsive frame and nothing said of one", async () => {
    const { port, last } = await runDevices([keyedFile()], fakePort(), (_, d) => ({
      ...d,
      options: { ...d.options, responsiveFrame: false },
    }));
    expect(port.begins.map((b) => b.version?.label)).toEqual(["Laptop", "Phone portrait"]);
    expect(notesOf(last).some((n) => /[Rr]esponsive/.test(n))).toBe(false);
  });

  test("with styles and variables off there is no responsive frame: nothing could switch it", async () => {
    const { port, last } = await runDevices([keyedFile()], fakePort(), (_, d) => ({
      ...d,
      options: { ...d.options, tokens: false },
    }));
    expect(port.begins.map((b) => b.version?.label)).toEqual(["Laptop", "Phone portrait"]);
    expect(notesOf(last).some((n) => /[Rr]esponsive/.test(n))).toBe(false);
  });

  test("the File structure adds the element pages after the frames; other placements don't", async () => {
    const pages = async (placement: string) => {
      const { port, last } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
        ...d,
        contents: {
          devices: [true, true, true],
          extras: [true],
          placement: placement as "new-page",
        },
      }));
      if (last.step !== "done") throw new Error(last.step);
      return {
        elements: port.elementBegins.flatMap((b) => (b.elementPage ? [b.elementPage] : [])),
        labels: last.versions.map((v) => v.label),
      };
    };
    const filed = await pages("file-structure");
    expect(filed.elements).toContain("🎨 Palette");
    expect(filed.elements).toContain("📐 Device");
    // The report lists the device frames only.
    expect(filed.labels.some((l) => l.includes("Palette"))).toBe(false);
    expect((await pages("current-page")).elements).toEqual([]);
  });

  test("when every size fails, no element page is made", async () => {
    const port = fakePort();
    port.failOn = "batch";
    const { last } = await runDevices([devicesFile()], port);
    expect(last.step).toBe("error");
    expect(port.elementBegins).toEqual([]);
  });

  test("a lone capture of one device names its device's page for the File structure", async () => {
    const file = deviceSetFile({ devices: [{ name: "Laptop", width: 1512, height: 982 }] });
    const { port } = await runDevices([file]);
    expect(port.begins).toHaveLength(1);
    expect(port.begins[0]?.filePage).toBe("Laptop");
  });

  test("an unknown placement from the review is File structure; the other two stay", async () => {
    const placed = async (placement: string) => {
      const { port } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
        ...d,
        contents: {
          devices: [true, true, true],
          extras: [true],
          placement: placement as "new-page",
        },
      }));
      return port.deviceSetMeta?.placement;
    };
    expect(await placed("bogus")).toBe("file-structure");
    expect(await placed("new-page")).toBe("new-page");
    expect(await placed("current-page")).toBe("current-page");
  });

  test("a file captured without keys says to capture again", async () => {
    const { port, last } = await runDevices([devicesFile()]);
    expect(port.begins).toHaveLength(3);
    expect(notesOf(last)).toContain(
      "This file was captured before responsive frames existed, so none was made. Capture the page again to get one."
    );
  });

  test("goes through beginDeviceSet with the merged layers, a frame per device", async () => {
    const { port } = await runDevices([devicesFile()]);
    expect(port.log).toContain("beginDeviceSet");
    expect(port.log).not.toContain("beginSet");
    expect(port.log).not.toContain("modes");
    expect(port.deviceSetMeta?.placement).toBe("file-structure");
    expect(port.deviceSetMeta?.name).toBe("Example");
    expect(port.deviceSetMeta?.layers.collections.find((c) => c.kind === "device")?.modes).toEqual([
      "Laptop",
      "Tablet portrait",
      "Phone portrait",
    ]);
    expect(port.begins.map((b) => [b.version, b.device])).toEqual([
      [
        { index: 0, label: "Laptop" },
        { mode: "Laptop", breakpoint: "min 1400" },
      ],
      [
        { index: 1, label: "Tablet portrait" },
        { mode: "Tablet portrait", breakpoint: "md" },
      ],
      [
        { index: 2, label: "Phone portrait" },
        { mode: "Phone portrait", breakpoint: "base" },
      ],
    ]);
    // Each device sends its plan's tokens, layers included, so its text styles bind.
    expect(port.tokensCalls).toHaveLength(3);
    expect(port.tokensCalls.every((t) => t.layers === port.deviceSetMeta?.layers)).toBe(true);
    expect(port.log.at(-1)).toBe("endSet");
  });

  test("an unticked device is left out of the merge and makes no frame", async () => {
    const { port } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
      ...d,
      contents: { devices: [true, false, true], extras: [true], placement: "new-page" },
    }));
    expect(port.deviceSetMeta?.layers.collections.find((c) => c.kind === "device")?.modes).toEqual([
      "Laptop",
      "Phone portrait",
    ]);
    expect(port.begins.map((b) => b.device?.mode)).toEqual(["Laptop", "Phone portrait"]);
  });

  test("an unticked extra gives no Breakpoint values", async () => {
    const { port } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
      ...d,
      contents: { devices: [true, true, true], extras: [false], placement: "new-page" },
    }));
    const breakpoint = port.deviceSetMeta?.layers.collections.find((c) => c.kind === "breakpoint");
    expect(breakpoint?.modes).toEqual(["base", "md", "min 1400"]);
  });

  test("an unticked extra's breakpoint isn't reported as having no capture", async () => {
    const { last } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
      ...d,
      contents: { devices: [true, true, true], extras: [false], placement: "new-page" },
    }));
    if (last.step !== "done") throw new Error(last.step);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).not.toContain("No capture for the lg breakpoint.");
    expect(notes).toContain("No capture for the sm breakpoint.");
  });

  test("the review's summary follows the ticks", async () => {
    let collections = "";
    await runDevices([devicesFile()], fakePort(), (review, d) => {
      collections = review.contents?.summarize?.([true, false, true], [true]).collections ?? "";
      return d;
    });
    expect(collections).toMatch(/^Device 2 modes · Breakpoint 3 · /);
  });

  test("Current page reaches beginDeviceSet", async () => {
    const { port } = await runDevices([devicesFile()], fakePort(), (_, d) => ({
      ...d,
      contents: { devices: [true, true, true], extras: [true], placement: "current-page" },
    }));
    expect(port.deviceSetMeta?.placement).toBe("current-page");
  });

  test("a remembered mode limit warns for each collection over it", async () => {
    const port = fakePort();
    port.modeLimit = 2;
    const { review } = await runDevices([devicesFile()], port);
    expect(review?.contents?.overLimit).toContain(
      "Device needs 3 modes. This file allows 2, so 1 will be left out."
    );
    expect(review?.contents?.overLimit).toContain(
      "Breakpoint needs 4 modes. This file allows 2, so 2 will be left out."
    );
  });

  test("an older width-only file takes the new path, with Device modes named by width", async () => {
    const { port } = await runDevices([setFile({ widths: [834, 1512, 390] })]);
    expect(port.log).toContain("beginDeviceSet");
    expect(port.log).not.toContain("modes");
    expect(port.deviceSetMeta?.layers.collections.find((c) => c.kind === "device")?.modes).toEqual([
      "1512",
      "834",
      "390",
    ]);
    expect(port.begins.map((b) => b.device?.mode)).toEqual(["1512", "834", "390"]);
  });

  test("a file of theme versions keeps the Stage 3 path", async () => {
    const { port, review } = await runDevices([
      versionFile({ name: "light", label: "Light", kind: "theme" }),
      versionFile({ name: "dark", label: "Dark", kind: "theme" }),
    ]);
    // No font is missing, so a theme set has no review.
    expect(review).toBeUndefined();
    expect(port.log).toContain("beginSet");
    expect(port.log).toContain("modes");
    expect(port.log).not.toContain("beginDeviceSet");
  });

  test("the set's report names its Device and Breakpoint modes and the ranges left out", async () => {
    const { last } = await runDevices([devicesFile()]);
    if (last.step !== "done") throw new Error(last.step);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).toContain("Device: Laptop, Tablet portrait, Phone portrait");
    expect(notes).toContain("Breakpoint: base, md, lg, min 1400");
    expect(notes).toContain("No capture for the sm breakpoint.");
    expect(last.versions.map((v) => v.label)).toEqual([
      "Laptop",
      "Tablet portrait",
      "Phone portrait",
    ]);
  });

  test("a language too unlike the page's own still makes Language modes, and no frames of its own", async () => {
    // As PR #11's build captured it: the Svenska Phone page pairs none of English's texts.
    const { port, last } = await runDevices([languageSetFile()]);
    expect(
      port.deviceSetMeta?.layers.collections.find((c) => c.kind === "language")?.modes
    ).toEqual(["English", "Svenska"]);
    expect(port.begins.map((b) => [b.version?.label, b.device])).toEqual([
      ["Laptop", { mode: "Laptop", breakpoint: "min 1512" }],
      ["Phone", { mode: "Phone", breakpoint: "base" }],
    ]);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.versions.map((v) => v.label)).toEqual(["Laptop", "Phone"]);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).toContain("Language: English, Svenska");
    expect(notes).toContain("Only 0% of the English page matches Svenska on Phone.");
    expect(notes.some((n) => n.includes("differs too much"))).toBe(false);
  });

  test("a file in two languages lists them, the current first, and each device once", async () => {
    // The review's plans go once it is over, so the line for other ticks is asked during it.
    let english = "";
    const { review } = await runDevices([languageSetFile(3)], fakePort(), (r, d) => {
      english = r.contents?.summarize?.([true, true], [], undefined, ["en"]).collections ?? "";
      return d;
    });
    expect(review?.contents?.languages).toEqual([
      { code: "en", name: "English", on: true, current: true },
      { code: "sv", name: "Svenska", on: true, current: false },
    ]);
    expect(review?.contents?.devices.map((d) => d.name)).toEqual(["Laptop", "Phone"]);
    expect(review?.contents?.collections).toContain("Language 2");
    expect(english).toMatch(/^Device 2 modes/);
    expect(english).not.toContain("Language");
  });

  test("a file in one language lists none", async () => {
    const { review } = await runDevices([devicesFile()]);
    expect(review?.contents?.languages).toEqual([]);
  });

  test("a lone device captured in two languages is reviewed", async () => {
    const { review } = await runDevices([languageSetFile(3, false)]);
    expect(review?.contents?.devices.map((d) => d.name)).toEqual(["Laptop"]);
    expect(review?.contents?.languages.map((l) => l.name)).toEqual(["English", "Svenska"]);
  });

  test("a language left unticked makes no Language collection, and its captures stay out", async () => {
    const { port, last } = await runDevices([languageSetFile(3)], fakePort(), (_, d) => ({
      ...d,
      contents: d.contents && { ...d.contents, languages: ["en"] },
    }));
    expect(port.deviceSetMeta?.layers.collections.some((c) => c.kind === "language")).toBe(false);
    expect(port.begins.map((b) => b.device?.mode)).toEqual(["Laptop", "Phone"]);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.sets[0]?.notes.some((n) => n.startsWith("Language"))).toBe(false);
  });

  test("the current language can't be left out, and a device unticked goes in every language", async () => {
    const { port } = await runDevices([languageSetFile(3)], fakePort(), (_, d) => ({
      ...d,
      contents: d.contents && { ...d.contents, devices: [true, false], languages: [] },
    }));
    expect(port.begins.map((b) => b.device?.mode)).toEqual(["Laptop"]);
    expect(
      port.deviceSetMeta?.layers.collections.find((c) => c.kind === "language")?.modes
    ).toBeUndefined();
    const both = await runDevices([languageSetFile(3)], fakePort(), (_, d) => ({
      ...d,
      contents: d.contents && { ...d.contents, devices: [true, false] },
    }));
    expect(
      both.port.deviceSetMeta?.layers.collections.find((c) => c.kind === "language")?.modes
    ).toEqual(["English", "Svenska"]);
    expect(both.port.begins.map((b) => b.device?.mode)).toEqual(["Laptop"]);
  });

  test("the report names the Language modes Figma added, and the ones it didn't make", async () => {
    const port = fakePort();
    port.setResult = {
      layers: {
        modesDropped: ["Svenska"],
        modes: [{ kind: "language", collection: "Language", created: ["English"], added: [] }],
      },
    };
    const { last } = await runDevices([languageSetFile(3)], port);
    if (last.step !== "done") throw new Error(last.step);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).toContain("Language: English");
    expect(notes).toContain("Not created: Svenska.");
    port.setResult = {
      layers: {
        modesDropped: [],
        modes: [
          {
            kind: "language",
            collection: "Language",
            created: ["English", "Svenska", "Deutsch"],
            added: ["Deutsch"],
          },
        ],
      },
    };
    const again = await runDevices([languageSetFile(3)], port);
    if (again.last.step !== "done") throw new Error(again.last.step);
    expect(again.last.sets[0]?.notes).toContain("Modes added: Language Deutsch.");
  });

  test("the report names the modes Figma made, and the ones it didn't", async () => {
    const port = fakePort();
    port.setResult = {
      layers: {
        modesDropped: ["Phone portrait", "base", "lg"],
        modes: [
          {
            kind: "device",
            collection: "Device",
            created: ["Laptop", "Tablet portrait"],
            added: [],
          },
          { kind: "breakpoint", collection: "Breakpoint", created: ["min 1400", "md"], added: [] },
        ],
      },
    };
    const { last } = await runDevices([devicesFile()], port);
    if (last.step !== "done") throw new Error(last.step);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).toContain("Device: Laptop, Tablet portrait");
    expect(notes).not.toContain("Device: Laptop, Tablet portrait, Phone portrait");
    expect(notes).toContain("Breakpoint: min 1400, md");
    expect(notes).toContain("Not created: Phone portrait, base, lg.");
    expect(notes.some((n) => n.startsWith("Modes added"))).toBe(false);
  });

  test("a re-import names the modes it added to each collection", async () => {
    const port = fakePort();
    port.setResult = {
      layers: {
        modesDropped: [],
        modes: [
          {
            kind: "device",
            collection: "Device",
            created: ["Laptop", "Tablet portrait", "Phone portrait"],
            added: [],
          },
          {
            kind: "breakpoint",
            collection: "Breakpoint",
            created: ["min 1400", "md", "base", "sm", "lg"],
            added: ["sm", "lg"],
          },
          {
            kind: "colorMode",
            collection: "Color Mode",
            created: ["Light", "Dark"],
            added: ["Dark"],
          },
        ],
      },
    };
    const { last } = await runDevices([devicesFile()], port);
    if (last.step !== "done") throw new Error(last.step);
    const notes = last.sets[0]?.notes ?? [];
    expect(notes).toContain("Modes added: Breakpoint sm, lg.");
    expect(notes).toContain("Modes added: Color Mode Dark.");
    expect(notes.some((n) => n.startsWith("Not created"))).toBe(false);
  });

  test("frames left without their modes are counted in the report", async () => {
    const port = fakePort();
    port.setResult = { plainVersions: [1] };
    const one = await runDevices([devicesFile()], port);
    if (one.last.step !== "done") throw new Error(one.last.step);
    expect(one.last.sets[0]?.notes).toContain(
      "1 frame couldn't get its device or breakpoint modes and keeps its captured values, not linked to variables."
    );
    const two = fakePort();
    two.setResult = { plainVersions: [1, 2] };
    const both = await runDevices([devicesFile()], two);
    if (both.last.step !== "done") throw new Error(both.last.step);
    expect(both.last.sets[0]?.notes).toContain(
      "2 frames couldn't get their device or breakpoint modes and keep their captured values, not linked to variables."
    );
  });

  test("Cancel in the review creates nothing", async () => {
    const port = fakePort();
    const states: ImportState[] = [];
    await runImports([devicesFile()], port, (s) => states.push(s), confirm(null));
    expect(port.log).not.toContain("beginDeviceSet");
    expect(states.at(-1)).toEqual({ step: "idle" });
  });

  test("a width-only capture goes by its label, though a scrollbar narrowed its client width", async () => {
    const file = setFile({
      widths: [1512, 834, 390],
      edit: (capture) => {
        capture.source.viewport.w -= 15;
      },
    });
    const { review, port } = await runDevices([file]);
    expect(review?.contents?.devices).toEqual([
      { name: "1512", width: 1512, on: true },
      { name: "834", width: 834, on: true },
      { name: "390", width: 390, on: true },
    ]);
    expect(port.deviceSetMeta?.layers.collections.find((c) => c.kind === "device")?.modes).toEqual([
      "1512",
      "834",
      "390",
    ]);
    expect(port.begins.map((b) => b.device?.mode)).toEqual(["1512", "834", "390"]);
  });

  test("the theme is reported once, for the set, not under each frame", async () => {
    const { last } = await runDevices([devicesFile()]);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.versions.every((v) => v.theme === undefined)).toBe(true);
    expect(last.sets[0]?.theme?.theme?.source).toBeDefined();
  });

  test("progress counts the device frames only, and ends at the last of them", async () => {
    const files = (states: ImportState[]) =>
      states.flatMap((s) => (s.step === "working" && s.total > 0 ? [s.file] : []));
    const all = files((await runDevices([devicesFile()])).states);
    expect(all.every((f) => f.total === 3)).toBe(true);
    expect(all.at(-1)?.index).toBe(3);
    const two = await runDevices([devicesFile()], fakePort(), (_, d) => ({
      ...d,
      contents: { devices: [true, false, true], extras: [true], placement: "new-page" },
    }));
    const some = files(two.states);
    expect(some.every((f) => f.total === 2)).toBe(true);
    expect(some.at(-1)?.index).toBe(2);
  });

  test("progress counts the devices' frames, not a language's captures", async () => {
    const files = (states: ImportState[]) =>
      states.flatMap((s) => (s.step === "working" && s.total > 0 ? [s.file] : []));
    // Paired well or not at all, the Svenska captures make no frames: two.
    for (const phoneTexts of [3, 0]) {
      const seen = files((await runDevices([languageSetFile(phoneTexts)])).states);
      expect(seen.every((f) => f.total === 2)).toBe(true);
      expect(seen.at(-1)?.index).toBe(2);
    }
  });

  test("Cancel after beginDeviceSet cancels the sandbox and imports nothing more", async () => {
    const port = fakePort();
    const controller = new AbortController();
    const open = port.beginDeviceSet.bind(port);
    port.beginDeviceSet = async (meta) => {
      await open(meta);
      controller.abort();
    };
    const { last } = await runDevices([devicesFile()], port, (_, d) => d, controller.signal);
    expect(port.log).toContain("cancel");
    expect(port.log).not.toContain("begin");
    expect(port.log).not.toContain("endSet");
    expect(last).toEqual({ step: "idle" });
  });

  test("a failed device frame is named and the others import", async () => {
    const port = fakePort();
    port.failVersion = 1;
    const { last } = await runDevices([devicesFile()], port);
    if (last.step !== "done") throw new Error(last.step);
    expect(last.failures.map((f) => f.name)).toEqual(["Tablet portrait · Example"]);
    expect(last.versions.map((v) => v.label)).toEqual(["Laptop", "Phone portrait"]);
    expect(port.log).toContain("endSet");
  });

  test("a beginDeviceSet that throws fails the set's frames and creates nothing", async () => {
    const port = fakePort();
    port.failOn = "beginSet";
    const { last } = await runDevices([devicesFile()], port);
    expect(port.log).not.toContain("begin");
    expect(port.log).toContain("cancel");
    if (last.step !== "error") throw new Error(last.step);
    for (const name of ["Laptop", "Tablet portrait", "Phone portrait"]) {
      expect(last.message).toContain(`${name} · Example`);
    }
    expect(last.message).not.toContain("1024");
  });
});

describe("linkLines", () => {
  const fail = (n: number, reason: "no-frame" | "refused" | "not-found" | "gone") => ({
    frame: "/ — Laptop",
    layer: `Link - ${n}`,
    page: "/pricing",
    reason,
  });

  test("names each link that couldn't be added, with why", () => {
    expect(
      linkLines(
        {
          made: 4,
          failed: 4,
          failures: [
            fail(1, "no-frame"),
            fail(2, "refused"),
            fail(3, "not-found"),
            fail(4, "gone"),
          ],
        },
        0
      )
    ).toEqual([
      "Links: 4 became prototype interactions.",
      "4 links couldn't be added in Figma:",
      "Link - 1 in / — Laptop → /pricing: that page has no frame of this kind.",
      "Link - 2 in / — Laptop → /pricing: Figma refused the click.",
      "Link - 3 in / — Laptop → /pricing: the layer isn't in its instance.",
      "Link - 4 in / — Laptop → /pricing: Figma replaced the layer and its copy wasn't found.",
    ]);
  });

  test("names the first 10 and counts the rest", () => {
    const failures = Array.from({ length: 12 }, (_, i) => fail(i + 1, "refused"));
    const lines = linkLines({ made: 0, failed: 12, failures }, 0);
    expect(lines[0]).toBe("12 links couldn't be added in Figma:");
    expect(lines).toHaveLength(12);
    expect(lines[10]).toBe("Link - 10 in / — Laptop → /pricing: Figma refused the click.");
    expect(lines[11]).toBe("And 2 more.");
  });

  test("a count without names, from an older plugin, reads as before", () => {
    expect(linkLines({ made: 0, failed: 1 }, 0)).toEqual(["1 link couldn't be added in Figma."]);
  });
});
