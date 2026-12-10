import { GAME } from "./constants";
import type { ShootRequest, WeaponDef } from "./types";
import { fireIntervalMs } from "./data/weapons";

/**
 * Server-authoritative combat math. The same functions power the client's
 * fire-rate cooldown preview so UI and server stay consistent.
 */

export interface FireCheck {
  ok: boolean;
  reason?: string;
}

export function canFire(args: {
  weapon: WeaponDef;
  alive: boolean;
  reloading: boolean;
  ammo: number;
  lastShotAt: number;
  now: number;
}): FireCheck {
  const { weapon, alive, reloading, ammo, lastShotAt, now } = args;
  if (!alive) return { ok: false, reason: "eliminated" };
  if (reloading) return { ok: false, reason: "reloading" };
  if (weapon.category !== "melee" && ammo <= 0)
    return { ok: false, reason: "no_ammo" };
  const interval = fireIntervalMs(weapon);
  if (now - lastShotAt < interval - 4) return { ok: false, reason: "fire_rate" };
  return { ok: true };
}

/** Damage falloff past 60% of the weapon's effective range, min 40%. */
export function damageAtDistance(
  weapon: WeaponDef,
  distanceM: number
): number {
  const falloffStart = weapon.rangeMeters * 0.6;
  let mul = 1;
  if (distanceM > falloffStart) {
    const over = Math.min(1, (distanceM - falloffStart) / weapon.rangeMeters);
    mul = Math.max(0.4, 1 - over * 0.6);
  }
  return Math.round(weapon.damage * weapon.pellets * mul);
}

/**
 * Probability the shot connects. Requires a verified target — the caller
 * must have validated TARGET_SEEN_TTL_MS before calling this.
 */
export function hitChance(
  weapon: WeaponDef,
  req: Pick<ShootRequest, "aimError" | "distanceM">
): number {
  const aimError = Math.min(1, Math.max(0, req.aimError ?? 0.3));
  const dist = Math.min(
    weapon.rangeMeters,
    Math.max(0, req.distanceM ?? weapon.rangeMeters * 0.5)
  );
  const distFactor = 1 - (dist / weapon.rangeMeters) * 0.45;
  const aimFactor = 1 - aimError * 0.8;
  return Math.max(0.05, Math.min(0.98, weapon.accuracy * distFactor * aimFactor));
}

/** Split damage between armor and HP. Returns new pools + applied damage. */
export function applyArmorAbsorb(
  hp: number,
  armor: number,
  rawDamage: number
): { hp: number; armor: number; applied: number } {
  const absorbed = Math.min(armor, Math.round(rawDamage * GAME.ARMOR_ABSORB));
  const newArmor = armor - absorbed;
  const hpDamage = rawDamage - absorbed;
  const newHp = Math.max(0, hp - hpDamage);
  return { hp: newHp, armor: newArmor, applied: hpDamage + absorbed };
}

export { fireIntervalMs };
