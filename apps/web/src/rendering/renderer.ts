import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";

export interface PreviewRenderer {
  resize(width: number, height: number, pixelRatio: number): void;
  render(): void;
  dispose(): void;
}

interface Viewport {
  width: number;
  height: number;
  aspect: number;
}

export function viewport(width: number, height: number, pixelRatio: number): Viewport | null {
  if (width <= 0 || height <= 0)
    return null;
  const scale = Math.min(pixelRatio, 2);
  return {
    aspect: width / height,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

// The front of a Three.js sphere sits at one quarter of its UV width.
function ballStamp(): CanvasTexture | null {
  const surface = document.createElement("canvas");
  surface.width = 1024;
  surface.height = 512;
  const ink = surface.getContext("2d");
  if (!ink)
    return null;
  ink.fillStyle = "white";
  ink.fillRect(0, 0, surface.width, surface.height);
  ink.textAlign = "center";
  ink.fillStyle = "#573932";
  ink.font = "bold 18px sans-serif";
  ink.fillText("★ ★ ★", 256, 249);
  ink.font = "italic 900 29px sans-serif";
  ink.fillText("40+", 256, 280);
  const texture = new CanvasTexture(surface);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createRenderer(canvas: HTMLCanvasElement): PreviewRenderer | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context)
    return null;

  const resources: { dispose(): void }[] = [];
  function dispose(): void {
    while (resources.length)
      resources.pop()?.dispose();
  }

  try {
    const renderer = new WebGLRenderer({ canvas, context, alpha: true });
    resources.push(renderer);
    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, 0.1, 20);
    camera.position.z = 4;
    const geometry = new SphereGeometry(1, 80, 48);
    resources.push(geometry);
    const stamp = ballStamp();
    if (stamp)
      resources.push(stamp);
    const material = new MeshStandardMaterial({ color: 0xff912e, roughness: 0.48, map: stamp });
    resources.push(material);

    const ball = new Mesh(geometry, material);
    ball.rotation.set(-0.15, 0.24, -0.24);
    const key = new DirectionalLight(0xfff3d9, 3.8);
    key.position.set(-3, 5, 3);
    const rim = new DirectionalLight(0xffe6aa, 3);
    rim.position.set(3, 2, -3);
    scene.add(ball, key, rim, new HemisphereLight(0xfff5e1, 0xe18054, 1.5));

    let ready = false;
    return {
      resize(width, height, pixelRatio) {
        if (!resources.length)
          return;
        const size = viewport(width, height, pixelRatio);
        ready = size !== null;
        if (!size)
          return;
        camera.aspect = size.aspect;
        // Keep the sphere inside the shorter axis, including portrait layouts.
        camera.zoom = Math.min(1, size.aspect);
        camera.updateProjectionMatrix();
        renderer.setSize(size.width, size.height, false);
      },
      render() {
        if (ready && resources.length)
          renderer.render(scene, camera);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
