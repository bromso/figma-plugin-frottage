import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ADAPTERS, type LibraryAdapter, type LibraryComponent } from "@repo/ui-libraries";
import { Window } from "happy-dom";
import {
  ATTRIBUTE,
  clearComponents,
  LIBRARY_ATTRIBUTE,
  probeComponents,
  writeTheme,
} from "../index";
import { keepProps } from "../props";
import { findReact } from "../react";

function page(html: string) {
  const win = new Window();
  const doc = win.document as unknown as Document;
  doc.body.innerHTML = html;
  return doc;
}

// A component function by name. Bun's transpiler may inline a one-use `const o = () => null`
// into an object literal, which renames the function after the property it lands in.
const named = (name: string) => Object.defineProperty(() => null, "name", { value: name });
const found = (el: Element | null) => JSON.parse(el?.getAttribute(ATTRIBUTE) ?? "null");
// What React leaves on a rendered element: its host fiber, whose `return` chain leads up through
// the components that rendered it.
// A forwardRef with a displayName, as Radix declares its parts.
const forwardRef = (displayName: string) => ({ $$typeof: 1, render: () => null, displayName });
const fiber = (el: Element | null, parent: object) =>
  Object.assign(el as object, {
    __reactFiber$x: { type: el?.tagName.toLowerCase(), return: parent },
  });

