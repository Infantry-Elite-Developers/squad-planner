import type { Json, Raw, Ref, Thing } from "./raw.ts";

const NATIVE = {
  ExplosiveBaseDamage: 115,
  ExplosiveMinimumDamage: 0,
  ExplosiveDamageInnerRadius: 500,
  ExplosiveDamageOuterRadius: 1500,
  ExplosiveDamageDistanceFromImpactNormal: 20,
  ExplosiveDamageFalloff: 1,
  InitialLifeSpan: 0,
};

const main = (list: Thing[] | null) => list?.find((t) => t.Name.startsWith("Default__")) ?? null;

function config(raw: Raw, gun: Thing | null) {
  let out: Json = {};
  for (let t = gun; t; t = raw.get(t.Template)) out = { ...t.Properties?.WeaponConfig, ...out };
  return out;
}

export function guns(raw: Raw, names: string[]) {
  const paths = new Map(raw.paths.map((p) => [p.split("/").pop()!, p]));
  const cls = (ref: Ref) => {
    const path = ref?.ObjectPath.replace(/\.\d+$/, "");
    return path && raw.has(path) ? main(raw.pkg(path)) : null;
  };
  const out = [];
  for (const gunName of names) {
    const path = paths.get(gunName);
    if (!path) continue;
    const gun = config(raw, main(raw.pkg(path)));
    const shell = cls(gun.ProjectileClass);
    if (!shell) continue;
    const num = (name: keyof typeof NATIVE) => (raw.prop(shell, name) ?? NATIVE[name]) as number;
    const flight = raw.get(raw.prop(shell, "ProjectileMovement"));
    out.push({
      gunName,
      muzzleVelocity: gun.MuzzleVelocity ?? 0,
      moa: gun.MOA ?? 0,
      projectileInfo: {
        projGravScale: raw.prop(flight, "ProjectileGravityScale") ?? 1,
        initialLifespan: num("InitialLifeSpan"),
        acceleration: raw.prop(flight, "ConstantAcceleration")?.X ?? 0,
        accelerationTimeout: raw.prop(flight, "ConstantAccelerationTimeout") ?? 0,
        explosiveBaseDmg: num("ExplosiveBaseDamage"),
        explosiveMinDmg: num("ExplosiveMinimumDamage"),
        explosiveDmgInnerRad: num("ExplosiveDamageInnerRadius"),
        explosiveDmgOuterRad: num("ExplosiveDamageOuterRadius"),
        explodeDistBefore: num("ExplosiveDamageDistanceFromImpactNormal"),
        explosiveDmgFalloff: num("ExplosiveDamageFalloff"),
      },
    });
  }
  return out;
}
