import os
import struct

import unreal


def load_level(subsystem, path):
    if not subsystem.load_level(path):
        raise RuntimeError(f"Could not load {path}")


def export_depth():
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    editor = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    load_level(levels, "/Al_Basrah/Maps/Gameplay_Layers/AlBasrah_AAS_v1")
    corners = [
        actor.get_actor_location()
        for actor in actors.get_all_level_actors()
        if "maptexturecorner" in (actor.get_actor_label() + actor.get_name()).lower()
    ]
    if len(corners) != 2:
        raise RuntimeError(f"Expected two minimap corners, got {len(corners)}")
    ox = min(point.x for point in corners)
    oy = min(point.y for point in corners)

    load_level(levels, "/Al_Basrah/Maps/Sublevels/130_Weather/L_130_AlBasrah_Ocean")
    level = next(
        actor.get_actor_location().z
        for actor in actors.get_all_level_actors()
        if actor.get_class().get_name() == "BP_Ocean_Squad_C"
    )
    load_level(levels, "/Al_Basrah/Maps/Sublevels/070_Landscape/L_070_Landscape_AlBasrah_01")
    world = editor.get_editor_world()
    step = 400
    x0, y0 = 244000, 0
    cols, rows = 201, 861
    data = bytearray()
    hits = 0
    for row in range(rows):
        y = oy + y0 + row * step
        for col in range(cols):
            x = ox + x0 + col * step
            hit = unreal.SystemLibrary.line_trace_single(
                world, unreal.Vector(x, y, 100000), unreal.Vector(x, y, -100000),
                unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, False, [],
                unreal.DrawDebugTrace.NONE, True,
            )
            depth = 32767
            if hit:
                ground = unreal.HitResult.break_hit_result(hit)[5].z
                depth = max(-32767, min(32766, round(level - ground)))
                hits += 1
            data.extend(struct.pack("<h", depth))

    if hits < cols * rows * 0.9:
        raise RuntimeError(f"Only {hits} terrain samples hit out of {cols * rows}")
    with open(os.environ["SQUAD_NAV_DEPTH_EXPORT"], "wb") as target:
        target.write(struct.pack("<fffHHf", x0 / 100, y0 / 100, step / 100, cols, rows, level / 100))
        target.write(data)


export_depth()
