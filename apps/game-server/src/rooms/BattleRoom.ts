import { Room, Client, ServerError } from "colyseus";
import {
  GAME,
  MSG,
  EVT,
  XP,
  TEAM_SIZE,
  WEAPONS,
  ITEMS,
  weaponById,
  itemById,
  canFire,
  damageAtDistance,
  hitChance,
  applyArmorAbsorb,
  fireIntervalMs,
  LoadoutSchema,
  ShootSchema,
  TargetSeenSchema,
  PickupSchema,
  UseItemSchema,
  SwitchWeaponSchema,
  ChooseTeamSchema,
  PositionSchema,
  type Loadout,
  type MatchMode,
  type MatchResultEntry,
  type WeaponDef,
} from "@kasatgas/shared";
import { BattleState, Player, LootItem } from "../state/schema";
import { persistMatchResult } from "../services/supabase";

interface JoinOptions {
  name?: string;
  playerId?: string;
  mode?: MatchMode;
  roomCode?: string;
  private?: boolean;
  team?: string;
  loadout?: unknown;
  arena?: { lat?: number; lng?: number; radiusM?: number };
}

const randCode = (n = 5) =>
  Array.from({ length: n }, () =>
    "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]
  ).join("");

const PRIMARY_CATS = new Set([
  "assault_rifle",
  "submachine_gun",
  "shotgun",
  "sniper_rifle",
]);

function validateLoadout(raw: unknown): Loadout {
  const parsed = LoadoutSchema.safeParse(raw);
  if (!parsed.success) throw new ServerError(4000, "invalid_loadout");
  const l = parsed.data;
  const p = weaponById(l.primary);
  const s = weaponById(l.secondary);
  const m = weaponById(l.melee);
  if (!p || !PRIMARY_CATS.has(p.category))
    throw new ServerError(4000, "invalid_primary_weapon");
  if (!s || s.category !== "pistol")
    throw new ServerError(4000, "invalid_secondary_weapon");
  if (!m || m.category !== "melee")
    throw new ServerError(4000, "invalid_melee_weapon");
  if (l.utility && !itemById(l.utility))
    throw new ServerError(4000, "invalid_utility_item");
  return l;
}

export class BattleRoom extends Room<BattleState> {
  maxClients = GAME.MAX_PLAYERS;
  private loadouts = new Map<string, Loadout>(); // sessionId -> loadout
  private lastSeen = new Map<string, Map<string, number>>(); // shooter -> targetCode -> ts
  private seenDistance = new Map<string, Map<string, number>>();
  private lastShotAt = new Map<string, number>();
  private fireLog = new Map<string, number[]>();
  private zoneTimer: ReturnType<typeof setInterval> | null = null;
  private creatorSessionId = "";
  private arena: { lat?: number; lng?: number; radiusM?: number } = {};

  onCreate(options: JoinOptions) {
    const state = new BattleState();
    state.mode = options.mode ?? "4v4";
    state.roomCode = options.roomCode?.trim().toUpperCase() || randCode(4);
    this.arena = options.arena ?? {};
    state.zoneRadiusM = this.arena.radiusM ?? 120;
    if (this.arena.lat != null && this.arena.lng != null) {
      state.hasArena = true;
      state.arenaLat = this.arena.lat;
      state.arenaLng = this.arena.lng;
    }
    this.setState(state);
    this.setMetadata({
      roomCode: state.roomCode,
      mode: state.mode,
      phase: "lobby",
      maxPlayers: GAME.MAX_PLAYERS,
    });
    // loot markers exist from room creation so hosts can print/place them
    // in the arena BEFORE the match starts.
    this.spawnLoot();
    this.registerMessages();
    console.log(`[room] created ${this.roomId} code=${state.roomCode} mode=${state.mode}`);
  }

  onAuth(_client: Client, options: JoinOptions) {
    // Reject joins that would fail later anyway — before a seat is consumed.
    if (this.state.phase === "ended") throw new ServerError(4100, "match_ended");
    if (this.state.phase !== "lobby") throw new ServerError(4101, "match_in_progress");
    validateLoadout(options.loadout);
    if (this.computeTeam(options) === null)
      throw new ServerError(4102, "team_full");
    return true;
  }

