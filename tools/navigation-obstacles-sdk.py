import json
import importlib.util
import os
import re
from pathlib import Path

import unreal


RULES = (
    (re.compile(r"bridge|overpass|_road_|pavement|decal|window|roof|ground|landscape|sign|lamp|interior", re.I), None),
    (re.compile(r"fence|barrier|wall|hesco|guardrail|barricade", re.I), "fence"),
    (re.compile(r"building|_bld_|house|warehouse|hangar|apartment|shop|bunker|container|rock|boulder|wreck|urbcnt|terminal|ruins", re.I), "solid"),
)


def classify(path):
    for pattern, kind in RULES:
        if pattern.search(path):
            return kind
    return None


def export_obstacles(level, target, dimensions=None):
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if not levels.load_level(level):
        raise RuntimeError(f"Could not load {level}")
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
    if dimensions and (abs(width / 100 - dimensions[0]) > 3 or abs(height / 100 - dimensions[1]) > 3):
        raise RuntimeError(f"Unexpected minimap dimensions {width / 100} × {height / 100}")
    footprints = set()
    for actor in actors:
        for component in actor.get_components_by_class(unreal.StaticMeshComponent):
            if isinstance(component, unreal.InstancedStaticMeshComponent):
                continue
            mesh = component.get_editor_property("static_mesh")
            if not mesh or component.get_collision_enabled() == unreal.CollisionEnabled.NO_COLLISION:
                continue
            response = component.get_collision_response_to_channel(unreal.CollisionChannel.ECC_VEHICLE)
            if response != unreal.CollisionResponseType.ECR_BLOCK:
                continue
            kind = classify(mesh.get_name())
            if not kind and re.search(r"/BP_buildings/|/Buildings/", mesh.get_path_name(), re.I):
                if not RULES[0][0].search(mesh.get_name()):
                    kind = "solid"
            if not kind:
                continue
            bounds = mesh.get_bounding_box()
            lo, hi = bounds.min, bounds.max
            transform = component.get_world_transform()
            projected = []
            for x, y in ((lo.x, lo.y), (hi.x, lo.y), (hi.x, hi.y), (lo.x, hi.y)):
                p = unreal.MathLibrary.transform_location(transform, unreal.Vector(x, y, (lo.z + hi.z) / 2))
                projected.append((round((p.x - ox) / 100, 2), round((p.y - oy) / 100, 2)))
            xs, ys = zip(*projected)
            dx, dy = max(xs) - min(xs), max(ys) - min(ys)
            if min(dx, dy) < 0.06 or max(dx, dy) > 85 or dx * dy > 1800:
                continue
            if max(xs) < 0 or max(ys) < 0 or min(xs) > width / 100 or min(ys) > height / 100:
                continue
            footprints.add((kind, *projected))

    if not footprints:
        raise RuntimeError("Zero vehicle-blocking footprints exported")
    target.write_text(json.dumps(sorted(footprints), separators=(",", ":")), encoding="utf-8")
    unreal.log(f"SQP {target.stem}: {len(footprints)} vehicle-blocking footprints")
    return ox, oy


def main():
    if "SQUAD_NAV_MAPS" not in os.environ:
        level = os.environ.get("SQUAD_NAV_COLLISION_LEVEL", "/Al_Basrah/Maps/Gameplay_Layers/AlBasrah_AAS_v1")
        export_obstacles(level, Path(os.environ["SQUAD_NAV_COLLISION_EXPORT"]))
        return
    configs = json.loads(Path(__file__).with_name("navigation-sdk-layers.json").read_text(encoding="utf-8"))
    directory = Path(os.environ["SQUAD_NAV_EXPORT_DIR"])
    directory.mkdir(parents=True, exist_ok=True)
    sample_materials = None
    if os.environ.get("SQUAD_NAV_WITH_MATERIALS") == "1":
        spec = importlib.util.spec_from_file_location(
            "navigation_materials", Path(__file__).with_name("navigation-materials-sdk.py")
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        sample_materials = module.sample_materials
    for key in os.environ["SQUAD_NAV_MAPS"].split(","):
        try:
            width, height, level = configs[key]
            ox, oy = export_obstacles(level, directory / f"{key}-obstacles.json", (width, height))
            if sample_materials:
                sample_materials(ox, oy, width, height, directory / f"{key}-materials")
        except Exception as error:
            unreal.log_warning(f"SQP {key}: {error}")
        unreal.SystemLibrary.collect_garbage()


main()
