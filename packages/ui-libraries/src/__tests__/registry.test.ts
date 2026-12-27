import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { ADAPTERS, adapterById, detectHeadless, detectLibrary } from "../registry";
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
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("class");
  for (const s of Array.from(document.querySelectorAll("style"))) s.remove();
  document.body.innerHTML = "";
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

test("detectHeadless gives the other headless libraries on the page, not the primary", () => {
  const baseUi = "<span data-unchecked></span>".repeat(3);
  document.body.innerHTML = '<span data-radix-collection-item=""></span>'.repeat(3) + baseUi;
  const primary = detectLibrary(document);
  expect(primary?.id).toBe("base-ui");
  expect(detectHeadless(document, primary).map((a) => a.id)).toEqual(["radix"]);
  document.body.innerHTML = baseUi;
  expect(detectHeadless(document, detectLibrary(document))).toEqual([]);
});

const root = (vars: string) => {
  const style = document.createElement("style");
  style.textContent = `:root{${vars}}`;
  document.head.appendChild(style);
};
const BS5 = "--bs-primary:#0d6efd;--bs-secondary:#6c757d;--bs-success:#198754;";
const buttons = '<button class="btn btn-primary"></button>'.repeat(20);
const muiRoots = '<div class="MuiButton-root"></div>'.repeat(3);

test("Bootstrap 5 is detected from its role variables", () => {
  root(BS5);
  expect(detectLibrary(document)?.id).toBe("bootstrap");
});

test("a root with only --bs-primary is not Bootstrap", () => {
  root("--bs-primary:#0d6efd;");
  expect(detectLibrary(document)).toBeNull();
});

test("a page with btn classes but no Bootstrap variables is not Bootstrap", () => {
  document.body.innerHTML = buttons;
  expect(detectLibrary(document)).toBeNull();
});

test("Bootstrap 4 is detected from its root variables", () => {
  root("--primary:#007bff;--breakpoint-md:768px;--font-family-sans-serif:system-ui;");
  expect(detectLibrary(document)?.id).toBe("bootstrap");
});

test("MUI comes first on a page with both", () => {
  root(BS5);
  document.body.innerHTML = muiRoots;
  expect(detectLibrary(document)?.id).toBe("mui");
});

test("the adapters are MUI, Bootstrap, Ant Design, Chakra UI, Mantine, HeroUI, DaisyUI, Base UI, Radix Themes and Radix, in that order", () => {
  expect(ADAPTERS.map((a) => a.id)).toEqual([
    "mui",
    "bootstrap",
    "antd",
    "chakra",
    "mantine",
    "heroui",
    "daisyui",
    "base-ui",
    "radix-themes",
    "radix",
  ]);
});

test("Radix Themes is found by id", () => {
  expect(adapterById("radix-themes")?.label).toBe("Radix Themes");
});

test("the Radix Themes fixture page is Radix Themes", () => {
  document.body.innerHTML = readFileSync(
    join(import.meta.dir, "fixtures", "radix-themes.html"),
    "utf8"
  );
  expect(detectLibrary(document)?.id).toBe("radix-themes");
});

test("Mantine is found by id", () => {
  expect(adapterById("mantine")?.label).toBe("Mantine");
});

test("the Mantine fixture page is Mantine", () => {
  document.documentElement.setAttribute("data-mantine-color-scheme", "light");
  try {
    document.body.innerHTML = readFileSync(
      join(import.meta.dir, "fixtures", "mantine.html"),
      "utf8"
    );
    expect(detectLibrary(document)?.id).toBe("mantine");
  } finally {
    document.documentElement.removeAttribute("data-mantine-color-scheme");
  }
});

test("HeroUI is found by id", () => {
  expect(adapterById("heroui")?.label).toBe("HeroUI");
});

const HEROUI_PRIMARY = "--heroui-primary: 212.02 100% 46.67%";

test("the HeroUI fixture page is HeroUI", () => {
  document.documentElement.setAttribute("style", HEROUI_PRIMARY);
  document.body.innerHTML = readFileSync(join(import.meta.dir, "fixtures", "heroui.html"), "utf8");
  // The fixture cuts classes; HeroUI's Buttons and Tabs carry tap-highlight-transparent.
  for (const el of document.querySelectorAll('[data-test^="button-"], [data-test^="tab-"]')) {
    el.classList.add("tap-highlight-transparent");
  }
  expect(detectLibrary(document)?.id).toBe("heroui");
});

