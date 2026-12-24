"""Export the live rally rig from the local 009 motion study. See plan 009."""

from pathlib import Path

import bpy


def export():
    directory = Path(__file__).resolve().parents[2] / "apps/web/src/rendering/partner"
    target = directory / "partner.glb"
    temporary = directory / ".partner.export.glb"
    # The simulation supplies the only ball and paddle. Keep the empty
    # paddle node as the original shakehand grip relative to hand_r.
    paddle = bpy.data.objects["Paddle"]
    for obj in [*paddle.children_recursive, bpy.data.objects["Contact ball"]]:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    keep = {"03", "04", "07", "08", "16", "17"}
    for owner in [bpy.data.objects["Armature"], *bpy.data.shape_keys]:
        animation = owner.animation_data
        if not animation:
            continue
        animation.action = None
        for track in list(animation.nla_tracks):
            if track.name[:2] not in keep:
                animation.nla_tracks.remove(track)
    for action in list(bpy.data.actions):
        if action.name[:2] not in keep:
            bpy.data.actions.remove(action)

    result = bpy.ops.export_scene.gltf(
        filepath=str(temporary),
        export_format="GLB",
        use_visible=True,
        export_yup=True,
        export_skins=True,
        export_animations=True,
        export_frame_step=2,
        export_cameras=False,
        export_lights=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError(result)
    temporary.replace(target)


if __name__ == "__main__":
    export()
