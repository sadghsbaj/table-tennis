import { BALL, TABLE } from "@table-tennis/game";
import { Box3, CanvasTexture, Group, InstancedMesh, Matrix4, Mesh, Vector3 } from "three";
import { afterEach, expect, test, vi } from "vitest";

import { contactShadow } from "./contact-shadow";
import { disposeModel } from "./model";
import { createNetMotion } from "./net-motion";
import { createTable, createTableParts } from "./table";
import { traceFlight } from "./trajectory";

function model(build = createTable): Group {
  const brush = {
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    scale: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => brush }) });
  return build();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("the moving shadow tightens at the bounce and clips to the corner", () => {
  const brush = {
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => brush }) });
  const group = new Group();
  const update = contactShadow(group, 0.08, 0.08, BALL.radius);
  const [deck, floor] = group.children;
  if (!deck || !floor)
    throw new Error("Missing shadow surfaces");
  const position = new Vector3(0, TABLE.height + BALL.radius + 0.3, 0);
  update(position);
  expect(deck.scale.x).toBeGreaterThan(0.08);
  expect(floor.visible).toBe(false);
  position.y = TABLE.height + BALL.radius;
  update(position);
  expect(deck.scale.x).toBeCloseTo(0.08);
  position.set(TABLE.width / 2, position.y, TABLE.length / 2);
  update(position);
  const bounds = new Box3().setFromObject(deck);
  expect(bounds.max.x).toBeCloseTo(position.x);
  expect(bounds.max.z).toBeCloseTo(position.z);
  expect(deck.scale.x).toBeCloseTo(0.04);
  position.z += 0.1;
  update(position);
  expect(deck.visible).toBe(false);
  expect(floor.visible).toBe(true);
  expect(floor.position.y).toBeCloseTo(0);
  disposeModel(group);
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
  // Only the playing lines and net use canvas textures.
  expect(texture).toHaveBeenCalledTimes(2);
  expect(new Set(texture.mock.contexts).size).toBe(2);
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
});

test("the rendered supports share draw calls without moving any of the four braces", () => {
  const original = model(createTableParts);
  original.updateMatrixWorld();
  const table = model();
  const braces = table.getObjectByName("Brace");
  if (!(braces instanceof InstancedMesh))
    throw new Error("Missing batched braces");
  expect(braces.count).toBe(4);
  const matrix = new Matrix4();
  original
    .getObjectsByProperty("name", "Brace")
    .forEach((part, index) => {
      braces.getMatrixAt(index, matrix);
      matrix.elements.forEach(
        (value, i) => expect(value).toBeCloseTo(part.matrixWorld.elements[i] ?? NaN, 6),
      );
    });
  disposeModel(original);
  disposeModel(table);
});

test("all four diagonal braces connect the upright to a mount on the apron", () => {
  const table = model(createTableParts);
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

test(
  "a net hit moves the tape and mesh together, with fixed ends and repeatable scrubbing",
  () => {
    const table = model();
    const animate = createNetMotion(table);
    const path = traceFlight(
      { kind: "shot", speed: 4, angle: 15, topspin: 10, sidespin: 0 },
      "air",
      true,
    );
    if (!path.impact)
      throw new Error("Missing net hit");
    const time = path.impact.time;
    for (const name of ["Net", "Net tape"]) {
      const part = table.getObjectByName(name);
      if (!(part instanceof Mesh))
        throw new Error("Missing " + name);
      const positions = part.geometry.getAttribute("position");
      let centre = 0;
      for (let i = 0; i < positions.count; i++) {
        if (Math.abs(positions.getX(i)) < 0.001 && positions.getY(i) > 0) {
          centre = i;
          break;
        }
      }
      const before = positions.getZ(centre);
      const end = positions.getZ(0);
      animate(path, time + 0.018);
      const bent = positions.getZ(centre);
      expect(bent).toBeLessThan(before - 0.01);
      expect(positions.getZ(0)).toBeCloseTo(end, 7);
      animate(path, 0);
      expect(positions.getZ(centre)).toBe(before);
      animate(path, time + 0.018);
      expect(positions.getZ(centre)).toBe(bent);
      animate(path, time + 0.3);
      expect(positions.getZ(centre)).toBe(before);
    }
    disposeModel(table);
  },
);
