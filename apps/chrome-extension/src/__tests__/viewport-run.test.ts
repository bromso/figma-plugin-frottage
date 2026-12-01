import { describe, expect, test } from "bun:test";
import { NO_ROOM, type RunStatus } from "../capture-run";
import { pageOrigin } from "../page";
import type { RunWidth } from "../plan-widths";
import type { ReleaseOutcome } from "../tab-hold";
import {
  CaptureGate,
  type CaptureResult,
  loadTab,
  resizeWindow,
  startRefusal,
  type TabsApi,
  ViewportRun,
  type WindowsApi,
} from "../viewport-run";

const ORIGIN = "https://example.com";

/** A stand-in for `chrome.windows`: Chrome keeps a window at 120 or wider, and at most `maxWidth`. */
function fakeWindows(start: { width: number; maxWidth?: number }) {
  const win = { width: start.width };
  const state = {
    closed: false,
    /** Refuses every resize while the window stays open. */
    refuseAll: false,
    /** Refuses just these widths, as Chrome does for one it can't give. */
    refuse: new Set<number>(),
    win,
    api: {
      get: async () => {
        if (state.closed) throw new Error("No window with id: 1.");
        return { width: win.width };
      },
      update: async (_id, info) => {
        if (state.closed) throw new Error("No window with id: 1.");
        if (state.refuseAll || state.refuse.has(info.width as number))
          throw new Error("Invalid value for bounds.");
        win.width = Math.min(Math.max(info.width as number, 120), start.maxWidth ?? 9999);
      },
    } satisfies WindowsApi,
  };
  return state;
}

type Over = {
  maxWidth?: number;
  width?: number;
  settle?: () => Promise<void>;
  /** The tab's page; given the tab's address. */
  origin?: (url: string) => string | null;
  /** The address the tab starts at. */
  url?: string;
  /** The tab's address as read; by default where the tab is. */
  address?: () => string | null;
  /** Where loading `url` ends up; it throws to fail the load. */
  navigate?: (url: string) => string;
  /** The loaded page's content type, given the tab's address; by default an HTML page. */
  pageType?: (url: string) => string | null;
  /** The loaded page's `<html lang>`, given the tab's address; it throws to fail the read. */
  pageLanguage?: (url: string) => string | null;
  capture?: (label: string, run: ViewportRun, count: number) => Promise<CaptureResult> | null;
  /** What a pair capture (the page in its other theme) gives; ok by default. */
  pair?: (count: number) => CaptureResult;
  /** Width lost to something beside the page, such as a classic scrollbar. */
  scrollbar?: number;
  /** The page's width for a window width; by default the page fills the window. */
  pageWidth?: (windowWidth: number) => number | null;
  onStatus?: (status: RunStatus) => void;
  /** The widths Chrome refuses, with the window still open. */
  refuse?: number[];
  nodes?: (count: number) => number;
  hold?: () => Promise<void>;
  release?: ReleaseOutcome | (() => Promise<ReleaseOutcome>);
  save?: () => Promise<string>;
};

function setup(over: Over = {}) {
  const fake = fakeWindows({ width: over.width ?? 1728, maxWidth: over.maxWidth });
  const statuses: RunStatus[] = [];
  const captures: string[] = [];
  const items: RunWidth[] = [];
  /** The language each capture was for, by code. */
  const languages: (string | undefined)[] = [];
  const records: unknown[] = [];
  /** The run's page record each capture was given. */
  const sites: unknown[] = [];
  /** The captures the run's set holds, as `<label>@<page index>`. */
  const kept: string[] = [];
  const tab = { url: over.url ?? "https://example.com/en/" };
  const events: string[] = [];
  const announced: boolean[] = [];
  for (const width of over.refuse ?? []) fake.refuse.add(width);
  const pairs: number[] = [];
  const run: ViewportRun = new ViewportRun({
    origin: async () => (over.origin ? over.origin(tab.url) : ORIGIN),
    address: async () => (over.address ? over.address() : tab.url),
    navigate: async (url) => {
      events.push(`navigate ${url}`);
      tab.url = url;
      if (over.navigate) tab.url = over.navigate(url);
    },
    pageLanguage: async () => (over.pageLanguage ? over.pageLanguage(tab.url) : null),
    pageType: async () => (over.pageType ? over.pageType(tab.url) : "text/html"),
    hold: async () => {
      events.push("hold");
      await over.hold?.();
    },
    resize: async (width) => {
      events.push(`resize ${width}`);
      return resizeWindow(fake.api, 1, width);
    },
    windowOpen: () => fake.api.get().then(() => true),
    release: async () => {
      events.push("release");
      if (typeof over.release === "function") return over.release();
      return over.release ?? "back";
    },
    save: async () => {
      events.push("save");
      return over.save ? over.save() : "example.com.frottage";
    },
    announce: (failed) => {
      events.push("announce");
      announced.push(failed);
    },
    mark: () => kept.length,
    rollback: (to) => {
      events.push(`rollback ${to}`);
      kept.length = to;
    },
    capture: async (item, language, site, pair) => {
      if (pair) {
        events.push(`pair ${fake.win.width}`);
        pairs.push(fake.win.width);
        return (
          over.pair?.(pairs.length) ?? {
            ok: true,
            label: String(fake.win.width),
            width: fake.win.width,
            nodes: 0,
            nodeLimit: false,
            blockedImages: 0,
          }
        );
      }
      items.push(item);
      languages.push(language?.code);
      records.push(language);
      sites.push(site);
      // Like the page: a device or breakpoint names the capture, otherwise its width does.
      const label = item.device?.name ?? item.breakpoint ?? String(fake.win.width);
      captures.push(String(fake.win.width));
      const scripted = await over.capture?.(label, run, captures.length);
      if (scripted?.ok) kept.push(`${label}@${site?.index ?? 0}`);
      if (scripted) return scripted;
      kept.push(`${label}@${site?.index ?? 0}`);
      return {
        ok: true,
        label,
        width: fake.win.width - (over.scrollbar ?? 0),
        nodes: over.nodes?.(captures.length) ?? 0,
        nodeLimit: false,
        blockedImages: 0,
      };
    },
    pageWidth: async () => {
      const width = fake.win.width;
      return over.pageWidth ? over.pageWidth(width) : width;
    },
    settle: async () => {
      events.push("settle");
      await over.settle?.();
    },
    onStatus: (status) => {
      statuses.push(status);
      over.onStatus?.(status);
    },
  });
  const final = () => {
    const status = statuses[statuses.length - 1];
    if (status?.state !== "viewport-done") throw new Error("the run did not finish");
    return status;
  };
  return {
    run,
    pairs,
    fake,
    tab,
    statuses,
    captures,
    items,
    languages,
    records,
    sites,
    kept,
    events,
    announced,
    final,
  };
}

