import json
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


def main():
    level = os.environ.get("SQUAD_NAV_COLLISION_LEVEL", "/Al_Basrah/Maps/Gameplay_Layers/AlBasrah_AAS_v1")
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
    target = Path(os.environ["SQUAD_NAV_COLLISION_EXPORT"])
    target.write_text(json.dumps(sorted(footprints), separators=(",", ":")), encoding="utf-8")
    unreal.log(f"SQP: {len(footprints)} vehicle-blocking footprints")


main()
