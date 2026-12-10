import { z } from "zod";

// ===== Client -> Server message names =====
export const MSG = {
  READY: "ready",
  SET_LOADOUT: "setLoadout",
  TARGET_SEEN: "targetSeen",
  SHOOT: "shoot",
  RELOAD: "reload",
  PICKUP: "pickup",
  USE_ITEM: "useItem",
  SWITCH_WEAPON: "switchWeapon",
  POSITION: "position",
  FORCE_START: "forceStart",
  PING_MARKER: "pingMarker",
  CHOOSE_TEAM: "chooseTeam",
} as const;

// ===== Server -> Client broadcast names =====
export const EVT = {
  SHOT: "shot",
  YOU_WERE_HIT: "youWereHit",
  ELIMINATED: "eliminated",
  MATCH_END: "matchEnd",
  ZONE: "zone",
  LOOT_TAKEN: "lootTaken",
  COUNTDOWN: "countdown",
  REJECT: "reject",
  KILL_FEED: "killFeed",
} as const;

// ===== Payload schemas (validated on the server) =====
export const LoadoutSchema = z.object({
  primary: z.string().min(1).max(64),
  secondary: z.string().min(1).max(64),
  melee: z.string().min(1).max(64),
  utility: z.string().max(64).default(""),
});

export const TargetSeenSchema = z.object({
  code: z.string().min(4).max(64),
  distanceM: z.number().min(0).max(200).optional(),
  /** normalized screen-space target center, for future validation */
  cx: z.number().min(0).max(1).optional(),
  cy: z.number().min(0).max(1).optional(),
});

export const ShootSchema = z.object({
  targetCode: z.string().min(4).max(64).optional(),
  distanceM: z.number().min(0).max(200).optional(),
  aimError: z.number().min(0).max(1).optional(),
});

export const PickupSchema = z.object({
  code: z.string().min(4).max(64),
});

export const UseItemSchema = z.object({
  itemId: z.string().min(1).max(64),
});

export const SwitchWeaponSchema = z.object({
  slot: z.enum(["primary", "secondary", "melee"]),
});

export const ChooseTeamSchema = z.object({
  team: z.enum(["A", "B"]),
});

export const PositionSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  insideZone: z.boolean().optional(),
});

export type LoadoutInput = z.infer<typeof LoadoutSchema>;
