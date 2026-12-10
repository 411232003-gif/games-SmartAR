// ===== Game-wide tuning constants (server-authoritative) =====

export const GAME = {
  MIN_PLAYERS: 2,
  /** capacity target for the first version; scale up only after load testing */
  MAX_PLAYERS: 10,
  COUNTDOWN_SECONDS: 5,
  STARTING_HP: 100,
  MAX_HP: 100,
  MAX_ARMOR: 100,
  /** fraction of incoming damage soaked by armor while armor > 0 */
  ARMOR_ABSORB: 0.6,
  /** a target reported by the shooter stays "valid" for this long */
  TARGET_SEEN_TTL_MS: 2000,
  /** max shoot events accepted per second regardless of weapon (hard cap) */
  GLOBAL_FIRE_CAP_RPS: 20,
  /** zone phases: [shrink delay s, shrink duration s] */
  ZONE_PHASES: [
    { waitSec: 60, warnSec: 10 },
    { waitSec: 45, warnSec: 10 },
    { waitSec: 30, warnSec: 10 },
    { waitSec: 30, warnSec: 8 },
  ],
  /** damage per second while flagged outside the zone, per phase index */
  ZONE_DPS: [2, 4, 8, 12],
  /** player position update cadence expected from clients (ms) */
  POSITION_UPDATE_MS: 3000,
  MATCH_TIMEOUT_MIN: 12,
} as const;

export const MARKER_PREFIX = "KSTG";
export const markerText = (kind: "P" | "L" | "A", code: string) =>
  `${MARKER_PREFIX}:${kind}:${code}`;

export const XP = {
  PER_KILL: 100,
  WIN: 500,
  TOP3: 200,
  PARTICIPATION: 25,
} as const;

export const ROOM_NAME = "battle";
export const LOBBY_NAME = "battle_lobby";

/** members per side by mode — two sides: "A" and "B" */
export const TEAM_SIZE: Record<string, number> = {
  "1v1": 1,
  "2v2": 2,
  "4v4": 4,
  training: 4,
};

export const TEAM_IDS = ["A", "B"] as const;

export const MODE_LABEL: Record<string, string> = {
  "1v1": "1 vs 1",
  "2v2": "2 vs 2",
  "4v4": "4 vs 4",
  training: "Training",
};
