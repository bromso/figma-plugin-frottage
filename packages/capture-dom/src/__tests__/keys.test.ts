import { describe, expect, test } from "bun:test";
import { keysOf } from "../keys";

// The package tests run without a DOM: any object stands in for a document or an element.
const doc = () => ({}) as unknown as Document;
const el = () => ({}) as unknown as Element;

describe("keysOf", () => {
  test("the same element has the same key each time it is asked for", () => {
    const d = doc();
    const a = el();
    expect(keysOf(d).keyOf(a)).toBe(keysOf(d).keyOf(a));
  });

  test("an element seen later gets a key no earlier element has", () => {
    const d = doc();
    const [a, b] = [el(), el()];
    const first = keysOf(d).keyOf(a);
    // A second capture of the document: the registry is the document's, not the capture's.
    const second = keysOf(d).keyOf(b);
    expect(first).toBe("k0");
    expect(second).toBe("k1");
    expect(keysOf(d).keyOf(a)).toBe("k0");
  });

  test("a document keeps its id, and another document has another", () => {
    const [d, other] = [doc(), doc()];
    expect(keysOf(d).document).toBe(keysOf(d).document);
    expect(keysOf(d).document).toMatch(/^[a-z0-9]{6,10}$/);
    expect(keysOf(other).document).not.toBe(keysOf(d).document);
    expect(keysOf(other).keyOf(el())).toBe("k0");
  });
});
