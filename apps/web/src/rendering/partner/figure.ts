import { styles, type Appearance } from "@table-tennis/game";
import { Color, Mesh, MeshStandardMaterial, SkinnedMesh, type Object3D } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

import { joint } from "./limb";
import { hairColors, irises, kits, tones } from "./palette";

type Body = Appearance["body"];
const original = { Male: "Parted", Female: "Buns" } as const;

// The fitted studies have different bone lengths. Each contains the same
// six motions. Hairstyles are rigid attachments in Head's local space.
export async function loadFigure(body: Body, cut: Appearance["hair"] | "All" | "Preview"): Promise<
  GLTF
> {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const url = body === "Male"
    ? new URL("./partner.glb", import.meta.url)
    : new URL("./partner-female.glb", import.meta.url);
  const loader = new GLTFLoader();
  // The original haircut ships in each GLB. Skip the extra pack on court
  // when possible. A missing cosmetic must never hide an opponent.
  const extra = cut === original[body]
    ? undefined
    : loader
      .loadAsync(new URL("./hair.glb", import.meta.url).href)
      .catch((error: unknown) => {
        // The editor must show the exact draft or switch to its portrait.
        if (cut === "Preview")
          throw error;
        return undefined;
      });
  const [figure, cuts] = await Promise.all([loader.loadAsync(url.href), extra]);
  fitHair(figure.scene, cuts?.scene, body);
  return figure;
}

export function fitHair(model: Object3D, cuts: Object3D | undefined, body: Body): void {
  const male = body === "Male";
  const natural = joint(model, male ? "Hair_SimpleParted" : "Hair_Buns");
  natural.name = original[body];
  if (!cuts)
    return;
  const head = joint(model, "Head");
  const crop = joint(cuts, male ? "Crop" : "CropF");
  crop.name = "Crop";
  const other = joint(cuts, male ? "Buns" : "Parted");
  const bob = joint(cuts, "Bob");
  if (!male) {
    // The parted cut comes from the narrower, shallower skull.
    other.scale.set(1.045, 1.045, 1.08);
    other.position.set(0, 0.006, -0.006);
  }
  head.add(crop, other, bob);
}

// Colour only the iris ring in the shared eye map. Leave the sclera,
// catchlights and pupil untouched. Updating this uniform never recompiles.
function tintIris(material: MeshStandardMaterial, color: Color): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.iris = { value: color };
    shader.fragmentShader = "uniform vec3 iris;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      #ifdef USE_MAP
        float radius = length(vMapUv - vec2(.497, .5));
        float ring = smoothstep(.032, .046, radius) * (1. - smoothstep(.092, .106, radius));
        float mask = ring * (1. - smoothstep(.32, .62, diffuseColor.g));
        float value = clamp(.13 + diffuseColor.r * 3.2, .14, 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, iris * value, mask);
      #endif`,
      );
  };
}

interface Outfit {
  materials: MeshStandardMaterial[];
  change(look: Appearance): void;
}

// Cloned team actors can share geometry and maps. Colours and visibility
// belong to one actor, including the transparent near doubles player.
export function outfit(model: Object3D, near = false): Outfit {
  const materials = new Map<string, MeshStandardMaterial>();
  const iris = new Color();
  function dress(source: MeshStandardMaterial): MeshStandardMaterial {
    const shared = materials.get(source.name);
    if (shared)
      return shared;
    const material = source.clone();
    if (source.name === "Eyes")
      tintIris(material, iris);
    if (near) {
      material.transparent = true;
      material.forceSinglePass = true;
    }
    materials.set(source.name, material);
    return material;
  }
  model.traverse((part) => {
    if (!(part instanceof Mesh))
      return;
    if (part instanceof SkinnedMesh)
      part.frustumCulled = false;
    part.material = Array.isArray(part.material) ? part.material.map(dress) : dress(part.material);
  });
  const hair = styles.hair.flatMap((name) => {
    const part = model.getObjectByName(name);
    return part ? [part] : [];
  });
  return {
    materials: [...materials.values()],
    change(look) {
      // Use the fitted undercut along the nape under the swept top.
      const undercut = look.body === "Female" && look.hair === "Parted";
      for (const cut of hair)
        cut.visible = hair.length === 1 ||
          cut.name === look.hair ||
          undercut && cut.name === "Crop";
      const [, r, g, b] = tones[look.skin];
      materials.get("Complexion")?.color.setRGB(r, g, b);
      materials.get("Hair")?.color.set(hairColors[look.shade]);
      materials.get("Brows")?.color.set(hairColors[look.shade]).multiplyScalar(0.52);
      iris.set(irises[look.eyes]);
      for (const [name, hex] of Object.entries(kits[look.kit]))
        materials.get(name)?.color.set(hex);
    },
  };
}
