import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { antdComponent } from "../antd/classes";
import { antdElements, isAntd, isModernAntd } from "../antd/detect";
import { detectLibrary } from "../registry";

const document = new Window().document as unknown as Document;

afterEach(() => {
  document.body.innerHTML = "";
});

function read(cls: string, attrs = "", tag = "div") {
  document.body.innerHTML = `<${tag} class="${cls}" ${attrs}></${tag}>`;
  return antdComponent(document.body.firstElementChild as Element);
}
const many = (cls: string, n: number) => `<div class="${cls}"></div>`.repeat(n);

test("three Ant root elements make an Ant page; two do not", () => {
  document.body.innerHTML = many("ant-btn", 2);
  expect(isAntd(document)).toBe(false);
  document.body.innerHTML = many("ant-btn", 3);
  expect(isAntd(document)).toBe(true);
  expect(antdElements(document).length).toBe(3);
  expect(detectLibrary(document)?.id).toBe("antd");
});

test("stray ant- classes are not Ant", () => {
  document.body.innerHTML = `<div class="plant-card"></div><div class="important-note"></div>${many("ant-btn", 2)}`;
  expect(detectLibrary(document)).toBeNull();
});

test("MUI and Bootstrap come first", () => {
  document.body.innerHTML = many("MuiButton-root", 3) + many("ant-btn", 3);
  expect(detectLibrary(document)?.id).toBe("mui");
});

test("v5 or later is told by a hashed class", () => {
  for (const hash of ["css-1rwa7y7", "css-var-_R_2a_", "css-dev-only-do-not-override-abc"]) {
    document.body.innerHTML = many(`ant-btn ${hash}`, 3);
    expect(isModernAntd(document)).toBe(true);
  }
  document.body.innerHTML = many("ant-btn", 3);
  expect(isModernAntd(document)).toBe(false);
});

test("a v5 button reads variant, colour and size", () => {
  expect(
    read(
      "ant-btn css-1rwa7y7 ant-btn-primary ant-btn-color-primary ant-btn-variant-solid ant-btn-lg"
    )
  ).toEqual({ name: "Button", props: { variant: "solid", color: "primary", size: "lg" } });
  const text = read("ant-btn ant-btn-text ant-btn-color-default ant-btn-variant-text");
  expect(text?.props.variant).toBe("text");
  expect(text?.props.color).toBe("default");
});

test("v4 buttons fall back to the old classes", () => {
  expect(read("ant-btn ant-btn-primary")?.props).toEqual({ variant: "solid", color: "primary" });
  expect(read("ant-btn")?.props).toEqual({ variant: "outlined", color: "default" });
  expect(read("ant-btn ant-btn-link")?.props).toEqual({ variant: "link", color: "link" });
  const d = read("ant-btn ant-btn-dashed ant-btn-dangerous");
  expect(d?.props.variant).toBe("dashed");
  expect(d?.props.color).toBe("danger");
});

test("button colours, shapes, flags and disabled", () => {
  expect(read("ant-btn ant-btn-color-dangerous ant-btn-variant-solid")?.props.color).toBe("danger");
  const p = read("ant-btn ant-btn-color-purple ant-btn-variant-filled");
  expect(p?.props.color).toBe("purple");
  expect(p?.props.variant).toBe("filled");
  const c = read("ant-btn ant-btn-circle ant-btn-background-ghost ant-btn-block");
  expect(c?.props.shape).toBe("circle");
  expect(c?.props.ghost).toBe(true);
  expect(c?.props.block).toBe(true);
  expect(read("ant-btn", "disabled", "button")?.props.disabled).toBe(true);
});

test("tags and alerts", () => {
  expect(read("ant-tag ant-tag-success ant-tag-borderless")?.props).toEqual({
    color: "success",
    borderless: true,
  });
  expect(read("ant-tag ant-tag-has-color")?.props.color).toBe("custom");
  expect(read("ant-alert ant-alert-error ant-alert-banner ant-alert-no-icon")?.props).toEqual({
    type: "error",
    banner: true,
    noicon: true,
  });
});

test("inputs and selects", () => {
  expect(
    read("ant-input ant-input-sm ant-input-filled ant-input-status-error ant-input-disabled")?.props
  ).toEqual({ size: "sm", variant: "filled", status: "error", disabled: true });
  expect(read("ant-select ant-select-multiple ant-select-lg")?.props).toEqual({
    mode: "multiple",
    size: "lg",
  });
});

test("checkbox, switch, pagination and progress", () => {
  expect(read("ant-checkbox-wrapper ant-checkbox-wrapper-checked")).toEqual({
    name: "Checkbox",
    props: { checked: true },
  });
  expect(read("ant-switch ant-switch-checked ant-switch-small")?.props).toEqual({
    checked: true,
    size: "small",
  });
  expect(read("ant-pagination-item ant-pagination-item-2 ant-pagination-item-active")).toEqual({
    name: "PaginationItem",
    props: { active: true },
  });
  expect(read("ant-progress ant-progress-line ant-progress-status-exception")?.props).toEqual({
    type: "line",
    status: "exception",
  });
});

test("layout components are not components", () => {
  for (const c of ["ant-row", "ant-col", "ant-flex", "ant-space", "ant-layout"]) {
    expect(read(c)).toBeNull();
  }
});

test("a breadcrumb item counts once, not its inner link", () => {
  expect(read("ant-breadcrumb-item")).toEqual({ name: "BreadcrumbItem", props: {} });
  expect(read("ant-breadcrumb-link")).toBeNull();
});
