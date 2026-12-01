// Service worker. Holds no run state: Chrome stops it when idle, so the run lives in the
// offscreen document and the page script. Everything here is a stateless relay.

import type { PageLanguage } from "@repo/capture-schema";
import { serveImagePort } from "./image-fetch";
import { injectCapture } from "./inject";
import {
  CAPTURE_PORT,
  IMAGE_PORT,
  type OffscreenMessage,
  RELAY_PORT,
  type Reply,
  type SwMessage,
} from "./messages";
import { cleanLanguage, cleanSite, cleanThemes, pageOrigin, type SiteRecord } from "./page";
import type { RunWidth } from "./plan-widths";
import { probeReply } from "./probe";
import { type HoldApi, holdTab, releaseTab } from "./tab-hold";
import { loadTab, resizeWindow, type TabsApi, type WindowsApi } from "./viewport-run";

const OFFSCREEN_URL = "offscreen.html";
const RUN_PAGE = "run.html";
const DOWNLOAD_POLL_MS = 250;
const DOWNLOAD_MAX_POLLS = 240;
/**
 * How long a language's page may take to load before it is left out: under the 30 s an MV3 worker
 * may sit idle, so the wait ends, and its answer is sent, before Chrome can stop the worker.
 */
const LOAD_MS = 25_000;

const WINDOWS: WindowsApi = {
  get: (windowId) => chrome.windows.get(windowId),
  update: (windowId, info) => chrome.windows.update(windowId, info),
};

const TABS: TabsApi = {
  update: (tabId, info) => chrome.tabs.update(tabId, info),
  onUpdated: chrome.tabs.onUpdated,
};

const HOLD: HoldApi = {
  tabs: {
    get: (tabId) => chrome.tabs.get(tabId),
    create: (info) => chrome.tabs.create(info),
    group: (info) => chrome.tabs.group(info as chrome.tabs.GroupOptions),
    move: (tabId, info) => chrome.tabs.move(tabId, info),
    update: (tabId, info) => chrome.tabs.update(tabId, info),
    remove: (tabId) => chrome.tabs.remove(tabId),
  },
  windows: {
    create: async (info) => (await chrome.windows.create(info)) ?? {},
    get: (windowId) => chrome.windows.get(windowId),
  },
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Concurrent callers share one createDocument call (the pattern in Chrome's docs). This
// only de-duplicates within one worker run; it is not state a run depends on.
let creating: Promise<void> | null = null;

async function ensureOffscreen(): Promise<void> {
  const existing = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (existing.length > 0) return;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ["BLOBS"],
        justification: "Pack the capture and create a Blob URL for the download.",
      })
      .catch((error) => {
        if (!/single offscreen/i.test(errorText(error))) throw error;
      })
      .finally(() => {
        creating = null;
      });
  }
  await creating;
}

async function toOffscreen(message: OffscreenMessage): Promise<Reply | undefined> {
  await ensureOffscreen();
  return chrome.runtime.sendMessage(message);
}

/** Asks the offscreen document, without creating it, whether this run is still going. */
async function runIsLive(runId: string): Promise<boolean> {
  try {
    const existing = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (existing.length === 0) return false;
    const reply: Reply | undefined = await chrome.runtime.sendMessage({
      target: "offscreen",
      type: "run-live",
      runId,
    } satisfies OffscreenMessage);
    return reply?.ok === true;
  } catch {
    return false;
  }
}

const hasImageAccess = (): Promise<boolean> =>
  chrome.permissions.contains({ origins: ["<all_urls>"] }).catch(() => false);

