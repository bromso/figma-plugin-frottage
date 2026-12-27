import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { mui } from "../mui";
import { isMuiComponentName, muiComponent } from "../mui/classes";

const window = new Window();
const el = (className: string): Element => {
  const e = window.document.createElement("div");
  e.className = className;
  return e as unknown as Element;
};
const page = (html: string): Document => {
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
};

test("the last Mui<Name>-root names it; modifiers give variant, size, color", () => {
  expect(
    muiComponent(
      el(
        "MuiButtonBase-root MuiButton-root MuiButton-text MuiButton-sizeSmall MuiButton-colorPrimary css-1x"
      )
    )
  ).toEqual({ name: "Button", props: { variant: "text", size: "small", color: "primary" } });
  expect(muiComponent(el("MuiPaper-root MuiPaper-elevation MuiCard-root"))?.name).toBe("Card");
});

test("Mui-disabled, Mui-checked and Mui-selected are true props; compound classes are ignored", () => {
  expect(
    muiComponent(
      el(
        "MuiButtonBase-root MuiCheckbox-root MuiCheckbox-colorPrimary Mui-checked Mui-disabled MuiCheckbox-containedPrimary"
      )
    )
  ).toEqual({ name: "Checkbox", props: { color: "primary", checked: true, disabled: true } });
  expect(muiComponent(el("MuiTab-root Mui-selected"))).toEqual({
    name: "Tab",
    props: { selected: true },
  });
});

test("the first variant word in class order wins", () => {
  expect(muiComponent(el("MuiChip-root MuiChip-outlined MuiChip-filled"))?.props).toEqual({
    variant: "outlined",
  });
});

test("parts and layout pieces are not components", () => {
  for (const c of [
    "MuiButton-startIcon",
    "MuiChip-label",
    "MuiBox-root",
    "MuiStack-root",
    "MuiTypography-root MuiTypography-body1",
    "MuiSvgIcon-root",
    "MuiTouchRipple-root",
    "MuiChartsAxis-root",
    "MuiDataGrid-root",
    "plain",
  ])
    expect(muiComponent(el(c))).toBeNull();
});

test("ButtonBase, the unstyled button under every MUI control, is no component", () => {
  // A site's own button built on it, and a Switch's thumb.
  for (const c of [
    "MuiButtonBase-root css-1x",
    "MuiButtonBase-root MuiSwitch-switchBase MuiSwitch-colorPrimary PrivateSwitchBase-root Mui-checked",
  ])
    expect(muiComponent(el(c))).toBeNull();
  expect(isMuiComponentName("ButtonBase")).toBe(false);
  expect(mui.primitives).toContain("ButtonBase");
  // What is built on it keeps its own name.
  expect(muiComponent(el("MuiButtonBase-root MuiIconButton-root"))?.name).toBe("IconButton");
});

test("MUI X trees, charts, gauges and date-picker parts are not components", () => {
  for (const name of [
    "RichTreeView",
    "SimpleTreeView",
    "TreeItem",
    "TreeItem2",
    "LineChart",
    "BarChart",
    "PieChart",
    "ScatterChart",
    "SparkLineChart",
    "Gauge",
    "DateCalendar",
    "DayCalendar",
    "PickersDay",
    "PickersLayout",
    "ChartsAxis",
    "DataGridPro",
  ]) {
    expect(isMuiComponentName(name)).toBe(false);
    expect(muiComponent(el(`Mui${name}-root`))).toBeNull();
  }
  for (const name of ["Button", "Card", "Chip", "Paper", "Tab"]) {
    expect(isMuiComponentName(name)).toBe(true);
  }
});

test("mui is registered with its id and label", () => {
  expect(mui.id).toBe("mui");
  expect(mui.label).toBe("MUI");
  expect(mui.component).toBe(muiComponent);
});

test("mui.detect needs three elements with a Mui<Name>-root class", () => {
  expect(mui.detect(page('<div class="MuiButton-root"></div>'))).toBe(false);
  expect(
    mui.detect(
      page('<i class="MuiButton-root"></i><i class="MuiChip-root"></i><i class="MuiCard-root"></i>')
    )
  ).toBe(true);
});
