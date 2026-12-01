import {
  browserFetchBytes,
  browserNormalise,
  captureDocument,
  collectAssets,
  darkContext,
  inOtherTheme,
} from "../src/index";

(globalThis as unknown as { __frottageCapture: unknown }).__frottageCapture = {
  captureDocument,
  collectAssets,
  browserFetchBytes,
  browserNormalise,
  darkContext,
  inOtherTheme,
};
