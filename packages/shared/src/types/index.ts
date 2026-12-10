// ===== Shared domain types for KASATGAS AR Battle Royale =====

export type WeaponCategory =
  | "assault_rifle"
  | "submachine_gun"
  | "shotgun"
  | "sniper_rifle"
  | "pistol"
  | "melee";

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;
  rarity: Rarity;
  /** damage per bullet (shotguns multiply by `pellets`) */
  damage: number;
  /** pellets per shot (shotguns); 1 for everything else */
  pellets: number;
  /** rounds per minute */
  rpm: number;
  /** 0..1 — probability weight used by server-side hit validation */
  accuracy: number;
  /** effective range in meters; damage falls off past `rangeMeters * 0.6` */
  rangeMeters: number;
  /** reload duration in ms */
  reloadMs: number;
  magazine: number;
  /** reserve ammo granted at match start (melee: 0) */
  reserveAmmo: number;
  description: string;
  unlockedByDefault: boolean;
  unlockCost?: number; // coins
  unlockLevel?: number;
}

export type ItemCategory =
  | "ammo"
  | "medkit"
  | "armor"
  | "utility"
  | "skin"
  | "special";

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  description: string;
  /** generic effect payload interpreted by the server */
  effect?: {
    healHp?: number;
    addArmor?: number;
    ammoAmount?: number;
  };
  stackable: boolean;
}

export interface Loadout {
  primary: string; // weapon id
  secondary: string;
  melee: string;
  utility: string; // item id
}

/** team-vs-team formats + solo training (no enemy needed) */
export type MatchMode = "1v1" | "2v2" | "4v4" | "training";
export type MatchPhase =
  | "lobby"
  | "countdown"
  | "live"
  | "ended";

export type MarkerKind = "player" | "loot" | "arena";

/** Decoded content embedded in QR markers */
export interface MarkerPayload {
  kind: MarkerKind;
  code: string;
}

export interface ShootRequest {
  targetCode?: string;
  /** claimed distance in meters — server clamps to weapon range */
  distanceM?: number;
  /** normalized aim error 0..1 (0 = dead center) */
  aimError?: number;
}

export interface ShotResult {
  shooterId: string;
  shooterName: string;
  targetId?: string;
  targetName?: string;
  hit: boolean;
  damage: number;
  killed: boolean;
  weaponId: string;
  reason?: string;
}

export interface MatchResultEntry {
  playerId: string;
  name: string;
  team?: string;
  placement: number;
  kills: number;
  damageDealt: number;
  survivalMs: number;
  xpGained: number;
}