const put = (label: string) => ({ label, width: Number(label) });

describe("ViewportRun", () => {
  test("widths run widest first, whatever order they were ticked in", async () => {
    const t = setup();
    await t.run.start([834, 1512, 1440]);
    expect(t.captures).toEqual(["1512", "1440", "834"]);
    expect(t.final().saved).toEqual([put("1512"), put("1440"), put("834")]);
    expect(t.final().stopped).toBeUndefined();
    expect(t.final().mismatched).toEqual([]);
  });

  test("a first status shows progress once the tab is held, then each width", async () => {
    const t = setup();
    await t.run.start([1512, 1440, 834]);
    expect(t.statuses.slice(0, 4)).toEqual([
      { state: "viewport", index: 1, total: 3, label: "1512" },
      { state: "viewport", index: 1, total: 3, label: "1512" },
      { state: "viewport", index: 2, total: 3, label: "1440" },
      { state: "viewport", index: 3, total: 3, label: "834" },
    ]);
  });

  test("widths from 120 run, and none is skipped as narrow", async () => {
    const t = setup();
    await t.run.start([1440, 393, 120]);
    expect(t.captures).toEqual(["1440", "393", "120"]);
    expect(t.final().saved).toEqual([put("1440"), put("393"), put("120")]);
    expect(t.final()).not.toHaveProperty("narrow");
  });

  test("one file is saved once, after the tab is back", async () => {
    const t = setup();
    await t.run.start([1512, 1440]);
    expect(t.events.slice(-3)).toEqual(["release", "save", "announce"]);
    expect(t.events.filter((e) => e === "save")).toHaveLength(1);
    expect(t.final().filename).toBe("example.com.frottage");
    expect(t.announced).toEqual([false]);
  });

  test("a stopped run saves what it captured and says why", async () => {
    const t = setup({
      capture: (_label, _run, count) =>
        count === 2 ? Promise.resolve({ ok: false, message: "The page broke" }) : null,
    });
    await t.run.start([1512, 1440, 834]);
    expect(t.events.filter((e) => e === "save")).toHaveLength(1);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().stopped).toBe("The page broke");
    expect(t.announced).toEqual([true]);
  });

  test("Cancel saves what it captured", async () => {
    const t = setup({
      capture: (_label, run, count) => {
        if (count === 1) run.cancel();
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.events.filter((e) => e === "save")).toHaveLength(1);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().cancelled).toBe(true);
    expect(t.final().filename).toBe("example.com.frottage");
  });

  test("nothing captured saves nothing", async () => {
    const t = setup({ capture: () => Promise.resolve({ ok: false, message: "The page broke" }) });
    await t.run.start([1512]);
    expect(t.events).not.toContain("save");
    expect(t.final().filename).toBeUndefined();
    expect(t.final().saved).toEqual([]);
  });

  test("a size that doesn't fit stops the run and names it", async () => {
    const t = setup({
      capture: (_label, _run, count) =>
        count === 2 ? Promise.resolve({ ok: false, message: NO_ROOM }) : null,
    });
    await t.run.start([1512, 834, 390]);
    expect(t.captures).toEqual(["1512", "834"]);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().stopped).toBe("834 didn't fit in the file, so the run stopped there.");
  });

  test("a failed save is reported with its cause, the tab is still back, and nothing is advised about the file", async () => {
    const t = setup({
      maxWidth: 1400,
      save: () => Promise.reject(new Error("disk full")),
      nodes: () => 12_000,
      capture: (label) =>
        Promise.resolve({
          ok: true,
          label,
          width: Number(label),
          nodes: 12_000,
          nodeLimit: true,
          blockedImages: 4,
        }),
    });
    await t.run.start([1512]);
    expect(t.events.slice(-3)).toEqual(["release", "save", "announce"]);
    expect(t.final().stopped).toBe("The file couldn't be saved: disk full");
    expect(t.final().filename).toBeUndefined();
    expect(t.final()).toMatchObject({
      saved: [],
      mismatched: [],
      blockedImages: 0,
      nodes: 0,
      nodeLimit: false,
    });
    expect(t.announced).toEqual([true]);
  });

  test("a refused hold stops the run and saves nothing", async () => {
    const t = setup({ hold: () => Promise.reject(new Error("Tabs can't be edited right now.")) });
    await t.run.start([1512, 1440]);
    expect(t.captures).toEqual([]);
    expect(t.events).toEqual(["hold", "announce"]);
    expect(t.final().stopped).toBe("The tab couldn't be moved, so the run stopped.");
    expect(t.final().saved).toEqual([]);
    expect(t.announced).toEqual([true]);
  });

  test("a stranded tab says so above any other reason, and announce reports a failure", async () => {
    const t = setup({
      release: "stranded",
      capture: (_label, _run, count) =>
        count === 1 ? Promise.resolve({ ok: false, message: "The page broke" }) : null,
    });
    await t.run.start([1512, 1440]);
    expect(t.final().stopped).toBe("Your tab couldn't be moved back. It's in the small window.");
    expect(t.announced).toEqual([true]);
  });

  test("a stranded tab and a failed save both show, the stranded tab first", async () => {
    const t = setup({
      release: "stranded",
      save: () => Promise.reject(new Error("Disk full")),
    });
    await t.run.start([1512, 1440]);
    const stopped = t.final().stopped ?? "";
    expect(stopped).toContain("Your tab couldn't be moved back. It's in the small window.");
    expect(stopped).toContain("The file couldn't be saved: Disk full");
    expect(stopped.indexOf("Your tab")).toBeLessThan(stopped.indexOf("The file couldn't"));
    expect(t.announced).toEqual([true]);
  });

  test("a stranded tab is a failure even when every size was saved", async () => {
    const t = setup({ release: "stranded" });
    await t.run.start([1512, 1440]);
    expect(t.final().saved).toHaveLength(2);
    expect(t.announced).toEqual([true]);
  });

  test("a window closed during the page-width probe gives the closed-window message", async () => {
    const t = setup({
      pageWidth: () => {
        t.fake.closed = true;
        return 390;
      },
    });
    await t.run.start([1512]);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
  });

  test("no widths ends at once and moves nothing", async () => {
    const t = setup();
    await t.run.start([]);
    expect(t.events).toEqual(["announce"]);
    expect(t.final().saved).toEqual([]);
    expect(t.run.running).toBe(false);
  });

  test("the largest layer count of any capture reaches the final status", async () => {
    const t = setup({ nodes: (count) => (count === 1 ? 12_000 : 3_000) });
    await t.run.start([1512, 1440]);
    expect(t.final().nodes).toBe(12_000);
  });

  test("a typed label's width is read from the label", async () => {
    const t = setup({
      capture: (label) =>
        Promise.resolve({
          ok: true,
          label: `${label} Dark`,
          width: 1512,
          nodes: 0,
          nodeLimit: false,
          blockedImages: 0,
        }),
    });
    await t.run.start([1512]);
    expect(t.final().mismatched).toEqual([]);
    expect(t.final().saved).toEqual([{ label: "1512 Dark", width: 1512 }]);
  });

  test("announce reports a failure when the run saved less than was asked", async () => {
    const t = setup({ maxWidth: 1400 });
    await t.run.start([1512, 1440]);
    expect(t.final().saved).toHaveLength(1);
    expect(t.announced).toEqual([true]);
  });

  test("the page settles after a resize and before its capture", async () => {
    const t = setup();
    await t.run.start([1440]);
    expect(t.events).toEqual(["hold", "resize 1440", "settle", "release", "save", "announce"]);
  });

  test("the file is labelled with the real width, and a mismatch is listed", async () => {
    const t = setup({ maxWidth: 1400 });
    await t.run.start([1512, 834]);
    expect(t.captures).toEqual(["1400", "834"]);
    expect(t.final().saved).toEqual([put("1400"), put("834")]);
    expect(t.final().mismatched).toEqual([{ requested: 1512, width: 1400 }]);
  });

  test("the label is the page's own width, when it is not what the window said", async () => {
    const t = setup({
      capture: () =>
        Promise.resolve({
          ok: true,
          label: "1200",
          width: 1200,
          nodes: 0,
          nodeLimit: false,
          blockedImages: 0,
        }),
    });
    await t.run.start([1440]);
    expect(t.final().saved).toEqual([put("1200")]);
    expect(t.final().mismatched).toEqual([{ requested: 1440, width: 1200 }]);
  });

  test("a page held at one width stops the run before any file is saved", async () => {
    const t = setup({ pageWidth: () => 390 });
    await t.run.start([1512, 1440, 834]);
    expect(t.captures).toEqual([]);
    expect(t.final().saved).toEqual([]);
    expect(t.final().stopped).toBe(
      "The page stayed at 390 when the window was resized, so the run stopped. Turn off the device toolbar in Developer Tools and capture again."
    );
  });

  test("a held page is found when the window is already at the first width", async () => {
    const t = setup({ width: 1512, pageWidth: () => 390 });
    await t.run.start([1512, 834]);
    expect(t.captures).toEqual([]);
    expect(t.final().stopped).toContain("390");
  });

  test("a held page is found at the narrowest width a window can take", async () => {
    const t = setup({ pageWidth: () => 390 });
    await t.run.start([500]);
    expect(t.captures).toEqual([]);
    expect(t.final().stopped).toContain("390");
  });

  test("a page narrower than its window but following it is captured at the window's width", async () => {
    const widths: (number | undefined)[] = [];
    const t = setup({
      pageWidth: (window) => window - 400,
      capture: () => {
        widths.push(t.fake.win.width);
        return null;
      },
    });
    await t.run.start([1512, 834]);
    expect(widths).toEqual([1512, 834]);
    expect(t.final().stopped).toBeUndefined();
  });

  test("a page that fills its window takes no extra resize", async () => {
    const t = setup();
    await t.run.start([1440]);
    expect(t.events).toEqual(["hold", "resize 1440", "settle", "release", "save", "announce"]);
  });

  test("a page width that can't be read does not stop the run", async () => {
    const t = setup({ pageWidth: () => null });
    await t.run.start([1440]);
    expect(t.captures).toEqual(["1440"]);
    expect(t.final().stopped).toBeUndefined();
  });

  test("a classic scrollbar is not a mismatch", async () => {
    const t = setup({ scrollbar: 15 });
    await t.run.start([1440]);
    expect(t.final().saved).toEqual([{ label: "1440", width: 1425 }]);
    expect(t.final().mismatched).toEqual([]);
  });

  test("two widths that land on the same real width capture once", async () => {
    const t = setup({ maxWidth: 1512 });
    await t.run.start([1512, 1600, 834]);
    expect(t.captures).toEqual(["1512", "834"]);
    expect(t.final().saved).toEqual([put("1512"), put("834")]);
    expect(t.final().mismatched).toEqual([{ requested: 1600, width: 1512 }]);
  });

  test("the window is back after a failed capture", async () => {
    const t = setup({
      capture: (_label, _run, count) =>
        count === 2 ? Promise.resolve({ ok: false, message: "The page broke" }) : null,
    });
    await t.run.start([1512, 1440, 834]);
    expect(t.captures).toEqual(["1512", "1440"]);
    expect(t.events).toContain("release");
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().stopped).toBe("The page broke");
  });

  test("a capture that throws stops the run the same way", async () => {
    const t = setup({ capture: () => Promise.reject(new Error("No reply")) });
    await t.run.start([1512]);
    expect(t.events).toContain("release");
    expect(t.final().stopped).toBe("No reply");
  });

  test("a closed window stops the run, keeps saved files and says so", async () => {
    const t = setup({
      capture: (_label, _run, count) => {
        if (count === 1) t.fake.closed = true;
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
    expect(t.run.running).toBe(false);
  });

  test("a navigated tab stops the run the same way", async () => {
    let origin = ORIGIN;
    const t = setup({
      origin: () => origin,
      capture: (_label, _run, count) => {
        if (count === 1) origin = "https://elsewhere.example";
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.captures).toEqual(["1512"]);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().stopped).toBe("The page changed address, so the run stopped.");
  });

  test("moving to another page of the same site stops the run", async () => {
    let page = pageOrigin("https://example.com/a?one=1");
    const t = setup({
      origin: () => page,
      capture: () => {
        page = pageOrigin("https://example.com/b?one=1");
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.captures).toEqual(["1512"]);
    expect(t.final().stopped).toBe("The page changed address, so the run stopped.");
  });

  test("a window closed during a capture says so, not that the tab left", async () => {
    let origin: string | null = ORIGIN;
    const t = setup({
      origin: () => origin,
      capture: () => {
        t.fake.closed = true;
        origin = null;
        return Promise.resolve({ ok: false, message: "The page closed" });
      },
    });
    await t.run.start([1512]);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
  });

  test("a window closed while the page settles says so too", async () => {
    let origin: string | null = ORIGIN;
    const t = setup({
      origin: () => origin,
      settle: async () => {
        t.fake.closed = true;
        origin = null;
      },
    });
    await t.run.start([1512]);
    expect(t.captures).toEqual([]);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
  });

  test("a refused width is skipped and the rest still capture", async () => {
    const t = setup({ refuse: [1512] });
    await t.run.start([1512, 1440, 834]);
    expect(t.captures).toEqual(["1440", "834"]);
    expect(t.final().skipped).toEqual([1512]);
    expect(t.final().stopped).toBeUndefined();
    expect(t.final().saved).toEqual([put("1440"), put("834")]);
    expect(t.announced).toEqual([true]);
  });

  test("every width refused saves nothing and says so", async () => {
    const t = setup({ refuse: [1512, 1440] });
    await t.run.start([1512, 1440]);
    expect(t.events).not.toContain("save");
    expect(t.final().skipped).toEqual([1512, 1440]);
    expect(t.final().saved).toEqual([]);
    expect(t.events).toContain("release");
    expect(t.announced).toEqual([true]);
  });

  test("a resize failing because the window closed is not retried", async () => {
    const t = setup({
      capture: () => {
        t.fake.closed = true;
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.events.filter((e) => e === "resize 1440")).toHaveLength(1);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
  });

  test("a settle that rejects still gives the tab back, ends the run and reports", async () => {
    const t = setup({ settle: () => Promise.reject(new Error("timer gone")) });
    await t.run.start([1512, 1440]);
    expect(t.events).toContain("release");
    expect(t.run.running).toBe(false);
    expect(t.final().stopped).toBe("Something went wrong, so the run stopped.");
  });

  test("an onStatus that throws still gives the tab back, ends the run and holds the status", async () => {
    const t = setup({
      onStatus: () => {
        throw new Error("no popup");
      },
    });
    await t.run.start([1512]);
    expect(t.events).toContain("release");
    expect(t.run.running).toBe(false);
    expect(t.run.take()).toMatchObject({
      state: "viewport-done",
      stopped: "Something went wrong, so the run stopped.",
    });
  });

  test("the final status carries what the run was asked", async () => {
    const t = setup();
    await t.run.start([1512, 390], { collapseWrappers: true, versionLabel: "Dark" });
    expect(t.final().request).toEqual({
      widths: [1512, 390],
      collapseWrappers: true,
      versionLabel: "Dark",
    });
    const plain = setup();
    await plain.run.start([834]);
    expect(plain.final().request).toEqual({
      widths: [834],
      collapseWrappers: false,
      versionLabel: "",
    });
  });

  test("the final status carries the themes the run was asked for, only when asked", async () => {
    const t = setup();
    await t.run.start([834], { themes: { light: false, dark: true } });
    expect(t.final().request.themes).toEqual({ light: false, dark: true });
    const plain = setup();
    await plain.run.start([834]);
    expect("themes" in plain.final().request).toBe(false);
  });

  test("a tab whose origin can no longer be read counts as navigated", async () => {
    let origin: string | null = ORIGIN;
    const t = setup({
      origin: () => origin,
      capture: () => {
        origin = null;
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.final().stopped).toBe("The page changed address, so the run stopped.");
  });

  test("a tab that navigates while the page settles is not captured", async () => {
    let origin = ORIGIN;
    const t = setup({
      origin: () => origin,
      onStatus: (status) => {
        if (status.state === "viewport") origin = "https://elsewhere.example";
      },
    });
    await t.run.start([1512]);
    expect(t.captures).toEqual([]);
    expect(t.final().stopped).toBe("The page changed address, so the run stopped.");
  });

  test("a refused injection stops the run with a plain message", async () => {
    const t = setup({
      capture: () =>
        Promise.resolve({
          ok: false,
          message: "Could not start the capture: Cannot access contents of the page.",
        }),
    });
    await t.run.start([1512]);
    expect(t.final().stopped).toBe("This page can't be captured.");
  });

  test("Cancel between widths stops the sweep, gives the tab back and saves", async () => {
    const t = setup({
      capture: (_label, run, count) => {
        if (count === 1) run.cancel();
        return null;
      },
    });
    await t.run.start([1512, 1440]);
    expect(t.captures).toEqual(["1512"]);
    expect(t.final().saved).toEqual([put("1512")]);
    expect(t.final().cancelled).toBe(true);
    expect(t.final().stopped).toBeUndefined();
    expect(t.events).toContain("release");
  });

  test("Cancel while the page settles captures nothing more", async () => {
    const t = setup({
      onStatus: (status) => {
        if (status.state === "viewport") t.run.cancel();
      },
    });
    await t.run.start([1512]);
    expect(t.captures).toEqual([]);
    expect(t.final().cancelled).toBe(true);
  });

  test("size warnings from any file reach the final status", async () => {
    const t = setup({
      capture: (label, _run, count) =>
        Promise.resolve({
          ok: true,
          label,
          width: Number(label),
          nodes: 0,
          nodeLimit: count === 1,
          blockedImages: count === 1 ? 2 : 3,
        }),
    });
    await t.run.start([1512, 1440]);
    expect(t.final()).toMatchObject({ nodeLimit: true, blockedImages: 3 });
  });

  test("a status survives the popup closing", async () => {
    const t = setup();
    await t.run.start([1440]);
    // Nothing read onStatus: the popup was closed. It asks on its next open.
    expect(t.run.take()).toMatchObject({ state: "viewport-done", saved: [put("1440")] });
    expect(t.run.take()).toEqual({ state: "idle" });
  });

  test("a popup that showed the final status clears it; an earlier one does not", async () => {
    const t = setup();
    await t.run.start([1440]);
    expect(t.run.acknowledge(t.statuses[0] as RunStatus)).toBeUndefined();
    expect(t.run.acknowledge(t.final())).toBe(t.final());
    expect(t.run.status).toEqual({ state: "idle" });
  });

  test("a second run is refused while one is going, and a later one starts clean", async () => {
    let second: unknown;
    const t = setup({
      capture: (_label, run, count) => {
        if (count === 1) {
          try {
            void run.start([834]);
          } catch (error) {
            second = error;
          }
        }
        return null;
      },
    });
    await t.run.start([1440]);
    expect(second).toBeInstanceOf(Error);
    t.run.take();
    t.statuses.length = 0;
    await t.run.start([1440]);
    expect(t.final().saved).toEqual([put("1440")]);
  });
});

describe("startRefusal", () => {
  test("a second run is refused while one is going, so it can't retarget the first", () => {
    expect(startRefusal({ capturing: false, viewportRunning: true })).toBe(
      "A capture at several widths is already running"
    );
  });

  test("a run is refused while a capture is going", () => {
    expect(startRefusal({ capturing: true, viewportRunning: false })).toBe(
      "A capture is already running"
    );
  });

  test("nothing is refused when nothing is running", () => {
    expect(startRefusal({ capturing: false, viewportRunning: false })).toBeNull();
  });
});

describe("ViewportRun with devices and breakpoints", () => {
  const LAPTOP = { id: "laptop" as const, name: "Laptop", height: 982 };
  const PHONE = { id: "phone-portrait" as const, name: "Phone portrait", height: 844 };
  const asked: RunWidth[] = [
    { width: 390, device: PHONE },
    { width: 1512, device: LAPTOP },
    { width: 1024, breakpoint: "lg" },
  ];

  test("each capture gets its device or breakpoint, widest first", async () => {
    const t = setup();
    await t.run.start(asked);
    expect(t.items).toEqual([
      { width: 1512, device: LAPTOP },
      { width: 1024, breakpoint: "lg" },
      { width: 390, device: PHONE },
    ]);
    expect(t.final().saved).toEqual([
      { label: "Laptop", width: 1512 },
      { label: "lg", width: 1024 },
      { label: "Phone portrait", width: 390 },
    ]);
    expect(t.final().mismatched).toEqual([]);
  });

  test("progress names the device", async () => {
    const t = setup();
    await t.run.start(asked);
    expect(t.statuses.slice(0, 4)).toEqual([
      { state: "viewport", index: 1, total: 3, label: "Laptop" },
      { state: "viewport", index: 1, total: 3, label: "Laptop" },
      { state: "viewport", index: 2, total: 3, label: "lg" },
      { state: "viewport", index: 3, total: 3, label: "Phone portrait" },
    ]);
  });

  test("a named capture's real width is the page's, so a short window is a mismatch", async () => {
    const t = setup({ maxWidth: 1400 });
    await t.run.start([{ width: 1512, device: LAPTOP }]);
    expect(t.final().mismatched).toEqual([{ requested: 1512, width: 1400 }]);
  });

  test("a classic scrollbar is not a mismatch for a named capture", async () => {
    const t = setup({ scrollbar: 15 });
    await t.run.start([{ width: 1512, device: LAPTOP }]);
    expect(t.final().mismatched).toEqual([]);
  });

  test("the final status carries the devices and breakpoints, for a re-run", async () => {
    const t = setup();
    await t.run.start(asked, { versionLabel: "Dark" });
    expect(t.final().request).toEqual({
      widths: [390, 1512, 1024],
      runWidths: asked,
      collapseWrappers: false,
      versionLabel: "Dark",
    });
  });
});

describe("ViewportRun with languages", () => {
  const LAPTOP = { id: "laptop" as const, name: "Laptop", height: 982 };
  const PHONE = { id: "phone-portrait" as const, name: "Phone", height: 844 };
  const asked: RunWidth[] = [
    { width: 390, device: PHONE },
    { width: 1512, device: LAPTOP },
    { width: 1024, breakpoint: "lg" },
  ];
  const EN = { code: "en", name: "English", url: "https://example.com/en/", current: true };
  const SV = { code: "sv", name: "Svenska", url: "https://example.com/sv/", current: false };
  const DE = { code: "de", name: "Deutsch", url: "https://de.example.org/", current: false };
  const FR = { code: "fr", name: "Français", url: "https://example.com/fr/", current: false };
  const byPage = (url: string) => pageOrigin(url);
  /** What happened to the tab, in order. */
  const tabEvents = (events: string[]) =>
    events.filter((e) => e.startsWith("navigate") || e === "release" || e === "hold");

  test("the current language runs first with its extras, then each other language at the devices", async () => {
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.items).toEqual([
      { width: 1512, device: LAPTOP },
      { width: 1024, breakpoint: "lg" },
      { width: 390, device: PHONE },
      { width: 1512, device: LAPTOP },
      { width: 390, device: PHONE },
    ]);
    expect(t.languages).toEqual(["en", "en", "en", "sv", "sv"]);
    expect(t.final().saved.map((s) => s.label)).toEqual([
      "Laptop · English",
      "lg · English",
      "Phone · English",
      "Laptop · Svenska",
      "Phone · Svenska",
    ]);
    expect(t.final().stopped).toBeUndefined();
    expect(t.announced).toEqual([false]);
  });

  test("each capture gets its language record and the run's address, the current one included", async () => {
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV] });
    const base = "https://example.com/en/";
    const [en, sv] = [EN, SV].map((l) => ({ ...l, base }));
    expect(t.records).toEqual([en, en, en, sv, sv]);
  });

  test("the address is where the run began, not the current language's link", async () => {
    const t = setup({ origin: byPage, url: "https://example.com/en/?ref=nav" });
    await t.run.start(asked, { languages: [EN, SV] });
    const bases = t.records.map((r) => (r as { base?: string }).base);
    expect(new Set(bases)).toEqual(new Set(["https://example.com/en/?ref=nav"]));
  });

  test("progress names the device and the language, counting every capture", async () => {
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV] });
    const labels = t.statuses
      .filter((s) => s.state === "viewport")
      .map((s) => (s.state === "viewport" ? `${s.label} ${s.index}/${s.total}` : ""));
    expect(labels).toEqual([
      "Laptop · English 1/5",
      "Laptop · English 1/5",
      "lg · English 2/5",
      "Phone · English 3/5",
      "Laptop · Svenska 4/5",
      "Phone · Svenska 5/5",
    ]);
  });

  test("the tab loads each language, then goes back to where it began before it is released", async () => {
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(tabEvents(t.events)).toEqual([
      "hold",
      "navigate https://example.com/sv/",
      "navigate https://example.com/en/",
      "release",
    ]);
    expect(t.tab.url).toBe("https://example.com/en/");
  });

  test("languages on the page's own site run before languages on another", async () => {
    const t = setup({ origin: byPage });
    await t.run.start([{ width: 1512, device: LAPTOP }], { languages: [EN, DE, SV] });
    expect(t.languages).toEqual(["en", "sv", "de"]);
  });

  test("a language that lands on another site is left out, and the rest still run", async () => {
    const t = setup({
      origin: byPage,
      navigate: (url) => (url === SV.url ? "https://consent.example.net/" : url),
    });
    await t.run.start(asked, { languages: [EN, SV, FR] });
    expect(t.languages).toEqual(["en", "en", "en", "fr", "fr"]);
    expect(t.final().leftOut).toEqual(["Svenska couldn't be loaded, so it was left out."]);
    expect(t.final().filename).toBe("example.com.frottage");
    expect(t.final().stopped).toBeUndefined();
    expect(t.announced).toEqual([true]);
    expect(t.tab.url).toBe(EN.url);
  });

  test("a redirect within the language's own site is fine, and is that pass's address", async () => {
    const t = setup({
      origin: byPage,
      navigate: (url) => (url === SV.url ? "https://example.com/sv-se/" : url),
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.languages).toEqual(["en", "en", "en", "sv", "sv"]);
    expect(t.final().leftOut).toBeUndefined();
  });

  test("a language that lands back on the run's own page is left out", async () => {
    for (const landing of ["https://example.com/en", "https://example.com/en/#top"]) {
      const t = setup({ origin: byPage, navigate: (url) => (url === SV.url ? landing : url) });
      await t.run.start(asked, { languages: [EN, SV, FR] });
      expect(t.languages).toEqual(["en", "en", "en", "fr", "fr"]);
      expect(t.final().leftOut).toEqual(["Svenska couldn't be loaded, so it was left out."]);
      expect(t.tab.url).toBe(EN.url);
    }
  });

  test("a language that lands on the current language's link is left out", async () => {
    const t = setup({
      origin: byPage,
      url: "https://example.com/en/?ref=nav",
      navigate: (url) => (url === SV.url ? EN.url : url),
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.languages).toEqual(["en", "en", "en"]);
    expect(t.final().leftOut).toEqual(["Svenska couldn't be loaded, so it was left out."]);
  });

  test("a language page whose html lang is another language is left out", async () => {
    const t = setup({
      origin: byPage,
      pageLanguage: (url) =>
        url.startsWith(SV.url) ? "en-US" : url.startsWith(FR.url) ? "fr-FR" : "en",
    });
    await t.run.start(asked, { languages: [EN, SV, FR] });
    expect(t.languages).toEqual(["en", "en", "en", "fr", "fr"]);
    expect(t.final().leftOut).toEqual(["Svenska couldn't be loaded, so it was left out."]);
  });

  test("a language page whose html lang is missing or can't be read still runs", async () => {
    for (const pageLanguage of [
      () => null,
      () => "",
      () => {
        throw new Error("Cannot access contents of the page");
      },
    ]) {
      const t = setup({ origin: byPage, pageLanguage });
      await t.run.start(asked, { languages: [EN, SV] });
      expect(t.languages).toEqual(["en", "en", "en", "sv", "sv"]);
      expect(t.final().leftOut).toBeUndefined();
    }
  });

  test("Cancel during a language sends the tab back before it is released", async () => {
    const t = setup({
      origin: byPage,
      capture: (_label, run, count) => {
        if (count === 4) run.cancel();
        return null;
      },
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.languages).toEqual(["en", "en", "en", "sv"]);
    expect(t.final().cancelled).toBe(true);
    expect(tabEvents(t.events).slice(-2)).toEqual(["navigate https://example.com/en/", "release"]);
    expect(t.tab.url).toBe(EN.url);
  });

  test("a load that fails leaves that language out and still sends the tab back", async () => {
    const t = setup({
      origin: byPage,
      navigate: (url) => {
        if (url === SV.url) throw new Error("The page did not finish loading");
        return url;
      },
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.languages).toEqual(["en", "en", "en"]);
    expect(t.final().leftOut).toEqual(["Svenska couldn't be loaded, so it was left out."]);
    expect(tabEvents(t.events).slice(-2)).toEqual(["navigate https://example.com/en/", "release"]);
    expect(t.tab.url).toBe(EN.url);
    expect(t.final().saved).toHaveLength(3);
  });

  test("a run stopped during a language still sends the tab back", async () => {
    const t = setup({
      origin: byPage,
      capture: (_label, _run, count) =>
        count === 4 ? Promise.resolve({ ok: false, message: "The page broke" }) : null,
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.final().stopped).toBeDefined();
    expect(tabEvents(t.events).slice(-2)).toEqual(["navigate https://example.com/en/", "release"]);
  });

  test("a page that leaves the language's address during its pass stops the run", async () => {
    let svCaptures = 0;
    const t = setup({
      origin: byPage,
      capture: (_label, _run, count) => {
        if (count >= 4) svCaptures++;
        if (svCaptures === 1) t.tab.url = "https://example.com/sv/other";
        return null;
      },
    });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.final().stopped).toBe("The page changed address, so the run stopped.");
    expect(t.tab.url).toBe(EN.url);
  });

  test("lines the popup sent for languages it left out stay in the final status", async () => {
    const line = "Deutsch needs access to de.example.org, so it was left out.";
    const t = setup({
      origin: byPage,
      navigate: (url) => {
        if (url === FR.url) throw new Error("The page did not finish loading");
        return url;
      },
    });
    await t.run.start(asked, { languages: [EN, SV, FR], leftOut: [line] });
    expect(t.final().leftOut).toEqual([line, "Français couldn't be loaded, so it was left out."]);
    expect(t.final().request.leftOut).toEqual([line]);
  });

  test("a popup's left-out line alone makes the run announce a failure", async () => {
    const line = "Deutsch needs access to de.example.org, so it was left out.";
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV], leftOut: [line] });
    expect(t.final().saved).toHaveLength(5);
    expect(t.final().leftOut).toEqual([line]);
    expect(t.announced).toEqual([true]);
  });

  test("the final status carries the languages, for a re-run", async () => {
    const t = setup({ origin: byPage });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.final().request.languages).toEqual([EN, SV]);
  });

  test("a starting address that can't be read stops the run, and says so", async () => {
    const t = setup({ origin: byPage, address: () => null });
    await t.run.start(asked, { languages: [EN, SV] });
    expect(t.final().stopped).toBe("The page's address couldn't be read, so the run stopped.");
    expect(t.events).not.toContain("hold");
  });

  test("a run without languages never loads another address", async () => {
    const t = setup();
    await t.run.start(asked);
    expect(t.events.some((e) => e.startsWith("navigate"))).toBe(false);
    expect(t.languages).toEqual([undefined, undefined, undefined]);
    expect("languages" in t.final().request).toBe(false);
    expect(t.final().saved.map((s) => s.label)).toEqual(["Laptop", "lg", "Phone"]);
  });
});

describe("ViewportRun with pages", () => {
  const LAPTOP = { id: "laptop" as const, name: "Laptop", height: 982 };
  const TABLET = { id: "tablet-portrait" as const, name: "Tablet", height: 1194 };
  const PHONE = { id: "phone-portrait" as const, name: "Phone", height: 844 };
  const asked: RunWidth[] = [
    { width: 390, device: PHONE },
    { width: 834, device: TABLET },
    { width: 1512, device: LAPTOP },
  ];
  const HOME = "https://example.com/";
  const SITE = [HOME, `${HOME}about`, `${HOME}pricing`, `${HOME}faq`];
  const byPage = (url: string) => pageOrigin(url);
  const indexes = (kept: string[]) => kept.map((k) => Number(k.split("@")[1]));
  const tabEvents = (events: string[]) =>
    events.filter((e) => e.startsWith("navigate") || e === "release" || e === "hold");

  test("captures every page at every width, in order, and goes back to the start", async () => {
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start(asked, { pages: SITE });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
    const pages = SITE.map((url) => ({ url }));
    expect(t.sites).toEqual(
      [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3].map((index) => ({ pages, index }))
    );
    expect(
      t
        .final()
        .saved.map((s) => s.label)
        .slice(0, 4)
    ).toEqual(["Laptop", "Tablet", "Phone", "Laptop · /about"]);
    expect(tabEvents(t.events)).toEqual([
      "hold",
      `navigate ${HOME}about`,
      `navigate ${HOME}pricing`,
      `navigate ${HOME}faq`,
      `navigate ${HOME}`,
      "release",
    ]);
    expect(t.final().request.pages).toEqual(SITE);
    expect(t.final().leftOut).toBeUndefined();
    expect(t.announced).toEqual([false]);
  });

  test("progress counts every page's captures and names the page", async () => {
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start(asked, { pages: SITE.slice(0, 2) });
    const labels = t.statuses.flatMap((s) =>
      s.state === "viewport" ? [`${s.label} ${s.index}/${s.total}`] : []
    );
    expect(labels).toContain("Laptop 1/6");
    expect(labels).toContain("Laptop · /about 4/6");
    expect(labels).toContain("Phone · /about 6/6");
  });

  test("a page that doesn't load, or lands on another site or a captured page, is left out", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      navigate: (url) => {
        if (url.endsWith("/about")) throw new Error("no");
        if (url.endsWith("/pricing")) return "https://other.test/pricing";
        if (url.endsWith("/login")) return HOME;
        return url;
      },
    });
    await t.run.start(asked, { pages: [...SITE, `${HOME}login`] });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 3, 3, 3]);
    expect(t.final().leftOut).toEqual([
      "/about couldn't be loaded, so it was left out.",
      "/pricing couldn't be loaded, so it was left out.",
      "/login couldn't be loaded, so it was left out.",
    ]);
    expect(t.final().stopped).toBeUndefined();
    expect(t.announced).toEqual([true]);
  });

  test("a page whose capture fails part way is removed whole, and the run goes on", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      capture: (_label, _run, count) =>
        count === 5 ? Promise.resolve({ ok: false, message: "boom" }) : null,
    });
    await t.run.start(asked, { pages: SITE });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 2, 2, 2, 3, 3, 3]);
    expect(t.events).toContain("rollback 3");
    expect(t.final().saved.map((s) => s.label)).not.toContain("Laptop · /about");
    expect(t.final().leftOut).toEqual(["/about couldn't be captured, so it was left out."]);
    expect(t.final().stopped).toBeUndefined();
  });

  test("a page past the file's room is left out with every page after it", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      capture: (_label, _run, count) =>
        count === 8 ? Promise.resolve({ ok: false, message: NO_ROOM }) : null,
    });
    await t.run.start(asked, { pages: SITE });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(t.final().leftOut).toEqual([
      "/pricing and /faq didn't fit in the file, so they were left out.",
    ]);
    expect(t.events).not.toContain(`navigate ${HOME}faq`);
    expect(t.events).toContain("save");
  });

  test("one page past the room is named alone", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      capture: (_label, _run, count) =>
        count === 10 ? Promise.resolve({ ok: false, message: NO_ROOM }) : null,
    });
    await t.run.start(asked, { pages: SITE });
    expect(t.final().leftOut).toEqual(["/faq didn't fit in the file, so it was left out."]);
  });

  test("cancel part way through a page keeps the finished pages only", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      capture: (_label, run, count) => {
        if (count === 7) run.cancel();
        return null;
      },
    });
    await t.run.start(asked, { pages: SITE });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(t.final().cancelled).toBe(true);
    expect(t.final().leftOut).toBeUndefined();
    expect(tabEvents(t.events).slice(-2)).toEqual([`navigate ${HOME}`, "release"]);
  });

  test("a window closed part way stops the run and keeps the finished pages", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      capture: (_label, _run, count) => {
        if (count === 4) t.fake.closed = true;
        return null;
      },
    });
    await t.run.start(asked, { pages: SITE });
    expect(indexes(t.kept)).toEqual([0, 0, 0]);
    expect(t.final().stopped).toBe("The window was closed, so the run stopped.");
  });

  test("a redirect onto a captured page with another query is left out", async () => {
    const t = setup({
      origin: byPage,
      url: `${HOME}?utm_source=x`,
      navigate: (url) => (url.endsWith("/login") ? `${HOME}?next=%2Flogin` : url),
    });
    await t.run.start(asked, { pages: [`${HOME}?utm_source=x`, `${HOME}login`, `${HOME}faq`] });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 2, 2, 2]);
    expect(t.final().leftOut).toEqual(["/login couldn't be loaded, so it was left out."]);
  });

  test("a page that isn't HTML is left out", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      pageType: (url) => (url.endsWith("/feed") ? "application/json" : "text/html"),
    });
    await t.run.start(asked, { pages: [HOME, `${HOME}feed`, `${HOME}faq`] });
    expect(indexes(t.kept)).toEqual([0, 0, 0, 2, 2, 2]);
    expect(t.final().leftOut).toEqual(["/feed isn't a web page, so it was left out."]);
  });

  test("a run whose first page isn't the tab's page stops before capturing", async () => {
    const t = setup({ origin: byPage, url: "https://other.test/" });
    await t.run.start(asked, { pages: SITE });
    expect(t.kept).toEqual([]);
    expect(t.final().stopped).toBe(
      "The tab isn't on the run's first page, so the run stopped. Open the popup on that page and capture again."
    );
    expect(t.events).not.toContain("hold");
  });

  test("a page left out takes its node count with it", async () => {
    const t = setup({
      origin: byPage,
      url: HOME,
      nodes: (count) => (count === 3 ? 9000 : 10),
      capture: (_label, _run, count) =>
        count === 4 ? Promise.resolve({ ok: false, message: "boom" }) : null,
    });
    await t.run.start([{ width: 1512 }, { width: 390 }], { pages: SITE.slice(0, 2) });
    expect(t.final().nodes).toBe(10);
  });

  test("eleven pages capture ten", async () => {
    const eleven = [HOME, ...Array.from({ length: 10 }, (_, i) => `${HOME}p${i}`)];
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start([{ width: 1512, device: LAPTOP }], { pages: eleven });
    expect(indexes(t.kept)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(t.final().request.pages).toHaveLength(10);
  });

  test("a page on another origin is never visited", async () => {
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start(asked, { pages: [HOME, "https://other.test/about", `${HOME}faq`] });
    expect(t.events).not.toContain("navigate https://other.test/about");
    expect(t.final().request.pages).toEqual([HOME, `${HOME}faq`]);
  });

  test("pages with languages captures the pages only", async () => {
    const EN = { code: "en", name: "English", url: HOME, current: true };
    const SV = { code: "sv", name: "Svenska", url: `${HOME}sv/`, current: false };
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start(asked, { pages: SITE.slice(0, 2), languages: [EN, SV] });
    expect(t.languages.every((l) => l === undefined)).toBe(true);
    expect(indexes(t.kept)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(t.final().request.languages).toBeUndefined();
  });

  test("one page is a run of the page as it is", async () => {
    const t = setup({ origin: byPage, url: HOME });
    await t.run.start(asked, { pages: [HOME] });
    expect(t.sites.every((site) => site === undefined)).toBe(true);
    expect(t.final().request.pages).toBeUndefined();
  });
});