  onJoin(client: Client, options: JoinOptions) {
    const loadout = validateLoadout(options.loadout);
    this.loadouts.set(client.sessionId, loadout);
    if (!this.creatorSessionId) {
      this.creatorSessionId = client.sessionId;
      this.state.creatorId = client.sessionId;
    }

    const p = new Player();
    p.playerId = options.playerId || client.sessionId;
    p.name = (options.name || "Player").slice(0, 24);
    p.code = randCode(6);
    p.joinedAt = Date.now();
    const team = this.computeTeam(options);
    if (!team) throw new ServerError(4102, "team_full");
    p.team = team;
    this.applyLoadoutToPlayer(p, loadout);
    this.state.players.set(client.sessionId, p);
    this.state.playersAlive = this.alivePlayers().length;

    client.send(EVT.KILL_FEED, { text: `${p.name} memasuki arena` });
  }

  /**
   * Team assignment — two sides "A"/"B", each capped at TEAM_SIZE[mode].
   * Training: everyone on side A (no enemy required).
   * Returns null when the desired side is full → join is rejected.
   */
  private computeTeam(options: JoinOptions): string | null {
    const mode = this.state.mode;
    if (mode === "training") return "A";
    const cap = TEAM_SIZE[mode] ?? 4;
    const count = (t: string) =>
      [...this.state.players.values()].filter((p) => p.team === t).length;

    const wanted = options.team?.toUpperCase();
    if (wanted === "A" || wanted === "B") {
      return count(wanted) < cap ? wanted : null;
    }
    // auto-balance: smaller side wins, tie → A
    const a = count("A"), b = count("B");
    if (a <= b && a < cap) return "A";
    if (b < cap) return "B";
    if (a < cap) return "A";
    return null;
  }

  private occupiedTeams(): Set<string> {
    return new Set(
      [...this.state.players.values()].map((p) => p.team).filter(Boolean)
    );
  }

  /** Match may start when every side exists — training exempt. */
  private canStart(): boolean {
    if (this.state.mode === "training") return this.state.players.size >= 1;
    return this.occupiedTeams().size >= 2;
  }

  private applyLoadoutToPlayer(p: Player, l: Loadout) {
    p.primaryWeapon = l.primary;
    p.secondaryWeapon = l.secondary;
    p.meleeWeapon = l.melee;
    p.utilityItem = l.utility;
    const pw = weaponById(l.primary)!;
    const sw = weaponById(l.secondary)!;
    p.primaryAmmo = pw.magazine;
    p.secondaryAmmo = sw.magazine;
    p.reserveAmmo = pw.reserveAmmo;
    p.currentSlot = "primary";
    p.reloading = false;
  }

