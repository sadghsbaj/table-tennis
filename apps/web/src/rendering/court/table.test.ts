import { TABLE } from "@table-tennis/game";
import { Box3, CanvasTexture, Mesh, Vector3, type Group } from "three";
import { afterEach, expect, test, vi } from "vitest";

import { disposeModel } from "./model";
import { createTable } from "./table";

function model(): Group {
  const brush = {
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    strokeRect: vi.fn(),
    scale: vi.fn(),
    transform: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => brush }) });
  return createTable();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("deck, feet and net match the game coordinate system in metres", () => {
  const table = model();
  table.updateMatrixWorld();
  const top = table.getObjectByName("Playing surface");
  const net = table.getObjectByName("Net");
  if (!top || !net)
    throw new Error("Missing table components");
  const deck = new Box3().setFromObject(top);
  const size = deck.getSize(new Vector3());
  expect(size.x).toBeCloseTo(TABLE.width, 6);
  expect(size.z).toBeCloseTo(TABLE.length, 6);
  expect(deck.max.y).toBeCloseTo(TABLE.height, 6);
  const mesh = new Box3().setFromObject(net);
  expect(mesh.min.y).toBeCloseTo(TABLE.height, 6);
  expect(mesh.max.y).toBeCloseTo(TABLE.height + TABLE.netHeight, 6);
  expect(mesh.getCenter(new Vector3()).z).toBe(0);
  expect(mesh.max.x).toBeGreaterThan(deck.max.x);
  expect(new Box3().setFromObject(table).min.y).toBeCloseTo(0, 6);
  disposeModel(table);
});

test("shared table resources are released once across all cloned parts", () => {
  const table = model();
  const texture = vi.spyOn(CanvasTexture.prototype, "dispose");
  const net = table.getObjectByName("Net");
  if (!(net instanceof Mesh))
    throw new Error("Missing net mesh");
  const geometry = vi.spyOn(net.geometry, "dispose");
  const material = vi.spyOn(net.material, "dispose");
  table.add(net.clone());
  disposeModel(table);
  expect(texture).toHaveBeenCalledTimes(3);
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
});

test("all four diagonal braces connect the upright to a mount on the apron", () => {
  const table = model();
  table.updateMatrixWorld();
  const apron = table.getObjectByName("Apron");
  if (!apron)
    throw new Error("Missing apron");
  const frame = new Box3().setFromObject(apron);
  const braces = table.getObjectsByProperty("name", "Brace");
  expect(braces).toHaveLength(4);
  for (const brace of braces) {
    const upright = brace.parent?.getObjectByName("Upright");
    const mount = brace.parent?.getObjectByName("Brace mount");
    if (!upright || !mount || !(brace instanceof Mesh))
      throw new Error("Incomplete brace assembly");

    // Check both end centres, not the much larger bounds of the tilted beam.
    const local = new Box3().setFromBufferAttribute(brace.geometry.getAttribute("position"));
    const bottom = brace.localToWorld(new Vector3(0, local.min.y, 0));
    const top = brace.localToWorld(new Vector3(0, local.max.y, 0));
    const bracket = new Box3().setFromObject(mount);
    expect(new Box3().setFromObject(upright).containsPoint(bottom)).toBe(true);
    expect(bracket.containsPoint(top)).toBe(true);
    expect(frame.intersectsBox(bracket)).toBe(true);
  }
  disposeModel(table);
});