describe("resizeWindow", () => {
  test("returns the width Chrome gave, not the one asked for", async () => {
    const fake = fakeWindows({ width: 1728 });
    expect(await resizeWindow(fake.api, 1, 100)).toBe(120);
  });
});

describe("CaptureGate", () => {
  const saved: RunStatus = {
    state: "saved",
    nodes: 3,
    nodeLimit: true,
    blockedImages: 1,
    width: 1425,
    label: "1440",
  };

  test("holds a capture until its finished status arrives", async () => {
    const gate = new CaptureGate();
    let done = false;
    const result = gate
      .run(async () => ({ ok: true }))
      .then((r) => {
        done = true;
        return r;
      });
    expect(gate.offer({ state: "capturing" })).toBe(true);
    await Bun.sleep(0);
    expect(done).toBe(false);
    expect(gate.offer(saved)).toBe(true);
    expect(await result).toEqual({
      ok: true,
      width: 1425,
      label: "1440",
      nodes: 3,
      nodeLimit: true,
      blockedImages: 1,
    });
  });

  test("an error status fails the capture", async () => {
    const gate = new CaptureGate();
    const result = gate.run(async () => ({ ok: true }));
    gate.offer({ state: "error", message: "No progress" });
    expect(await result).toEqual({ ok: false, message: "No progress" });
  });

  test("a start that is refused fails the capture", async () => {
    const gate = new CaptureGate();
    expect(await gate.run(async () => ({ ok: false, error: "Busy" }))).toEqual({
      ok: false,
      message: "Busy",
    });
    expect(await gate.run(async () => undefined)).toEqual({
      ok: false,
      message: "The capture could not start",
    });
    expect(await gate.run(() => Promise.reject(new Error("Gone")))).toEqual({
      ok: false,
      message: "Gone",
    });
  });

  test("with no capture held, a status belongs to the popup", () => {
    expect(new CaptureGate().offer(saved)).toBe(false);
  });
});

