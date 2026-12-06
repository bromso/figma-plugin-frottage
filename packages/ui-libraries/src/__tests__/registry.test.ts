import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { ADAPTERS, adapterById, detectLibrary } from "../registry";
import type { LibraryAdapter } from "../types";

const document = new Window().document as unknown as Document;

const stub = (id: string, detect: () => boolean): LibraryAdapter => ({
  id,
  label: id,
  detect,
  component: () => null,
});

const original = [...ADAPTERS];

afterEach(() => {
  ADAPTERS.length = 0;
  ADAPTERS.push(...original);
});

test("detectLibrary returns null when no adapter detects the page", () => {
  document.body.innerHTML = '<div class="MuiButton-root"></div>';
  expect(detectLibrary(document)).toBeNull();
});

test("the first adapter whose detect returns true wins, and a throwing detect is skipped", () => {
  const first = stub("first", () => {
    throw new Error("boom");
  });
  const second = stub("second", () => true);
  const third = stub("third", () => true);
  ADAPTERS.length = 0;
  ADAPTERS.push(first, second, third);
  expect(detectLibrary(document)).toBe(second);
  expect(adapterById("third")).toBe(third);
  expect(adapterById("nope")).toBeNull();
});
