import {
  browserFetchBytes,
  browserNormalise,
  captureDocument,
  collectAssets,
  darkContext,
  inOtherTheme,
} from "../src/index";

(globalThis as unknown as { __tracerCapture: unknown }).__tracerCapture = {
  captureDocument,
  collectAssets,
  browserFetchBytes,
  browserNormalise,
  darkContext,
  inOtherTheme,
};
