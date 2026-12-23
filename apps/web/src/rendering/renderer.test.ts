import { TABLE } from "@table-tennis/game";
import { CanvasTexture, MeshStandardMaterial, SphereGeometry } from "three";
import { afterEach, expect, test, vi } from "vitest";

import { createRenderer, viewport } from "./renderer";

const gpu = vi.hoisted(
  () => ({
    setSize: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  }),
);

vi.mock(
  "three",
  async () => ({
    ...await vi.importActual<typeof import("three")>("three"),
    WebGLRenderer: class {
      setSize = gpu.setSize;
      render = gpu.render;
      dispose = gpu.dispose;
    },
  }),
);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("uses CSS aspect and caps the drawing buffer at twice the CSS size", () => {
  expect(viewport(640, 320, 3)).toEqual({ width: 1280, height: 640, aspect: 2 });
  expect(viewport(320, 640, 1.5)).toEqual({ width: 480, height: 960, aspect: 0.5 });
  expect(viewport(0, 100, 1)).toBeNull();
  expect(viewport(100, 0, 1)).toBeNull();
});

const canvas = { getContext: () => ({}) } as unknown as HTMLCanvasElement;

test("skips empty frames and releases each resource exactly once", () => {
  const ink = {
    fillRect: vi.fn(),
    fillText: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ink }) });
  const geometry = vi.spyOn(SphereGeometry.prototype, "dispose");
  const material = vi.spyOn(MeshStandardMaterial.prototype, "dispose");
  const texture = vi.spyOn(CanvasTexture.prototype, "dispose");
  const preview = createRenderer(canvas);
  if (!preview)
    throw new Error("Missing renderer");
  preview.resize(300, 600, 2);
  preview.render(TABLE.width / 2);
  expect(gpu.setSize).toHaveBeenCalledWith(600, 1200, false);
  expect(gpu.render).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ right: 2.15, top: 4.3 }),
  );
  const scene = gpu.render.mock.calls[0]?.[0];
  const centerX = scene.children[0].position.x;
  expect(centerX + 1).toBeLessThan(2.15);
  expect(centerX).toBeGreaterThan(0);
  preview.resize(0, 0, 1);
  preview.render(TABLE.width / 2);
  preview.dispose();
  preview.dispose();
  preview.resize(640, 320, 1);
  preview.render(TABLE.width / 2);
  expect(gpu.setSize).toHaveBeenCalledTimes(1);
  expect(gpu.render).toHaveBeenCalledTimes(1);
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  expect(texture).toHaveBeenCalledTimes(2);
  expect(gpu.dispose).toHaveBeenCalledTimes(1);
});

test("releases the geometry and renderer if creating the stamp fails", () => {
  const geometry = vi.spyOn(SphereGeometry.prototype, "dispose");
  vi.stubGlobal(
    "document",
    {
      createElement() {
        throw new Error("Stamp failed");
      },
    },
  );
  expect(() => createRenderer(canvas)).toThrow("Stamp failed");
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(gpu.dispose).toHaveBeenCalledTimes(1);
});
