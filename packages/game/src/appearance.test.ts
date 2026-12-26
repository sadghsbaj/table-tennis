import { expect, test } from "vitest";

import { decodeLook, defaultLook, encodeLook, styles, type Appearance } from "./appearance";

test("the v1 profile code keeps the order of the saved options", () => {
  const close: Appearance = {
    body: "Female",
    hair: "Buns",
    shade: "Copper",
    skin: "Sand",
    eyes: "Blue",
    kit: "Flame",
    paddle: "Jade",
  };
  expect(encodeLook(close)).toBe("v1-1322312");
  expect(decodeLook("v1-1322312")).toEqual(close);
  expect(encodeLook(defaultLook)).toBe("v1-0001000");
});

test("appearance fields are independent and every choice survives a reload", () => {
  for (const [field, values] of Object.entries(styles))
    for (const value of values) {
      const current = { ...defaultLook, [field]: value };
      expect(decodeLook(encodeLook(current))).toEqual(current);
    }
});

test("invalid or legacy data cannot select meshes or arbitrary materials", () => {
  for (const id of [
    null,
    45,
    {},
    ["v1-0001000"],
    "test-player",
    "v2-0001000",
    "v1-000100",
    "v1-2000000",
    "v1-0001004",
    "v1-00 0000",
    "v1-0001000-extra",
  ])
    expect(decodeLook(id)).toBeUndefined();
});