describe("probeComponents", () => {
  test("a minified React button takes its name from its data-slot and keeps its variant props", () => {
    const doc = page('<button data-slot="button">Go</button>');
    const o = named("o");
    const props = { variant: "outline", size: "icon", onClick: () => {}, className: "inline-flex" };
    fiber(doc.querySelector("button"), { type: o, memoizedProps: props });
    expect(probeComponents(doc)).toBe(1);
    expect(doc.querySelector("button")?.getAttribute(ATTRIBUTE)).toBe(
      '{"source":"react","name":"Button","props":{"variant":"outline","size":"icon"},"codeName":"o"}'
    );
  });

  test("a readable React name stands without a data-slot", () => {
    const doc = page("<div>Card</div>");
    function Card() {
      return null;
    }
    fiber(doc.querySelector("div"), { type: Card, memoizedProps: { children: "Card" } });
    probeComponents(doc);
    expect(found(doc.querySelector("div"))).toEqual({ source: "react", name: "Card", props: {} });
  });

  test("a Radix Primitive between the element and the component is passed through", () => {
    const doc = page('<button data-slot="button">Go</button>');
    const o = named("o");
    const primitive = {
      type: {
        $$typeof: Symbol.for("react.forward_ref"),
        render: () => null,
        displayName: "Primitive.button",
      },
      memoizedProps: { type: "button" },
      return: { type: o, memoizedProps: { variant: "ghost" } },
    };
    fiber(doc.querySelector("button"), primitive);
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "react",
      name: "Button",
      props: { variant: "ghost" },
      codeName: "o",
    });
  });

  test("Radix slots, providers, presences and collections are passed through", () => {
    const names = [
      "Slot",
      "SlotClone",
      "Slottable",
      "Presence",
      "Portal",
      "Slot.Slot",
      "Slot.SlotClone",
      "AccordionCollectionSlot.SlotClone",
      "CollapsibleProvider",
      "NavigationMenuItemProvider",
      "CollapsibleContentImpl",
      "MenuContext",
      "ThemeConsumer",
      "MenuCollection",
      "__next_root_layout_boundary__",
      "Primitive.div",
      "Primitive",
      "PrimitiveSlot",
      "AccordionImplSingle",
      "motion.div",
      "DefineReusableTemplate",
      "Styled(button)",
      "Styled(Component)",
      "styled.div",
    ];
    const doc = page(names.map(() => "<div></div>").join(""));
    doc.querySelectorAll("div").forEach((div, i) => {
      fiber(div, { type: forwardRef(names[i] as string), memoizedProps: {} });
    });
    expect(probeComponents(doc)).toBe(0);
  });

  test("a lone styled wrapper on a page with no library is not a component", () => {
    const doc = page("<div>x</div>");
    fiber(doc.querySelector("div"), { type: forwardRef("Styled(div)"), memoizedProps: {} });
    expect(probeComponents(doc)).toBe(0);
  });

  test("a Button inside a TooltipTrigger asChild stays Button", () => {
    const doc = page('<button data-slot="button" data-state="closed">Docs</button>');
    const button = doc.querySelector("button");
    // From the element up, as React renders shadcn's Button inside a Radix TooltipTrigger.
    const trigger = { type: named("TooltipTrigger"), memoizedProps: { asChild: true } };
    const anchor = {
      type: named("PopperAnchor"),
      memoizedProps: { asChild: true },
      return: trigger,
    };
    const radix = { type: forwardRef("TooltipTrigger"), memoizedProps: {}, return: anchor };
    const o = { type: named("o"), memoizedProps: { variant: "ghost" }, return: radix };
    const slot = { type: forwardRef("Slot.Slot"), memoizedProps: {}, return: o };
    fiber(button, { type: forwardRef("Slot.SlotClone"), memoizedProps: {}, return: slot });
    expect(probeComponents(doc)).toBe(1);
    expect(found(button)).toEqual({
      source: "react",
      name: "Button",
      props: { variant: "ghost", state: "closed" },
      codeName: "o",
    });
  });

  test('<Button asChild><a data-slot="button"> inside a TooltipTrigger stays Button', () => {
    const doc = page('<a data-slot="button" data-state="closed">Docs</a>');
    const a = doc.querySelector("a");
    // From the element up, as React renders shadcn's Button asChild inside a TooltipTrigger.
    const trigger = { type: named("TooltipTrigger"), memoizedProps: { asChild: true } };
    const radixTrigger = { type: forwardRef("TooltipTrigger"), memoizedProps: {}, return: trigger };
    const button = { type: named("o"), memoizedProps: { variant: "outline", asChild: true } };
    Object.assign(button, { return: radixTrigger });
    const slot = { type: forwardRef("Slot.Slot"), memoizedProps: {}, return: button };
    const clone = { type: forwardRef("Slot.SlotClone"), memoizedProps: {}, return: slot };
    fiber(a, clone);
    expect(probeComponents(doc)).toBe(1);
    expect(found(a)).toEqual({
      source: "react",
      name: "Button",
      props: { variant: "outline", state: "closed" },
      codeName: "o",
    });
  });

  test("a React asChild component yields to another named one on its element", () => {
    const doc = page("<div>x</div><span>y</span>");
    const [div, span] = [doc.querySelector("div"), doc.querySelector("span")];
    fiber(div, {
      type: named("Badge"),
      memoizedProps: {},
      return: { type: named("Anchor"), memoizedProps: { asChild: true } },
    });
    fiber(span, {
      type: named("PopperAnchor"),
      memoizedProps: { asChild: true },
      return: { type: named("Chip"), memoizedProps: {} },
    });
    expect(probeComponents(doc)).toBe(2);
    expect(found(div).name).toBe("Badge");
    expect(found(span).name).toBe("Chip");
  });

  test("a React trigger yields to another named component on its element, and stands alone", () => {
    const doc = page("<button>a</button><div>b</div>");
    const button = { type: named("IconButton"), memoizedProps: { size: "sm" } };
    const trigger = { type: named("PopoverTrigger"), memoizedProps: {}, return: button };
    fiber(doc.querySelector("button"), trigger);
    fiber(doc.querySelector("div"), { type: named("CollapsibleTrigger"), memoizedProps: {} });
    expect(probeComponents(doc)).toBe(2);
    expect(found(doc.querySelector("button")).name).toBe("IconButton");
    expect(found(doc.querySelector("div")).name).toBe("CollapsibleTrigger");
  });

  test("a minified name without a data-slot gives way to the next named component up", () => {
    const doc = page("<div>a</div><span>b</span>");
    function Card() {
      return null;
    }
    fiber(doc.querySelector("div"), {
      type: named("g"),
      memoizedProps: {},
      return: { type: Card, memoizedProps: { size: "sm" } },
    });
    fiber(doc.querySelector("span"), { type: named("g"), memoizedProps: {} });
    expect(probeComponents(doc)).toBe(1);
    expect(found(doc.querySelector("div"))).toEqual({
      source: "react",
      name: "Card",
      props: { size: "sm" },
    });
    expect(found(doc.querySelector("span"))).toBeNull();
  });

  test("a throwing getter or Proxy skips its element only", () => {
    const doc = page("<i>a</i><b>b</b><em>c</em>");
    function Icon() {
      return null;
    }
    function Bold() {
      return null;
    }
    const getter = Object.defineProperty({}, "variant", {
      enumerable: true,
      get() {
        throw new Error("no");
      },
    });
    const proxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("no");
        },
      }
    );
    fiber(doc.querySelector("i"), { type: Icon, memoizedProps: getter });
    fiber(doc.querySelector("b"), { type: Bold, memoizedProps: proxy });
    fiber(doc.querySelector("em"), { type: named("Emphasis"), memoizedProps: { tone: "loud" } });
    expect(probeComponents(doc)).toBe(1);
    expect(found(doc.querySelector("em")).name).toBe("Emphasis");
  });

  test("a hoisted fiber without an element is passed over when finding the first element", () => {
    const doc = page("<div>a</div>");
    const div = doc.querySelector("div");
    const card: Record<string, unknown> = { type: named("Card"), memoizedProps: {} };
    const divFiber = { type: "div", stateNode: div, return: card };
    card.child = { type: "title", stateNode: null, return: card, sibling: divFiber };
    Object.assign(div as object, { __reactFiber$z: divFiber });
    expect(probeComponents(doc)).toBe(1);
    expect(found(div).name).toBe("Card");
  });

  test("forwardRef and memo components are named from what they wrap", () => {
    const doc = page("<span>a</span><em>b</em>");
    function Badge() {
      return null;
    }
    function Label() {
      return null;
    }
    fiber(doc.querySelector("span"), { type: { $$typeof: 1, render: Badge }, memoizedProps: {} });
    fiber(doc.querySelector("em"), { type: { $$typeof: 2, type: Label }, memoizedProps: {} });
    probeComponents(doc);
    expect(found(doc.querySelector("span")).name).toBe("Badge");
    expect(found(doc.querySelector("em")).name).toBe("Label");
  });

  test("only a component's first element is tagged, not every element inside it", () => {
    const doc = page("<div><p>a</p><p>b</p></div>");
    function Card() {
      return null;
    }
    const card = { type: Card, memoizedProps: {} };
    const div = doc.querySelector("div");
    fiber(div, card);
    for (const p of doc.querySelectorAll("p"))
      fiber(p, (div as unknown as Record<string, object>).__reactFiber$x);
    expect(probeComponents(doc)).toBe(1);
    expect(found(div).name).toBe("Card");
  });

  test("a real fiber's first host element is the one tagged", () => {
    const doc = page("<i>icon</i><span>label</span>");
    function Chip() {
      return null;
    }
    const chip: Record<string, unknown> = { type: Chip, memoizedProps: { tone: "info" } };
    const [i, span] = [doc.querySelector("i"), doc.querySelector("span")];
    const iFiber = { type: "i", stateNode: i, return: chip };
    const spanFiber = { type: "span", stateNode: span, return: chip };
    Object.assign(iFiber, { sibling: spanFiber });
    chip.child = iFiber;
    // React's other copy of the component, reached from the second element after an update.
    const alternate = { ...chip, alternate: chip };
    chip.alternate = alternate;
    Object.assign(i as object, { __reactFiber$y: iFiber });
    Object.assign(span as object, { __reactFiber$y: { ...spanFiber, return: alternate } });
    expect(probeComponents(doc)).toBe(1);
    expect(found(i)).toEqual({ source: "react", name: "Chip", props: { tone: "info" } });
  });

  test("a Vue app's components are found from its root element", () => {
    const doc = page('<div id="app"><a href="/x">x</a></div>');
    const a = doc.querySelector("a");
    const link = {
      component: {
        type: { __name: "VTLink" },
        props: { href: "/x", noIcon: false },
        subTree: { el: a, children: "x" },
      },
      el: a,
    };
    const app = { _container: { _vnode: { children: [link] } } };
    Object.assign(doc.querySelector("#app") as object, { __vue_app__: app });
    expect(probeComponents(doc)).toBe(1);
    expect(a?.getAttribute(ATTRIBUTE)).toBe(
      '{"source":"vue","name":"VTLink","props":{"noIcon":false}}'
    );
  });

  test("Vue keeps the outermost component on a shared root and survives a cycle", () => {
    const doc = page('<div id="__nuxt"><a data-slot="base">x</a></div>');
    const a = doc.querySelector("a");
    const base = { el: a, component: { type: { name: "ULinkBase" }, props: {} } };
    const link = { el: a, component: { type: { name: "ULink" }, props: {}, subTree: base } };
    const button: Record<string, unknown> = {
      el: a,
      component: { type: { __name: "UButton" }, props: { size: "md" }, subTree: link },
    };
    // A vnode that leads back to itself.
    button.children = [button];
    const app = { _container: { _vnode: { children: [button] } } };
    Object.assign(doc.querySelector("#__nuxt") as object, { __vue_app__: app });
    expect(probeComponents(doc)).toBe(1);
    expect(found(a)).toEqual({ source: "vue", name: "UButton", props: { size: "md" } });
  });

  test("Vue's wrapper of a lazily loaded component is not a component", () => {
    const doc = page('<div id="__nuxt"><span>new</span><p>text</p></div>');
    const [span, p] = [doc.querySelector("span"), doc.querySelector("p")];
    const badge = { el: span, component: { type: { name: "UBadge" }, props: { size: "sm" } } };
    const lazy = {
      el: span,
      component: { type: { name: "AsyncComponentWrapper" }, props: {}, subTree: badge },
    };
    // One that wraps a plain element names nothing.
    const plain = {
      el: p,
      component: { type: { name: "AsyncComponentWrapper" }, props: {}, subTree: { el: p } },
    };
    const app = { _container: { _vnode: { children: [lazy, plain] } } };
    Object.assign(doc.querySelector("#__nuxt") as object, { __vue_app__: app });
    expect(probeComponents(doc)).toBe(1);
    expect(found(span)).toEqual({ source: "vue", name: "UBadge", props: { size: "sm" } });
    expect(p?.hasAttribute(ATTRIBUTE)).toBe(false);
  });

  test("a Vue trigger yields to the component it wraps on the same element", () => {
    const doc = page('<div id="__nuxt"><button>x</button><span>y</span></div>');
    const [button, span] = [doc.querySelector("button"), doc.querySelector("span")];
    const ub = { el: button, component: { type: { name: "UButton" }, props: { size: "sm" } } };
    const tip = {
      el: button,
      component: { type: { name: "TooltipTrigger" }, props: {}, subTree: ub },
    };
    const alone = { el: span, component: { type: { name: "TooltipTrigger" }, props: {} } };
    const app = { _container: { _vnode: { children: [tip, alone] } } };
    Object.assign(doc.querySelector("#__nuxt") as object, { __vue_app__: app });
    expect(probeComponents(doc)).toBe(2);
    expect(found(button)).toEqual({ source: "vue", name: "UButton", props: { size: "sm" } });
    expect(found(span).name).toBe("TooltipTrigger");
  });

  test("a Vue component given asChild yields the element to the component it wraps", () => {
    const doc = page('<div id="__nuxt"><button>x</button></div>');
    const button = doc.querySelector("button");
    const ub = { el: button, component: { type: { name: "UButton" }, props: { size: "sm" } } };
    const anchor = {
      el: button,
      component: { type: { name: "PopperAnchor" }, props: { asChild: true }, subTree: ub },
    };
    const trigger = {
      el: button,
      component: { type: { name: "TooltipTrigger" }, props: { asChild: true }, subTree: anchor },
    };
    const app = { _container: { _vnode: { children: [trigger] } } };
    Object.assign(doc.querySelector("#__nuxt") as object, { __vue_app__: app });
    expect(probeComponents(doc)).toBe(1);
    expect(found(button)).toEqual({ source: "vue", name: "UButton", props: { size: "sm" } });
  });

  test("a data-slot inside a code component's element is a part of it, not a component", () => {
    const doc = page(
      '<div><span data-slot="button">x</span></div><a data-slot="button" data-variant="ghost">y</a>'
    );
    fiber(doc.querySelector("div"), { type: named("Button"), memoizedProps: {} });
    expect(probeComponents(doc)).toBe(2);
    expect(found(doc.querySelector("span"))).toBeNull();
    expect(found(doc.querySelector("a")).source).toBe("marker");
  });

  test("a data-slot alone names a component only where the code names none or the same one", () => {
    const doc = page(
      '<button>Go</button><a data-slot="button" data-variant="ghost">x</a><span data-slot="label">y</span>'
    );
    function Button() {
      return null;
    }
    fiber(doc.querySelector("button"), { type: Button, memoizedProps: {} });
    expect(probeComponents(doc)).toBe(2);
    expect(found(doc.querySelector("a"))).toEqual({
      source: "marker",
      name: "Button",
      props: { variant: "ghost" },
    });
    expect(found(doc.querySelector("span"))).toBeNull();
  });

  test("a static shadcn element is named by its markers", () => {
    const doc = page(
      '<a data-slot="button" data-variant="ghost">x</a><div data-slot="card-content"></div>'
    );
    expect(probeComponents(doc)).toBe(2);
    expect(doc.querySelector("a")?.getAttribute(ATTRIBUTE)).toBe(
      '{"source":"marker","name":"Button","props":{"variant":"ghost"}}'
    );
    expect(found(doc.querySelector("div")).name).toBe("Card content");
  });

  test("a data-slot holding =, , or | names nothing: it would break a variant name", () => {
    const doc = page(
      '<a data-slot="a=b">x</a><a data-slot="a,b">x</a><a data-slot="a|b">x</a><b data-slot="ok">x</b>'
    );
    expect(probeComponents(doc)).toBe(1);
    expect(found(doc.querySelector("b")).name).toBe("Ok");
  });

  test("marker props fill the props the code lacks", () => {
    const doc = page('<button data-slot="button" data-variant="ghost" data-size="sm">Go</button>');
    function Button() {
      return null;
    }
    fiber(doc.querySelector("button"), { type: Button, memoizedProps: { variant: "outline" } });
    probeComponents(doc);
    expect(found(doc.querySelector("button")).props).toEqual({ variant: "outline", size: "sm" });
  });

  describe("a UI library", () => {
    // Three roots so the library is detected; each test adds its own elements after them.
    const ROOTS =
      '<div class="MuiPaper-root"></div><div class="MuiTypography-root"></div><div class="MuiBox-root"></div>';
    const BUTTON = "MuiButtonBase-root MuiButton-root MuiButton-contained";
    const MUI = { label: "MUI", name: "Button" };

    test("a minified React MUI button is named Button from its classes and drops the code's props", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      const props = { startIcon: "x", onClick: () => {}, className: BUTTON };
      fiber(doc.querySelector("button"), { type: named("o"), memoizedProps: props });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "Button",
        props: { variant: "contained" },
        codeName: "o",
        library: MUI,
      });
    });

    test("a minified component's props lose to the classes'", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      fiber(doc.querySelector("button"), {
        type: named("o"),
        memoizedProps: { variant: "outlined" },
      });
      probeComponents(doc);
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "contained" });
    });

    test("a readable code name equal to the library's takes only the classes' props", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      fiber(doc.querySelector("button"), {
        type: named("Button"),
        memoizedProps: { variant: "outline-primary", size: "sm", href: "/x" },
      });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "Button",
        props: { variant: "contained" },
        library: MUI,
      });
    });

    // As captured on MUI's dashboard template: a data grid's minified cell component on an
    // IconButton, and a minified transition wrapper on a Paper.
    test("a minified data grid cell's props leave an IconButton only its classes' props", () => {
      const classes = "MuiButtonBase-root MuiIconButton-root MuiIconButton-sizeSmall";
      const doc = page(`${ROOTS}<button class="${classes}">x</button>`);
      const props = { disabled: false, field: "pageTitle", size: "small", tabIndex: -1 };
      fiber(doc.querySelector("button"), { type: named("t"), memoizedProps: props });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "IconButton",
        props: { size: "small" },
        codeName: "t",
        library: { label: "MUI", name: "IconButton" },
      });
    });

    test("a minified transition wrapper's props leave a Paper only its classes' props", () => {
      const doc = page(`${ROOTS}<i class="MuiPaper-root MuiPaper-outlined MuiPaper-rounded">x</i>`);
      const props = { appear: true, in: true, reduceMotion: false, unmountOnExit: true };
      fiber(doc.querySelector("i"), { type: named("d"), memoizedProps: props });
      probeComponents(doc);
      expect(found(doc.querySelector("i"))).toMatchObject({
        name: "Paper",
        props: { variant: "outlined" },
        codeName: "d",
      });
      expect(Object.keys(found(doc.querySelector("i")).props)).toEqual(["variant"]);
    });

    test("a readable code name on an MUI element keeps its code props", () => {
      const doc = page(`${ROOTS}<i class="MuiPaper-root MuiCard-root">x</i>`);
      fiber(doc.querySelector("i"), { type: named("StatCard"), memoizedProps: { trend: "up" } });
      probeComponents(doc);
      expect(found(doc.querySelector("i"))).toEqual({
        source: "react",
        name: "StatCard",
        props: { trend: "up" },
        library: { label: "MUI", name: "Card" },
      });
    });

    test("a readable name above a minified one on the same MUI element names it", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      const primary = { type: named("PrimaryButton"), memoizedProps: {} };
      fiber(doc.querySelector("button"), {
        type: named("o"),
        memoizedProps: { startIcon: "x" },
        return: primary,
      });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "PrimaryButton",
        props: { variant: "contained" },
        library: MUI,
      });
    });

    test("styled wrappers above an MUI element leave it a library component", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      // As measured on a real MUI page: Styled(button) ← anonymous ← Styled(Component).
      const outer = { type: forwardRef("Styled(Component)"), memoizedProps: { variant: "x" } };
      const anonymous = { type: named(""), memoizedProps: {}, return: outer };
      fiber(doc.querySelector("button"), {
        type: forwardRef("Styled(button)"),
        memoizedProps: { ownerState: {} },
        return: anonymous,
      });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "library",
        name: "Button",
        props: { variant: "contained" },
        library: MUI,
      });
    });

    test("a trigger above a minified MUI element leaves it the library's name", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      const trigger = { type: named("TooltipTrigger"), memoizedProps: { asChild: true } };
      fiber(doc.querySelector("button"), { type: named("o"), memoizedProps: {}, return: trigger });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toMatchObject({ name: "Button", codeName: "o" });
    });

    test("a readable code name wins over MUI's and keeps it as library", () => {
      const doc = page(`${ROOTS}<button class="${BUTTON}">Go</button>`);
      fiber(doc.querySelector("button"), { type: named("PrimaryButton"), memoizedProps: {} });
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "PrimaryButton",
        props: { variant: "contained" },
        library: MUI,
      });
    });

    test("an MUI element with no code becomes a library component", () => {
      const doc = page(`${ROOTS}<div class="MuiChip-root MuiChip-filled">x</div>`);
      // The Paper root counts too; Typography and Box are never components.
      expect(probeComponents(doc)).toBe(2);
      expect(found(doc.querySelector(".MuiChip-root"))).toEqual({
        source: "library",
        name: "Chip",
        props: { variant: "filled" },
        library: { label: "MUI", name: "Chip" },
      });
    });

    test("a Button inside a Card is its own component; a startIcon span inside a Button is not", () => {
      const doc = page(
        '<div class="MuiTypography-root"></div><div class="MuiCard-root">' +
          `<button class="${BUTTON}"><span class="MuiButton-startIcon">+</span>Go</button></div>`
      );
      expect(probeComponents(doc)).toBe(2);
      expect(found(doc.querySelector("button")).name).toBe("Button");
      expect(found(doc.querySelector("span"))).toBeNull();
    });

    test("a page with one stray MUI class names nothing from it", () => {
      const doc = page(`<button class="${BUTTON}">Go</button>`);
      expect(probeComponents(doc)).toBe(0);
    });

    test("a minified Vue name on an MUI element takes the library's name too", () => {
      const doc = page(`<div id="app">${ROOTS}<button class="${BUTTON}">x</button></div>`);
      const button = doc.querySelector("button");
      const vnode = { el: button, component: { type: { name: "o" }, props: { size: "sm" } } };
      const app = { _container: { _vnode: { children: [vnode] } } };
      Object.assign(doc.querySelector("#app") as object, { __vue_app__: app });
      probeComponents(doc);
      expect(found(button)).toEqual({
        source: "vue",
        name: "Button",
        props: { variant: "contained" },
        codeName: "o",
        library: MUI,
      });
    });

    test("an overlong library name names nothing", () => {
      const long = `Mui${"A".repeat(41)}-root`;
      const doc = page(`<i class="${long}">x</i><b class="MuiChip-root">y</b>${ROOTS}`);
      expect(probeComponents(doc)).toBe(2);
      expect(found(doc.querySelector("i"))).toBeNull();
    });

    test("a library's props go through the privacy rule", () => {
      const doc = page(`${ROOTS}<b class="MuiChip-root MuiChip-color${"A".repeat(30)}">y</b>`);
      probeComponents(doc);
      expect(found(doc.querySelector("b")).props).toEqual({});
    });

    test("a shadcn marker joins a library component of the same name", () => {
      const doc = page(`${ROOTS}<i class="MuiChip-root">x</i><a data-slot="chip">y</a>`);
      expect(probeComponents(doc)).toBe(3);
      expect(found(doc.querySelector("a")).source).toBe("marker");
    });
  });

  describe("a UI library whose props are in its own component's fiber", () => {
    // A library whose classes name components, whose props only its own fibers hold.
    const calls: string[] = [];
    const LIB = { label: "Lib", name: "Button" };
    const testAdapter: LibraryAdapter = {
      id: "test-lib",
      label: "Lib",
      detect: (doc) => doc.querySelector(".lib-btn, .lib-card") !== null,
      primitives: ["Stack"],
      component(el): LibraryComponent | null {
        if (el.classList.contains("lib-card")) return { name: "Card", props: {} };
        if (!el.classList.contains("lib-btn")) return null;
        return {
          name: "Button",
          props: el.classList.contains("solid") ? { variant: "solid" } : {},
        };
      },
      codeProps(_name, fibers) {
        calls.push(...fibers.map((f) => f.name));
        const own = fibers.find((f) => f.name === "Button" || f.name === "CardRoot");
        if (!own) return undefined;
        const p = own.props as Record<string, unknown>;
        const out: Record<string, string> = {};
        if (typeof p.variant === "string") out.variant = p.variant;
        if (typeof p.colorPalette === "string") out.color = p.colorPalette;
        return out;
      },
    };
    beforeEach(() => {
      calls.length = 0;
      ADAPTERS.unshift(testAdapter);
    });
    afterEach(() => {
      ADAPTERS.splice(ADAPTERS.indexOf(testAdapter), 1);
    });
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;

    test("a library's own fiber gives the props", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      fiber(
        doc.querySelector("button"),
        chain(
          { type: forwardRef("chakra(button)"), memoizedProps: { as: "button" } },
          {
            type: named("Button"),
            memoizedProps: { variant: "ghost", colorPalette: "gray", px: 2 },
          },
          { type: named("PrimaryCTA"), memoizedProps: { tone: "loud" } }
        )
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "Button",
        props: { variant: "ghost", color: "gray" },
        library: LIB,
      });
    });

    test("a site's wrapper above the library's fiber is named after the library", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      fiber(
        doc.querySelector("button"),
        chain(
          { type: named("PrimaryCTA"), memoizedProps: { tone: "loud" } },
          { type: named("Button"), memoizedProps: { variant: "ghost" } }
        )
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "Button",
        props: { variant: "ghost" },
        library: LIB,
      });
    });

    test("a minified code name is kept as codeName, its props dropped", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      fiber(
        doc.querySelector("button"),
        chain({ type: named("o"), memoizedProps: { variant: "x" } })
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "react",
        name: "Button",
        props: {},
        codeName: "o",
        library: LIB,
      });
    });

    test("class props beat code props", () => {
      const doc = page('<button class="lib-btn solid">Go</button>');
      fiber(
        doc.querySelector("button"),
        chain({ type: named("Button"), memoizedProps: { variant: "ghost", colorPalette: "red" } })
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "solid", color: "red" });
    });

    test("code props beat markers", () => {
      const doc = page('<button class="lib-btn" data-variant="outline" data-size="sm">Go</button>');
      fiber(
        doc.querySelector("button"),
        chain({ type: named("Button"), memoizedProps: { variant: "ghost" } })
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "ghost", size: "sm" });
    });

    test("pass-through and context fibers are skipped", () => {
      const doc = page('<div class="lib-card">x</div>');
      fiber(
        doc.querySelector("div"),
        chain(
          { type: forwardRef("CardClassNameContext"), memoizedProps: {} },
          { type: forwardRef("CardStylesContext"), memoizedProps: {} },
          { type: named("CardRoot"), memoizedProps: { variant: "outline" } }
        )
      );
      probeComponents(doc);
      expect(calls).toEqual(["CardRoot"]);
      expect(found(doc.querySelector("div"))).toEqual({
        source: "react",
        name: "Card",
        props: { variant: "outline" },
        library: { label: "Lib", name: "Card" },
      });
    });

    test("hosts and anonymous fibers don't count toward the 8 named fibers", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      const others = Array.from({ length: 7 }, (_, i) => [
        { type: "div", memoizedProps: {} },
        { type: named(""), memoizedProps: {} },
        { type: named(`Wrap${i}`), memoizedProps: {} },
      ]).flat();
      fiber(
        doc.querySelector("button"),
        chain(...others, { type: named("Button"), memoizedProps: { variant: "ghost" } })
      );
      probeComponents(doc);
      expect(calls).toHaveLength(8);
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "ghost" });
    });

    test("the walk stops after 8 named fibers", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      const others = Array.from({ length: 8 }, (_, i) => ({
        type: named(`Wrap${i}`),
        memoizedProps: {},
      }));
      fiber(
        doc.querySelector("button"),
        chain(...others, { type: named("Button"), memoizedProps: { variant: "ghost" } })
      );
      probeComponents(doc);
      expect(calls).toHaveLength(8);
      expect(calls).not.toContain("Button");
      expect(found(doc.querySelector("button")).props).toEqual({});
    });

    test("codeProps is asked once, with the named fibers nearest first, at most 8", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      let asked = 0;
      let seen: { name: string; props: object }[] = [];
      const original = testAdapter.codeProps;
      testAdapter.codeProps = (_name, fibers) => {
        asked++;
        seen = [...fibers];
        return {};
      };
      const others = Array.from({ length: 10 }, (_, i) => ({
        type: named(`Wrap${i}`),
        memoizedProps: { i },
      }));
      fiber(
        doc.querySelector("button"),
        chain({ type: forwardRef("chakra(button)"), memoizedProps: {} }, ...others)
      );
      try {
        probeComponents(doc);
      } finally {
        testAdapter.codeProps = original;
      }
      expect(asked).toBe(1);
      expect(seen.map((f) => f.name)).toEqual(Array.from({ length: 8 }, (_, i) => `Wrap${i}`));
      expect(seen[0].props).toEqual({ i: 0 });
    });

    test("a fiber whose props throw is left out of the list; the walk goes on", () => {
      const doc = page('<button class="lib-btn">Go</button>');
      const throwing = chain(
        { type: named("Wrap") },
        { type: named("Button"), memoizedProps: { variant: "ghost" } }
      );
      // Set on the chained fiber itself: a spread would not copy a getter that throws.
      Object.defineProperty(throwing, "memoizedProps", {
        get() {
          throw new Error("no");
        },
      });
      fiber(doc.querySelector("button"), throwing);
      probeComponents(doc);
      expect(calls).toEqual(["Button"]);
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "ghost" });
    });

    test("a layout primitive is no component on the library's page", () => {
      const doc = page(
        '<button class="lib-btn">Go</button><div>s</div><p data-slot="button">m</p>'
      );
      fiber(
        doc.querySelector("div"),
        chain({ type: named("Stack"), memoizedProps: { gap: 4, mt: 3 } })
      );
      fiber(doc.querySelector("p"), chain({ type: named("Stack"), memoizedProps: { gap: 4 } }));
      probeComponents(doc);
      expect(found(doc.querySelector("div"))).toBeNull();
      // A `data-slot` on it still names it by the marker rules.
      expect(found(doc.querySelector("p"))).toEqual({
        source: "marker",
        name: "Button",
        props: {},
      });
    });

    test("the same primitive on a page with no library is still a component", () => {
      const doc = page("<div>s</div>");
      fiber(doc.querySelector("div"), chain({ type: named("Stack"), memoizedProps: { gap: "4" } }));
      probeComponents(doc);
      expect(found(doc.querySelector("div"))?.name).toBe("Stack");
    });

    test("a primitive's name on an element the library names keeps the library's route", () => {
      const doc = page('<div class="lib-card">c</div>');
      fiber(
        doc.querySelector("div"),
        chain({ type: named("Stack"), memoizedProps: { variant: "outline" } })
      );
      probeComponents(doc);
      expect(found(doc.querySelector("div"))).toEqual({
        source: "react",
        name: "Card",
        props: {},
        library: { label: "Lib", name: "Card" },
      });
    });

    test("no fiber gives name and states only", () => {
      const doc = page('<button class="lib-btn solid">Go</button>');
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "library",
        name: "Button",
        props: { variant: "solid" },
        library: LIB,
      });
    });

    test("a throwing props getter leaves the element its name", () => {
      const doc = page('<button class="lib-btn solid">Go</button><a class="lib-btn">x</a>');
      const throwing = { type: named("Button") };
      Object.defineProperty(throwing, "memoizedProps", {
        get() {
          throw new Error("no");
        },
      });
      fiber(doc.querySelector("button"), throwing);
      fiber(
        doc.querySelector("a"),
        chain({ type: named("Button"), memoizedProps: { variant: "ghost" } })
      );
      probeComponents(doc);
      expect(found(doc.querySelector("button"))).toEqual({
        source: "library",
        name: "Button",
        props: { variant: "solid" },
        library: LIB,
      });
      expect(found(doc.querySelector("a")).props).toEqual({ variant: "ghost" });
    });

    test("a throwing codeProps leaves the element its name", () => {
      const doc = page('<button class="lib-btn solid">Go</button>');
      fiber(doc.querySelector("button"), chain({ type: named("Button"), memoizedProps: {} }));
      const original = testAdapter.codeProps;
      testAdapter.codeProps = () => {
        throw new Error("no");
      };
      try {
        probeComponents(doc);
      } finally {
        testAdapter.codeProps = original;
      }
      expect(found(doc.querySelector("button")).props).toEqual({ variant: "solid" });
    });
  });

  describe("a UI library's theme", () => {
    const ROOTS =
      '<div class="MuiPaper-root"></div><div class="MuiTypography-root"></div><div class="MuiBox-root"></div>';
    const theme = (doc: Document) =>
      JSON.parse(doc.documentElement.getAttribute(LIBRARY_ATTRIBUTE) ?? "null");
    const withTheme = (value: object) => {
      const doc = page(`${ROOTS}<p>x</p>`);
      fiber(doc.querySelector("p"), { type: named("App"), memoizedProps: { theme: value } });
      return doc;
    };

    test("the theme in an ancestor fiber's props is written on <html>", () => {
      const doc = withTheme({ palette: { primary: { main: "#1976d2" }, Alert: { x: "#f00" } } });
      probeComponents(doc);
      expect(theme(doc)).toEqual({
        library: "mui",
        label: "MUI",
        colors: [{ name: "primary/main", kind: "semantic", light: "#1976d2" }],
      });
    });

    test("a throwing getter and a cycle still leave the readable colours", () => {
      const primary: Record<string, unknown> = { main: "#1976d2" };
      primary.self = primary;
      const palette = {
        primary,
        get secondary() {
          throw new Error("no");
        },
      };
      const doc = withTheme({ palette });
      expect(() => probeComponents(doc)).not.toThrow();
      expect(theme(doc).colors.map((c: { name: string }) => c.name)).toEqual(["primary/main"]);
    });

    test("clearComponents removes it", () => {
      const doc = withTheme({ palette: { primary: { main: "#1976d2" } } });
      probeComponents(doc);
      clearComponents(doc);
      expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
    });

    test("a page with no library writes none", () => {
      const doc = page("<p>x</p>");
      fiber(doc.querySelector("p"), {
        type: named("App"),
        memoizedProps: { theme: { palette: { primary: { main: "#1976d2" } } } },
      });
      probeComponents(doc);
      expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
    });

    // An app's outer provider wraps the page; the library's elements sit under an inner one, as on
    // MUI's docs pages, whose templates bring their own theme.
    const nested = (underInner: number, underOuter: number) => {
      const chips = '<b class="MuiChip-root">x</b>';
      const doc = page(`<p>x</p>${chips.repeat(underOuter)}${chips.repeat(underInner)}`);
      const outerTheme = { palette: { primary: { main: "#1976d2" } } };
      const innerTheme = { palette: { primary: { main: "#0b6bcb" } } };
      const outer = { type: named("ThemeProvider"), memoizedProps: { theme: outerTheme } };
      const inner = {
        type: named("ThemeProvider"),
        memoizedProps: { theme: innerTheme },
        return: outer,
      };
      const app = { type: named("App"), memoizedProps: {}, return: outer };
      fiber(doc.querySelector("p"), app);
      doc.querySelectorAll("b").forEach((b, i) => {
        const parent =
          i < underOuter ? app : { type: named("Dashboard"), memoizedProps: {}, return: inner };
        fiber(b, parent);
      });
      return doc;
    };
    const primary = (doc: Document) => theme(doc).colors[0].light;

    test("the theme nearest the library's elements wins over an outer one", () => {
      const doc = nested(3, 0);
      probeComponents(doc);
      expect(primary(doc)).toBe("#0b6bcb");
    });

    test("the theme governing most of the library's elements wins", () => {
      const doc = nested(1, 3);
      probeComponents(doc);
      expect(primary(doc)).toBe("#1976d2");
    });

    test("a tie goes to the theme found first", () => {
      const doc = nested(2, 2);
      probeComponents(doc);
      expect(primary(doc)).toBe("#1976d2");
    });

    test("a tie goes to the theme found first, though the other reached the count first", () => {
      // Library elements in the order A, B, B, A: both govern two.
      const doc = page(`<p>x</p>${'<b class="MuiChip-root">x</b>'.repeat(4)}`);
      const themeA = { palette: { primary: { main: "#1976d2" } } };
      const themeB = { palette: { primary: { main: "#0b6bcb" } } };
      const a = { type: named("ThemeProvider"), memoizedProps: { theme: themeA } };
      const b = { type: named("ThemeProvider"), memoizedProps: { theme: themeB }, return: a };
      fiber(doc.querySelector("p"), { type: named("App"), memoizedProps: {}, return: a });
      const order = [a, b, b, a];
      doc.querySelectorAll("b").forEach((el, i) => {
        fiber(el, { type: named("Card"), memoizedProps: {}, return: order[i] });
      });
      probeComponents(doc);
      expect(primary(doc)).toBe("#1976d2");
    });

    test("an adapter's default code theme is used when no provider is found, and only above fibers", () => {
      const lib = {
        id: "stub",
        label: "Stub",
        detect: () => true,
        component: () => null,
        themeFromCode: (raw: unknown) => ({
          library: "stub",
          label: "Stub",
          colors: [
            { name: "primary/main", kind: "semantic" as const, light: (raw as { c: string }).c },
          ],
        }),
        codeTheme: () => undefined,
        defaultCodeTheme: () => ({ c: "#123456" }),
      };
      const withFiber = page("<p>x</p>");
      fiber(withFiber.querySelector("p"), { type: named("App"), memoizedProps: {} });
      writeTheme(withFiber, lib, [...withFiber.querySelectorAll("p")]);
      expect(theme(withFiber).colors[0].light).toBe("#123456");
      const bare = page("<p>x</p>");
      writeTheme(bare, lib, [...bare.querySelectorAll("p")]);
      expect(bare.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
    });

    describe("Ant's seed", () => {
      const buttons = (cls: string) =>
        page(`<p>x</p>${`<button class="${cls}">x</button>`.repeat(3)}`);
      const provide = (doc: Document, props: object) => {
        const provider = { type: named("ConfigProvider"), memoizedProps: props };
        fiber(doc.querySelector("p"), { type: named("App"), memoizedProps: {}, return: provider });
        doc.querySelectorAll("button").forEach((b) => {
          fiber(b, { type: "div", memoizedProps: {}, return: provider });
        });
      };

      test("an Ant provider's seed is written", () => {
        const doc = buttons("ant-btn css-1rwa7y7");
        provide(doc, { value: { token: { colorPrimary: "#00b96b" } } });
        probeComponents(doc);
        expect(theme(doc).colors[0]).toMatchObject({ name: "colorPrimary", light: "#00b96b" });
      });

      test("a v5 page with fibers and no provider gets the default seed", () => {
        const doc = buttons("ant-btn css-1rwa7y7");
        provide(doc, {});
        probeComponents(doc);
        expect(theme(doc).colors[0]).toMatchObject({ name: "colorPrimary", light: "#1677ff" });
      });

      test("a v4 page with fibers and no provider gets no theme", () => {
        const doc = buttons("ant-btn");
        provide(doc, {});
        probeComponents(doc);
        expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
      });

      test("a provider whose value getter throws leaves the components", () => {
        const doc = buttons("ant-btn");
        provide(doc, {
          get value(): object {
            throw new Error("boom");
          },
        });
        probeComponents(doc);
        expect(found(doc.querySelector("button")).name).toBe("Button");
        expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
      });

      test("a v5 provider whose value getter throws gets no theme, not the default seed", () => {
        const doc = buttons("ant-btn css-1rwa7y7");
        provide(doc, {
          get value(): object {
            throw new Error("boom");
          },
        });
        probeComponents(doc);
        expect(found(doc.querySelector("button")).name).toBe("Button");
        expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
      });

      test("a v5 provider whose token throws on every read gets no theme", () => {
        const doc = buttons("ant-btn css-1rwa7y7");
        const token = new Proxy(
          {},
          {
            get(): never {
              throw new Error("boom");
            },
          }
        );
        provide(doc, { value: { token } });
        probeComponents(doc);
        expect(found(doc.querySelector("button")).name).toBe("Button");
        expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
      });
    });

    test("no theme in the fibers writes none", () => {
      const doc = page(`${ROOTS}<p>x</p>`);
      probeComponents(doc);
      expect(doc.documentElement.hasAttribute(LIBRARY_ATTRIBUTE)).toBe(false);
    });
  });

  test("Chakra UI: a Button with no recipe props in code shows the defaults, no colour", () => {
    const doc = page(
      '<button class="chakra-button">Go</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>'
    );
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;
    fiber(
      doc.querySelector("button"),
      chain(
        { type: forwardRef("chakra(button)"), memoizedProps: { type: "button" } },
        { type: named("Button"), memoizedProps: {} }
      )
    );
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "react",
      name: "Button",
      props: { variant: "solid", size: "md" },
      library: { label: "Chakra UI", name: "Button" },
    });
  });

  // Walk past primitives: the site's own component above a Chakra layout component is named.
  test("Chakra UI: a site component whose root is a Chakra Box is named", () => {
    const doc = page(
      '<div class="css-1x2y3z" id="pc"></div><button class="chakra-button">Go</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>'
    );
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;
    fiber(
      doc.querySelector("#pc"),
      chain(
        { type: forwardRef("chakra(div)"), memoizedProps: {} },
        { type: named("Box"), memoizedProps: { p: 4 } },
        { type: named("PricingCard"), memoizedProps: { plan: "pro" } }
      )
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // Walk past primitives: Chakra's own ButtonGroup renders a Group; the walk ends at the internal.
  test("Chakra UI: a ButtonGroup above a Group is no component", () => {
    const doc = page(
      '<div class="chakra-group" id="g"></div><button class="chakra-button">Go</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>'
    );
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;
    fiber(
      doc.querySelector("#g"),
      chain(
        { type: forwardRef("chakra(div)"), memoizedProps: {} },
        { type: named("Group"), memoizedProps: {} },
        { type: named("ButtonGroup"), memoizedProps: { variant: "outline" } }
      )
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#g"))).toBeNull();
  });

  // Walk past primitives: a minified component between the primitive and the site's own one is
  // passed over, and the site's is then not the element's nearest component.
  test("Chakra UI: a site component above a Box and a minified component is named, not nearest", () => {
    const html =
      '<div id="pc"></div><button class="chakra-button">Go</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>';
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;
    const build = () => {
      const doc = page(html);
      fiber(
        doc.querySelector("#pc"),
        chain(
          { type: named("Box"), memoizedProps: {} },
          { type: named("a"), memoizedProps: {} },
          { type: named("PricingCard"), memoizedProps: { plan: "pro" } }
        )
      );
      return doc;
    };
    const walked = findReact(
      build(),
      () => false,
      (name) => name === "Box"
    );
    expect([...walked.values()]).toEqual([
      { source: "react", name: "PricingCard", props: { plan: "pro" }, nearest: false },
    ]);
    const doc = build();
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // Walk past primitives: only a wrapper around a namespaced primitive is one; Chakra's are bare
  // names a site's own HOC may wrap.
  test("Chakra UI: a site's Connect(Container) stays named", () => {
    const doc = page(
      '<div id="w"></div><button class="chakra-button">Go</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>'
    );
    fiber(doc.querySelector("#w"), {
      type: named("Connect(Container)"),
      memoizedProps: { store: "main" },
      return: null,
    });
    probeComponents(doc);
    expect(found(doc.querySelector("#w"))).toEqual({
      source: "react",
      name: "Connect(Container)",
      props: { store: "main" },
    });
  });

  // The depth measured on chakra-ui.com (v3.38): a Tabs trigger's chain up to Chakra's TabsRoot,
  // which holds the recipe props, is 6 named fibers; Ark's TabsRoot below it holds none.
  test("Chakra UI: a Tab takes its recipe props from the outer TabsRoot", () => {
    const doc = page(
      '<button class="chakra-tabs__trigger">A</button><span class="chakra-badge">b</span><div class="chakra-card__root">c</div>'
    );
    const chain = (...fibers: object[]) =>
      fibers.reduceRight<object | null>((parent, f) => ({ ...f, return: parent }), null) as object;
    fiber(
      doc.querySelector("button"),
      chain(
        { type: named("TabTrigger"), memoizedProps: {} },
        { type: forwardRef("chakra(TabTrigger)"), memoizedProps: {} },
        { type: named("TabsTrigger"), memoizedProps: { value: "a" } },
        { type: named("TabList"), memoizedProps: {} },
        { type: forwardRef("chakra(TabList)"), memoizedProps: {} },
        { type: named("TabsList"), memoizedProps: {} },
        { type: named("TabsRoot"), memoizedProps: { orientation: "horizontal" } },
        { type: forwardRef("chakra(TabsRoot)"), memoizedProps: {} },
        { type: named("TabsRoot"), memoizedProps: { variant: "subtle", size: "sm" } }
      )
    );
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "react",
      name: "Tab",
      props: { variant: "subtle", size: "sm", orientation: "horizontal" },
      library: { label: "Chakra UI", name: "Tab" },
    });
  });

  test("clearComponents leaves no attribute, and a new probe starts clean", () => {
    const doc = page('<a data-slot="button">x</a><b data-slot="badge">y</b>');
    probeComponents(doc);
    doc.querySelector("b")?.removeAttribute("data-slot");
    expect(probeComponents(doc)).toBe(1);
    expect(doc.querySelectorAll(`[${ATTRIBUTE}]`).length).toBe(1);
    clearComponents(doc);
    expect(doc.querySelectorAll(`[${ATTRIBUTE}]`).length).toBe(0);
  });
});

describe("a headless library's names against a page's data-slot", () => {
  const adapter = (headless: boolean): LibraryAdapter => ({
    id: "test-headless",
    label: "Test",
    ...(headless ? { headless: true as const } : {}),
    detect: () => true,
    component: (el) =>
      el.hasAttribute("data-x-tab")
        ? {
            name: "Tab",
            props: {
              selected: el.hasAttribute("data-x-on"),
              ...(el.hasAttribute("data-x-size") ? { size: "lib" } : {}),
            },
          }
        : null,
  });
  let current: LibraryAdapter;
  const use = (headless: boolean) => {
    current = adapter(headless);
    ADAPTERS.unshift(current);
  };
  afterEach(() => {
    // A test that never called use() has no adapter of its own to remove (splice(-1) would drop the
    // registry's last one).
    const at = ADAPTERS.indexOf(current);
    if (at >= 0) ADAPTERS.splice(at, 1);
  });

  test("a data-slot names the element on a headless library's page", () => {
    use(true);
    const doc = page('<button data-slot="tabs-trigger" data-x-tab data-x-on>Go</button>');
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "marker",
      name: "Tabs trigger",
      props: { selected: true },
    });
    expect(found(doc.querySelector("button")).library).toBeUndefined();
  });

  test("a marker prop wins over the library's on the same key", () => {
    use(true);
    const doc = page(
      '<button data-slot="tabs-trigger" data-size="sm" data-x-tab data-x-size>Go</button>'
    );
    probeComponents(doc);
    expect(found(doc.querySelector("button")).props).toEqual({ size: "sm", selected: false });
  });

  test("a shadcn tabs trigger and checkbox on a Base UI page keep Base UI's states", () => {
    const doc = page(
      '<span role="checkbox" data-unchecked></span><span role="checkbox" data-unchecked></span><span role="checkbox" data-unchecked id="c"></span>' +
        '<button data-slot="tabs-trigger" role="tab" data-activation-direction="none" data-active>T</button>'
    );
    probeComponents(doc);
    const tab = found(doc.querySelector("button"));
    expect(tab).toMatchObject({
      source: "marker",
      name: "Tabs trigger",
      props: { selected: true },
    });
    expect(tab.library).toBeUndefined();
    expect(found(doc.querySelector("#c"))).toMatchObject({ source: "library", name: "Checkbox" });
  });

  test("a headless library names an element with no data-slot", () => {
    use(true);
    const doc = page("<button data-x-tab data-x-on>Go</button>");
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "library",
      name: "Tab",
      props: { selected: true },
      library: { label: "Test", name: "Tab" },
    });
  });

  test("a library that isn't headless still names a data-slot element", () => {
    use(false);
    const doc = page('<button data-slot="tabs-trigger" data-x-tab>Go</button>');
    probeComponents(doc);
    const hit = found(doc.querySelector("button"));
    expect(hit.name).toBe("Tab");
    expect(hit.library).toEqual({ label: "Test", name: "Tab" });
  });

  test("on a mixed headless page the data-slot element keeps its marker name beside the library's", () => {
    use(true);
    const doc = page(
      '<button data-slot="tabs-trigger" data-x-tab data-x-on>A</button><button data-x-tab>B</button>'
    );
    probeComponents(doc);
    const [slotted, plain] = Array.from(doc.querySelectorAll("button"));
    expect(found(slotted)).toEqual({
      source: "marker",
      name: "Tabs trigger",
      props: { selected: true },
    });
    expect(found(plain)).toEqual({
      source: "library",
      name: "Tab",
      props: { selected: false },
      library: { label: "Test", name: "Tab" },
    });
  });

  test("on a mixed headless page a data-slot element the library wouldn't name stays a layer", () => {
    use(true);
    const doc = page('<button data-x-tab>B</button><div data-slot="card"></div>');
    probeComponents(doc);
    expect(found(doc.querySelector("div"))).toBeNull();
  });

  test("a minified code component with a data-slot on a headless page takes the marker's name", () => {
    use(true);
    const doc = page('<button data-slot="tabs-trigger" data-x-tab>Go</button>');
    fiber(doc.querySelector("button"), { type: named("t"), memoizedProps: {} });
    probeComponents(doc);
    const hit = found(doc.querySelector("button"));
    expect(hit.name).toBe("Tabs trigger");
    expect(hit.library).toBeUndefined();
  });
});