async function startCapture(
  tabId: number,
  collapseWrappers: boolean,
  versionLabel: string,
  named: { device?: RunWidth["device"]; breakpoint?: string },
  themes?: { light: boolean; dark: boolean },
  language?: PageLanguage,
  site?: SiteRecord,
  pair = false
): Promise<Reply> {
  const runId = crypto.randomUUID();
  const started = await toOffscreen({
    target: "offscreen",
    type: "run-start",
    runId,
  });
  if (!started?.ok) return started ?? { ok: false, error: "The capture could not start" };
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      // The run's settings travel with its id; the worker keeps nothing between messages.
      func: (
        id: string,
        collapse: boolean,
        imageAccess: boolean,
        label: string,
        device: RunWidth["device"] | null,
        breakpoint: string | null,
        themes: { light: boolean; dark: boolean } | null,
        language: PageLanguage | null,
        site: SiteRecord | null,
        pairPass: boolean
      ) => {
        const win = window as unknown as {
          __frottageRunId?: string;
          __frottageCollapse?: boolean;
          __frottageImageAccess?: boolean;
          __frottageVersionLabel?: string;
          __frottageDevice?: RunWidth["device"];
          __frottageBreakpoint?: string;
          __frottageThemes?: { light: boolean; dark: boolean };
          __frottageLanguage?: PageLanguage;
          __frottageSite?: SiteRecord;
          __frottagePair?: boolean;
        };
        win.__frottageRunId = id;
        win.__frottageCollapse = collapse;
        win.__frottageImageAccess = imageAccess;
        win.__frottageVersionLabel = label;
        win.__frottageDevice = device ?? undefined;
        win.__frottageBreakpoint = breakpoint ?? undefined;
        win.__frottageThemes = themes ?? undefined;
        win.__frottageLanguage = language ?? undefined;
        win.__frottageSite = site ?? undefined;
        win.__frottagePair = pairPass;
      },
      // `null`, not undefined: the arguments are sent as JSON.
      args: [
        runId,
        collapseWrappers,
        await hasImageAccess(),
        versionLabel,
        named.device ?? null,
        named.breakpoint ?? null,
        themes ?? null,
        language ?? null,
        site ?? null,
        pair,
      ],
    });
    await injectCapture(chrome.scripting, tabId);
    return { ok: true };
  } catch (error) {
    const detail = errorText(error);
    await toOffscreen({ target: "offscreen", type: "inject-failed", runId, detail }).catch(
      () => {}
    );
    return { ok: false, error: detail };
  }
}

async function saveFile(url: string, filename: string): Promise<Reply> {
  try {
    const id = await chrome.downloads.download({ url, filename, saveAs: false });
    for (let i = 0; i < DOWNLOAD_MAX_POLLS; i++) {
      const [item] = await chrome.downloads.search({ id });
      if (item?.state === "complete") {
        return { ok: true, filename: item.filename.split(/[\\/]/).pop() };
      }
      if (item?.state === "interrupted") {
        return { ok: false, error: `The download was interrupted (${item.error})` };
      }
      await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_POLL_MS));
    }
    return { ok: false, error: "The download did not finish within 60 seconds" };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

/** Runs one stateless window or tab call, turning a throw (a closed window) into a reply. */
function answer(call: () => Promise<Reply>, sendResponse: (reply: Reply) => void): true {
  call().then(sendResponse, (e) => sendResponse({ ok: false, error: errorText(e) }));
  return true;
}

