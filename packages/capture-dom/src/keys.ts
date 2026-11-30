/** The keys of one document: the same element gets the same key in every capture of it. */
export type KeyRegistry = {
  /** Names the document, so captures are known to share keys only when they share it. */
  document: string;
  keyOf: (el: Element) => string;
};

type Registries = WeakMap<Document, KeyRegistry>;
const HOLDER = "__frottageKeys";

/**
 * The registry of `doc`, made on first use and kept on `globalThis` for the document's life. The
 * extension injects every capture of a run into the same world of the same document, so what one
 * capture names, the next finds again; a reload or another address is another document. Nothing
 * is written on the page's elements.
 */
export function keysOf(doc: Document): KeyRegistry {
  const holder = globalThis as unknown as { [HOLDER]?: Registries };
  holder[HOLDER] ??= new WeakMap();
  const registries = holder[HOLDER];
  let registry = registries.get(doc);
  if (!registry) {
    const keys = new WeakMap<Element, string>();
    let next = 0;
    registry = {
      document: Math.random().toString(36).slice(2, 12).padEnd(6, "0"),
      keyOf(el) {
        let key = keys.get(el);
        if (key === undefined) {
          key = `k${next++}`;
          keys.set(el, key);
        }
        return key;
      },
    };
    registries.set(doc, registry);
  }
  return registry;
}
