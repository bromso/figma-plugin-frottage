import { type Capture, countNodes, LIMITS, type PageLanguage } from "@repo/capture-schema";
import { AssetAssembler, ChunkAssembler, type ChunkMessage } from "./chunks";
import type { RunWidth } from "./plan-widths";

export type RunStatus =
  | { state: "idle" }
  | { state: "capturing" | "packing" }
  /**
   * `nodes` is the layer count in the file; `nodeLimit` is set when the page had more than fit;
   * `blockedImages` counts images the page could not read (the `images-blocked` warning);
   * `width` is the page's width in the capture and `label` the label in the file, if it has one.
   */
  | {
      state: "saved";
      nodes: number;
      nodeLimit: boolean;
      blockedImages: number;
      width: number;
      label?: string;
    }
  | { state: "error"; message: string }
  /** A viewport run, on its `index`th of `total` widths; `label` is the width Chrome gave. */
  | { state: "viewport"; index: number; total: number; label: string }
  /**
   * A viewport run's end. `saved` lists each capture in the one file, whose `filename` is set only
   * when a file was saved; `mismatched` the widths Chrome gave instead of the one requested and
   * `skipped` the widths Chrome refused. `stopped` says what ended the run early, and `nodes`,
   * `nodeLimit` and `blockedImages` are the worst of any capture.
   */
  | {
      state: "viewport-done";
      saved: { label: string; width: number }[];
      filename?: string;
      mismatched: { requested: number; width: number }[];
      skipped: number[];
      nodes: number;
      nodeLimit: boolean;
      blockedImages: number;
      /**
       * The dark pass: pairs captured and pairs that failed; `none` when a page had no dark context
       * to switch, `full` when the file had no room for more pairs.
       */
      darkPass?: { paired: number; failed: number; none?: true; full?: true };
      stopped?: string;
      cancelled?: boolean;
      /** A line for each language that couldn't be loaded and was left out. */
      leftOut?: string[];
      /** What the run was asked, so a re-run from a fresh popup repeats it. */
      request: {
        widths: number[];
        /** The devices and breakpoints; missing for a run of plain widths, or from an older build. */
        runWidths?: RunWidth[];
        collapseWrappers: boolean;
        versionLabel: string;
        /** Which themes to import, when the run was asked. */
        themes?: { light: boolean; dark: boolean };
        /** Which languages to capture, current first; missing for a run of the current one only. */
        languages?: PageLanguage[];
        /** The site's pages to capture, the start page first; missing for a run of one page. */
        pages?: string[];
        /** The lines for languages the popup left out before the run began. */
        leftOut?: string[];
      };
    };

export type RunDeps = {
  /** Parses and validates capture JSON; throws when it is not a valid capture. */
  parse: (text: string) => Capture;
  /** Keeps a finished capture and the images it lists; false when the run's file has no room. */
  keep: (capture: Capture, assets: Map<string, Uint8Array>) => boolean;
  report: (status: RunStatus) => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** No-progress timeout. */
  timeoutMs: number;
  /** Most image bytes accepted from the page. Default 180 MiB, as in the page's budget. */
  maxAssetBytes?: number;
  /** Most capture JSON bytes packed. Default the importer's limit, so no file it refuses is saved. */
  maxCaptureBytes?: number;
};

/** Decoded size of base64 text, without decoding it. */
const decodedSize = (b64: string) =>
  Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);

const SHA256_HEX = /^[0-9a-f]{64}$/;
/** 180 MiB of images plus up to 64 MiB of capture.json stays under the 256 MiB import limit. */
const MAX_ASSET_BYTES = 180 * 1024 * 1024;

/** Why a capture fails when the run's file has no room for it. */
export const NO_ROOM = "This size doesn't fit in the file.";

const TOO_MUCH_CONTENT = "This page has too much content to capture. Try a smaller section.";