  private registerMessages() {
    this.onMessage(MSG.READY, (client, payload: { ready?: boolean }) => {
      if (this.state.phase !== "lobby") return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.ready = payload?.ready === true;
      this.maybeStartCountdown();
    });

    this.onMessage(MSG.SET_LOADOUT, (client, payload) => {
      if (this.state.phase !== "lobby") return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      try {
        const l = validateLoadout(payload);
        this.loadouts.set(client.sessionId, l);
        this.applyLoadoutToPlayer(p, l);
      } catch {
        client.send(EVT.REJECT, { code: "invalid_loadout" });
      }
    });

    this.onMessage(MSG.FORCE_START, (client) => {
      if (this.state.phase !== "lobby") return;
      if (client.sessionId !== this.creatorSessionId) return;
      if (!this.canStart()) {
        client.send(EVT.REJECT, { code: "need_enemy_team" });
        return;
      }
      this.startCountdown();
    });

    this.onMessage(MSG.CHOOSE_TEAM, (client, raw) => {
      if (this.state.phase !== "lobby") return;
      const parsed = ChooseTeamSchema.safeParse(raw);
      if (!parsed.success) return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      const cap = TEAM_SIZE[this.state.mode] ?? 4;
      const target = parsed.data.team;
      const count = [...this.state.players.values()].filter(
        (pl) => pl.team === target
      ).length;
      if (p.team !== target && count >= cap) {
        client.send(EVT.REJECT, { code: "team_full" });
        return;
      }
      p.team = target;
      p.ready = false; // re-confirm after switching sides
    });

    this.onMessage(MSG.TARGET_SEEN, (client, raw) => {
      const parsed = TargetSeenSchema.safeParse(raw);
      if (!parsed.success) return;
      const { code, distanceM } = parsed.data;
      let m = this.lastSeen.get(client.sessionId);
      if (!m) this.lastSeen.set(client.sessionId, (m = new Map()));
      m.set(code, Date.now());
      let d = this.seenDistance.get(client.sessionId);
      if (!d) this.seenDistance.set(client.sessionId, (d = new Map()));
      if (typeof distanceM === "number") d.set(code, distanceM);
    });

    this.onMessage(MSG.SHOOT, (client, raw) => this.handleShoot(client, raw));

    this.onMessage(MSG.RELOAD, (client) => this.handleReload(client));

    this.onMessage(MSG.PICKUP, (client, raw) => {
      const parsed = PickupSchema.safeParse(raw);
      if (!parsed.success) return;
      this.handlePickup(client, parsed.data.code);
    });

    this.onMessage(MSG.USE_ITEM, (client, raw) => {
      const parsed = UseItemSchema.safeParse(raw);
      if (!parsed.success) return;
      const p = this.state.players.get(client.sessionId);
      const item = itemById(parsed.data.itemId);
      if (!p || !p.alive || !item?.effect) return;
      if (item.effect.healHp)
        p.hp = Math.min(GAME.MAX_HP, p.hp + item.effect.healHp);
      if (item.effect.addArmor)
        p.armor = Math.min(GAME.MAX_ARMOR, p.armor + item.effect.addArmor);
      if (item.effect.ammoAmount) p.reserveAmmo += item.effect.ammoAmount;
      client.send(EVT.KILL_FEED, { text: `Item dipakai: ${item.name}` });
    });

    this.onMessage(MSG.SWITCH_WEAPON, (client, raw) => {
      const parsed = SwitchWeaponSchema.safeParse(raw);
      if (!parsed.success) return;
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive || p.reloading) return;
      p.currentSlot = parsed.data.slot;
    });

