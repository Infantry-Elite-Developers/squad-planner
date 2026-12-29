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
    speed = round(speed, 1)
    shifts = None
    if "bAutomaticTransmission=True" in transmission and "bUseSpeedForShifting=True" not in transmission:
        shift_time = number(transmission, "GearSwitchTime")
        forward = transmission.split("ReverseGearRatios")[0]
        gears = [
            (float(ratio), float(up))
            for ratio, up in re.findall(r"\(Ratio=([\d.]+),ChangeUpRatio=([\d.]+)", forward)
        ]
        if shift_time is not None and len(gears) >= 2 and all(r > 0 and 0 < up <= 1 for r, up in gears):
            thresholds = [round(speed * gears[-1][0] * up / ratio, 1) for ratio, up in gears[:-1]]
            if all(a < b for a, b in zip(thresholds, thresholds[1:])):
                shifts = {"seconds": shift_time, "thresholds": thresholds}
    return speed, shifts


registry = unreal.AssetRegistryHelpers.get_asset_registry()
registry.wait_for_completion()
profiles = {}
shift_profiles = {}
for asset in registry.get_assets_by_path("/Game/Vehicles", recursive=True):
    path = str(asset.package_name)
    if "vehicleconfig" not in str(asset.asset_name).lower().replace("_", ""):
        continue
    try:
        result = read_config(path)
        if result:
            speed, shifts = result
            profiles[path] = speed
            if shifts:
                shift_profiles[path.rsplit('/', 1)[-1]] = shifts
    except Exception as error:
        unreal.log_warning(f"{path}: {error}")

with open(os.environ["SQUAD_NAV_EXPORT"], "w", encoding="utf-8") as output:
    json.dump(dict(sorted(profiles.items())), output, indent=2)
    output.write("\n")

if "SQUAD_NAV_SHIFT_EXPORT" in os.environ:
    with open(os.environ["SQUAD_NAV_SHIFT_EXPORT"], "w", encoding="utf-8") as output:
        json.dump(dict(sorted(shift_profiles.items())), output, indent=2)
        output.write("\n")
