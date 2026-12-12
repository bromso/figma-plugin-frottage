#!/usr/bin/env bash
# Keeps Zod, fflate and noble out of the bundles that must not carry them, and the component probe
# small: it runs in the page's own world before every capture. Run after building the plugin and
# the extension. Minifying removes library names, so the checks look for strings each
# library keeps; the offscreen and capture bundles do hold them, which proves the strings still work.
set -euo pipefail

plugin=apps/design-plugin/dist/plugin.js
page=apps/chrome-extension/dist/capture-entry.js
breakpoints=apps/chrome-extension/dist/breakpoints-entry.js
components=apps/chrome-extension/dist/component-probe-entry.js
offscreen=$(ls apps/chrome-extension/dist/offscreen-*.js)

zod='ZodError|zod'
fflate='invalid zip data'
noble='outputLen'

refuse() {
  if grep -Eq "$2" "$1"; then
    echo "$1 must not contain $3" >&2
    exit 1
  fi
}

require() {
  if ! grep -Eq "$2" "$1"; then
    echo "The $3 marker is out of date: it is missing from $1" >&2
    exit 1
  fi
}

limit() {
  local size
  size=$(wc -c < "$1" | tr -d ' ')
  if [ "$size" -gt "$2" ]; then
    echo "$1 is $size bytes, over its $2-byte limit" >&2
    exit 1
  fi
}

require "$offscreen" "$zod" zod
require "$offscreen" "$fflate" fflate
require "$page" "$noble" noble

refuse "$plugin" "$zod" zod
refuse "$plugin" "$fflate" fflate
refuse "$plugin" "$noble" noble
refuse "$page" "$zod" zod
refuse "$page" "$fflate" fflate
refuse "$breakpoints" "$zod" zod
refuse "$breakpoints" "$fflate" fflate
refuse "$components" "$zod" zod
refuse "$components" "$fflate" fflate
# 16384 → 24576, 2026-12-10: Ant Design's class table (~4.4 KB) and seed theme; bundle 20774
# 24576 → 28672, 2026-12-10: Chakra UI's class table, recipe-prop reader and theme (~5.3 KB);
# the table is already one row per component, so the limit was raised; bundle 26084
# 28672 → 32768, 2026-12-10: Base UI's role and state table and detector (~3.8 KB); bundle 29862
# 32768 → 49152, 2026-12-11: Radix Themes' class table and theme (~4.7 KB), sized for Mantine, HeroUI and DaisyUI too; bundle 37324
# 49152 → 51200, 2026-12-12: walking past library primitives, with headroom for follow-ups; bundle 49919
# unchanged, 2026-12-12: several headless libraries on one page; bundle 50136
# unchanged, 2026-12-12: a boolean Select placeholder state passes the privacy rule; bundle 50199
# unchanged, 2026-12-12: a closed Base UI Select with a value is a Select; bundle 50259
# 51200 → 65536, 2026-12-12: measured on Mainline and a 3,100-element MUI page: reading the 50 KB
# script takes under 0.1 ms of a 3–16 ms run, the rest walking the page. The limit is a tripwire
# against bundling something large by mistake, so it leaves room for follow-ups; bundle 50259
limit "$components" 65536

echo "Bundle boundaries hold"