test("a page with HeroUI's variables, two tap-highlight-transparent elements and Radix's markers is Radix", () => {
  document.documentElement.setAttribute("style", HEROUI_PRIMARY);
  document.body.innerHTML =
    '<button class="tap-highlight-transparent"></button>'.repeat(2) + RADIX_ITEMS;
  expect(detectLibrary(document)?.id).toBe("radix");
});

test("DaisyUI is found by id", () => {
  expect(adapterById("daisyui")?.label).toBe("DaisyUI");
});

const DAISYUI_V5 =
  "--color-base-100: oklch(100% 0 0); --color-primary-content: oklch(96% .018 272); --radius-field: .25rem";

test("the DaisyUI fixture page is DaisyUI", () => {
  document.documentElement.setAttribute("style", DAISYUI_V5);
  document.body.innerHTML = readFileSync(join(import.meta.dir, "fixtures", "daisyui.html"), "utf8");
  expect(detectLibrary(document)?.id).toBe("daisyui");
});

test("a DaisyUI v4 page is DaisyUI", () => {
  document.documentElement.setAttribute(
    "style",
    "--p: 65.69% .196 275.75; --pc: 100% 0 0; --b1: 100% 0 0; --bc: 20% 0 0"
  );
  expect(detectLibrary(document)?.id).toBe("daisyui");
});

// Review Focus 2: Bootstrap's variables and its btn btn-primary stay Bootstrap's.
test("a page with Bootstrap's variables and btn btn-primary is Bootstrap, not DaisyUI", () => {
  root(BS5);
  document.body.innerHTML = buttons;
  expect(detectLibrary(document)?.id).toBe("bootstrap");
});

test("Base UI is found by id", () => {
  expect(adapterById("base-ui")?.label).toBe("Base UI");
});

test("Radix is registered last and is found by id", () => {
  expect(adapterById("radix")?.label).toBe("Radix");
  expect(ADAPTERS[ADAPTERS.length - 1].id).toBe("radix");
});

const RADIX_ITEMS = '<button data-radix-collection-item=""></button>'.repeat(3);

test("a Chakra page with three data-radix-collection-item elements is Chakra, not Radix", () => {
  document.body.innerHTML =
    '<button class="chakra-button"></button><span class="chakra-badge"></span><div class="chakra-card__root"></div>' +
    RADIX_ITEMS;
  expect(detectLibrary(document)?.id).toBe("chakra");
});

test("a page with three data-radix-collection-item elements is Radix", () => {
  document.body.innerHTML = RADIX_ITEMS;
  expect(detectLibrary(document)?.id).toBe("radix");
});

test("the Radix fixture page is Radix", () => {
  document.body.innerHTML = readFileSync(join(import.meta.dir, "fixtures", "radix.html"), "utf8");
  expect(detectLibrary(document)?.id).toBe("radix");
});

test("a Chakra v2 page is Chakra, not Base UI", () => {
  document.body.innerHTML =
    '<span class="chakra-checkbox" data-checked></span><span class="chakra-checkbox" data-checked></span><span class="chakra-checkbox" data-checked></span>';
  expect(detectLibrary(document)?.id).toBe("chakra");
});

test("only Base UI and Radix are headless", () => {
  for (const a of ADAPTERS)
    expect(a.headless).toBe(a.id === "base-ui" || a.id === "radix" ? true : undefined);
});

test("a page with three Chakra elements is Chakra UI", () => {
  document.body.innerHTML =
    '<button class="chakra-button"></button><span class="chakra-badge"></span><div class="chakra-card__root"></div>';
  expect(detectLibrary(document)?.id).toBe("chakra");
});

test("Chakra UI lists its layout and text primitives, MUI its unstyled button; Bootstrap and Ant Design list none", () => {
  expect(adapterById("chakra")?.primitives).toEqual([
    "Box",
    "Flex",
    "Stack",
    "HStack",
    "VStack",
    "Grid",
    "GridItem",
    "SimpleGrid",
    "Wrap",
    "WrapItem",
    "Center",
    "AbsoluteCenter",
    "Square",
    "Circle",
    "Container",
    "Spacer",
    "Group",
    "Text",
    "Heading",
    "Span",
    "Code",
    "Kbd",
    "Icon",
    "List",
    "ListItem",
    "ListRoot",
    "Float",
    "Bleed",
    "AspectRatio",
    "Show",
    "ClientOnly",
  ]);
  expect(adapterById("mui")?.primitives).toEqual(["ButtonBase"]);
  for (const id of ["bootstrap", "antd"]) {
    expect(adapterById(id)).toBeDefined();
    expect(adapterById(id)?.primitives).toBeUndefined();
  }
});
