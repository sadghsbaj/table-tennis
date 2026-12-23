"""Publish the visible objects in the open Blender file to Vite's review page."""

from pathlib import Path
from tempfile import TemporaryDirectory

import bpy


def publish():
    if not bpy.data.filepath:
        raise ValueError("Open a saved .blend file before exporting")
    meshes = [obj for obj in bpy.context.visible_objects if obj.type == "MESH"]
    if not meshes:
        raise ValueError("No visible mesh to review")

    # Bake bevels on props. Preserve the topology used for skinning and morphs.
    static = all(obj.find_armature() is None and not obj.data.shape_keys for obj in meshes)
    folder = Path(__file__).resolve().parents[2] / "apps/web/review/exports"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / Path(bpy.data.filepath).with_suffix(".glb").name

    # Vite watches only top-level files. Publish a complete GLB in one rename.
    with TemporaryDirectory(dir=folder) as temp:
        draft = Path(temp) / target.name
        result = bpy.ops.export_scene.gltf(
            filepath=str(draft),
            export_format="GLB",
            use_visible=True,
            export_apply=static,
            export_yup=True,
            export_skins=True,
            export_animations=True,
            export_cameras=False,
            export_lights=False,
        )
        if "FINISHED" not in result:
            raise RuntimeError(f"Export failed: {result}")
        draft.replace(target)
    print(f"Review ready: {target.name}")


if __name__ == "__main__":
    publish()