// Listeners are registered at the top level so they exist on every worker start.
chrome.runtime.onMessage.addListener((message: SwMessage, _sender, sendResponse) => {
  if (message?.target !== "sw") return;
  if (message.type === "start") {
    startCapture(
      message.tabId,
      message.collapseWrappers === true,
      message.versionLabel ?? "",
      {
        device: message.device,
        breakpoint: message.breakpoint,
      },
      cleanThemes(message.themes),
      cleanLanguage(message.language),
      cleanSite(message.site),
      message.pair === true
    ).then(sendResponse, (e) => sendResponse({ ok: false, error: errorText(e) }));
    return true;
  }
  if (message.type === "download") {
    saveFile(message.url, message.filename).then(sendResponse);
    return true;
  }
  if (message.type === "viewport-start") {
    return answer(
      async () =>
        (await toOffscreen({ ...message, target: "offscreen" })) ?? {
          ok: false,
          error: "The capture could not start",
        },
      sendResponse
    );
  }
  if (message.type === "tab-origin") {
    return answer(async () => {
      const tab = await chrome.tabs.get(message.tabId);
      return { ok: true, origin: pageOrigin(tab.url) };
    }, sendResponse);
  }
  if (message.type === "tab-address") {
    return answer(async () => {
      const tab = await chrome.tabs.get(message.tabId);
      return { ok: true, address: tab.url ?? null };
    }, sendResponse);
  }
  if (message.type === "load-tab") {
    // Loading an address needs no access to the page, so the tab can always be sent back.
    return answer(async () => {
      await loadTab(TABS, message.tabId, message.url, LOAD_MS);
      return { ok: true };
    }, sendResponse);
  }
  if (message.type === "page-width") {
    return answer(async () => {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: message.tabId },
        func: () => window.innerWidth,
      });
      return { ok: true, width: frame?.result };
    }, sendResponse);
  }
  if (message.type === "page-type") {
    return answer(async () => {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: message.tabId },
        func: () => document.contentType,
      });
      return { ok: true, contentType: typeof frame?.result === "string" ? frame.result : null };
    }, sendResponse);
  }
  if (message.type === "page-language") {
    // Same-origin languages keep the toolbar click's access; another site's was asked for.
    return answer(async () => {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: message.tabId },
        func: () => document.documentElement.lang,
      });
      return { ok: true, lang: frame?.result ?? null };
    }, sendResponse);
  }
  if (message.type === "breakpoints") {
    // The popup's toolbar click granted `activeTab`. A restricted page refuses, and the popup
    // then plans no extra captures.
    return answer(async () => {
      await chrome.scripting.executeScript({
        target: { tabId: message.tabId },
        files: ["breakpoints-entry.js"],
      });
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: message.tabId },
        func: () => {
          const win = window as unknown as { __frottageBreakpoints?: unknown };
          const found = win.__frottageBreakpoints;
          win.__frottageBreakpoints = undefined;
          return found;
        },
      });
      return { ok: true, ...probeReply(frame?.result) };
    }, sendResponse);
  }
  if (message.type === "hold-tab") {
    return answer(
      async () => ({
        ok: true,
        held: await holdTab(HOLD, message.tabId, chrome.runtime.getURL(RUN_PAGE)),
      }),
      sendResponse
    );
  }
  if (message.type === "release-tab") {
    return answer(async () => {
      return { ok: true, released: await releaseTab(HOLD, message.held) };
    }, sendResponse);
  }
  if (message.type === "window-open") {
    return answer(
      () =>
        chrome.windows.get(message.runWindowId).then(
          () => ({ ok: true, open: true }),
          () => ({ ok: true, open: false })
        ),
      sendResponse
    );
  }
  if (message.type === "resize-window") {
    return answer(
      async () => ({
        ok: true,
        width: await resizeWindow(WINDOWS, message.runWindowId, message.width),
      }),
      sendResponse
    );
  }
  if (message.type === "run-finished") {
    chrome.action.setBadgeText({ text: message.failed ? "!" : "✓" }).catch(() => {});
    chrome.action
      .openPopup(message.windowId === undefined ? undefined : { windowId: message.windowId })
      .catch(() => {});
    return;
  }
  if (message.type === "close-offscreen") {
    chrome.offscreen.closeDocument().catch(() => {});
    return;
  }
});

// The page script's port ends here; every message is passed on to the offscreen document
// over a second port, so a closed or navigated page shows up there as a disconnect.
chrome.runtime.onConnect.addListener((port) => {
  // One image per port, fetched here because the worker is not bound by the page's CORS rules.
  // Not relayed: serveImagePort answers on the same port, after checking the sender.
  if (port.name.startsWith(IMAGE_PORT)) {
    serveImagePort(port, {
      fetch: (url, init) => fetch(url, init),
      extensionId: chrome.runtime.id,
      hasAccess: hasImageAccess,
      runIsLive,
    });
    return;
  }
  if (!port.name.startsWith(CAPTURE_PORT)) return;
  const runId = port.name.slice(CAPTURE_PORT.length);
  const relay = chrome.runtime.connect({ name: `${RELAY_PORT}${runId}` });
  port.onMessage.addListener((message) => relay.postMessage(message));
  port.onDisconnect.addListener(() => relay.disconnect());
  relay.onDisconnect.addListener(() => port.disconnect());
});
