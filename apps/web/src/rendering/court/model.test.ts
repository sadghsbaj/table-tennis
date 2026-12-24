import { BoxGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Texture } from "three";
import { expect, test, vi } from "vitest";

import { disposeModel } from "./model";

test("dispose all material slots and release shared texture maps once", () => {
  const map = new Texture();
  const normalMap = new Texture();
  const first = new MeshStandardMaterial({ map, normalMap });
  const second = new MeshStandardMaterial({ normalMap });
  const mesh = new Mesh(new BoxGeometry(), [first, second]);
  const disposals = [map, normalMap, first, second].map(
    (resource) => vi.spyOn(resource, "dispose"),
  );
  disposeModel(mesh);
  for (const dispose of disposals)
    expect(dispose).toHaveBeenCalledOnce();
});

test("release the instance buffer used by flight markers along with the mesh", () => {
  const markers = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 12);
  const dispose = vi.spyOn(markers, "dispose");
  disposeModel(markers);
  expect(dispose).toHaveBeenCalledOnce();
});
