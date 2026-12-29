import json
import os
import struct
from pathlib import Path

import unreal


def load_level(subsystem, path):
    if not subsystem.load_level(path):
        raise RuntimeError(f"Could not load {path}")


def export_depth(config, target):
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    editor = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    load_level(levels, config["layer"])
    corners = [
        actor.get_actor_location()
        for actor in actors.get_all_level_actors()
        if "maptexturecorner" in (actor.get_actor_label() + actor.get_name()).lower()
    ]
    if len(corners) != 2:
        raise RuntimeError(f"Expected two minimap corners, got {len(corners)}")
    ox = min(point.x for point in corners)
    oy = min(point.y for point in corners)
    width = max(point.x for point in corners) - ox
    height = max(point.y for point in corners) - oy
    if abs(width / 100 - config["width"]) > 3 or abs(height / 100 - config["height"]) > 3:
        raise RuntimeError(f"Unexpected minimap dimensions {width / 100} × {height / 100}")

    load_level(levels, config["water"])
    oceans = [
        actor.get_actor_location().z
        for actor in actors.get_all_level_actors()
        if actor.get_class().get_name().startswith(("BP_Ocean", "BP_WaterBody"))
    ]
    if len(oceans) != 1:
        raise RuntimeError(f"Expected one water plane, got {oceans}")
    level = oceans[0]
    load_level(levels, config["terrain"])
    world = editor.get_editor_world()
    step = config.get("step", 800)
    cols = (config["width"] * 100 + step - 1) // step + 1
    rows = (config["height"] * 100 + step - 1) // step + 1
    data = bytearray()
    hits = 0
    wet = 0
    for row in range(rows):
        y = oy + row * step
        for col in range(cols):
            x = ox + col * step
            hit = unreal.SystemLibrary.line_trace_single(
                world, unreal.Vector(x, y, 100000), unreal.Vector(x, y, -100000),
                unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, False, [],
                unreal.DrawDebugTrace.NONE, True,
            )
            depth = 32767
            if hit:
                fields = hit.to_tuple()
                if fields[0]:
                    depth = max(-32767, min(32766, round(level - fields[4].z)))
                    hits += 1
                    wet += depth > 0
            data.extend(struct.pack("<h", depth))

    if hits < cols * rows * 0.7 or wet < 32 or hits - wet < 32:
        raise RuntimeError(f"Unusable terrain coverage: {hits} hits, {wet} wet, {cols * rows} total")
    with target.open("wb") as output:
        output.write(struct.pack("<fffHHf", 0, 0, step / 100, cols, rows, level / 100))
        output.write(data)
    unreal.log(f"SQP {target.stem}: water z={level}; {hits} hits, {wet} wet / {cols * rows}")
    unreal.SystemLibrary.collect_garbage()


def main():
    directory = Path(os.environ["SQUAD_NAV_EXPORT_DIR"])
    directory.mkdir(parents=True, exist_ok=True)
    config_path = Path(__file__).with_name("navigation-depth-maps.json")
    configs = json.loads(config_path.read_text(encoding="utf-8"))
    for key in os.environ["SQUAD_NAV_MAPS"].split(","):
        try:
            export_depth(configs[key], directory / f"{key}-depth.bin")
        except Exception as error:
            unreal.log_warning(f"SQP {key}: {error}")


main()
