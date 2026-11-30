import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { a11yOf } from "../a11y";

function page(body: string) {
  const doc = new Window().document as unknown as Document;
  doc.body.innerHTML = body;
  return doc;
}
const text = (el: Element) => el.textContent ?? "";
const read = (doc: Document, selector: string, cursor = "auto", parentCursor = "auto") =>
  a11yOf(doc.querySelector(selector) as Element, { text, cursor, parentCursor });

describe("a11yOf", () => {
  test("aria-labelledby joins the texts it finds, skipping a missing id", () => {
    const doc = page(
      '<span id="a">Shipping</span><span id="b">address</span><div id="g" aria-labelledby="a missing b"></div>'
    );
    expect(read(doc, "#g")?.labelledBy).toBe("Shipping address");
  });

  test("what takes focus, and what only records its tabindex", () => {
    const doc = page(`
      <button id="b">Go</button>
      <button id="d" disabled>Off</button>
      <a id="nohref">x</a>
      <a id="link" href="/x">x</a>
      <div id="neg" tabindex="-1"></div>
      <div id="zero" tabindex="0"></div>
      <input id="hidden" type="hidden">`);
    expect(read(doc, "#b")?.focusable).toBe(true);
    expect(read(doc, "#d")?.focusable).toBeUndefined();
    expect(read(doc, "#nohref")).toBeUndefined();
    expect(read(doc, "#link")?.focusable).toBe(true);
    expect(read(doc, "#neg")).toEqual({ tabIndex: -1 });
    expect(read(doc, "#zero")).toEqual({ tabIndex: 0, focusable: true });
    expect(read(doc, "#hidden")?.focusable).toBeUndefined();
  });

  test("a form field's label is read, and never its value", () => {
    const doc = page(
      '<label for="p">Password</label><input id="p" type="password" value="hunter2"><label>Email <input id="e" type="email"></label>'
    );
    const password = read(doc, "#p");
    expect(password?.label).toBe("Password");
    expect(password?.inputType).toBe("password");
    expect(JSON.stringify(password)).not.toContain("hunter2");
    expect(read(doc, "#e")?.label?.trim()).toBe("Email");
  });

  test("the pointer cursor is recorded where it starts, not inside", () => {
    const doc = page('<div id="card"><a id="in" href="/x">Read</a></div>');
    expect(read(doc, "#card", "pointer", "auto")?.pointer).toBe(true);
    expect(read(doc, "#in", "pointer", "pointer")?.pointer).toBeUndefined();
  });

  test("a checkbox's checked state is the live property", () => {
    const doc = page('<input id="c" type="checkbox"><input id="m" type="checkbox">');
    const box = doc.querySelector("#c") as HTMLInputElement;
    box.checked = true;
    (doc.querySelector("#m") as HTMLInputElement).indeterminate = true;
    expect(read(doc, "#c")?.states?.checked).toBe("true");
    expect(read(doc, "#m")?.states?.checked).toBe("mixed");
  });

  test("ARIA states as the page states them", () => {
    const doc = page(`
      <button id="x" aria-expanded="false" aria-pressed="mixed">Menu</button>
      <a id="cur" href="/" aria-current="page">Home</a>
      <a id="notcur" href="/" aria-current="false">Home</a>
      <input id="r" required aria-invalid="true">
      <div id="sel" role="tab" aria-selected="true" aria-disabled="true"></div>`);
    expect(read(doc, "#x")?.states).toEqual({ expanded: false, pressed: "mixed" });
    expect(read(doc, "#cur")?.states).toEqual({ current: "page" });
    expect(read(doc, "#notcur")?.states).toBeUndefined();
    expect(read(doc, "#r")?.states).toEqual({ required: true, invalid: true });
    expect(read(doc, "#sel")?.states).toEqual({ selected: true, disabled: true });
  });

  test("decorative images, hidden content, titles and descriptions", () => {
    const doc = page(`
      <img id="deco" alt="">
      <img id="info" alt="Team">
      <div id="hid" aria-hidden="true"></div>
      <span id="note">Opens in a new tab</span>
      <a id="t" href="/x" title="More" aria-describedby="note">More</a>`);
    expect(read(doc, "#deco")).toEqual({ altEmpty: true });
    expect(read(doc, "#info")).toBeUndefined();
    expect(read(doc, "#hid")).toEqual({ ariaHidden: true });
    expect(read(doc, "#t")).toEqual({
      focusable: true,
      title: "More",
      describedBy: "Opens in a new tab",
    });
  });

  test("an element with nothing to record has no facts", () => {
    expect(read(page('<div id="plain">x</div>'), "#plain")).toBeUndefined();
  });

  test("a long referenced text is cut to 500 characters", () => {
    const doc = page(
      `<span id="l">${"x".repeat(800)}</span><div id="g" aria-labelledby="l"></div>`
    );
    expect(read(doc, "#g")?.labelledBy?.length).toBe(500);
  });

  test("several long references together are still cut to 500 characters", () => {
    const long = "y".repeat(400);
    const doc = page(
      `<span id="l1">${long}</span><span id="l2">${long}</span><button id="b" aria-labelledby="l1 l2" aria-describedby="l2 l1">x</button>`
    );
    const facts = read(doc, "#b");
    expect(facts?.labelledBy?.length).toBe(500);
    expect(facts?.describedBy?.length).toBe(500);
  });

  test("contenteditable is read without regard to case", () => {
    const doc = page('<div id="e" contenteditable="FALSE">x</div>');
    expect(read(doc, "#e")).toBeUndefined();
  });

  test("a label for another field isn't credited to the field it wraps", () => {
    const doc = page('<label for="other">Name <input id="x"></label><input id="other">');
    expect(read(doc, "#x")?.label).toBeUndefined();
    expect(read(doc, "#other")?.label?.trim()).toBe("Name");
  });

  test("an input with an empty type is a text field", () => {
    expect(read(page('<input id="t" type="">'), "#t")?.inputType).toBe("text");
  });
});
