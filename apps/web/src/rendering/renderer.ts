import { TABLE } from "@table-tennis/game";
import {
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";

export interface PreviewRenderer {
  resize(width: number, height: number, pixelRatio: number): void;
  render(xMeters: number): void;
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

interface Disposable {
  dispose(): void;
}

function addShadow(group: Group, resources: Disposable[]): void {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 128;
  const ink = surface.getContext("2d");
  if (!ink)
    return;
  const gradient = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.48)");
  gradient.addColorStop(1, "transparent");
  ink.fillStyle = gradient;
  ink.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(surface);
  resources.push(map);
  const geometry = new PlaneGeometry(1.7, 0.2);
  resources.push(geometry);
  const material = new MeshBasicMaterial({ map, transparent: true });
  resources.push(material);
  const shadow = new Mesh(geometry, material);
  shadow.position.y = -1.12;
  group.add(shadow);
}

export function createRenderer(canvas: HTMLCanvasElement): PreviewRenderer | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context)
    return null;

  const resources: Disposable[] = [];
  function dispose(): void {
    while (resources.length)
      resources.pop()?.dispose();
  }

  try {
    const renderer = new WebGLRenderer({ canvas, context, alpha: true });
    resources.push(renderer);
    const scene = new Scene();
    // Keep the preview ball round even at the edges of a wide canvas.
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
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
    const group = new Group();
    group.add(ball);
    addShadow(group, resources);
    const key = new DirectionalLight(0xfff3d9, 3.8);
    key.position.set(-3, 5, 3);
    const rim = new DirectionalLight(0xffe6aa, 3);
    rim.position.set(3, 2, -3);
    scene.add(group, key, rim, new HemisphereLight(0xfff5e1, 0xe18054, 1.5));

    let travel = 0;
    return {
      resize(width, height, pixelRatio) {
        if (!resources.length)
          return;
        const size = viewport(width, height, pixelRatio);
        if (!size) {
          travel = 0;
          return;
        }
        // Reserve room for horizontal motion on narrow screens.
        const halfWidth = Math.max(2.15, 1.28 * size.aspect);
        travel = halfWidth - 1.1;
        camera.left = -halfWidth;
        camera.right = halfWidth;
        camera.top = halfWidth / size.aspect;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        renderer.setSize(size.width, size.height, false);
      },
      render(xMeters) {
        if (!travel || !resources.length)
          return;
        // Only this close-up maps the real table width to the available screen space.
        group.position.x = xMeters / (TABLE.width / 2) * travel;
        renderer.render(scene, camera);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
