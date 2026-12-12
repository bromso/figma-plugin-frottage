import { describe, expect, test } from "bun:test";
import { CHAKRA_CODE } from "../chakra/classes";
import { chakraCodeProps as codeProps } from "../chakra/props";

type Fiber = { name: string; props: object };
// One fiber: the element's own.
const chakraCodeProps = (name: string, fiberName: string, props: object) =>
  codeProps(name, [{ name: fiberName, props }]);
const fibers = (...list: [string, object][]): Fiber[] =>
  list.map(([name, props]) => ({ name, props }));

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
    Button: { variant: "solid", size: "md" },
    Badge: { variant: "subtle" },
    Tag: { size: "md" },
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

describe("props a group passes down", () => {
  const group = ["ButtonGroup", { variant: "outline", size: "sm", colorScheme: "teal" }] as [
    string,
    object,
  ];

  test("a Button under a ButtonGroup takes the group's variant, size and colour", () => {
    expect(codeProps("Button", fibers(["Button", {}], ["Wrap", {}], group))).toEqual({
      variant: "outline",
      size: "sm",
      color: "teal",
    });
  });

  test("the Button's own value wins over the group's", () => {
    expect(codeProps("Button", fibers(["Button", { variant: "ghost" }], group))).toEqual({
      variant: "ghost",
      size: "sm",
      color: "teal",
    });
  });

  test("v3 Group passes down too; the nearest group with the key wins", () => {
    expect(
      codeProps(
        "Button",
        fibers(
          ["Button", {}],
          ["Group", { colorPalette: "red" }],
          ["ButtonGroup", { size: "lg", colorPalette: "blue" }]
        )
      )
    ).toEqual({ variant: "solid", size: "lg", color: "red" });
  });

  test("a Button alone: variant and size defaults, no colour", () => {
    expect(codeProps("Button", fibers(["Button", {}]))).toEqual({ variant: "solid", size: "md" });
  });

  test("a group above is read only above the own fiber", () => {
    expect(codeProps("Button", fibers(group, ["Button", {}]))).toEqual({
      variant: "solid",
      size: "md",
    });
  });

  test("v2 Checkbox under a CheckboxGroup takes its colour", () => {
    expect(
      codeProps("Checkbox", fibers(["Checkbox", {}], ["CheckboxGroup", { colorScheme: "green" }]))
    ).toEqual({ size: "md", color: "green" });
  });

  test("v2 Radio under a RadioGroup takes its size; v3 RadioGroupRoot is still the own fiber", () => {
    expect(codeProps("Radio", fibers(["Radio", {}], ["RadioGroup", { size: "lg" }]))).toEqual({
      size: "lg",
    });
    expect(
      codeProps("Radio", fibers(["RadioGroupItem", {}], ["RadioGroupRoot", { size: "sm" }]))
    ).toEqual({ size: "sm" });
  });

  test("a group's rejected value leaves the key out, with no default", () => {
    expect(
      codeProps("Button", fibers(["Button", {}], ["ButtonGroup", { size: { base: "sm" } }]))
    ).toEqual({ variant: "solid" });
  });

  test("a row with no groups reads no group", () => {
    expect(codeProps("Badge", fibers(["Badge", {}], ["ButtonGroup", { variant: "x" }]))).toEqual({
      variant: "subtle",
    });
  });

  test("status, shape and orientation come from the own fiber only", () => {
    expect(
      codeProps("Button", fibers(["Button", {}], ["ButtonGroup", { orientation: "vertical" }]))
    ).toEqual({ variant: "solid", size: "md" });
  });

  test("the nearest fiber in the code list is the own fiber", () => {
    expect(
      codeProps("Card", fibers(["Spinner", { size: "xl" }], ["CardRoot", { size: "sm" }]))
    ).toEqual({ size: "sm" });
    expect(codeProps("Card", fibers(["Wrap", {}]))).toBeUndefined();
    expect(codeProps("Card", [])).toBeUndefined();
  });
});

describe("Ark's inner root and Chakra's outer one", () => {
  // Measured on chakra-ui.com (v3): Chakra's root strips its recipe props before Ark's root of
  // the same name, one `chakra(TabsRoot)` pass-through below it.
  test("a Tab reads the outer TabsRoot past Ark's inner one", () => {
    expect(
      codeProps(
        "Tab",
        fibers(
          ["TabTrigger", {}],
          ["TabsTrigger", {}],
          ["TabList", {}],
          ["TabsList", {}],
          ["TabsRoot", { orientation: "horizontal" }],
          ["TabsRoot", { variant: "subtle", size: "sm" }]
        )
      )
    ).toEqual({ variant: "subtle", size: "sm", orientation: "horizontal" });
  });

  test("a v3 Checkbox reads the outer CheckboxRoot", () => {
    expect(
      codeProps(
        "Checkbox",
        fibers(["CheckboxRoot", {}], ["CheckboxRoot", { variant: "outline", colorPalette: "gray" }])
      )
    ).toEqual({ variant: "outline", size: "md", color: "gray" });
  });

  test("the run ends at the first named fiber outside the code list", () => {
    expect(
      codeProps(
        "Tab",
        fibers(
          ["TabsRoot", {}],
          ["TabsRoot", {}],
          ["TabContent", {}],
          ["TabsRoot", { variant: "enclosed" }]
        )
      )
    ).toEqual({ variant: "line", size: "md" });
  });

  test("a group is read above the whole run", () => {
    expect(
      codeProps(
        "Checkbox",
        fibers(
          ["CheckboxRoot", {}],
          ["CheckboxRoot", { size: "lg" }],
          ["CheckboxGroup", { size: "sm", colorPalette: "green" }]
        )
      )
    ).toEqual({ size: "lg", color: "green" });
  });
});
