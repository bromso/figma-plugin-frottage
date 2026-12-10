import { expect, test } from "bun:test";
import { CHAKRA_CODE } from "../chakra/classes";
import { chakraCodeProps } from "../chakra/props";

test("v3 Button: recipe props, colorPalette as color, style props ignored", () => {
  expect(
    chakraCodeProps("Button", "Button", {
      variant: "ghost",
      size: "sm",
      colorPalette: "gray",
      px: 2,
      color: "fg.muted",
    })
  ).toEqual({ variant: "ghost", size: "sm", color: "gray" });
});

test("v2 Button: colorScheme as color, defaults fill the rest", () => {
  expect(chakraCodeProps("Button", "Button", { colorScheme: "teal" })).toEqual({
    variant: "solid",
    size: "md",
    color: "teal",
  });
  expect(chakraCodeProps("Button", "Button", { colorScheme: "blackAlpha" })?.color).toBe(
    "blackAlpha"
  );
});

test("colorPalette wins over colorScheme", () => {
  expect(
    chakraCodeProps("Badge", "Badge", { colorPalette: "red", colorScheme: "teal" })?.color
  ).toBe("red");
});

test("a set value that is not a plain name leaves its key out, not defaulted", () => {
  expect(chakraCodeProps("Button", "Button", { colorPalette: "fg.muted" })).toEqual({
    variant: "solid",
    size: "md",
  });
  expect(chakraCodeProps("Spinner", "Spinner", { size: "a".repeat(25) })).toEqual({});
  expect(chakraCodeProps("Spinner", "Spinner", { size: "a".repeat(24) })).toEqual({
    size: "a".repeat(24),
  });
  expect(chakraCodeProps("Spinner", "Spinner", { size: 3 })).toEqual({});
});

test("a responsive value leaves its key out; other keys still default", () => {
  expect(chakraCodeProps("Button", "Button", { size: { base: "sm", md: "lg" } })).toEqual({
    variant: "solid",
    color: "gray",
  });
});

test("a rejected colorPalette does not fall back to colorScheme", () => {
  expect(
    chakraCodeProps("Button", "Button", { colorPalette: "fg.muted", colorScheme: "teal" })
  ).toEqual({ variant: "solid", size: "md" });
});

test("colorScheme is read when colorPalette is unset", () => {
  expect(
    chakraCodeProps("Button", "Button", { colorPalette: undefined, colorScheme: "teal" })?.color
  ).toBe("teal");
});

test("status, shape and orientation are read", () => {
  expect(
    chakraCodeProps("Alert", "AlertRoot", { status: "error", shape: "x", orientation: "y" })
  ).toEqual({ status: "error", variant: "subtle", shape: "x", orientation: "y" });
});

test("only the row's own fibers are accepted", () => {
  expect(chakraCodeProps("Card", "CardClassNameContext", {})).toBeUndefined();
  expect(chakraCodeProps("Card", "CardRoot", {})).toEqual({ size: "md" });
  expect(chakraCodeProps("Card", "Card", {})).toEqual({ size: "md" });
  // A spinner inside a Button must not take the Button's props.
  expect(chakraCodeProps("Spinner", "Button", { size: "lg" })).toBeUndefined();
  expect(chakraCodeProps("Nope", "Button", {})).toBeUndefined();
  expect(chakraCodeProps("constructor", "Button", {})).toBeUndefined();
});

test("a row with no code list accepts no fiber", () => {
  for (const fiber of ["MenuItem", "MenuRoot", "Menu", "Button"]) {
    expect(chakraCodeProps("MenuItem", fiber, {})).toBeUndefined();
  }
});

test("an accepted fiber with nothing to read and no defaults gives {}", () => {
  expect(chakraCodeProps("Link", "Link", {})).toEqual({});
});

test("a props object that throws gives undefined", () => {
  const bad = new Proxy(
    {},
    {
      get() {
        throw new Error("no");
      },
    }
  );
  expect(chakraCodeProps("Button", "Button", bad)).toBeUndefined();
});

test("documented defaults, pinned (v3 recipe and v2 theme agree)", () => {
  const defaults = Object.fromEntries(
    Object.entries(CHAKRA_CODE).map(([name, c]) => [name, c.defaults])
  );
  expect(defaults).toEqual({
    Button: { variant: "solid", size: "md", color: "gray" },
    Badge: { variant: "subtle", color: "gray" },
    Tag: { size: "md", color: "gray" },
    Alert: { status: "info", variant: "subtle" },
    Card: { size: "md" },
    Avatar: { size: "md" },
    Input: { size: "md", variant: "outline" },
    Textarea: { size: "md", variant: "outline" },
    Select: { size: "md", variant: "outline" },
    SelectTrigger: { size: "md", variant: "outline" },
    Checkbox: { size: "md" },
    Radio: { size: "md" },
    Switch: { size: "md" },
    Tab: { size: "md", variant: "line" },
    SegmentItem: { size: "md" },
    MenuItem: {},
    AccordionItem: {},
    Progress: { size: "md" },
    Spinner: { size: "md" },
    BreadcrumbItem: {},
    Link: {},
  });
});
