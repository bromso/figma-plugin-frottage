// https://developer.chrome.com/docs/extensions/reference/manifest
import pkg from "./package.json";

// Chrome's sizes: 16 and 32 for the toolbar, 48 for the extensions page, 128 for the store. Paths
// in the built extension: `build.ts` renders each size from `icons/tracer-icon.png`.
const icons = {
  "16": "icons/icon-16.png",
  "32": "icons/icon-32.png",
  "48": "icons/icon-48.png",
  "128": "icons/icon-128.png",
};

export default {
  manifest_version: 3,
  name: "Tracer",
  version: pkg.version,
  description: "Capture the rendered page into a .tracer file for the Tracer Figma plugin.",
  minimum_chrome_version: "127",
  // activeTab + scripting inject the capture script only into the tab the user clicked;
  // offscreen builds the Blob URL and downloads saves the file. No required host permissions.
  permissions: ["activeTab", "scripting", "downloads", "offscreen"],
  // Asked for at runtime, from a click, so blocked CDN images can be fetched by the worker.
  optional_host_permissions: ["<all_urls>"],
  icons,
  action: { default_title: "Tracer", default_popup: "popup.html", default_icon: icons },
  background: { service_worker: "service-worker.js", type: "module" },
};