describe("loadTab", () => {
  type Listener = (tabId: number, change: { status?: string }) => void;
  function fakeTabs(onUpdate: (fire: Listener) => void = () => {}) {
    const listeners = new Set<Listener>();
    const fire: Listener = (tabId, change) => {
      for (const l of [...listeners]) l(tabId, change);
    };
    const asked: string[] = [];
    const api: TabsApi = {
      update: async (_tabId, info) => {
        asked.push(info.url);
        onUpdate(fire);
      },
      onUpdated: {
        addListener: (l) => listeners.add(l),
        removeListener: (l) => listeners.delete(l),
      },
    };
    return { api, asked, listeners };
  }

  test("resolves once the tab's page has loaded", async () => {
    const tabs = fakeTabs((fire) => {
      fire(9, { status: "complete" });
      fire(7, { status: "loading" });
      setTimeout(() => fire(7, { status: "complete" }), 1);
    });
    await loadTab(tabs.api, 7, "https://example.com/sv/", 1000);
    expect(tabs.asked).toEqual(["https://example.com/sv/"]);
    expect(tabs.listeners.size).toBe(0);
  });

  test("a complete with no load begun first is the old page's, and is not taken", async () => {
    const tabs = fakeTabs((fire) => fire(7, { status: "complete" }));
    await expect(loadTab(tabs.api, 7, "https://example.com/sv/", 5)).rejects.toThrow(
      "The page didn't finish loading"
    );
  });

  test("gives up on a page that doesn't finish loading", async () => {
    const tabs = fakeTabs();
    await expect(loadTab(tabs.api, 7, "https://example.com/sv/", 5)).rejects.toThrow(
      "The page didn't finish loading"
    );
    expect(tabs.listeners.size).toBe(0);
  });

  test("a refused update fails at once", async () => {
    const tabs = fakeTabs();
    tabs.api.update = async () => {
      throw new Error("No tab with id: 7.");
    };
    await expect(loadTab(tabs.api, 7, "https://example.com/sv/", 1000)).rejects.toThrow(
      "No tab with id: 7."
    );
    expect(tabs.listeners.size).toBe(0);
  });
});

