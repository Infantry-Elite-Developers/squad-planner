import json
import os
import struct
from collections import Counter
from pathlib import Path

import unreal


def sample_materials(ox, oy, width, height, target, step=500):
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    cols = (width * 100 + step - 1) // step
    rows = (height * 100 + step - 1) // step
    material_codes = {}
    counts = Counter()
    data = bytearray()
    for row in range(rows):
        y = oy + (row + 0.5) * step
        for col in range(cols):
            x = ox + (col + 0.5) * step
            hit = unreal.SystemLibrary.line_trace_single(
                world, unreal.Vector(x, y, 100000), unreal.Vector(x, y, -100000),
                unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, True, [],
                unreal.DrawDebugTrace.NONE, True,
            )
            fields = hit.to_tuple() if hit else ()
            material = next((value for value in fields if isinstance(value, unreal.PhysicalMaterial)), None)
            name = material.get_path_name() if isinstance(material, unreal.PhysicalMaterial) else ""
            if name and name not in material_codes:
                if len(material_codes) == 255:
                    raise RuntimeError("Too many physical materials")
                material_codes[name] = len(material_codes) + 1
            code = material_codes.get(name, 0)
            counts[code] += 1
            data.append(code)
    if len(material_codes) < 2:
        raise RuntimeError(f"Insufficient physical material data: {counts}")
    target.with_suffix(".bin").write_bytes(struct.pack("<fHH", step / 100, cols, rows) + data)
    target.with_suffix(".json").write_text(json.dumps(list(material_codes)), encoding="utf-8")
    unreal.log(f"SQP {target.stem}: {len(material_codes)} materials; {counts[0]} unknown of {len(data)}")


def export_materials(config, target):
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if not levels.load_level(config["layer"]):
        raise RuntimeError(f"Could not load {config['layer']}")
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    corners = [
        actor.get_actor_location() for actor in actors
        if "maptexturecorner" in (actor.get_actor_label() + actor.get_name()).lower()
    ]
    if len(corners) != 2:
        raise RuntimeError(f"Expected two minimap corners, got {len(corners)}")
    ox, oy = min(v.x for v in corners), min(v.y for v in corners)
    width = max(v.x for v in corners) - ox
    height = max(v.y for v in corners) - oy
    if abs(width / 100 - config["width"]) > 3 or abs(height / 100 - config["height"]) > 3:
        raise RuntimeError(f"Unexpected minimap dimensions {width / 100} × {height / 100}")
    sample_materials(ox, oy, config["width"], config["height"], target)


def main():
    layers = json.loads(Path(__file__).with_name("navigation-sdk-layers.json").read_text(encoding="utf-8"))
    directory = Path(os.environ["SQUAD_NAV_EXPORT_DIR"])
    directory.mkdir(parents=True, exist_ok=True)
    for key in os.environ["SQUAD_NAV_MAPS"].split(","):
        try:
            width, height, layer = layers[key]
            config = {"width": width, "height": height, "layer": layer}
            export_materials(config, directory / f"{key}-materials")
        except Exception as error:
            unreal.log_warning(f"SQP {key}: {error}")
        unreal.SystemLibrary.collect_garbage()


if __name__ == "__main__":
    main()