describe("a headless library's names against the page's code", () => {
  const adapter: LibraryAdapter = {
    id: "test-headless-code",
    label: "Test",
    headless: true,
    detect: () => true,
    component: (el) =>
      el.hasAttribute("data-x-tab")
        ? { name: "Tab", props: { selected: el.hasAttribute("data-x-on") } }
        : null,
  };
  beforeEach(() => {
    ADAPTERS.unshift(adapter);
  });
  afterEach(() => {
    const at = ADAPTERS.indexOf(adapter);
    if (at >= 0) ADAPTERS.splice(at, 1);
  });
  const vue = (doc: Document, el: Element | null, ...names: string[]) => {
    // Outermost first, each sharing the element.
    let vnode: object | undefined;
    for (const name of [...names].reverse()) {
      vnode = { el, component: { type: { name }, props: { active: true }, subTree: vnode } };
    }
    const app = { _container: { _vnode: { children: [vnode] } } };
    Object.assign(doc.querySelector("#app") as object, { __vue_app__: app });
  };

  test("a Vue part that is the element's nearest component gives way to the library", () => {
    const doc = page('<div id="app"><button data-x-tab data-x-on data-state="on">T</button></div>');
    vue(doc, doc.querySelector("button"), "TabsTriggerPart");
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toEqual({
      source: "vue",
      name: "Tab",
      props: { selected: true },
      library: { label: "Test", name: "Tab" },
    });
  });

  test("a readable Vue wrapper outside a minified one keeps its name", () => {
    const doc = page('<div id="app"><button data-x-tab data-x-on>T</button></div>');
    vue(doc, doc.querySelector("button"), "FancyTab", "q");
    probeComponents(doc);
    expect(found(doc.querySelector("button"))).toMatchObject({
      source: "vue",
      name: "FancyTab",
      library: { label: "Test", name: "Tab" },
    });
  });

  test("a data-slot element under a readable wrapper above a minified one keeps today's name", () => {
    const doc = page('<div id="app"></div><button data-slot="tabs-trigger" data-x-tab>T</button>');
    const button = doc.querySelector("button");
    // A minified asChild part yields, so the walk passes over it to the site's wrapper.
    fiber(button, {
      type: named("q"),
      memoizedProps: { asChild: true },
      return: { type: forwardRef("FancyTab"), memoizedProps: { tone: "warm" }, return: null },
    });
    probeComponents(doc);
    expect(found(button)).toMatchObject({
      source: "react",
      name: "FancyTab",
      props: { tone: "warm" },
    });
  });
});