    this.onMessage(MSG.POSITION, (client, raw) => {
      const parsed = PositionSchema.safeParse(raw);
      if (!parsed.success) return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      const { lat, lng, insideZone } = parsed.data;
      if (typeof lat === "number" && typeof lng === "number") {
        p.lat = lat;
        p.lng = lng;
        p.hasGeo = true;
      }
      // Client-reported geofence flag; only meaningful when arena geo exists.
      if (typeof insideZone === "boolean" && this.arena.lat != null) {
        p.insideZone = insideZone;
      }
    });
  }

  // ---------- combat ----------

  private weaponForSlot(p: Player): WeaponDef | undefined {
    const id =
      p.currentSlot === "primary"
        ? p.primaryWeapon
        : p.currentSlot === "secondary"
        ? p.secondaryWeapon
        : p.meleeWeapon;
    return weaponById(id);
  }

  private ammoForSlot(p: Player): number {
    return p.currentSlot === "primary"
      ? p.primaryAmmo
      : p.currentSlot === "secondary"
      ? p.secondaryAmmo
      : 1; // melee
  }

  private handleShoot(client: Client, raw: unknown) {
    if (this.state.phase !== "live") return;
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    const parsed = ShootSchema.safeParse(raw);
    if (!parsed.success) return;
    const req = parsed.data;
    const weapon = this.weaponForSlot(p);
    if (!weapon) return;

    const now = Date.now();

    // hard rate cap (anti autoclicker/cheat)
    const log = this.fireLog.get(client.sessionId) ?? [];
    const recent = log.filter((t) => now - t < 1000);
    if (recent.length >= GAME.GLOBAL_FIRE_CAP_RPS) {
      client.send(EVT.REJECT, { code: "rate_limited" });
      return;
    }
    recent.push(now);
    this.fireLog.set(client.sessionId, recent);

    const check = canFire({
      weapon,
      alive: p.alive,
      reloading: p.reloading,
      ammo: this.ammoForSlot(p),
      lastShotAt: this.lastShotAt.get(client.sessionId) ?? 0,
      now,
    });
    if (!check.ok) {
      client.send(EVT.REJECT, { code: check.reason });
      return;
    }

    this.lastShotAt.set(client.sessionId, now);
    if (weapon.category !== "melee") {
      if (p.currentSlot === "primary") p.primaryAmmo -= 1;
      else p.secondaryAmmo -= 1;
    }

    // Resolve the target — must be a verified, recently-seen participant.
    let result: {
      targetId?: string;
      targetName?: string;
      hit: boolean;
      damage: number;
      killed: boolean;
      reason?: string;
    } = { hit: false, damage: 0, killed: false };

    if (req.targetCode) {
      const target = [...this.state.players.entries()].find(
        ([sid, pl]) => pl.code === req.targetCode && sid !== client.sessionId
      )?.[1];

      const seenAt = this.lastSeen.get(client.sessionId)?.get(req.targetCode) ?? 0;
      const seenValid = now - seenAt <= GAME.TARGET_SEEN_TTL_MS;
      const claimedDist =
        this.seenDistance.get(client.sessionId)?.get(req.targetCode) ??
        req.distanceM ??
        weapon.rangeMeters;

      if (!target || !target.alive) {
        result = { hit: false, damage: 0, killed: false, reason: "target_invalid" };
      } else if (p.team && target.team === p.team) {
        // no friendly fire inside a duo/squad team
        result = { hit: false, damage: 0, killed: false, reason: "friendly_fire" };
      } else if (!seenValid) {
        result = { hit: false, damage: 0, killed: false, reason: "target_not_visible" };
      } else if (claimedDist > weapon.rangeMeters * 1.15) {
        result = { hit: false, damage: 0, killed: false, reason: "out_of_range" };
      } else {
        const roll = Math.random();
        const chance = hitChance(weapon, {
          aimError: req.aimError,
          distanceM: claimedDist,
        });
        if (roll <= chance) {
          const dmg = damageAtDistance(weapon, claimedDist);
          const applied = applyArmorAbsorb(target.hp, target.armor, dmg);
          target.hp = applied.hp;
          target.armor = applied.armor;
          p.damageDealt += applied.applied;
          const targetSid = [...this.state.players.entries()].find(
            ([, pl]) => pl === target
          )![0];
          const killed = target.hp <= 0;
          result = {
            targetId: targetSid,
            targetName: target.name,
            hit: true,
            damage: applied.applied,
            killed,
          };
          this.clients
            .find((c) => c.sessionId === targetSid)
            ?.send(EVT.YOU_WERE_HIT, {
              from: p.name,
              damage: applied.applied,
              hp: target.hp,
              armor: target.armor,
            });
          if (killed) this.eliminate(targetSid, client.sessionId);
        }
      }
    }

    this.broadcast(EVT.SHOT, {
      shooterId: client.sessionId,
      shooterName: p.name,
      weaponId: weapon.id,
      ...result,
    });
  }

  private handleReload(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !p.alive || p.reloading || this.state.phase !== "live") return;
    const weapon = this.weaponForSlot(p);
    if (!weapon || weapon.category === "melee") return;
    const ammo = this.ammoForSlot(p);
    if (ammo >= weapon.magazine || p.reserveAmmo <= 0) return;

    p.reloading = true;
    this.clock.setTimeout(() => {
      const pl = this.state.players.get(client.sessionId);
      if (!pl) return;
      pl.reloading = false;
      const need = weapon.magazine - this.ammoForSlot(pl);
      const take = Math.min(need, pl.reserveAmmo);
      if (pl.currentSlot === "primary") pl.primaryAmmo += take;
      else pl.secondaryAmmo += take;
      pl.reserveAmmo -= take;
    }, weapon.reloadMs);
  }

  private handlePickup(client: Client, code: string) {
    const p = this.state.players.get(client.sessionId);
    if (!p || !p.alive || this.state.phase !== "live") return;
    const loot = [...this.state.loot.values()].find(
      (l) => l.code === code.toUpperCase()
    );
    if (!loot || loot.taken) {
      client.send(EVT.REJECT, { code: "loot_unavailable" });
      return;
    }
    loot.taken = true;
    loot.takenBy = client.sessionId;
    const def = itemById(loot.itemId);
    if (def?.effect) {
      if (def.effect.ammoAmount) p.reserveAmmo += def.effect.ammoAmount;
      if (def.effect.addArmor)
        p.armor = Math.min(GAME.MAX_ARMOR, p.armor + def.effect.addArmor);
      if (def.effect.healHp)
        p.hp = Math.min(GAME.MAX_HP, p.hp + def.effect.healHp);
    }
    this.broadcast(EVT.LOOT_TAKEN, {
      lootCode: loot.code,
      itemId: loot.itemId,
      byId: client.sessionId,
      byName: p.name,
    });
  }

  // ---------- match lifecycle ----------

  private alivePlayers() {
    return [...this.state.players.entries()].filter(([, p]) => p.alive);
  }

  private maybeStartCountdown() {
    const players = [...this.state.players.values()];
    if (
      players.length >= 1 &&
      players.every((p) => p.ready) &&
      this.canStart()
    ) {
      this.startCountdown();
    }
  }

  private startCountdown() {
    if (this.state.phase !== "lobby") return;
    this.state.phase = "countdown";
    this.state.countdownEndsAt = Date.now() + GAME.COUNTDOWN_SECONDS * 1000;
    this.setMetadata({ ...this.metadata, phase: "countdown" });
    this.broadcast(EVT.COUNTDOWN, { endsAt: this.state.countdownEndsAt });
    this.clock.setTimeout(() => this.startMatch(), GAME.COUNTDOWN_SECONDS * 1000);
  }

  private startMatch() {
    if (this.state.phase !== "countdown") return;
    this.state.phase = "live";
    this.state.startedAt = Date.now();
    this.state.playersAlive = this.alivePlayers().length;
    this.scheduleZone();
    this.setMetadata({ ...this.metadata, phase: "live" });
    // hard match timeout
    this.clock.setTimeout(
      () => this.finishMatch(),
      GAME.MATCH_TIMEOUT_MIN * 60 * 1000
    );
    console.log(`[room ${this.roomId}] match live — ${this.state.playersAlive} players`);
  }

  private spawnLoot() {
    const count = Math.max(6, this.state.players.size * 2);
    const pool = ITEMS.filter((i) =>
      ["medkit", "armor", "ammo", "utility"].includes(i.category)
    );
    for (let i = 0; i < count; i++) {
      const def = pool[i % pool.length];
      const l = new LootItem();
      l.code = `L${randCode(4)}`;
      l.itemId = def.id;
      l.name = def.name;
      l.rarity = def.rarity;
      this.state.loot.set(l.code, l);
    }
  }

  private scheduleZone() {
    let t = 0;
    GAME.ZONE_PHASES.forEach((ph, i) => {
      t += ph.waitSec * 1000;
      this.clock.setTimeout(() => {
        this.broadcast(EVT.ZONE, {
          event: "warn",
          phase: i + 1,
          inSec: ph.warnSec,
        });
      }, t - ph.warnSec * 1000);
      this.clock.setTimeout(() => {
        this.state.zonePhase = i + 1;
        this.state.zoneRadiusM = Math.round(this.state.zoneRadiusM * 0.7);
        this.broadcast(EVT.ZONE, {
          event: "shrink",
          phase: i + 1,
          radiusM: this.state.zoneRadiusM,
        });
        this.startZoneDamage();
      }, t);
    });
  }

  private startZoneDamage() {
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    this.zoneTimer = setInterval(() => {
      if (this.state.phase !== "live") return;
      const dps = GAME.ZONE_DPS[Math.min(this.state.zonePhase - 1, 3)] ?? 2;
      for (const [sid, p] of this.state.players) {
        // Zone damage applies only when the client reports real geolocation
        // outside the verified arena zone — never guessed.
        if (p.alive && p.hasGeo && !p.insideZone) {
          p.hp = Math.max(0, p.hp - dps);
          if (p.hp <= 0) this.eliminate(sid, "");
        }
      }
    }, 1000);
  }

  private eliminate(sessionId: string, bySessionId: string) {
    const p = this.state.players.get(sessionId);
    if (!p || !p.alive) return;
    p.alive = false;
    p.placement = this.alivePlayers().length + 1;
    const killer = bySessionId ? this.state.players.get(bySessionId) : null;
    if (killer) killer.kills += 1;
    this.broadcast(EVT.ELIMINATED, {
      playerId: sessionId,
      name: p.name,
      byId: bySessionId || null,
      byName: killer?.name ?? "ZONE",
      placement: p.placement,
    });
    this.state.playersAlive = this.alivePlayers().length;

    // match ends when only one TEAM remains (training: one survivor)
    const joined = this.state.players.size;
    if (this.state.mode === "training") {
      if (joined >= 2 && this.state.playersAlive <= 1) this.finishMatch();
      return;
    }
    const aliveTeams = new Set(
      this.alivePlayers().map(([, pl]) => pl.team)
    );
    if (joined >= 2 && aliveTeams.size <= 1) this.finishMatch();
  }

  private finishMatch() {
    if (this.state.phase !== "live") return;
    this.state.phase = "ended";
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    const alive = this.alivePlayers();
    const winner = alive[0]?.[0] ?? "";
    this.state.winnerId = winner;
    const winnerTeam = winner ? this.state.players.get(winner)!.team : "";
    for (const [sid, pl] of this.state.players) {
      if (pl.alive || (winnerTeam && pl.team === winnerTeam)) pl.placement = 1;
    }

    const now = Date.now();
    const entries: MatchResultEntry[] = [...this.state.players.entries()].map(
      ([sid, p]) => ({
        playerId: p.playerId || sid,
        name: p.name,
        team: p.team,
        placement: p.placement || alive.length || 1,
        kills: p.kills,
        damageDealt: p.damageDealt,
        survivalMs: now - this.state.startedAt,
        xpGained:
          XP.PARTICIPATION +
          p.kills * XP.PER_KILL +
          (sid === winner ? XP.WIN : p.placement <= 3 ? XP.TOP3 : 0),
      })
    );
    entries.sort((a, b) => a.placement - b.placement);

    this.broadcast(EVT.MATCH_END, {
      winnerId: winner,
      winnerName: winner ? this.state.players.get(winner)!.name : "",
      results: entries,
      durationMs: now - this.state.startedAt,
    });
    this.setMetadata({ ...this.metadata, phase: "ended" });

    void persistMatchResult({
      roomId: this.roomId,
      mode: this.state.mode,
      roomCode: this.state.roomCode,
      startedAt: this.state.startedAt,
      endedAt: now,
      entries,
    });

    this.clock.setTimeout(() => this.disconnect(), 60_000);
  }

  // ---------- leave / dispose ----------

  async onLeave(client: Client, consented: boolean) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    p.connected = false;

    if (this.state.phase === "live" && p.alive && !consented) {
      try {
        await this.allowReconnection(client, 20);
        p.connected = true;
        return;
      } catch {
        /* fallthrough: treat as eliminated */
      }
      this.eliminate(client.sessionId, "");
    }

    if (this.state.phase === "lobby" || this.state.phase === "countdown") {
      this.state.players.delete(client.sessionId);
      this.loadouts.delete(client.sessionId);
      this.state.playersAlive = this.alivePlayers().length;
      if (client.sessionId === this.creatorSessionId) {
        this.creatorSessionId = this.state.players.keys().next().value ?? "";
        this.state.creatorId = this.creatorSessionId;
      }
    }
  }

  onDispose() {
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    console.log(`[room ${this.roomId}] disposed`);
  }
}