/** Images the page could not read, from the walker's `images-blocked` warning (a count, no URLs). */
function blockedImages(capture: Capture): number {
  const w = (capture.warnings ?? []).find((x) => x.code === "images-blocked");
  const n = Number(/^\d+/.exec(w?.detail ?? "")?.[0]);
  return Number.isFinite(n) ? n : 0;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * State of one capture run. It lives in the offscreen document, never in the service
 * worker, because Chrome stops the worker while a page is still being captured.
 */
export class CaptureRun {
  private runId: string | null = null;
  private active = false;
  private capture: ChunkAssembler | null = null;
  private captureText: string | null = null;
  /** Assets still arriving, by hash, and the finished ones. */
  private assembling = new Map<string, AssetAssembler>();
  private assets = new Map<string, Uint8Array>();
  private assetBytes = 0;
  private timer: unknown;
  status: RunStatus = { state: "idle" };

  constructor(private deps: RunDeps) {}

  /** A capture is in progress, so another can't start. */
  get busy(): boolean {
    return this.active;
  }

  start(runId: string): void {
    if (this.active) throw new Error("A capture is already running");
    this.runId = runId;
    this.active = true;
    this.capture = new ChunkAssembler();
    this.captureText = null;
    this.resetAssets();
    this.set({ state: "capturing" });
    this.arm();
  }

  onChunk(runId: string, chunk: ChunkMessage): void {
    if (!this.mine(runId)) return;
    try {
      if (chunk.kind === "asset") {
        this.onAssetChunk(chunk);
        this.arm();
        return;
      }
      const text = this.capture?.add(chunk.index, chunk.total, chunk.data);
      if (text != null) this.captureText = text;
      this.arm();
    } catch (e) {
      this.fail(`The page sent a bad chunk: ${message(e)}`);
    }
  }

  private onAssetChunk(chunk: ChunkMessage): void {
    if (!SHA256_HEX.test(chunk.key)) throw new Error("Image data has an invalid key");
    if (this.assets.has(chunk.key)) throw new Error("Image data was sent twice");
    let asm = this.assembling.get(chunk.key);
    if (!asm) {
      asm = new AssetAssembler();
      this.assembling.set(chunk.key, asm);
    }
    // Count the chunk before decoding it, so an oversized one is never allocated.
    const limit = this.deps.maxAssetBytes ?? MAX_ASSET_BYTES;
    const tooMuch = () => new Error("The page sent more image data than the limit allows");
    if (this.assetBytes + decodedSize(chunk.data) > limit) throw tooMuch();
    const before = asm.size;
    const bytes = asm.add(chunk.index, chunk.total, chunk.data);
    this.assetBytes += asm.size - before;
    if (this.assetBytes > limit) throw tooMuch();
    if (bytes) {
      this.assembling.delete(chunk.key);
      this.assets.set(chunk.key, bytes);
    }
  }

  onEnd(runId: string): void {
    if (!this.mine(runId)) return;
    if (this.assembling.size > 0) {
      this.fail("The page finished before sending all of its image data");
      return;
    }
    const text = this.captureText;
    if (text == null) {
      this.fail("The page finished before sending the whole capture");
      return;
    }
    const limit = this.deps.maxCaptureBytes ?? LIMITS.captureJsonBytes;
    if (new TextEncoder().encode(text).length > limit) {
      this.fail(TOO_MUCH_CONTENT);
      return;
    }
    this.clear();
    this.set({ state: "packing" });
    void this.finish(text);
  }

  onPageError(runId: string, detail: string): void {
    if (!this.mine(runId)) return;
    this.fail(`The page could not be captured: ${detail}`);
  }

  onPortClosed(runId: string): void {
    if (!this.mine(runId) || this.status.state !== "capturing") return;
    this.fail("The page closed or navigated before the capture finished");
  }

  /** The page is still working (for example fetching images); restart the no-progress timer. */
  onHeartbeat(runId: string): void {
    if (!this.mine(runId) || this.status.state !== "capturing") return;
    this.arm();
  }

  /** Whether `runId` is the run in progress; the worker asks before it fetches an image. */
  isLive(runId: string): boolean {
    return this.mine(runId) && this.status.state === "capturing";
  }

  /** Returns the current status; a finished run's status is handed out once, then cleared. */
  take(): RunStatus {
    const status = this.status;
    if (status.state === "saved" || status.state === "error") this.status = { state: "idle" };
    return status;
  }

  /** The popup confirmed it received `status`, so it need not be held for the next open. */
  acknowledge(status: RunStatus): RunStatus | undefined {
    return this.status === status ? this.take() : undefined;
  }

  /** Called by the worker when injection fails. */
  onInjectFailed(runId: string, detail: string): void {
    if (!this.mine(runId)) return;
    this.fail(`Could not start the capture: ${detail}`);
  }

  private mine(runId: string): boolean {
    return this.active && runId === this.runId;
  }

  private set(status: RunStatus): void {
    this.status = status;
    this.deps.report(status);
  }

  private arm(): void {
    this.clear();
    this.timer = this.deps.setTimer(
      () => this.fail("No progress from the page for 60 seconds; the capture was cancelled"),
      this.deps.timeoutMs
    );
  }

  private clear(): void {
    if (this.timer !== undefined) this.deps.clearTimer(this.timer);
    this.timer = undefined;
  }

  private resetAssets(): void {
    this.assembling = new Map();
    this.assets = new Map();
    this.assetBytes = 0;
  }

  private fail(msg: string): void {
    this.clear();
    this.active = false;
    this.capture = null;
    this.captureText = null;
    this.resetAssets();
    this.set({ state: "error", message: msg });
  }

  private async finish(text: string): Promise<void> {
    try {
      const capture = this.deps.parse(text);
      // Keep exactly the images the capture lists; a missing one would leave a dangling hash.
      const listed = new Map<string, Uint8Array>();
      for (const { hash } of capture.assets) {
        const data = this.assets.get(hash);
        if (!data) throw new Error("image data is missing for an asset in the capture");
        listed.set(hash, data);
      }
      if (!this.deps.keep(capture, listed)) {
        this.fail(NO_ROOM);
        return;
      }
      const nodes = capture.root ? countNodes(capture.root) : 0;
      const nodeLimit = (capture.warnings ?? []).some((w) => w.code === "node-limit");
      this.active = false;
      this.set({
        state: "saved",
        nodes,
        nodeLimit,
        blockedImages: blockedImages(capture),
        width: capture.source.viewport.w,
        ...(capture.version ? { label: capture.version.label } : {}),
      });
    } catch (e) {
      this.fail(`Could not save the file: ${message(e)}`);
    } finally {
      this.capture = null;
      this.captureText = null;
      this.resetAssets();
    }
  }
}
