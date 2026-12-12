import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { bootstrapComponent } from "../bootstrap/classes";

const document = new Window().document as unknown as Document;

function read(tag: string, cls: string, attrs = "") {
  document.body.innerHTML = `<${tag} class="${cls}" ${attrs}></${tag}>`;
  return bootstrapComponent(document.body.firstElementChild as Element);
}

test("an outline button reads variant, colour and size", () => {
  expect(read("button", "btn btn-outline-primary btn-sm")).toEqual({
    name: "Button",
    props: { variant: "outline", color: "primary", size: "sm" },
  });
});

test("a solid button and a link button", () => {
  expect(read("button", "btn btn-primary")).toEqual({
    name: "Button",
    props: { variant: "solid", color: "primary" },
  });
  expect(read("button", "btn btn-link")).toEqual({
    name: "Button",
    props: { variant: "link", color: "link" },
  });
});

test("a button reads disabled from the attribute and active from the class", () => {
  expect(read("button", "btn btn-secondary", "disabled")?.props.disabled).toBe(true);
  expect(read("a", "btn btn-success active")?.props.active).toBe(true);
});

test("badges in Bootstrap 5 and 4", () => {
  expect(read("span", "badge text-bg-warning rounded-pill")).toEqual({
    name: "Badge",
    props: { color: "warning", pill: true },
  });
  expect(read("span", "badge badge-danger badge-pill")).toEqual({
    name: "Badge",
    props: { color: "danger", pill: true },
  });
});

test("an alert reads colour and dismissible", () => {
  expect(read("div", "alert alert-info alert-dismissible")).toEqual({
    name: "Alert",
    props: { color: "info", dismissible: true },
  });
});

test("btn comes before nav-link in the table", () => {
  expect(read("a", "nav-link btn")?.name).toBe("Button");
  expect(read("a", "nav-link active")).toEqual({ name: "NavLink", props: { active: true } });
});

test("an input reads size and validity", () => {
  expect(read("input", "form-control form-control-lg is-invalid")).toEqual({
    name: "Input",
    props: { size: "lg", invalid: true },
  });
  expect(read("select", "form-select is-valid")).toEqual({
    name: "Select",
    props: { valid: true },
  });
});

test("a spinner reads variant, size and colour", () => {
  expect(read("div", "spinner-grow spinner-grow-sm text-success")).toEqual({
    name: "Spinner",
    props: { variant: "grow", size: "sm", color: "success" },
  });
  expect(read("div", "spinner-border")?.props.variant).toBe("border");
});

test("list group items, checks, accordion buttons and the plain rows", () => {
  expect(read("a", "list-group-item list-group-item-action list-group-item-danger active")).toEqual(
    {
      name: "ListGroupItem",
      props: { color: "danger", action: true, active: true },
    }
  );
  expect(read("div", "form-check form-switch form-check-inline")).toEqual({
    name: "Check",
    props: { switch: true, inline: true },
  });
  expect(read("button", "accordion-button collapsed")).toEqual({
    name: "AccordionButton",
    props: { collapsed: true },
  });
  expect(read("button", "btn-close", "disabled")).toEqual({
    name: "CloseButton",
    props: { disabled: true },
  });
  for (const [cls, name] of [
    ["card", "Card"],
    ["progress", "Progress"],
    ["toast", "Toast"],
    ["dropdown-item active", "DropdownItem"],
    ["page-item disabled", "PageItem"],
    ["breadcrumb-item active", "BreadcrumbItem"],
  ]) {
    expect(read("div", cls)?.name).toBe(name);
  }
});

test("layout classes are not components", () => {
  for (const cls of ["container", "row", "col-md-6", "navbar"]) expect(read("div", cls)).toBeNull();
});