describe("a Radix page", () => {
  const RADIX_ITEMS = '<span data-radix-collection-item=""></span>'.repeat(3);

  test("on a Radix page a data-slot switch is named by its marker, checked from the library", () => {
    const doc = page(
      RADIX_ITEMS +
        '<button type="button" role="switch" data-state="checked" data-slot="switch" id="s"></button>'
    );
    probeComponents(doc);
    const hit = found(doc.querySelector("#s"));
    expect(hit).toMatchObject({ source: "marker", name: "Switch", props: { checked: true } });
    expect(hit.library).toBeUndefined();
  });

  test("on a Radix page the same switch without a data-slot is Switch from Radix", () => {
    const doc = page(
      RADIX_ITEMS + '<button type="button" role="switch" data-state="checked" id="s"></button>'
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "library",
      name: "Switch",
      props: { checked: true },
      library: { label: "Radix", name: "Switch" },
    });
  });
});

describe("a Radix Select showing its placeholder", () => {
  test("is Radix's Select with placeholder: true", () => {
    const doc = page(
      '<span data-radix-collection-item=""></span>'.repeat(3) +
        '<button type="button" role="combobox" aria-autocomplete="none" data-state="closed" data-placeholder="" id="s"></button>'
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "library",
      name: "Select",
      props: { placeholder: true },
      library: { label: "Radix", name: "Select" },
    });
  });
});

