import json
import os
import re
import math
import unreal


def number(raw, key):
    match = re.search(r"\b" + key + r"=(\d+(?:\.\d+)?)", raw)
    return float(match[1]) if match else None


def read_config(path):
    asset = unreal.load_asset(path)
    cls = unreal.EditorAssetLibrary.load_blueprint_class(path) if isinstance(asset, unreal.Blueprint) else None
    obj = unreal.get_default_object(cls) if cls else asset
    engine = obj.get_editor_property("engine_config").export_text()
    transmission = obj.get_editor_property("transmission_config").export_text()
    try:
        running_gear = obj.get_editor_property("track_config").export_text()
        radius = number(running_gear, "SprocketRadius")
    except Exception:
        running_gear = obj.get_editor_property("wheel_config").export_text()
        radii = [float(v) for v in re.findall(r"\bWheelRadius=(\d+(?:\.\d+)?)", running_gear)]
        radius = min(radii) if radii else None
    rpm = number(engine, "MaxRPM")
    final_drive = number(transmission, "FinalDriveRatio")
    ratios = re.findall(r"\bRatio=(\d+(?:\.\d+)?)", transmission.split("ReverseGearRatios")[0])
    if not (rpm and radius and final_drive and ratios and float(ratios[-1])):
        return None
    gear_ratio = float(ratios[-1])
    speed = rpm * 2 * math.pi * radius / 100 * 0.06 / (gear_ratio * final_drive)
    return round(speed, 1)


registry = unreal.AssetRegistryHelpers.get_asset_registry()
registry.wait_for_completion()
profiles = {}
for asset in registry.get_assets_by_path("/Game/Vehicles", recursive=True):
    path = str(asset.package_name)
    if "vehicleconfig" not in str(asset.asset_name).lower().replace("_", ""):
        continue
    try:
        speed = read_config(path)
        if speed is not None:
            profiles[path] = speed
    except Exception as error:
        unreal.log_warning(f"{path}: {error}")

with open(os.environ["SQUAD_NAV_EXPORT"], "w", encoding="utf-8") as output:
    json.dump(dict(sorted(profiles.items())), output, indent=2)
    output.write("\n")