describe("the dark pass", () => {
  const both = { themes: { light: true, dark: true } };

  test("with Light and Dark ticked, each size gets its pair right after it", async () => {
    const t = setup();
    await t.run.start([1440, 834], both);
    const order = t.events.filter((e) => e.startsWith("resize") || e.startsWith("pair"));
    expect(order.filter((e) => e.startsWith("pair"))).toEqual(["pair 1440", "pair 834"]);
    expect(order.indexOf("pair 1440")).toBeLessThan(order.indexOf("resize 834"));
    expect(t.final().darkPass).toEqual({ paired: 2, failed: 0 });
    expect(t.final().saved).toHaveLength(2);
  });

  test("with one theme ticked, or none asked, no pair is taken", async () => {
    for (const options of [{ themes: { light: true, dark: false } }, {}]) {
      const t = setup();
      await t.run.start([1440, 834], options);
      expect(t.pairs).toEqual([]);
      expect(t.final().darkPass).toBeUndefined();
    }
  });

  test("a failed pair is counted and the run goes on", async () => {
    const t = setup({
      pair: (n) => (n === 1 ? { ok: false, message: "The page broke" } : (undefined as never)),
    });
    await t.run.start([1440, 834], both);
    expect(t.final().darkPass).toEqual({ paired: 1, failed: 1 });
    expect(t.final().saved).toHaveLength(2);
  });

  test("a page with no dark context is asked once", async () => {
    const t = setup({
      pair: () => ({
        ok: false,
        message:
          "The page could not be captured: This page has no dark mode the capture can switch.",
      }),
    });
    await t.run.start([1440, 834, 390], both);
    expect(t.pairs).toEqual([1440]);
    expect(t.final().darkPass).toEqual({ paired: 0, failed: 0, none: true });
  });

  test("a full file ends the pairs, and later sizes keep the room", async () => {
    const t = setup({ pair: () => ({ ok: false, message: "This size doesn't fit in the file." }) });
    await t.run.start([1440, 834, 390], both);
    expect(t.pairs).toEqual([1440]);
    expect(t.final().darkPass).toEqual({ paired: 0, failed: 0, full: true });
    expect(t.final().saved).toHaveLength(3);
  });

  test("a Cancel during a size's capture takes no pair", async () => {
    const t = setup({
      capture: (_label, run) => {
        run.cancel();
        return null;
      },
    });
    await t.run.start([1440, 834], both);
    expect(t.pairs).toEqual([]);
  });
});