describe("a Radix page rendered by React", () => {
  const RADIX_ITEMS = '<span data-radix-collection-item=""></span>'.repeat(3);
  // The fibers above an element, nearest first, as Radix declares its parts (forwardRef with a
  // displayName); a string is a minified function component.
  const chain = (el: Element | null, ...fibers: Array<[string, Record<string, unknown>]>) => {
    let parent: object | null = null;
    for (const [name, props] of [...fibers].reverse()) {
      const type = /^[a-z]$/.test(name) ? named(name) : forwardRef(name);
      parent = { type, memoizedProps: props, return: parent };
    }
    fiber(el, parent as object);
  };
  const TAB =
    '<button type="button" role="tab" aria-selected="true" data-state="active" data-orientation="horizontal" data-radix-collection-item="" id="t"></button>';
  const RADIX = { label: "Radix" };

  test("a tab under RovingFocusGroupItem is Radix's Tab, without the code's props or data-state", () => {
    const doc = page(RADIX_ITEMS + TAB);
    chain(
      doc.querySelector("#t"),
      ["RovingFocusGroupItem", { asChild: true, active: true, focusable: true }],
      ["TabsTrigger", { value: "a" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toEqual({
      source: "react",
      name: "Tab",
      props: { selected: true, orientation: "horizontal" },
      library: { ...RADIX, name: "Tab" },
    });
  });

  test("Collapsible on an accordion item and CollapsibleTrigger on its trigger give Radix's names", () => {
    const doc = page(
      RADIX_ITEMS +
        '<div data-state="open" data-orientation="vertical" id="item"><h3 data-orientation="vertical" data-state="open"><button type="button" aria-expanded="true" data-state="open" data-orientation="vertical" data-radix-collection-item="" id="trigger"></button></h3></div>'
    );
    chain(
      doc.querySelector("#item"),
      ["Collapsible", { open: true, disabled: false }],
      ["AccordionItem", { value: "a" }]
    );
    chain(
      doc.querySelector("#trigger"),
      ["CollapsibleTrigger", { type: "button" }],
      ["AccordionTrigger", {}]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#item"))).toEqual({
      source: "react",
      name: "AccordionItem",
      props: { open: true, orientation: "vertical" },
      library: { ...RADIX, name: "AccordionItem" },
    });
    expect(found(doc.querySelector("#trigger"))).toEqual({
      source: "react",
      name: "AccordionTrigger",
      props: { open: true, orientation: "vertical" },
      library: { ...RADIX, name: "AccordionTrigger" },
    });
  });

  test("Popper and PopperAnchor on a Select trigger give Radix's Select", () => {
    const doc = page(
      RADIX_ITEMS +
        '<button type="button" role="combobox" aria-expanded="true" aria-autocomplete="none" data-state="open" id="s"></button>'
    );
    chain(
      doc.querySelector("#s"),
      ["PopperAnchor", { asChild: true }],
      ["SelectTrigger", { disabled: false }],
      ["Popper", { dir: "ltr" }],
      ["Select", { open: true }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "react",
      name: "Select",
      props: { open: true },
      library: { ...RADIX, name: "Select" },
    });
  });

  test("a Toggle's code props and data-state are dropped; a data-variant is kept", () => {
    const doc = page(
      RADIX_ITEMS +
        '<button type="button" aria-pressed="true" data-state="on" id="a"></button>' +
        '<button type="button" aria-pressed="true" data-state="on" data-variant="outline" id="b"></button>'
    );
    for (const id of ["#a", "#b"]) {
      chain(doc.querySelector(id), [
        "Toggle",
        { pressed: true, defaultPressed: false, size: "lg" },
      ]);
    }
    probeComponents(doc);
    expect(found(doc.querySelector("#a"))).toEqual({
      source: "react",
      name: "Toggle",
      props: { pressed: true },
      library: { ...RADIX, name: "Toggle" },
    });
    expect(found(doc.querySelector("#b"))).toEqual({
      source: "react",
      name: "Toggle",
      props: { pressed: true, variant: "outline" },
      library: { ...RADIX, name: "Toggle" },
    });
  });

  test("a minified nearest code name on a Radix element is kept as codeName", () => {
    const doc = page(RADIX_ITEMS + TAB);
    chain(doc.querySelector("#t"), ["q", { active: true }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toEqual({
      source: "react",
      name: "Tab",
      props: { selected: true, orientation: "horizontal" },
      codeName: "q",
      library: { ...RADIX, name: "Tab" },
    });
  });

  test("a shadcn tabs trigger over Radix's fibers is named by its data-slot", () => {
    const doc = page(
      RADIX_ITEMS +
        '<button type="button" role="tab" aria-selected="true" data-state="active" data-orientation="horizontal" data-radix-collection-item="" data-slot="tabs-trigger" data-variant="line" id="t"></button>'
    );
    chain(
      doc.querySelector("#t"),
      ["RovingFocusGroupItem", { asChild: true, active: true, focusable: true }],
      ["TabsTrigger", { value: "a" }],
      ["TabsTrigger", { className: "x" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toEqual({
      source: "react",
      name: "Tabs trigger",
      props: { variant: "line", selected: true, orientation: "horizontal" },
    });
  });

  test("a readable site wrapper above a minified Base UI fiber keeps its name and props", () => {
    const doc = page(
      '<span role="checkbox" data-unchecked></span>'.repeat(3) +
        '<span role="checkbox" data-checked id="c"></span>'
    );
    chain(doc.querySelector("#c"), ["q", { checked: true }], ["FancyCheckbox", { variant: "x" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#c"))).toEqual({
      source: "react",
      name: "FancyCheckbox",
      props: { variant: "x", checked: true },
      library: { label: "Base UI", name: "Checkbox" },
    });
  });
});

describe("a Radix Themes page rendered by React", () => {
  // The theme root and three rt- classes make the page a Themes page.
  const themes = (html: string) =>
    page(
      `<div class="radix-themes" data-is-root-theme="true" data-accent-color="indigo"><span class="rt-Text"></span><span class="rt-Text"></span><span class="rt-Text"></span>${html}</div>`
    );
  const chain = (el: Element | null, ...fibers: Array<[string, Record<string, unknown>]>) => {
    let parent: object | null = null;
    for (const [name, props] of [...fibers].reverse()) {
      parent = { type: named(name), memoizedProps: props, return: parent };
    }
    fiber(el, parent as object);
  };
  const BUTTON =
    '<button data-accent-color="" class="rt-reset rt-BaseButton rt-r-size-2 rt-variant-solid rt-Button" id="b">Go</button>';
  const THEMES_BUTTON = {
    source: "react",
    name: "Button",
    props: { variant: "solid", size: "2", color: "accent" },
    library: { label: "Radix Themes", name: "Button" },
  };

  test("a Flex fiber on an rt-Flex is no component; a BaseButton fiber on an rt-Button is Button", () => {
    const doc = themes(`<div class="rt-Flex rt-r-gap-3" id="f">${BUTTON}</div>`);
    chain(doc.querySelector("#f"), ["Flex", { gap: "3" }]);
    chain(doc.querySelector("#b"), ["BaseButton", { size: "2" }], ["Button", { size: "2" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#f"))).toBeNull();
    expect(found(doc.querySelector("#b"))).toEqual(THEMES_BUTTON);
  });

  test("a site's PrimaryCTA above BaseButton on an rt-Button is still Button", () => {
    const doc = themes(BUTTON);
    chain(
      doc.querySelector("#b"),
      ["BaseButton", { size: "2" }],
      ["Button", { size: "2" }],
      ["PrimaryCTA", { tone: "loud" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(THEMES_BUTTON);
  });

  test("a SwitchThumb fiber on rt-SwitchThumb and a Table.Cell fiber on rt-TableCell are no components", () => {
    const doc = themes(
      '<span class="rt-SwitchThumb" id="t"></span><table><tbody><tr><td class="rt-TableCell" id="c"></td></tr></tbody></table>'
    );
    chain(doc.querySelector("#t"), ["SwitchThumb", { checked: true }]);
    chain(doc.querySelector("#c"), ["Table.Cell", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toBeNull();
    expect(found(doc.querySelector("#c"))).toBeNull();
  });

  test("an AvatarImage fiber on rt-AvatarImage is no component, the Avatar root still is", () => {
    const doc = themes(
      '<span class="rt-reset rt-AvatarRoot rt-r-size-3 rt-variant-soft" id="a"><img class="rt-AvatarImage" id="i" alt=""></span>'
    );
    chain(doc.querySelector("#i"), ["AvatarImage", {}]);
    chain(doc.querySelector("#a"), ["Avatar", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#i"))).toBeNull();
    expect(found(doc.querySelector("#a"))?.name).toBe("Avatar");
  });

  // Walk past primitives: the site's own component above a Themes layout component is named.
  test("a site component whose root is a Themes Flex is named", () => {
    const doc = themes('<div class="rt-Flex rt-r-gap-3" id="pc"></div>');
    chain(doc.querySelector("#pc"), ["Flex", { gap: "3" }], ["PricingCard", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // Walk past primitives: Themes' own Callout.Text renders Text; the walk ends at the internal.
  test("a Callout.Text above a Text fiber is no component", () => {
    const doc = themes('<p class="rt-Text rt-r-size-2 rt-CalloutText" id="t">Please</p>');
    chain(doc.querySelector("#t"), ["Text", { as: "p" }], ["Callout.Text", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toBeNull();
  });

  test("a Themes Checkbox with data-state=checked is checked, with no state prop", () => {
    const doc = themes(
      '<button type="button" role="checkbox" aria-checked="true" data-state="checked" value="on" class="rt-reset rt-BaseCheckboxRoot rt-CheckboxRoot rt-r-size-2 rt-variant-classic" id="c"></button>'
    );
    chain(doc.querySelector("#c"), ["Checkbox", { defaultChecked: true }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#c"))).toEqual({
      source: "react",
      name: "Checkbox",
      props: { variant: "classic", size: "2", checked: true },
      library: { label: "Radix Themes", name: "Checkbox" },
    });
  });
});

describe("a Mantine page rendered by React", () => {
  // The colour-scheme attribute on <html> and three root classes make the page a Mantine page.
  const mantinePage = (html: string) => {
    const doc = page(
      `<div class="mantine-Text-root"></div><div class="mantine-Group-root"></div><div class="mantine-Stack-root"></div>${html}`
    );
    doc.documentElement.setAttribute("data-mantine-color-scheme", "light");
    return doc;
  };
  const chain = (el: Element | null, ...fibers: Array<[string, Record<string, unknown>]>) => {
    let parent: object | null = null;
    for (const [name, props] of [...fibers].reverse()) {
      parent = { type: named(name), memoizedProps: props, return: parent };
    }
    fiber(el, parent as object);
  };
  const BUTTON =
    '<button class="mantine-focus-auto mantine-active m_77c9d27d mantine-Button-root m_87cf2631 mantine-UnstyledButton-root" data-variant="light" type="button" id="b">Buy</button>';
  const MANTINE_BUTTON = {
    source: "react",
    name: "Button",
    props: { variant: "light", color: "grape" },
    library: { label: "Mantine", name: "Button" },
  };
  const PRICING_CARD = { source: "react", name: "PricingCard", props: { plan: "pro" } };
  const BUTTON_FIBERS: Array<[string, Record<string, unknown>]> = [
    ["@mantine/core/Box", { variant: "light" }],
    ["@mantine/core/UnstyledButton", { variant: "light" }],
    ["@mantine/core/Button", { color: "grape", variant: "light" }],
  ];

  test("a @mantine/core/Button fiber with color grape on a light Button gives its variant and colour", () => {
    const doc = mantinePage(BUTTON);
    chain(doc.querySelector("#b"), ...BUTTON_FIBERS);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(MANTINE_BUTTON);
  });

  test("a site's BuyButton above the Mantine Button is still Button", () => {
    const doc = mantinePage(BUTTON);
    chain(doc.querySelector("#b"), ...BUTTON_FIBERS, ["BuyButton", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(MANTINE_BUTTON);
  });

  test("a @mantine/* fiber on an element the table doesn't name is no component; a site's PricingCard is", () => {
    const doc = mantinePage('<div id="c"></div><div id="p"></div>');
    chain(doc.querySelector("#c"), ["@mantine/code-highlight/CodeHighlightControl", {}]);
    chain(doc.querySelector("#p"), ["PricingCard", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#c"))).toBeNull();
    expect(found(doc.querySelector("#p"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // "@mantine/code-highlight/CodeHighlightControl" is 44 characters, past the 40 a name may have,
  // so it is dropped before the primitives rule sees it; a shorter @mantine/* name tests the rule.
  test("a @mantine/* fiber with a usable name on an element the table doesn't name is no component", () => {
    const doc = mantinePage('<div id="h"></div>');
    chain(doc.querySelector("#h"), ["@mantine/code-highlight/CodeHighlight", { language: "tsx" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#h"))).toBeNull();
  });

  // Fixed by walking past primitives: see "Known limits" in
  // docs/superpowers/specs/2026-12-11-tracer-mantine-design.md.
  test("a site component whose root is a Mantine layout component is named", () => {
    const doc = mantinePage('<div class="mantine-Paper-root" id="pc"></div>');
    chain(
      doc.querySelector("#pc"),
      ["@mantine/core/Box", {}],
      ["@mantine/core/Paper", {}],
      ["PricingCard", { plan: "pro" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual(PRICING_CARD);
  });

  // Walk past primitives, Review Focus 2: a row names the element, so the walk is unchanged.
  test("a site's BuyButton above a Mantine Button keeps the Mantine props", () => {
    const doc = mantinePage(BUTTON);
    chain(doc.querySelector("#b"), ...BUTTON_FIBERS, ["BuyButton", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(MANTINE_BUTTON);
  });

  // Walk past primitives, Review Focus 4: two stacked primitives on the same element.
  test("a site component above a Group inside a Paper is named", () => {
    const doc = mantinePage('<div class="mantine-Group-root" id="pc"></div>');
    chain(
      doc.querySelector("#pc"),
      ["@mantine/core/Box", {}],
      ["@mantine/core/Group", {}],
      ["@mantine/core/Box", {}],
      ["@mantine/core/Paper", {}],
      ["PricingCard", { plan: "pro" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual(PRICING_CARD);
  });

  // Walk past primitives: Mantine's `.withProps` wrapper around a primitive is a primitive too.
  test("a WithProps wrapper around a Mantine primitive is no component", () => {
    const doc = mantinePage('<div class="mantine-Container-root" id="c"></div>');
    chain(
      doc.querySelector("#c"),
      ["@mantine/core/Container", {}],
      ["WithProps(@mantine/core/Container)", {}]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#c"))).toBeNull();
  });

  // Walk past primitives: a trigger yields to a primitive on its element as to any named component,
  // so with nothing else there the element stays a plain layer, as before the walk passed them over.
  test("a trigger whose element has only a Mantine primitive besides it is no component", () => {
    const doc = mantinePage('<div class="mantine-Paper-root" id="pc"></div>');
    chain(
      doc.querySelector("#pc"),
      ["PopoverTrigger", {}],
      ["@mantine/core/Box", {}],
      ["@mantine/core/Paper", {}]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toBeNull();
  });

  test("a site component above a trigger and a Mantine primitive is named", () => {
    const doc = mantinePage('<div class="mantine-Paper-root" id="pc"></div>');
    chain(
      doc.querySelector("#pc"),
      ["PopoverTrigger", {}],
      ["@mantine/core/Box", {}],
      ["@mantine/core/Paper", {}],
      ["PricingCard", { plan: "pro" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual(PRICING_CARD);
  });

  // Walk past primitives, Review Focus 5: PricingCard's first element is its heading, not the
  // Paper's div, so the walk from the div stops at PricingCard and the div stays a plain layer.
  // The div comes first in the document, so only the root rule keeps PricingCard off it.
  test("a site component rooted on another element is not attached to the primitive's", () => {
    const doc = mantinePage('<div class="mantine-Paper-root" id="pc"></div><h2 id="h">Pro</h2>');
    const heading = doc.querySelector("#h") as Element;
    const div = doc.querySelector("#pc") as Element;
    const card: Record<string, unknown> = {
      type: named("PricingCard"),
      memoizedProps: { plan: "pro" },
      return: null,
    };
    const paper: Record<string, unknown> = {
      type: named("@mantine/core/Paper"),
      memoizedProps: {},
      return: card,
    };
    const headingHost = { type: "h2", stateNode: heading, return: card, sibling: paper };
    const divHost = { type: "div", stateNode: div, return: paper };
    card.child = headingHost;
    paper.child = divHost;
    Object.assign(heading, { __reactFiber$x: headingHost });
    Object.assign(div, { __reactFiber$x: divHost });
    probeComponents(doc);
    expect(found(div)).toBeNull();
    expect(found(heading)).toEqual(PRICING_CARD);
  });
});

describe("a HeroUI page rendered by React", () => {
  // HeroUI's primary colour on <html> and three tap-highlight-transparent elements make the page a
  // HeroUI page; its elements carry no component classes, so only its fibers name them.
  const PRIMARY = "--heroui-primary: 212.02 100% 46.67%";
  const TAPS = '<button class="tap-highlight-transparent"></button>'.repeat(3);
  const heroPage = (html: string, taps = TAPS) => {
    const doc = page(`${taps}${html}`);
    doc.documentElement.setAttribute("style", PRIMARY);
    return doc;
  };
  const chain = (el: Element | null, ...fibers: Array<[string, Record<string, unknown>]>) => {
    let parent: object | null = null;
    for (const [name, props] of [...fibers].reverse()) {
      parent = { type: named(name), memoizedProps: props, return: parent };
    }
    fiber(el, parent as object);
  };
  const BUTTON = '<button type="button" data-react-aria-pressable="true" id="b">Buy</button>';
  const HEROUI_BUTTON = {
    source: "react",
    name: "Button",
    props: { variant: "flat", size: "sm", color: "default", radius: "full" },
    library: { label: "HeroUI", name: "Button" },
  };
  const BUTTON_FIBER: [string, Record<string, unknown>] = [
    "HeroUI.Button",
    { radius: "full", size: "sm", variant: "flat" },
  ];

  test("a HeroUI.Button fiber on a button gives its variant, size, colour and radius", () => {
    const doc = heroPage(BUTTON);
    chain(doc.querySelector("#b"), BUTTON_FIBER);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(HEROUI_BUTTON);
  });

  // Review Focus 2.
  test("a site's BuyButton above the HeroUI Button is still Button, attributed to HeroUI", () => {
    const doc = heroPage(BUTTON);
    chain(doc.querySelector("#b"), BUTTON_FIBER, ["BuyButton", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(HEROUI_BUTTON);
  });

  // Review Focus 1: a Card's inner wrapper shares its nearest named fiber but isn't its root host.
  test("the inner div of a Card is not named; the Card's root is", () => {
    const doc = heroPage('<div id="card"><div id="body">Pro</div></div>');
    const card = doc.querySelector("#card") as Element;
    const body = doc.querySelector("#body") as Element;
    const cardFiber: Record<string, unknown> = {
      type: named("HeroUI.Card"),
      memoizedProps: { radius: "sm" },
      return: null,
    };
    const cardHost = { type: "div", stateNode: card, return: cardFiber };
    cardFiber.child = cardHost;
    Object.assign(card, { __reactFiber$x: cardHost });
    Object.assign(body, { __reactFiber$x: { type: "div", stateNode: body, return: cardHost } });
    probeComponents(doc);
    expect(found(card)).toEqual({
      source: "react",
      name: "Card",
      props: { radius: "sm" },
      library: { label: "HeroUI", name: "Card" },
    });
    expect(found(body)).toBeNull();
  });

  test("a HeroUI Tooltip, Link or Spacer fiber is no component; a site's PricingCard is", () => {
    const doc = heroPage(
      '<div id="t"></div><a id="l" href="#"></a><span id="s"></span><div id="p"></div>'
    );
    chain(doc.querySelector("#t"), ["HeroUI.Tooltip", { content: "Hi" }]);
    chain(doc.querySelector("#l"), ["HeroUI.Link", { color: "primary" }]);
    chain(doc.querySelector("#s"), ["HeroUI.Spacer", { x: 4 }]);
    chain(doc.querySelector("#p"), ["PricingCard", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toBeNull();
    expect(found(doc.querySelector("#l"))).toBeNull();
    expect(found(doc.querySelector("#s"))).toBeNull();
    expect(found(doc.querySelector("#p"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // Walk past primitives: every HeroUI name is a primitive; one no row names is passed over.
  test("a site component whose root is a HeroUI ScrollShadow is named", () => {
    const doc = heroPage('<div id="pc"></div>');
    chain(doc.querySelector("#pc"), ["HeroUI.ScrollShadow", {}], ["PricingCard", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#pc"))).toEqual({
      source: "react",
      name: "PricingCard",
      props: { plan: "pro" },
    });
  });

  // Walk past primitives, Review Focus 3 reversed: the Card nearest is passed over, and the hook
  // still names it HeroUI's Card over the site's MySection above it.
  test("a HeroUI Card with a site's MySection above it is HeroUI's Card", () => {
    const doc = heroPage('<div id="s"></div>');
    chain(
      doc.querySelector("#s"),
      ["HeroUI.Card", { radius: "sm" }],
      ["MySection", { tone: "muted" }]
    );
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "react",
      name: "Card",
      props: { radius: "sm" },
      library: { label: "HeroUI", name: "Card" },
    });
  });

  // Walk past primitives: a lowercase name past a primitive is an object-map helper (MDX's
  // `components={{ code }}`), not a component.
  test("a lowercase code helper above a HeroUI Code is no component", () => {
    const doc = heroPage('<code id="c">x</code>');
    chain(doc.querySelector("#c"), ["HeroUI.Code", {}], ["code", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#c"))).toBeNull();
  });

  // Walk past primitives, Review Focus 1: the skip must not hide a lone HeroUI.Button from the hook.
  test("a lone HeroUI.Button is still HeroUI's Button", () => {
    const doc = heroPage(BUTTON);
    chain(doc.querySelector("#b"), BUTTON_FIBER);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual(HEROUI_BUTTON);
  });

  // Walk past primitives, Review Focus 3: a site section inside a HeroUI Card on one div.
  test("a site's MySection inside a HeroUI Card gives no Card", () => {
    const doc = heroPage('<div id="s"></div>');
    chain(doc.querySelector("#s"), ["MySection", { tone: "muted" }], ["HeroUI.Card", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "react",
      name: "MySection",
      props: { tone: "muted" },
    });
  });

  // HeroUI writes generic data-slot values (base, input) on its parts: a part whose nearest named
  // fiber is a HeroUI primitive is a plain layer, never a marker component, even where a row or
  // the site's own code names a component the same.
  test("the data-slot parts of HeroUI primitives are no marker components", () => {
    const doc = heroPage(
      '<div data-slot="base" id="in"><input data-slot="input" id="in-input"></div>' +
        '<div data-slot="base" id="date"><div data-slot="input" id="date-input"></div></div>' +
        '<div data-slot="base" id="tabs"></div>' +
        '<div data-slot="base" id="site"></div>'
    );
    const rooted = (rootId: string, innerId: string, name: string) => {
      const root = doc.querySelector(`#${rootId}`) as Element;
      const inner = doc.querySelector(`#${innerId}`) as Element;
      const component: Record<string, unknown> = {
        type: named(name),
        memoizedProps: {},
        return: null,
      };
      const host = { type: "div", stateNode: root, return: component };
      component.child = host;
      Object.assign(root, { __reactFiber$x: host });
      Object.assign(inner, {
        __reactFiber$x: { type: inner.tagName.toLowerCase(), stateNode: inner, return: host },
      });
    };
    rooted("in", "in-input", "HeroUI.Input");
    rooted("date", "date-input", "HeroUI.DateInput");
    chain(doc.querySelector("#tabs"), ["HeroUI.Tabs", {}]);
    chain(doc.querySelector("#site"), ["Base", {}]);
    probeComponents(doc);
    expect(found(doc.querySelector("#in"))).toMatchObject({
      name: "Input",
      library: { label: "HeroUI", name: "Input" },
    });
    expect(found(doc.querySelector("#in-input"))).toBeNull();
    expect(found(doc.querySelector("#date"))).toBeNull();
    expect(found(doc.querySelector("#date-input"))).toBeNull();
    expect(found(doc.querySelector("#tabs"))).toBeNull();
    expect(found(doc.querySelector("#site"))).toEqual({ source: "react", name: "Base", props: {} });
  });

  // Review Focus 4: HeroUI's variables alone, on a page Radix's markers make a Radix page.
  test("a theme-only page with Radix markers is not HeroUI's", () => {
    const radix = '<button data-radix-collection-item=""></button>'.repeat(3);
    const doc = heroPage(BUTTON, radix);
    chain(doc.querySelector("#b"), BUTTON_FIBER);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))?.library).toBeUndefined();
  });
});

describe("a DaisyUI page", () => {
  // DaisyUI v5's base, primary-content and field-radius variables on <html> make the page a DaisyUI
  // page; its classes name the components.
  const V5 =
    "--color-base-100: oklch(100% 0 0); --color-primary-content: oklch(96% .018 272); --radius-field: .25rem";
  const daisyPage = (html: string) => {
    const doc = page(html);
    doc.documentElement.setAttribute("style", V5);
    return doc;
  };
  const BUTTON = '<button class="btn btn-primary" id="b">Buy</button>';
  const DAISYUI_BUTTON = {
    name: "Button",
    props: { variant: "solid", color: "primary", size: "md" },
    library: { label: "DaisyUI", name: "Button" },
  };

  test("a btn btn-primary is a Button attributed to DaisyUI", () => {
    const doc = daisyPage(BUTTON);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual({ source: "library", ...DAISYUI_BUTTON });
  });

  test("a site's BuyButton fiber on a btn keeps its name, attributed to DaisyUI, with DaisyUI's props filling in", () => {
    const doc = daisyPage(BUTTON);
    fiber(doc.querySelector("#b"), { type: named("BuyButton"), memoizedProps: { plan: "pro" } });
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual({
      source: "react",
      ...DAISYUI_BUTTON,
      name: "BuyButton",
      props: { ...DAISYUI_BUTTON.props, plan: "pro" },
    });
  });

  // Review Focus 3: a site's progress class on a div is not DaisyUI's Progress.
  test("a div with the progress class is not named", () => {
    const doc = daisyPage('<div class="progress" id="p"></div>');
    probeComponents(doc);
    expect(found(doc.querySelector("#p"))).toBeNull();
  });
});

describe("a UI library that names components in its code", () => {
  // A library whose elements carry no classes: only its own fibers say which component it is.
  const hookAdapter: LibraryAdapter = {
    id: "test-code-lib",
    label: "Lib",
    detect: () => true,
    component: () => null,
    codeComponent: (fibers) =>
      fibers[0]?.name === "Lib.Widget" ? { name: "Widget", props: {} } : null,
    codeProps: () => ({ size: "lg" }),
  };
  afterEach(() => {
    const at = ADAPTERS.indexOf(hookAdapter);
    if (at >= 0) ADAPTERS.splice(at, 1);
  });
  // A Widget rendering a button with a span inside, as React links them: the Widget's `child` is
  // the button's host fiber, which is the span's `return`.
  const widgetPage = (above: object | null = null) => {
    const doc = page("<button><span>Go</span></button>");
    const button = doc.querySelector("button") as Element;
    const span = doc.querySelector("span") as Element;
    const widget: Record<string, unknown> = {
      type: named("Lib.Widget"),
      memoizedProps: { size: "lg" },
      return: above,
    };
    const buttonHost = { type: "button", stateNode: button, return: widget };
    widget.child = buttonHost;
    Object.assign(button, { __reactFiber$x: buttonHost });
    Object.assign(span, { __reactFiber$x: { type: "span", stateNode: span, return: buttonHost } });
    return { doc, button, span };
  };
  const WIDGET = {
    source: "react",
    name: "Widget",
    props: { size: "lg" },
    library: { label: "Lib", name: "Widget" },
  };

  test("a library that names in code names the root host", () => {
    ADAPTERS.unshift(hookAdapter);
    const { doc, button } = widgetPage();
    probeComponents(doc);
    expect(found(button)).toEqual(WIDGET);
  });

  test("an inner element of that component is not named", () => {
    ADAPTERS.unshift(hookAdapter);
    const { doc, span } = widgetPage();
    probeComponents(doc);
    expect(found(span)).toBeNull();
  });

  test("a site wrapper above keeps the library name", () => {
    ADAPTERS.unshift(hookAdapter);
    const { doc, button } = widgetPage({
      type: named("BuyWidget"),
      memoizedProps: { plan: "pro" },
      return: null,
    });
    probeComponents(doc);
    expect(found(button)).toEqual(WIDGET);
  });

  test("an adapter without the hook is unchanged", () => {
    // Registered last, the hook's adapter is present but the page is Mantine's.
    ADAPTERS.push(hookAdapter);
    const doc = page(
      '<div class="mantine-Text-root"></div><div class="mantine-Group-root"></div><div class="mantine-Stack-root"></div><button class="mantine-Button-root" data-variant="light" id="b">Buy</button><div id="p"></div>'
    );
    doc.documentElement.setAttribute("data-mantine-color-scheme", "light");
    const chain = (el: Element | null, ...fibers: Array<[string, Record<string, unknown>]>) => {
      let parent: object | null = null;
      for (const [name, props] of [...fibers].reverse()) {
        parent = { type: named(name), memoizedProps: props, return: parent };
      }
      fiber(el, parent as object);
    };
    chain(
      doc.querySelector("#b"),
      ["@mantine/core/Button", { color: "grape", variant: "light" }],
      ["BuyButton", { plan: "pro" }]
    );
    chain(doc.querySelector("#p"), ["Lib.Widget", { plan: "pro" }]);
    probeComponents(doc);
    expect(found(doc.querySelector("#b"))).toEqual({
      source: "react",
      name: "Button",
      props: { variant: "light", color: "grape" },
      library: { label: "Mantine", name: "Button" },
    });
    expect(found(doc.querySelector("#p"))).toEqual({
      source: "react",
      name: "Lib.Widget",
      props: { plan: "pro" },
    });
  });
});

describe("keepProps", () => {
  test("keeps a boolean placeholder state, never placeholder text or asChild", () => {
    expect(keepProps({ placeholder: true })).toEqual({ placeholder: true });
    expect(keepProps({ placeholder: false })).toEqual({ placeholder: false });
    expect(keepProps({ placeholder: "Search", asChild: true })).toEqual({});
  });

  test("keeps booleans, finite numbers and short plain strings", () => {
    expect(keepProps({ variant: "outline", disabled: true, level: 2, size: "icon-sm" })).toEqual({
      variant: "outline",
      disabled: true,
      level: 2,
      size: "icon-sm",
    });
  });

  test("drops strings that can hold user data", () => {
    expect(
      keepProps({
        label: "Jonas Broms",
        defaultValue: "a@b.se",
        token: "abcdefghijklmnopqrstuvwxyz1234",
        empty: "",
      })
    ).toEqual({});
  });

  test("drops other values and the keys it never keeps", () => {
    const raw: Record<string, unknown> = {
      nan: Number.NaN,
      inf: Number.POSITIVE_INFINITY,
      obj: { a: 1 },
      nil: null,
      onClick: "x",
      "aria-label": "x",
      "data-state": "open",
    };
    for (const key of ["children", "className", "class", "style", "key", "ref", "id", "href"])
      raw[key] = "x";
    for (const key of ["src", "alt", "title", "value", "placeholder", "name"]) raw[key] = "x";
    expect(keepProps(raw)).toEqual({});
  });

  test("drops ids and the attributes a form or link carries", () => {
    const raw: Record<string, unknown> = {
      contentId: "radix-_R_mddbrlb_",
      triggerID: "a",
      id: "b",
    };
    for (const key of ["for", "htmlFor", "form", "target", "rel", "type"]) raw[key] = "x";
    expect(keepProps(raw)).toEqual({});
  });

  test("drops the keys that name a person's words, and keys that break a variant name", () => {
    const raw: Record<string, unknown> = {};
    for (const key of ["label", "defaultValue", "text", "content", "description", "email"])
      raw[key] = "x";
    for (const key of ["query", "search", "initials", "username", "user", "userRole"])
      raw[key] = "x";
    for (const key of ["firstName", "displayName", "nickname", "a=b", "a,b", "a|b"]) raw[key] = "x";
    expect(keepProps(raw)).toEqual({});
  });

  test("keeps numbers only up to 10000 either way", () => {
    expect(
      keepProps({ a: 10_000, b: -10_000, c: 1.5, d: 10_001, e: -10_001, f: 19_801_231 })
    ).toEqual({ a: 10_000, b: -10_000, c: 1.5 });
  });

  test("keeps keys that merely end in a lowercase id", () => {
    expect(keepProps({ valid: true, grid: "cols-2" })).toEqual({ valid: true, grid: "cols-2" });
  });

  test("the markers fill only the keys the code's kept props lack", () => {
    expect(
      keepProps({ variant: "outline", size: "a b" }, { variant: "ghost", size: "sm" })
    ).toEqual({ variant: "outline", size: "sm" });
  });

  test("keeps at most 16 props", () => {
    const raw = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`p${i}`, i]));
    expect(Object.keys(keepProps(raw))).toHaveLength(16);
  });
});

describe("names", () => {
  test("Impl as its own word passes through; a name that merely starts with it doesn't", async () => {
    const { isPassThrough } = await import("../names");
    expect(isPassThrough("CollapsibleContentImpl")).toBe(true);
    expect(isPassThrough("AccordionImplSingle")).toBe(true);
    expect(isPassThrough("ImplementationCard")).toBe(false);
  });

  test("chakra( wrappers are pass-through", async () => {
    const { isPassThrough } = await import("../names");
    expect(isPassThrough("chakra(div)")).toBe(true);
    expect(isPassThrough("chakra(button)")).toBe(true);
  });
});

describe("a library's primitives", () => {
  const adapter = (primitives: readonly string[]): LibraryAdapter => ({
    id: "test-prefix-lib",
    label: "Lib",
    detect: (doc) => doc.querySelector(".lib-btn") !== null,
    primitives,
    component: () => null,
  });
  const probeWith = (primitives: readonly string[], codeName: string) => {
    const testAdapter = adapter(primitives);
    ADAPTERS.unshift(testAdapter);
    try {
      const doc = page('<button class="lib-btn">Go</button><div>s</div>');
      fiber(doc.querySelector("div"), {
        type: named(codeName),
        memoizedProps: { gap: 4 },
        return: null,
      });
      probeComponents(doc);
      return found(doc.querySelector("div"));
    } finally {
      ADAPTERS.splice(ADAPTERS.indexOf(testAdapter), 1);
    }
  };

  test("a prefix primitive keeps a matching code name a layer", () => {
    expect(probeWith(["@lib/*"], "@lib/core/Group")).toBeNull();
  });

  test("a prefix primitive leaves other names", () => {
    expect(probeWith(["@lib/*"], "PricingCard")?.name).toBe("PricingCard");
  });

  test("an exact primitive still matches exactly", () => {
    expect(probeWith(["Flex"], "Flex")).toBeNull();
    expect(probeWith(["Flex"], "FlexItem")?.name).toBe("FlexItem");
  });
});

describe("a page with Base UI and Radix", () => {
  const BASE_UI = "<span data-unchecked></span>".repeat(3);
  const RADIX = '<span data-radix-collection-item=""></span>'.repeat(3);
  const tab = (slot: string) =>
    `<button role="tab" data-state="active" data-orientation="horizontal" data-radix-collection-item ${slot} id="t"></button>`;
  const radixFibers = (el: Element | null) =>
    fiber(el, {
      type: forwardRef("RovingFocusGroupItem"),
      memoizedProps: { asChild: true, active: true, focusable: true },
      return: { type: forwardRef("TabsTrigger"), memoizedProps: { value: "a" } },
    });
  // A site's `Preview` around a demo whose own fibers are anonymous.
  const preview = (demo: string) => {
    const doc = page(`${BASE_UI}${RADIX}<div id="p">${demo}</div>`);
    const p = doc.querySelector("#p");
    const outer = { type: named("Preview"), memoizedProps: {} };
    fiber(p, outer);
    const inner = p?.firstElementChild ?? null;
    fiber(inner, { type: named(""), memoizedProps: {}, return: outer });
    return doc;
  };

  test("a Radix tab with a data-slot is named by its marker, not RovingFocusGroupItem", () => {
    const doc = page(BASE_UI + RADIX + tab('data-slot="tabs-trigger"'));
    radixFibers(doc.querySelector("#t"));
    probeComponents(doc);
    const hit = found(doc.querySelector("#t"));
    expect(hit).toMatchObject({ source: "react", name: "Tabs trigger" });
    expect(hit.props.selected).toBe(true);
  });

  test("a Radix tab without a data-slot is Radix's Tab", () => {
    const doc = page(BASE_UI + RADIX + tab(""));
    radixFibers(doc.querySelector("#t"));
    probeComponents(doc);
    expect(found(doc.querySelector("#t"))).toMatchObject({
      source: "react",
      name: "Tab",
      library: { label: "Radix", name: "Tab" },
    });
  });

  test("a Base UI switch inside a site's Preview is named by its marker", () => {
    const doc = preview('<button role="switch" data-checked data-slot="switch" id="s"></button>');
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "marker",
      name: "Switch",
      props: { checked: true },
    });
    expect(found(doc.querySelector("#p")).name).toBe("Preview");
  });

  test("a data-slot part no headless library names stays part of the Preview", () => {
    const doc = preview('<span data-slot="switch-thumb" id="s"></span>');
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toBeNull();
  });

  test("on a Base UI page without Radix, Radix's states name nothing", () => {
    const doc = page(`${BASE_UI}<button role="switch" data-state="checked" id="r"></button>`);
    probeComponents(doc);
    expect(found(doc.querySelector("#r"))).toBeNull();
  });
});

describe("headless libraries beside a class-based primary", () => {
  const MUI = '<div class="MuiPaper-root"></div>'.repeat(3);

  test("a Base UI switch inside a site's root is named by its marker on an MUI page", () => {
    const doc = page(
      `${MUI}${"<span data-unchecked></span>".repeat(3)}<div id="p"><button role="switch" data-checked data-slot="switch" id="s"></button></div>`
    );
    const outer = { type: named("Preview"), memoizedProps: {} };
    fiber(doc.querySelector("#p"), outer);
    fiber(doc.querySelector("#s"), { type: named(""), memoizedProps: {}, return: outer });
    probeComponents(doc);
    expect(found(doc.querySelector("#s"))).toEqual({
      source: "marker",
      name: "Switch",
      props: { checked: true },
    });
    expect(found(doc.querySelector("#p")).name).toBe("Preview");
  });

  test("elements only Radix names don't vote on the MUI theme", () => {
    // Three MUI chips under the outer theme, four Radix tabs under an inner one: were the tabs
    // theme roots, the inner theme would win.
    const tab = '<button role="tab" data-state="active" data-radix-collection-item=""></button>';
    const doc = page(`${'<b class="MuiChip-root">x</b>'.repeat(3)}${tab.repeat(4)}`);
    const outer = {
      type: named("ThemeProvider"),
      memoizedProps: { theme: { palette: { primary: { main: "#1976d2" } } } },
    };
    const inner = {
      type: named("ThemeProvider"),
      memoizedProps: { theme: { palette: { primary: { main: "#0b6bcb" } } } },
      return: outer,
    };
    for (const b of doc.querySelectorAll("b"))
      fiber(b, { type: named("App"), memoizedProps: {}, return: outer });
    for (const t of doc.querySelectorAll("button"))
      fiber(t, { type: named("Tabs"), memoizedProps: {}, return: inner });
    probeComponents(doc);
    expect(found(doc.querySelector("button"))?.library?.label).toBe("Radix");
    const theme = JSON.parse(doc.documentElement.getAttribute(LIBRARY_ATTRIBUTE) ?? "null");
    expect(theme.colors[0].light).toBe("#1976d2");
  });
});
