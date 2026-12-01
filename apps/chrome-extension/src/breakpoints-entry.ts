// Injected into the page by the service worker when the popup opens. Reads the width boundaries
// the page's stylesheets switch at, whether it has a dark theme and the languages it is offered
// in, and leaves them for the worker's next call, which reads and clears them: an IIFE has no
// completion value for `executeScript` to return.
import { probePage } from "./probe";

const win = window as Window & { __tracerBreakpoints?: unknown };
try {
  win.__tracerBreakpoints = probePage(document, document.documentElement, (v) =>
    CSS.supports("color", v)
  );
} catch {
  win.__tracerBreakpoints = undefined;
}
