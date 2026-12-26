"""Pack rigid head-local styles from the CC0 Quaternius Standard kit."""

from pathlib import Path

import bpy
from mathutils import Vector

WORK = Path("art/work")
SOURCE = WORK / "quaternius"
OUT = WORK / "player" / "hair.glb"


def style(file, name, base, material):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(
        filepath=str((SOURCE / f"Hair_{file}.gltf").resolve()),
        disable_bone_shape=True,
    )
    added = set(bpy.data.objects) - before
    mesh = next(obj for obj in added if obj.type == "MESH")
    rig = next(obj for obj in added if obj.type == "ARMATURE")
    head = rig.data.bones["Head"].matrix_local.inverted()
    mesh.parent = None
    mesh.modifiers.clear()
    mesh.vertex_groups.clear()
    mesh.data.materials.clear()
    mesh.data.materials.append(material)
    for layer in list(mesh.data.uv_layers):
        mesh.data.uv_layers.remove(layer)
    for vertex in mesh.data.vertices:
        x, y, z = vertex.co
        # The same proportion adjustment as the two fitted body studies.
        fitted = Vector((1.20 * x, .013 + (y - .013) * 1.18, base + (z - base) * 1.18))
        # glTF joint axes are local to the bone. Undo the Y-up conversion
        # here so each mesh plugs directly into Head without an extra rig.
        x, y, z = head @ fitted
        vertex.co = (x, -z, y)
    mesh.name = mesh.data.name = name
    for obj in added - {mesh}:
        bpy.data.objects.remove(obj, do_unlink=True)


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material = bpy.data.materials.new("Hair")
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (.035, .024, .027, 1)
    shader.inputs["Roughness"].default_value = .72
    material.use_backface_culling = True
    style("SimpleParted", "Parted", 1.6, material)
    style("Buns", "Buns", 1.55, material)
    style("Buzzed", "Crop", 1.6, material)
    style("BuzzedFemale", "CropF", 1.55, material)
    style("Long", "Bob", 1.55, material)
    OUT.parent.mkdir(exist_ok=True, parents=True)
    temporary = OUT.with_suffix(".export.glb")
    result = bpy.ops.export_scene.gltf(
        filepath=str(temporary.resolve()),
        export_format="GLB",
        export_animations=False,
        export_skins=False,
        export_texcoords=False,
        export_vertex_color="NONE",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError(result)
    temporary.replace(OUT)


if __name__ == "__main__":
    export()
