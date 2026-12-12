import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Capture, CaptureNode, ElementNode } from "@repo/capture-schema";

// The walker and the component probe, each bundled as the extension injects them: the probe runs
// in the page's world first and tags the elements, then the walk reads the tags.
let walk = "";
let probe = "";
const bundle = (entry: string): string => {
  const dir = mkdtempSync(join(tmpdir(), "tracer-components-"));
  const out = join(dir, "out.js");
  execFileSync(
    "bun",
    [
      "build",
      fileURLToPath(new URL(entry, import.meta.url)),
      "--target=browser",
      "--format=iife",
      `--outfile=${out}`,
    ],
    { stdio: "pipe" }
  );
  const code = readFileSync(out, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return code;
};
test.beforeAll(() => {
  walk = bundle("./entry.ts");
  probe = bundle("./probe-entry.ts");
});

type Hooks = {
  __tracerCapture: {
    captureDocument: (
      doc: Document,
      env: { now: () => string; toolVersion: string; collapseWrappers?: boolean }
    ) => Capture;
  };
  __tracerProbe: (doc: Document) => number;
};

type Options = { collapseWrappers?: boolean; probe?: boolean; path?: string };

async function capture(page: Page, options: Options = {}): Promise<Capture> {
  await page.goto(options.path ?? "/components.html");
  await page.addScriptTag({ content: probe });
  await page.addScriptTag({ content: walk });
  const json = await page.evaluate(
    ({ collapse, run }) => {
      const hooks = globalThis as unknown as Hooks;
      if (run) {
        hooks.__tracerProbe(document);
        // What a page script could write after the probe: a prop the privacy rule refuses.
        for (const el of document.querySelectorAll(".forged")) {
          el.setAttribute(
            "data-tracer-component",
            '{"source":"react","name":"Panel","props":{"onClick":true}}'
          );
        }
      }
      return JSON.stringify(
        hooks.__tracerCapture.captureDocument(document, {
          now: () => "2026-01-01T00:00:00.000Z",
          toolVersion: "test",
          collapseWrappers: collapse,
        })
      );
    },
    { collapse: options.collapseWrappers === true, run: options.probe !== false }
  );
  return JSON.parse(json) as Capture;
}

function components(c: Capture): Array<{ tag: string; component: ElementNode["component"] }> {
  const out: Array<{ tag: string; component: ElementNode["component"] }> = [];
  const go = (n: CaptureNode) => {
    if (n.kind !== "element") return;
    if (n.component) out.push({ tag: n.semantic.tag, component: n.component });
    for (const child of n.children) go(child);
  };
  go(c.root);
  return out;
}

test("two Mainline-like buttons are captured with their component", async ({ page }) => {
  expect(components(await capture(page))).toEqual([
    { tag: "div", component: { source: "react", name: "Card", props: {} } },
    {
      tag: "button",
      component: {
        source: "react",
        name: "Button",
        props: { variant: "outline", size: "icon" },
        codeName: "o",
      },
    },
    { tag: "button", component: { source: "react", name: "Button", props: {}, codeName: "o" } },
    { tag: "div", component: { source: "react", name: "Field", props: { required: true } } },
    { tag: "div", component: { source: "react", name: "Field", props: { required: true } } },
  ]);
});

const divs = (c: Capture): number => {
  let n = 0;
  const go = (node: CaptureNode) => {
    if (node.kind !== "element") return;
    if (node.semantic.tag === "div") n++;
    for (const child of node.children) go(child);
  };
  go(c.root);
  return n;
};

test("when wrappers collapse, only a component that can become a set keeps its root", async ({
  page,
}) => {
  const c = await capture(page, { collapseWrappers: true });
  // Card occurs once and collapses; the forged Panels are ignored and collapse too.
  expect(components(c).map((f) => f.component?.name)).toEqual([
    "Button",
    "Button",
    "Field",
    "Field",
  ]);
  expect(divs(c)).toBe(2);
});

test("a page without the attributes collapses as before", async ({ page }) => {
  const c = await capture(page, { collapseWrappers: true, probe: false });
  expect(components(c)).toEqual([]);
  expect(divs(c)).toBe(0);
});

test("a page with a UI library carries its theme on tokens.library", async ({ page }) => {
  const { tokens } = await capture(page, { path: "/mui.html" });
  expect(tokens.library?.library).toBe("mui");
  expect(tokens.library?.colors).toContainEqual({
    name: "primary/main",
    kind: "semantic",
    light: "#1976d2",
  });
});

test("the theme nearest the library's components wins over an app's outer one", async ({
  page,
}) => {
  const { tokens } = await capture(page, { path: "/mui-nested.html" });
  expect(tokens.library?.colors).toContainEqual({
    name: "primary/main",
    kind: "semantic",
    light: "#0b6bcb",
  });
});

test("a page without a UI library has no tokens.library", async ({ page }) => {
  expect((await capture(page)).tokens.library).toBeUndefined();
});

test("a Base UI page's widgets are named by their role and state attributes", async ({ page }) => {
  const c = await capture(page, { path: "/base-ui.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of ["Checkbox", "Tab", "AccordionItem", "Progress"]) {
    expect(found).toContainEqual({ name, library: "Base UI" });
  }
  expect(components(c).find((f) => f.component?.name === "Checkbox")?.component?.props).toEqual({
    checked: true,
  });
});

test("a Radix page's widgets are named by their data-state attributes", async ({ page }) => {
  const c = await capture(page, { path: "/radix.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of [
    "Checkbox",
    "Switch",
    "Radio",
    "Tab",
    "Select",
    "Slider",
    "Progress",
    "AccordionItem",
    "AccordionTrigger",
    "Toggle",
  ]) {
    expect(found).toContainEqual({ name, library: "Radix" });
  }
});

// What the probe wrote on each `data-test` element, after a capture.
const tagged = (page: Page, keys: string[]) =>
  page.evaluate(
    (keys) =>
      keys.map((key) => {
        const raw = document
          .querySelector(`[data-test="${key}"]`)
          ?.getAttribute("data-tracer-component");
        return { key, library: raw ? (JSON.parse(raw).library?.label ?? null) : null };
      }),
    keys
  );

test("a Radix page's look-alikes are not named by Radix", async ({ page }) => {
  await capture(page, { path: "/radix.html" });
  const keys = [
    "nav-link-active",
    "nav-link-inactive",
    "collapsible-root",
    "collapsible-trigger",
    "navigation-menu-trigger",
    "bare-checkbox",
  ];
  expect(await tagged(page, keys)).toEqual(keys.map((key) => ({ key, library: null })));
});

test("a container holding a Radix slider is not a Slider; the slider still is", async ({
  page,
}) => {
  await page.goto("/radix.html");
  await page.evaluate(() => {
    const slider = document.querySelector('[data-test="slider"]')?.outerHTML ?? "";
    // aria-disabled as the slider root writes it, so only the thumb's depth tells them apart.
    const box = document.createElement("section");
    box.innerHTML = `<div data-orientation="vertical" aria-disabled="false" data-test="holder">${slider.replace('data-test="slider"', 'data-test="inner-slider"')}</div>`;
    document.body.append(box);
  });
  await page.addScriptTag({ content: probe });
  const names = await page.evaluate(() => {
    (globalThis as unknown as Hooks).__tracerProbe(document);
    return ["holder", "inner-slider", "slider"].map((key) => {
      const raw = document
        .querySelector(`[data-test="${key}"]`)
        ?.getAttribute("data-tracer-component");
      return raw ? JSON.parse(raw).name : null;
    });
  });
  expect(names).toEqual([null, "Slider", "Slider"]);
});

test("a Radix Themes page's components are named with their props, and its palette is read", async ({
  page,
}) => {
  const c = await capture(page, { path: "/radix-themes.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of ["Button", "Badge", "Checkbox", "Card", "Switch", "Tab"]) {
    expect(found).toContainEqual({ name, library: "Radix Themes" });
  }
  const read = await page.evaluate(() =>
    ["button", "badge", "checkbox", "flex"].map((key) => {
      const raw = document
        .querySelector(`[data-test="${key}"]`)
        ?.getAttribute("data-tracer-component");
      return raw ? JSON.parse(raw) : null;
    })
  );
  const [button, badge, checkbox, flex] = read;
  expect(button).toMatchObject({ name: "Button", props: { variant: "solid", size: "2" } });
  expect(badge).toMatchObject({ name: "Badge", props: { color: "jade" } });
  expect(checkbox).toMatchObject({ name: "Checkbox", props: { checked: true } });
  expect(checkbox.props.state).toBeUndefined();
  expect(flex).toBeNull();
  expect(c.tokens.library?.library).toBe("radix-themes");
  expect(c.tokens.library?.colors).toContainEqual({
    name: "accent/9",
    kind: "semantic",
    light: "#3e63dd",
  });
});

test("a Mantine page's components are named with their props, and its palette is read", async ({
  page,
}) => {
  const c = await capture(page, { path: "/mantine.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of ["Button", "Badge", "Checkbox", "Card", "Switch", "Tab"]) {
    expect(found).toContainEqual({ name, library: "Mantine" });
  }
  const read = await page.evaluate(() =>
    ["button", "checkbox", "group"].map((key) => {
      const raw = document
        .querySelector(`[data-test="${key}"]`)
        ?.getAttribute("data-tracer-component");
      return raw ? JSON.parse(raw) : null;
    })
  );
  const [button, checkbox, group] = read;
  expect(button).toMatchObject({ name: "Button", props: { variant: "filled", size: "sm" } });
  expect(checkbox).toMatchObject({ name: "Checkbox", props: { checked: true } });
  expect(group).toBeNull();
  expect(c.tokens.library?.library).toBe("mantine");
  expect(c.tokens.library?.colors).toContainEqual({
    name: "blue/6",
    kind: "scale",
    light: "#228be6",
  });
});

test("a HeroUI page's components are named from their fibers with their props, and its palette is read", async ({
  page,
}) => {
  const c = await capture(page, { path: "/heroui.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of ["Button", "Chip", "Checkbox", "Card", "Switch", "Tab"]) {
    expect(found).toContainEqual({ name, library: "HeroUI" });
  }
  const read = await page.evaluate(() =>
    ["button", "button-loading", "checkbox", "tab", "card-body", "tooltip"].map((key) => {
      const raw = document
        .querySelector(`[data-test="${key}"]`)
        ?.getAttribute("data-tracer-component");
      return raw ? JSON.parse(raw) : null;
    })
  );
  const [button, loading, checkbox, tab, cardBody, tooltip] = read;
  // The site's BuyButton above the HeroUI Button leaves it a Button.
  expect(button).toMatchObject({
    name: "Button",
    props: { variant: "flat", size: "sm", color: "default" },
    library: { label: "HeroUI", name: "Button" },
  });
  expect(loading).toMatchObject({ name: "Button", props: { loading: true, color: "primary" } });
  expect(checkbox).toMatchObject({ name: "Checkbox", props: { checked: true } });
  expect(tab).toMatchObject({ name: "Tab", props: { selected: true } });
  expect(cardBody).toBeNull();
  expect(tooltip).toBeNull();
  expect(c.tokens.library?.library).toBe("heroui");
  expect(c.tokens.library?.colors).toContainEqual({
    name: "color/primary",
    kind: "semantic",
    light: "hsl(212.02 100% 46.67%)",
  });
  expect(c.tokens.library?.colors).toContainEqual({
    name: "primary/500",
    kind: "scale",
    light: "hsl(212.02 100% 46.67%)",
  });
});

test("a DaisyUI page's components are named from their classes with their props, and its palette is read", async ({
  page,
}) => {
  const c = await capture(page, { path: "/daisyui.html" });
  const found = components(c).map((f) => ({
    name: f.component?.name,
    library: f.component?.library?.label,
  }));
  for (const name of ["Button", "Badge", "Card", "Input", "Checkbox", "Tab", "Progress"]) {
    expect(found).toContainEqual({ name, library: "DaisyUI" });
  }
  const read = await page.evaluate(() =>
    ["btn-full", "badge", "checkbox", "card", "link", "wrong-progress"].map((id) => {
      const raw = document.getElementById(id)?.getAttribute("data-tracer-component");
      return raw ? JSON.parse(raw) : null;
    })
  );
  const [button, badge, checkbox, card, link, wrongProgress] = read;
  expect(button).toMatchObject({
    name: "Button",
    props: { variant: "outline", color: "primary", size: "sm", shape: "circle", active: true },
    library: { label: "DaisyUI", name: "Button" },
  });
  expect(badge).toMatchObject({ name: "Badge", props: { variant: "dash", color: "info" } });
  expect(checkbox).toMatchObject({ name: "Checkbox", props: { color: "success", checked: true } });
  expect(card).toMatchObject({ name: "Card", props: { variant: "border", side: true } });
  expect(link).toBeNull();
  expect(wrongProgress).toBeNull();
  expect(c.tokens.library?.library).toBe("daisyui");
  expect(c.tokens.library?.colors).toContainEqual({
    name: "primary",
    kind: "semantic",
    light: "oklch(45% .24 277.023)",
  });
  expect(c.tokens.library?.colors).toContainEqual({
    name: "base-100",
    kind: "semantic",
    light: "oklch(100% 0 0)",
  });
});
