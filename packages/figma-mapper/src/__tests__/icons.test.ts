import { describe, expect, test } from "bun:test";
import { iconKeys } from "../icons";
import type { PlanOp } from "../plan";

const main = (key: string, extra: Record<string, unknown> = {}): PlanOp =>
  ({
    op: "frame",
    id: `${key}/n`,
    parent: null,
    name: key,
    component: { key, name: key, ...extra },
  }) as unknown as PlanOp;
const child = (id: string, parent: string, op: string): PlanOp =>
  ({ op, id, parent, name: id }) as unknown as PlanOp;

describe("iconKeys", () => {
  test("a swap property's default is an icon; the main that has it isn't", () => {
    const ops = [
      main("component:Button", {
        properties: [
          { type: "INSTANCE_SWAP", name: "Icon", path: [0], default: "component:Icon/arrow" },
        ],
      }),
      child("b-t", "component:Button/n", "text"),
    ];
    const icons = iconKeys(ops);
    expect(icons.has("component:Icon/arrow")).toBe(true);
    expect(icons.has("component:Button")).toBe(false);
  });

  test("an instance's swap override and Icon value are icons", () => {
    const ops = [
      {
        op: "instance",
        id: "i",
        parent: "root",
        name: "i",
        key: "component:Button",
        overrides: [{ path: [0], kind: "swap", key: "component:Icon/x" }],
        properties: { Icon: "component:Icon/y", Label: "Go" },
      } as unknown as PlanOp,
    ];
    expect([...iconKeys(ops)].sort()).toEqual(["component:Icon/x", "component:Icon/y"]);
  });

  test("a main whose only layer is one vector is an icon; one with text too is not", () => {
    const ops = [
      main("component:Star"),
      child("s", "component:Star/n", "svg"),
      main("component:Badge"),
      child("v", "component:Badge/n", "svg"),
      child("t", "component:Badge/n", "text"),
    ];
    const icons = iconKeys(ops);
    expect(icons.has("component:Star")).toBe(true);
    expect(icons.has("component:Badge")).toBe(false);
  });
});
