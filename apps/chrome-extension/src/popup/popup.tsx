import type { PageLanguage } from "@repo/capture-schema";
import { Button, Checkbox, Icon, Input, Progress, Type } from "@repo/ui";
import "@repo/ui/styles.css";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { RunStatus } from "../capture-run";
import type { PopupMessage, Reply } from "../messages";
import {
  allowAccessAndRecapture,
  applyLanguages,
  applyProbe,
  BREAKPOINT_WAIT_MS,
  canCapture,
  captureCountLine,
  captureLabel,
  DEVICES,
  friendlyError,
  imageAdvice,
  initialThemes,
  isRestrictedUrl,
  leftOutLine,
  NO_DARK_HINT,
  nodeAdvice,
  otherOrigins,
  parseChoices,
  parseWidths,
  popupView,
  rerunRequest,
  runTotal,
  themeHint,
  tickedLanguages,
  viewportAdvice,
  viewportStatusLabel,
  type WidthChoice,
} from "../page";
import {
  LANGUAGES_WITH_PAGES,
  MAX_PAGES,
  PAGE_LIMIT,
  PAGES_WITH_LANGUAGES,
  pageAddress,
  pageKeyOf,
  type SitePage,
} from "../pages";
import { planWidths, type RunWidth } from "../plan-widths";

const dark = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => document.documentElement.classList.toggle("dark", dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

const IMAGE_ORIGINS = { origins: ["<all_urls>"] };

// Named before the rename to Tracer; kept so the user's saved choices stay.
const CHOICES_KEY = "frottage-widths";

/** The page's path for the list, or the address when it has none. */
function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** A grouped list's frame: rows divided by hairlines, iOS settings style. */
const GROUP =
  "divide-y divide-border overflow-hidden rounded-lg border border-border bg-figma-bg-secondary";
/** One row of a grouped list. */
const ROW = "flex min-h-8 items-center gap-2 px-3 py-1";

/** A list's heading, the same for every section of the popup. */
function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <Type as="h2" size="xsmall" weight="bold" className="px-1 text-muted-foreground">
      {children}
    </Type>
  );
}

function loadChoices(): WidthChoice[] {
  try {
    return parseChoices(localStorage.getItem(CHOICES_KEY));
  } catch {
    return parseChoices(null);
  }
}

/** The origins among `origins` the extension can already reach. */
async function heldOrigins(origins: string[]): Promise<string[]> {
  const held = await Promise.all(
    origins.map((origin) => chrome.permissions.contains({ origins: [origin] }).catch(() => false))
  );
  return origins.filter((_, i) => held[i]);
}

async function currentStatus(): Promise<RunStatus | null> {
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (contexts.length === 0) return null;
    return await chrome.runtime.sendMessage({ target: "offscreen", type: "get-status" });
  } catch {
    return null;
  }
}

