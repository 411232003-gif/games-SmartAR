import { Schema, MapSchema, type } from "@colyseus/schema";
import { GAME, type MatchPhase, type MatchMode } from "@kasatgas/shared";

export class Player extends Schema {
  @type("string") playerId = ""; // stable id (profile id or dev id)
  @type("string") name = "";
  @type("string") code = ""; // QR marker code identifying this player
  @type("string") team = "";

  @type("boolean") ready = false;
  @type("boolean") alive = true;
  @type("boolean") connected = true;

  @type("number") hp: number = GAME.STARTING_HP;
  @type("number") armor: number = 0;

  @type("string") currentSlot: "primary" | "secondary" | "melee" = "primary";
  @type("string") primaryWeapon = "";
  @type("string") secondaryWeapon = "";
  @type("string") meleeWeapon = "";
  @type("string") utilityItem = "";

  @type("number") primaryAmmo: number = 0;
  @type("number") secondaryAmmo: number = 0;
  @type("number") reserveAmmo: number = 0;
  @type("boolean") reloading = false;

  @type("number") kills: number = 0;
  @type("number") damageDealt: number = 0;
  @type("number") placement: number = 0;

  // geolocation (optional; only set when client shares position)
  @type("number") lat: number = 0;
  @type("number") lng: number = 0;
  @type("boolean") hasGeo = false;
  @type("boolean") insideZone = true;

  @type("number") joinedAt: number = 0;
}

export class LootItem extends Schema {
  @type("string") code = "";
  @type("string") itemId = "";
  @type("string") name = "";
  @type("string") rarity = "common";
  @type("boolean") taken = false;
  @type("string") takenBy = "";
}

export class BattleState extends Schema {
  @type("string") phase: MatchPhase = "lobby";
  @type("string") mode: MatchMode = "4v4";
  @type("string") roomCode = "";
  @type("string") creatorId = "";
  @type("number") countdownEndsAt: number = 0;
  @type("number") startedAt: number = 0;
  @type("number") zonePhase: number = 0;
  @type("number") zoneRadiusM: number = 120;
  @type("number") arenaLat: number = 0;
  @type("number") arenaLng: number = 0;
  @type("boolean") hasArena = false;
  @type("number") playersAlive: number = 0;
  @type("string") winnerId = "";
  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: LootItem }) loot = new MapSchema<LootItem>();
}
