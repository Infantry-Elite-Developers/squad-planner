import gc
import json
import os
import unreal

library = unreal.EditorAssetLibrary
registry = unreal.AssetRegistryHelpers.get_asset_registry()
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
registry.wait_for_completion()


def property_of(obj, name):
    try:
        return obj.get_editor_property(name)
    except Exception:
        return None


def measure(path):
    cls = library.load_blueprint_class(path)
    if not cls:
        return None
    actor = actors.spawn_actor_from_class(cls, unreal.Vector(0, 0, 5000))
    if not actor:
        return None
    try:
        meshes = actor.get_components_by_class(unreal.SkeletalMeshComponent)
        for mesh in meshes:
            if mesh.get_collision_profile_name() != unreal.Name("Vehicle"):
                continue
            if not mesh.is_physics_collision_enabled():
                continue
            asset = mesh.get_skeletal_mesh_asset()
            physics = property_of(mesh, "physics_asset_override") or property_of(asset, "physics_asset")
            if not physics:
                continue
            _, bounds, _ = unreal.SystemLibrary.get_component_bounds(mesh)
            if min(bounds.x, bounds.y, bounds.z) <= 0:
                continue
            return {
                "length": round(bounds.x * 0.02, 4),
                "width": round(bounds.y * 0.02, 4),
                "height": round(bounds.z * 0.02, 4),
                "mesh": asset.get_path_name(),
                "physics": physics.get_path_name(),
            }
    finally:
        actors.destroy_actor(actor)
    return None


def save(path, dimensions):
    temporary = path + ".tmp"
    with open(temporary, "w", encoding="utf-8") as file:
        json.dump(dimensions, file, indent=2)
        file.write("\n")
    os.replace(temporary, path)


options = unreal.AssetRegistryDependencyOptions()
options.include_soft_package_references = True
options.include_hard_package_references = True
root = os.environ["SQUAD_NAV_VEHICLE_EXPORT"]
settings = sorted(registry.get_assets_by_path("/Game/Settings/Vehicle", recursive=True), key=lambda a: str(a.package_name))
dimensions = {}
measured = {}
for i, item in enumerate(settings):
    path = str(item.package_name)
    if str(item.asset_class_path.asset_name) != "BP_SQVehicleSettings_C":
        continue
    paths = sorted(str(p) for p in (registry.get_dependencies(item.package_name, options) or [])
                   if str(p).startswith("/Game/Vehicles/"))
    variants = []
    for vehicle in paths:
        if vehicle not in measured:
            try:
                measured[vehicle] = measure(vehicle)
            except Exception as error:
                unreal.log_warning(f"{vehicle}: {error}")
                measured[vehicle] = None
        if measured[vehicle]:
            variants.append({"blueprint": vehicle, **measured[vehicle]})
    if variants:
        dimensions[path] = variants
    if i % 8 == 0:
        save(root, dimensions)
        unreal.SystemLibrary.collect_garbage()
        gc.collect()
save(root, dimensions)