function Popup() {
  const [tabId, setTabId] = useState<number | null>(null);
  const [restricted, setRestricted] = useState<boolean | null>(null);
  const [status, setStatus] = useState<RunStatus>({ state: "idle" });
  // Set once both the tab and the run's status have been read, so no list flashes before a run.
  const [tabRead, setTabRead] = useState(false);
  const [statusRead, setStatusRead] = useState(false);

  // Which themes to import; Dark starts unticked but can be ticked until the probe says the page has none.
  const [themes, setThemes] = useState(() => initialThemes(undefined).themes);
  const [darkEnabled, setDarkEnabled] = useState(true);
  // Set once the user ticks a box, so a late probe reply doesn't overwrite the choice.
  const touched = useRef(false);

  // The page's languages, when it has more than one; the current one is always ticked.
  const [languages, setLanguages] = useState<PageLanguage[]>([]);
  const [tickedCodes, setTickedCodes] = useState<string[]>([]);
  const touchedLanguages = useRef(false);
  const tickedRef = useRef<string[]>([]);
  tickedRef.current = tickedCodes;
  const [tabUrl, setTabUrl] = useState("");
  // The site's pages the page links to, then any the user added; the ticked ones by address.
  const [sitePages, setSitePages] = useState<SitePage[]>([]);
  const [tickedPages, setTickedPages] = useState<string[]>([]);
  const [pageText, setPageText] = useState("");
  const [pageError, setPageError] = useState<string | null>(null);
  // Languages the last run left out because their site refused access.
  const [leftOut, setLeftOut] = useState<PageLanguage[]>([]);

  // The size for each device, remembered between opens.
  const [choices, setChoices] = useState<WidthChoice[]>(loadChoices);

  // The page's breakpoints, read once on open; none when the page can't be read.
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  // Breakpoint names the user unticked, by name so they outlast device changes and probe re-runs.
  const [skipped, setSkipped] = useState<string[]>([]);
  // Capture waits for them, or for BREAKPOINT_WAIT_MS, so the extras they call for are planned.
  const [breakpointsRead, setBreakpointsRead] = useState(false);

  // Whether the optional image permission is held; read when a run finishes with blocked images.
  const [declined, setDeclined] = useState(false);
  const [accessHeld, setAccessHeld] = useState<boolean | null>(null);

  useEffect(() => {
    if (status.state !== "viewport-done" || status.blockedImages <= 0) return;
    chrome.permissions.contains(IMAGE_ORIGINS).then(setAccessHeld, () => setAccessHeld(null));
  }, [status]);

  useEffect(() => {
    // The badge says a run ended; opening the popup is the look it asked for.
    chrome.action.setBadgeText({ text: "" }).catch(() => {});
    const giveUp = setTimeout(() => setBreakpointsRead(true), BREAKPOINT_WAIT_MS);
    chrome.tabs.query({ active: true, currentWindow: true }).then(
      ([tab]) => {
        setTabId(tab?.id ?? null);
        setTabUrl(tab?.url ?? "");
        const offLimits = isRestrictedUrl(tab?.url);
        setRestricted(offLimits);
        setTabRead(true);
        // The toolbar click that opened the popup granted `activeTab`. A refusal plans no extras.
        if (tab?.id !== undefined && !offLimits) {
          chrome.runtime.sendMessage({ target: "sw", type: "breakpoints", tabId: tab.id }).then(
            (reply?: Reply) => {
              if (reply?.ok && reply.breakpoints) setBreakpoints(reply.breakpoints);
              setThemes((cur) => applyProbe(cur, touched.current, reply).themes);
              setDarkEnabled(initialThemes(reply).darkEnabled);
              const found = applyLanguages(tickedRef.current, touchedLanguages.current, reply);
              setLanguages(found.languages);
              setTickedCodes(found.ticked);
              if (reply?.ok && reply.pages) {
                const offered = reply.pages;
                const listed = (url: string) =>
                  offered.find((o) => pageKeyOf(o.url) === pageKeyOf(url));
                // Pages the user added before the probe answered stay, after the offered ones; a
                // tick on one the probe also lists moves to the probe's entry.
                setSitePages((added) => [...offered, ...added.filter((a) => !listed(a.url))]);
                setTickedPages((ticked) => [
                  ...new Set(ticked.map((url) => listed(url)?.url ?? url)),
                ]);
              }
              setBreakpointsRead(true);
            },
            () => {
              setThemes((cur) => applyProbe(cur, touched.current, undefined).themes);
              setDarkEnabled(initialThemes(undefined).darkEnabled);
              setBreakpointsRead(true);
            }
          );
        } else setBreakpointsRead(true);
      },
      () => {
        setTabRead(true);
        setBreakpointsRead(true);
      }
    );
    // A run that is going, or that finished while the popup was closed, is shown; the offscreen
    // document clears a finished one when read.
    currentStatus().then((s) => {
      if (s && s.state !== "idle") setStatus(s);
      setStatusRead(true);
    });
    const onMessage = (
      message: PopupMessage,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (reply: { received: boolean }) => void
    ) => {
      if (message?.target !== "popup" || message.type !== "status") return;
      setStatus(message.status);
      sendResponse({ received: true });
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      clearTimeout(giveUp);
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  // Whether Cancel was clicked.
  const [stopping, setStopping] = useState(false);
  const results = useRef<HTMLDivElement>(null);

  const devices = DEVICES.flatMap((device, index) => {
    const choice = choices[index];
    const [width] = choice.on ? parseWidths([choice.text]) : [];
    return width === undefined ? [] : [{ width, id: device.id, name: device.name }];
  });
  const plan = planWidths(devices, breakpoints, skipped);
  const wanted = plan.widths;
  const noThemeHint = themeHint(themes, darkEnabled);
  const chosenLanguages = tickedLanguages(languages, tickedCodes);
  const here = tabUrl.split("#")[0];
  const chosenPages = sitePages.filter((p) => tickedPages.includes(p.url));
  const runPages = chosenPages.length > 0 ? [here, ...chosenPages.map((p) => p.url)] : [];
  const pagesLocked = chosenLanguages.length > 1;
  const languagesLocked = chosenPages.length > 0;
  const pagesFull = 1 + chosenPages.length >= MAX_PAGES;
  // A device at another device's width is captured once, so it is counted once.
  const countLine = captureCountLine(
    wanted.length - plan.extras.length,
    chosenLanguages.length,
    plan.extras.length,
    Math.max(1, runPages.length)
  );
  const captureTotal =
    runPages.length > 1
      ? wanted.length * runPages.length
      : chosenLanguages.length > 1
        ? (wanted.length - plan.extras.length) * chosenLanguages.length + plan.extras.length
        : wanted.length;

  function addPage() {
    const found = pageAddress(pageText, tabUrl);
    if ("error" in found) {
      setPageError(found.error);
      return;
    }
    setPageError(null);
    setPageText("");
    const key = pageKeyOf(found.url);
    if (key === pageKeyOf(here)) return;
    const listed = sitePages.find((p) => pageKeyOf(p.url) === key);
    if (!listed) {
      const path = new URL(found.url).pathname;
      setSitePages((list) => [...list, { url: found.url, path, text: path }]);
    }
    const url = listed?.url ?? found.url;
    setTickedPages((ticked) => (ticked.includes(url) ? ticked : [...ticked, url]));
  }

  function editChoice(index: number, change: Partial<WidthChoice>) {
    const next = choices.map((c, i) => (i === index ? { ...c, ...change } : c));
    setChoices(next);
    try {
      localStorage.setItem(CHOICES_KEY, JSON.stringify(next));
    } catch {
      // Not remembered; the choices still work for this open.
    }
  }

  async function captureWidths(request?: {
    widths: number[];
    runWidths?: RunWidth[];
    collapseWrappers: boolean;
    themes?: { light: boolean; dark: boolean };
    languages?: PageLanguage[];
    pages?: string[];
  }) {
    const {
      widths,
      runWidths,
      collapseWrappers,
      themes: askedThemes,
      languages: askedLanguages,
      pages: askedPages,
    } = request ?? {
      widths: wanted.map((w) => w.width),
      runWidths: wanted,
      collapseWrappers: false,
      themes,
      languages: chosenLanguages.length > 1 && runPages.length < 2 ? chosenLanguages : undefined,
      pages: runPages.length > 1 ? runPages : undefined,
    };
    const pagesToRun = askedPages && askedPages.length > 1 ? askedPages : undefined;
    // A re-run of a status from an older build has plain widths only.
    const asked: RunWidth[] = runWidths ?? widths.map((width) => ({ width }));
    if (tabId === null || asked.length === 0) return;
    // Asked first, so Chrome sees the click's user gesture; a refused site's languages are left out.
    let languagesToRun = askedLanguages;
    let dropped: PageLanguage[] = [];
    setLeftOut([]);
    if (!request && languagesToRun) {
      const origins = otherOrigins(languagesToRun, tabUrl);
      if (origins.length > 0) {
        const granted = await chrome.permissions.request({ origins }).catch(() => false);
        if (!granted) {
          const held = await heldOrigins(origins);
          dropped = languagesToRun.filter((l) => {
            const [origin] = otherOrigins([l], tabUrl);
            return origin !== undefined && !held.includes(origin);
          });
          languagesToRun = languagesToRun.filter((l) => !dropped.includes(l));
          setLeftOut(dropped);
        }
      }
      if (languagesToRun.length < 2) languagesToRun = undefined;
    }
    const widest = asked.reduce((a, b) => (b.width > a.width ? b : a));
    setStopping(false);
    setDeclined(false);
    setStatus({
      state: "viewport",
      index: 1,
      total: runTotal(asked, languagesToRun, pagesToRun?.length),
      label: widest.device?.name ?? widest.breakpoint ?? String(widest.width),
    });
    try {
      const reply: Reply | undefined = await chrome.runtime.sendMessage({
        target: "sw",
        type: "viewport-start",
        tabId,
        ...(runWidths ? { runWidths } : { widths }),
        ...(collapseWrappers ? { collapseWrappers: true } : {}),
        ...(askedThemes ? { themes: askedThemes } : {}),
        ...(languagesToRun ? { languages: languagesToRun } : {}),
        ...(dropped.length > 0 ? { leftOut: dropped.map(leftOutLine) } : {}),
        ...(pagesToRun ? { pages: pagesToRun } : {}),
      });
      if (reply && !reply.ok) setStatus({ state: "error", message: reply.error });
    } catch (error) {
      setStatus({
        state: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function cancelRun() {
    setStopping(true);
    chrome.runtime.sendMessage({ target: "offscreen", type: "viewport-cancel" }).catch(() => {});
  }

  // The request is the first thing the click does, so Chrome sees the user gesture.
  const allowImages = async () => {
    const granted = await allowAccessAndRecapture(
      () => chrome.permissions.request(IMAGE_ORIGINS),
      () => {
        setAccessHeld(true);
        // The run is asked again as it was, so the file gets its images.
        if (status.state === "viewport-done") void captureWidths(rerunRequest(status));
      }
    );
    setDeclined(!granted);
  };

  const view = popupView(status, restricted);
  const ready = tabRead && statusRead;
  const finishedRun = status.state === "viewport-done";
  const offerShown = finishedRun && accessHeld === false && status.blockedImages > 0;
  useEffect(() => {
    if (finishedRun || offerShown) results.current?.scrollIntoView?.({ block: "nearest" });
  }, [finishedRun, offerShown]);
  const run = status.state === "viewport-done" ? viewportAdvice(status) : null;
  const offerCollapse =
    status.state === "viewport-done" &&
    nodeAdvice(status.nodes, status.nodeLimit).offerCollapse &&
    !status.request.collapseWrappers;
  const images =
    status.state === "viewport-done" && accessHeld !== null
      ? imageAdvice(status.blockedImages, accessHeld)
      : null;
  const badTick = choices.some((c) => c.on && parseWidths([c.text]).length === 0);

  const outcome = (
    <div
      aria-live="polite"
      ref={results}
      className="flex flex-col gap-1 empty:-mt-4 has-[*]:rounded-lg has-[*]:border has-[*]:border-border has-[*]:p-3"
    >
      {run && (
        <>
          <Type>{run.summary}</Type>
          {run.stopped && <Type className="text-destructive">{run.stopped}</Type>}
          {run.skipped.map((line) => (
            <Type key={line} className="text-muted-foreground">
              {line}
            </Type>
          ))}
          {run.mismatches.map((m) => (
            <Type key={m} className="text-muted-foreground">
              {m}
            </Type>
          ))}
          {run.nodeWarning && <Type className="text-muted-foreground">{run.nodeWarning}</Type>}
        </>
      )}
      {images && <Type className="text-muted-foreground">{images.message}</Type>}
      {declined && <Type>Image access wasn't granted.</Type>}
      {status.state === "error" && (
        <Type role="alert" className="text-destructive">
          {friendlyError(status.message)}
        </Type>
      )}
    </div>
  );

  const heading = (
    <Type as="h1" size="large" weight="bold">
      Tracer
    </Type>
  );

  if (view === "run" && status.state === "viewport") {
    return (
      <main className="flex w-[320px] flex-col gap-3 bg-background p-4 text-foreground">
        {heading}
        <div className="flex flex-col gap-2">
          <Type role="status">{viewportStatusLabel(status)}</Type>
          <Progress
            value={(Math.max(0, status.index - 1) / Math.max(1, status.total)) * 100}
            aria-label="Capture progress"
          />
        </div>
        {leftOut.map((l) => (
          <Type key={l.code} size="xsmall" className="text-muted-foreground">
            {leftOutLine(l)}
          </Type>
        ))}
        <Type size="xsmall" className="text-muted-foreground">
          Leave the small window open.
        </Type>
        <Button variant="secondary" disabled={stopping} onClick={cancelRun}>
          {stopping ? "Stopping…" : "Cancel"}
        </Button>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="flex w-[320px] flex-col gap-3 bg-background p-4 text-foreground">
        {heading}
      </main>
    );
  }

  if (view === "restricted") {
    return (
      <main className="flex w-[320px] flex-col gap-3 bg-background p-4 text-foreground">
        {heading}
        <Type role="alert">This page can't be captured.</Type>
        {outcome}
      </main>
    );
  }

  return (
    <main className="flex max-h-[600px] w-[320px] flex-col bg-background text-foreground">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-1">
          {heading}
          <Type className="text-muted-foreground">
            Save the page at each ticked size as one .tracer file, then open it in the Tracer Figma
            plugin.
          </Type>
        </div>
        {outcome}
        {(images?.offerAccess || offerCollapse) && (
          <div className="flex flex-col gap-2">
            {images?.offerAccess && (
              <>
                <Button variant="secondary" onClick={allowImages}>
                  Allow image access
                </Button>
                <Type size="xsmall" className="text-muted-foreground">
                  The sizes will be captured again, and a new file saved. This lets Tracer download
                  images from any site, only to put them in the file while you capture. The access
                  stays until you remove it in Chrome's extension settings. Nothing is sent
                  anywhere.
                </Type>
              </>
            )}
            {offerCollapse && (
              <Button
                variant="secondary"
                onClick={() =>
                  status.state === "viewport-done" && captureWidths(rerunRequest(status, true))
                }
              >
                Capture again without wrappers
              </Button>
            )}
          </div>
        )}
        <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
          <legend className="sr-only">Sizes to capture</legend>
          <SectionHeading>Sizes</SectionHeading>
          <div className={GROUP}>
            {DEVICES.map((device, index) => {
              const choice = choices[index];
              const invalid = choice.on && parseWidths([choice.text]).length === 0;
              return (
                <label
                  key={device.id}
                  htmlFor={`size-on-${device.id}`}
                  className={`${ROW} cursor-pointer`}
                >
                  <Icon
                    name={device.icon}
                    className={
                      device.rotate
                        ? "shrink-0 rotate-90 text-muted-foreground"
                        : "shrink-0 text-muted-foreground"
                    }
                  />
                  <Type as="span" className="min-w-0 flex-1 truncate">
                    {device.name}
                  </Type>
                  <Input
                    inputMode="numeric"
                    className="w-[64px] shrink-0 border-border bg-background text-right tabular-nums"
                    value={choice.text}
                    maxLength={5}
                    aria-label={`${device.name} width in pixels`}
                    aria-invalid={invalid}
                    onChange={(e) => editChoice(index, { text: e.target.value })}
                  />
                  <Checkbox
                    id={`size-on-${device.id}`}
                    checked={choice.on}
                    onCheckedChange={(on) => editChoice(index, { on: on === true })}
                    aria-label={`Capture ${device.name}`}
                  />
                </label>
              );
            })}
          </div>
          <Type size="xsmall" className="px-1 text-muted-foreground">
            Widths from 120 to 3840. Your tab moves to a small window for each size, then comes
            back. Leave the window alone while it runs.
          </Type>
          {badTick && (
            <Type size="xsmall" className="px-1 text-destructive">
              A ticked size with no width from 120 to 3840 is skipped.
            </Type>
          )}
        </fieldset>
        {plan.ranges.length > 0 && (
          <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className="sr-only">Breakpoints to capture</legend>
            <SectionHeading>Breakpoints</SectionHeading>
            <div className={GROUP}>
              {plan.ranges.map((range) => {
                const id = `breakpoint-on-${range.name.replace(/\s+/g, "-")}`;
                return (
                  <label
                    key={range.name}
                    htmlFor={range.coveredBy ? undefined : id}
                    data-breakpoint={range.name}
                    className={range.coveredBy ? ROW : `${ROW} cursor-pointer`}
                  >
                    <Type as="span" className="shrink-0">
                      {range.name}
                    </Type>
                    <Type
                      as="span"
                      className="min-w-0 flex-1 truncate text-right text-muted-foreground"
                    >
                      {range.coveredBy && (
                        <>
                          <span className="sr-only">covered by </span>
                          {range.coveredBy}
                        </>
                      )}
                    </Type>
                    <Type as="span" className="shrink-0 tabular-nums text-muted-foreground">
                      {range.at}
                    </Type>
                    <span className="flex size-4 shrink-0 items-center justify-center">
                      {!range.coveredBy && (
                        <Checkbox
                          id={id}
                          checked={!skipped.includes(range.name)}
                          onCheckedChange={(on) =>
                            setSkipped((names) =>
                              on === true
                                ? names.filter((n) => n !== range.name)
                                : [...names, range.name]
                            )
                          }
                          aria-label={`Capture ${range.name}`}
                        />
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
          <legend className="sr-only">Pages to capture</legend>
          <SectionHeading>Pages</SectionHeading>
          <div className={GROUP}>
            <div className={ROW}>
              <Type as="span" className="min-w-0 flex-1 truncate">
                {pathOf(here)}
              </Type>
              <Type as="span" className="shrink-0 text-muted-foreground">
                This page
              </Type>
              <Checkbox id="page-current" checked disabled aria-label="Capture this page" />
            </div>
            {sitePages.map((page, index) => {
              const on = tickedPages.includes(page.url);
              const off = pagesLocked || (!on && pagesFull);
              return (
                <label
                  key={page.url}
                  htmlFor={`page-${index}`}
                  data-page={page.path}
                  className={off ? ROW : `${ROW} cursor-pointer`}
                >
                  <Type as="span" className="min-w-0 shrink truncate">
                    {page.path}
                  </Type>
                  <Type
                    as="span"
                    className="min-w-0 flex-1 truncate text-right text-muted-foreground"
                  >
                    {page.text === page.path ? "" : page.text}
                  </Type>
                  <Checkbox
                    id={`page-${index}`}
                    checked={on}
                    disabled={off}
                    aria-label={`Capture ${page.path}`}
                    onCheckedChange={(checked) =>
                      setTickedPages((ticked) =>
                        checked === true
                          ? [...ticked, page.url]
                          : ticked.filter((url) => url !== page.url)
                      )
                    }
                  />
                </label>
              );
            })}
            <form
              className={`${ROW} gap-2`}
              onSubmit={(e) => {
                e.preventDefault();
                addPage();
              }}
            >
              <Input
                className="min-w-0 flex-1 border-border bg-background"
                placeholder="Add a page, like /pricing"
                value={pageText}
                maxLength={2048}
                aria-label="Page address"
                aria-invalid={pageError !== null}
                disabled={pagesLocked || pagesFull}
                onChange={(e) => setPageText(e.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={pagesLocked || pagesFull}>
                Add
              </Button>
            </form>
          </div>
          {pageError && (
            <Type size="xsmall" className="px-1 text-destructive">
              {pageError}
            </Type>
          )}
          {pagesLocked && (
            <Type size="xsmall" className="px-1 text-muted-foreground">
              {PAGES_WITH_LANGUAGES}
            </Type>
          )}
          {pagesFull && !pagesLocked && (
            <Type size="xsmall" className="px-1 text-muted-foreground">
              {PAGE_LIMIT}
            </Type>
          )}
        </fieldset>
        <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
          <legend className="sr-only">Themes to import</legend>
          <SectionHeading>Theme</SectionHeading>
          <div className={GROUP}>
            <label htmlFor="theme-light" className={`${ROW} cursor-pointer`}>
              <Type as="span" className="flex-1">
                Light
              </Type>
              <Checkbox
                id="theme-light"
                checked={themes.light}
                onCheckedChange={(on) => {
                  touched.current = true;
                  setThemes((t) => ({ ...t, light: on === true }));
                }}
              />
            </label>
            <label htmlFor="theme-dark" className={darkEnabled ? `${ROW} cursor-pointer` : ROW}>
              <Type as="span" className={darkEnabled ? "flex-1" : "flex-1 text-muted-foreground"}>
                Dark
              </Type>
              <Checkbox
                id="theme-dark"
                checked={themes.dark}
                disabled={!darkEnabled}
                aria-describedby={darkEnabled ? undefined : "theme-dark-hint"}
                onCheckedChange={(on) => {
                  touched.current = true;
                  setThemes((t) => ({ ...t, dark: on === true }));
                }}
              />
            </label>
          </div>
          {!darkEnabled && (
            <Type id="theme-dark-hint" size="xsmall" className="px-1 text-muted-foreground">
              {NO_DARK_HINT}
            </Type>
          )}
          {noThemeHint && (
            <Type id="theme-none-hint" size="xsmall" className="px-1 text-muted-foreground">
              {noThemeHint}
            </Type>
          )}
        </fieldset>
        {languages.length > 1 && (
          <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className="sr-only">Languages to capture</legend>
            <SectionHeading>Languages</SectionHeading>
            <div className={GROUP}>
              {languages.map((language) => {
                const off = language.current || languagesLocked;
                return (
                  <label
                    key={language.code}
                    htmlFor={`language-${language.code}`}
                    className={off ? ROW : `${ROW} cursor-pointer`}
                  >
                    <Type as="span" className="min-w-0 flex-1 truncate">
                      {language.name}
                    </Type>
                    {language.current && (
                      <Type as="span" className="shrink-0 text-muted-foreground">
                        This page
                      </Type>
                    )}
                    <Checkbox
                      id={`language-${language.code}`}
                      checked={language.current || tickedCodes.includes(language.code)}
                      disabled={off}
                      onCheckedChange={(on) => {
                        touchedLanguages.current = true;
                        setTickedCodes((codes) =>
                          on === true
                            ? [...codes, language.code]
                            : codes.filter((c) => c !== language.code)
                        );
                      }}
                    />
                  </label>
                );
              })}
            </div>
            {languagesLocked && (
              <Type size="xsmall" className="px-1 text-muted-foreground">
                {LANGUAGES_WITH_PAGES}
              </Type>
            )}
          </fieldset>
        )}
        <Type size="xsmall" className="px-1 text-muted-foreground">
          The file contains the page's content, including anything visible in a logged-in session.
        </Type>
      </div>
      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-background px-4 py-3">
        <Button
          size="lg"
          className="w-full"
          onClick={() => captureWidths()}
          aria-describedby={noThemeHint ? "theme-none-hint" : undefined}
          disabled={
            !canCapture({ restricted, tabId, sizes: wanted.length, breakpointsRead, themes })
          }
        >
          {captureLabel(captureTotal)}
        </Button>
        {countLine && (
          <Type size="xsmall" className="text-center text-muted-foreground">
            {countLine}
          </Type>
        )}
      </div>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found in popup.html");
createRoot(root).render(<Popup />);
