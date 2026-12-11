"use client";

/**
 * Serverless multiplayer over Supabase Realtime Broadcast.
 *
 * No dedicated game server: the room creator's device runs HostSim —
 * the same authoritative combat logic that used to live in Colyseus'
 * BattleRoom (damage, ammo, eliminations, zone, match end).
 *
 * All messages travel through one broadcast channel `kstg-room:<code>`
 * with a tiny envelope: {k, id, from, to, p}. kind "k":
 *   join | msg | evt | state | welcome | join_reject | leave | hb
 */

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase } from "../supabase";
import { env } from "../env";

/**
 * Dedicated client per room — sharing the singleton makes supabase-js
 * de-dupe same-named channels (joining your own room would break).
 * eventsPerSecond raised for combat chatter.
 */
function roomClient() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false },
    realtime: { params: { eventsPerSecond: 50 } },
  });
}
import {
  GAME,
  MSG,
  EVT,
  XP,
  TEAM_SIZE,
  ITEMS,
  weaponById,
  itemById,
  canFire,
  damageAtDistance,
  hitChance,
  applyArmorAbsorb,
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

// ---------- helpers ----------

const randCode = (n = 5) =>
  Array.from({ length: n }, () =>
    "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]
  ).join("");

const CH_EVENT = "g";
const chName = (code: string) => `kstg-room:${code}`;
const HB_MS = 4000;
const HB_STALE_MS = 12000;

const PRIMARY_CATS = new Set([
  "assault_rifle",
  "submachine_gun",
  "shotgun",
  "sniper_rifle",
]);

export class JoinError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

function validateLoadout(raw: unknown): Loadout {
  const parsed = LoadoutSchema.safeParse(raw);
  if (!parsed.success) throw new JoinError("invalid_loadout");
  const l = parsed.data;
  const p = weaponById(l.primary);
  const s = weaponById(l.secondary);
  const m = weaponById(l.melee);
  if (!p || !PRIMARY_CATS.has(p.category))
    throw new JoinError("invalid_primary_weapon");
  if (!s || s.category !== "pistol") throw new JoinError("invalid_secondary_weapon");
  if (!m || m.category !== "melee") throw new JoinError("invalid_melee_weapon");
  if (l.utility && !itemById(l.utility)) throw new JoinError("invalid_utility_item");
  return l;
}

export interface RoomJoinOptions {
  name?: string;
  playerId?: string;
  mode?: MatchMode;
  team?: string;
  priv?: boolean;
  roomCode?: string;
  loadout?: unknown;
  arena?: { lat?: number; lng?: number; radiusM?: number };
}

interface Envelope {
  k: string;
  id?: string;
  from?: string;
  to?: string;
  p?: any;
}

type Unsub = () => void;

// ---------- client-side room (drop-in for the old Colyseus Room) ----------

export class RealtimeRoom {
  readonly sessionId = `s_${randCode(10)}`;
  roomId = ""; // === roomCode
  state: any = null; // plain state; players/loot are real Maps
  isHost = false;
  hostSim: HostSim | null = null;

  private ch: RealtimeChannel | null = null;
  private msgHandlers = new Map<string, Set<(p: any) => void>>();
  private stateHandlers = new Set<() => void>();
  private joinResolve: ((r: RealtimeRoom) => void) | null = null;
  private joinReject: ((e: JoinError) => void) | null = null;
  private hostLastSeen = 0;
  private closed = false;

  // ----- wiring -----

  private wireChannel() {
    this.ch!.on("broadcast", { event: CH_EVENT }, ({ payload }: { payload: Envelope }) => {
      const env = payload;
      switch (env.k) {
        case "msg":
        case "join":
          this.hostSim?.route(env);
          break;
        case "hb":
          if (env.p?.host) this.hostLastSeen = Date.now();
          else if (this.isHost) this.hostSim?.touch(env.from!);
          break;
        case "leave":
          this.hostSim?.route(env);
          if (!this.isHost && env.from === this.state?.creatorId) {
            this.dispatchEvent(EVT.MATCH_END, {
              winnerId: "",
              winnerName: "",
              results: [],
              hostLeft: true,
            });
            void this.leave();
          }
          break;
        case "evt":
          if (!env.to || env.to === this.sessionId) this.dispatchEvent(env.id!, env.p);
          break;
        case "state":
          this.applyState(env.p);
          break;
        case "welcome":
          if (env.to === this.sessionId) {
            this.applyState(env.p.state);
            this.joinResolve?.(this);
          }
          break;
        case "join_reject":
          if (env.to === this.sessionId) this.joinReject?.(new JoinError(env.p?.code ?? "join_rejected"));
          break;
      }
    });
  }

  private dispatchEvent(id: string, p: any) {
    this.msgHandlers.get(id)?.forEach((cb) => cb(p));
    if (id === EVT.KILL_FEED) { /* no-op: plain passthrough */ }
  }

  private applyState(raw: any) {
    this.state = {
      ...raw,
      players: new Map(Object.entries(raw.players ?? {})),
      loot: new Map(Object.entries(raw.loot ?? {})),
      drones: new Map(Object.entries(raw.drones ?? {})),
    };
    this.stateHandlers.forEach((cb) => cb());
  }

  private async post(env: Envelope) {
    await this.ch!.send({
      type: "broadcast",
      event: CH_EVENT,
      payload: env,
    }).catch(() => {});
  }

  private async subscribe(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new JoinError("channel_timeout")), 10000);
      this.ch!.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(t);
          resolve();
        }
        if (status === "CHANNEL_ERROR") {
          clearTimeout(t);
          reject(new JoinError("channel_error"));
        }
      });
    });
  }

  // ----- public API (mirrors colyseus Room) -----

  send(id: string, payload?: any) {
    if (this.closed) return;
    const env: Envelope = { k: "msg", id, from: this.sessionId, p: payload };
    if (this.isHost && this.hostSim) this.hostSim.route(env);
    else void this.post(env);
  }

  onMessage(id: string, cb: (p: any) => void): Unsub {
    let set = this.msgHandlers.get(id);
    if (!set) this.msgHandlers.set(id, (set = new Set()));
    set.add(cb);
    return () => set!.delete(cb);
  }

  onStateChange(cb: () => void): Unsub {
    this.stateHandlers.add(cb);
    return () => this.stateHandlers.delete(cb);
  }

  async leave() {
    if (this.closed) return;
    this.closed = true;
    await this.post({ k: "leave", from: this.sessionId });
    this.hostSim?.dispose();
    if (this.ch) void getSupabase()?.removeChannel(this.ch);
    this.ch = null;
  }

  // ----- static join/create -----

  /** Create a room — this device becomes the authoritative host. */
  static async create(opts: RoomJoinOptions): Promise<RealtimeRoom> {
    const sb = roomClient();
    if (!sb) throw new JoinError("arena_offline");
    const room = new RealtimeRoom();
    room.isHost = true;
    room.roomId = (opts.roomCode?.trim().toUpperCase() || randCode(4));
    room.ch = sb.channel(chName(room.roomId), {
      config: { broadcast: { self: false } },
    });
    room.wireChannel();
    room.hostSim = new HostSim(room, opts);
    await room.subscribe();
    // register + join self through the same path clients use
    room.hostSim.register();
    await room.hostSim.handleJoin({ from: room.sessionId, p: opts });
    return room;
  }

  /** Join an existing room by its code. */
  static async joinById(
    code: string,
    opts: RoomJoinOptions
  ): Promise<RealtimeRoom> {
    const sb = roomClient();
    if (!sb) throw new JoinError("arena_offline");
    const room = new RealtimeRoom();
    room.roomId = code.trim().toUpperCase();
    room.ch = sb.channel(chName(room.roomId), {
      config: { broadcast: { self: false } },
    });
    room.wireChannel();
    await room.subscribe();

    return new Promise((resolve, reject) => {
      room.joinResolve = resolve;
      room.joinReject = reject;
      const t = setTimeout(() => reject(new JoinError("room_not_found")), 8000);
      const done = (fn: (v: any) => void, v: any) => {
        clearTimeout(t);
        fn(v);
      };
      room.joinResolve = (r) => done(resolve, r);
      room.joinReject = (e) => done(reject, e);
      void room.post({ k: "join", from: room.sessionId, p: opts });
      room.startHostWatch();
    });
  }

  /** Quick match: first fresh public lobby room, else create one. */
  static async joinOrCreate(opts: RoomJoinOptions): Promise<RealtimeRoom> {
    const { listRooms } = await import("./registry");
    const rooms = await listRooms();
    const open = rooms.find(
      (r) =>
        r.metadata?.phase === "lobby" &&
        r.metadata?.mode === (opts.mode ?? "4v4") &&
        r.clients < r.maxClients
    );
    if (open) {
      try {
        return await RealtimeRoom.joinById(open.roomId, opts);
      } catch {
        /* fallthrough → create */
      }
    }
    return RealtimeRoom.create(opts);
  }

  /** Clients: watch host heartbeat; host dead → abort match politely. */
  private startHostWatch() {
    if (this.isHost) return;
    this.hostLastSeen = Date.now();
    const iv = setInterval(() => {
      if (this.closed) return clearInterval(iv);
      void this.post({ k: "hb", from: this.sessionId });
      if (Date.now() - this.hostLastSeen > HB_STALE_MS) {
        clearInterval(iv);
        this.dispatchEvent(EVT.MATCH_END, {
          winnerId: "",
          winnerName: "",
          results: [],
          hostLeft: true,
        });
        void this.leave();
      }
    }, HB_MS);
    // host clients heartbeat too (so host sees them)
  }
}

// ---------- authoritative host simulation (ported from BattleRoom) ----------

class HostSim {
  state: any;
  private room: RealtimeRoom;
  private loadouts = new Map<string, Loadout>();
  private lastSeen = new Map<string, Map<string, number>>();
  private seenDistance = new Map<string, Map<string, number>>();
  private lastShotAt = new Map<string, number>();
  private fireLog = new Map<string, number[]>();
  private lastHb = new Map<string, number>();
  private zoneTimer: ReturnType<typeof setInterval> | null = null;
  private hbTimer: ReturnType<typeof setInterval> | null = null;
  private registryTimer: ReturnType<typeof setInterval> | null = null;
  private droneTimer: ReturnType<typeof setInterval> | null = null;
  private nextWaveAt = 0;
  private arena: { lat?: number; lng?: number; radiusM?: number };
  private opts: RoomJoinOptions;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(room: RealtimeRoom, opts: RoomJoinOptions) {
    this.room = room;
    this.opts = opts;
    this.arena = opts.arena ?? {};
    this.state = {
      phase: "lobby",
      mode: opts.mode ?? "4v4",
      roomCode: room.roomId,
      creatorId: "",
      countdownEndsAt: 0,
      startedAt: 0,
      zonePhase: 0,
      zoneRadiusM: this.arena.radiusM ?? 120,
      arenaLat: this.arena.lat ?? 0,
      arenaLng: this.arena.lng ?? 0,
      hasArena: this.arena.lat != null && this.arena.lng != null,
      playersAlive: 0,
      winnerId: "",
      wave: 0,
      players: new Map<string, any>(),
      loot: new Map<string, any>(),
      drones: new Map<string, any>(),
    };
    this.spawnLoot();
  }

  // ----- messaging entry -----

  route(env: Envelope) {
    if (env.k === "join") void this.handleJoin(env as any);
    else if (env.k === "leave") this.handleLeave(env.from!);
    else if (env.k === "msg") this.handleMsg(env.from!, env.id!, env.p);
  }

  touch(sid: string) {
    this.lastHb.set(sid, Date.now());
  }

  private emit(id: string, p: any, to?: string) {
    const env: Envelope = { k: "evt", id, to, p };
    void this.room["post"](env);
    if (!to || to === this.room.sessionId) this.room["dispatchEvent"](id, p);
  }

  private emitState() {
    const raw = {
      ...this.state,
      players: Object.fromEntries(this.state.players),
      loot: Object.fromEntries(this.state.loot),
      drones: Object.fromEntries(this.state.drones),
    };
    const env: Envelope = { k: "state", p: raw };
    void this.room["post"](env);
    this.room["applyState"](raw);
  }

  // ----- join / leave -----

  async handleJoin(env: { from: string; p: RoomJoinOptions }) {
    const sid = env.from;
    const opts = env.p ?? {};
    try {
      if (this.state.phase === "ended") throw new JoinError("match_ended");
      if (this.state.phase !== "lobby") throw new JoinError("match_in_progress");
      if (this.state.players.size >= GAME.MAX_PLAYERS)
        throw new JoinError("room_full");
      const loadout = validateLoadout(opts.loadout);
      const team = this.computeTeam(opts);
      if (!team) throw new JoinError("team_full");

      this.loadouts.set(sid, loadout);
      if (!this.state.creatorId) this.state.creatorId = sid;

      const p: any = {
        playerId: opts.playerId || sid,
        name: (opts.name || "Player").slice(0, 24),
        code: randCode(6),
        team,
        ready: false,
        alive: true,
        connected: true,
        hp: GAME.STARTING_HP,
        armor: 0,
        currentSlot: "primary",
        primaryWeapon: loadout.primary,
        secondaryWeapon: loadout.secondary,
        meleeWeapon: loadout.melee,
        utilityItem: loadout.utility ?? "",
        primaryAmmo: weaponById(loadout.primary)!.magazine,
        secondaryAmmo: weaponById(loadout.secondary)!.magazine,
        reserveAmmo: weaponById(loadout.primary)!.reserveAmmo,
        reloading: false,
        kills: 0,
        damageDealt: 0,
        placement: 0,
        lat: 0,
        lng: 0,
        hasGeo: false,
        insideZone: true,
        joinedAt: Date.now(),
      };
      this.state.players.set(sid, p);
      this.lastHb.set(sid, Date.now());
      this.state.playersAlive = this.alivePlayers().length;
      this.emit(EVT.KILL_FEED, { text: `${p.name} memasuki arena` });
      void this.postTo(sid, "welcome", { state: this.serialized() });
      this.emitState();
      this.syncRegistry();
    } catch (e) {
      const code = e instanceof JoinError ? e.code : "join_failed";
      console.warn("[hostsim] join rejected:", code, e instanceof JoinError ? "" : e);
      void this.postTo(sid, "join_reject", { code });
    }
  }

  private postTo(sid: string, k: string, p: any) {
    return this.room["post"]({ k, to: sid, p });
  }

  private serialized() {
    return {
      ...this.state,
      players: Object.fromEntries(this.state.players),
      loot: Object.fromEntries(this.state.loot),
      drones: Object.fromEntries(this.state.drones),
    };
  }

  handleLeave(sid: string) {
    const p = this.state.players.get(sid);
    if (!p) return;
    if (this.state.phase === "live" && p.alive) {
      // mark disconnected; grace 20s then eliminate
      p.connected = false;
      this.emitState();
      this.timers.push(
        setTimeout(() => {
          if (!p.connected) this.eliminate(sid, "");
        }, 20000)
      );
      return;
    }
    if (this.state.phase === "lobby" || this.state.phase === "countdown") {
      this.state.players.delete(sid);
      this.loadouts.delete(sid);
      this.state.playersAlive = this.alivePlayers().length;
      if (sid === this.state.creatorId) {
        this.state.creatorId = this.state.players.keys().next().value ?? "";
      }
      this.emitState();
      this.syncRegistry();
    }
  }

  // heartbeat garbage-collection (client crashed / tab closed)
  startWatchdog() {
    this.hbTimer = setInterval(() => {
      const now = Date.now();
      for (const [sid, p] of this.state.players) {
        if (sid === this.room.sessionId) continue;
        const last = this.lastHb.get(sid) ?? p.joinedAt;
        if (now - last > HB_STALE_MS * 2 && p.connected) {
          this.handleLeave(sid);
        }
      }
    }, HB_MS);
  }

  // ----- team logic (identical to BattleRoom) -----

  private computeTeam(opts: RoomJoinOptions): string | null {
    const mode = this.state.mode;
    if (mode === "training") return "A";
    const cap = TEAM_SIZE[mode] ?? 4;
    const count = (t: string) =>
      [...this.state.players.values()].filter((p: any) => p.team === t).length;
    const wanted = opts.team?.toUpperCase();
    if (wanted === "A" || wanted === "B")
      return count(wanted) < cap ? wanted : null;
    const a = count("A"),
      b = count("B");
    if (a <= b && a < cap) return "A";
    if (b < cap) return "B";
    if (a < cap) return "A";
    return null;
  }

  private occupiedTeams(): Set<string> {
    return new Set(
      [...this.state.players.values()].map((p: any) => p.team).filter(Boolean)
    );
  }

  private canStart(): boolean {
    if (this.state.mode === "training") return this.state.players.size >= 1;
    return this.occupiedTeams().size >= 2;
  }

  // ----- message handlers (identical to BattleRoom) -----

  private handleMsg(sid: string, id: string, payload: any) {
    const p = this.state.players.get(sid);
    switch (id) {
      case MSG.READY: {
        if (this.state.phase !== "lobby" || !p) return;
        p.ready = payload?.ready === true;
        this.emitState();
        this.maybeStartCountdown();
        break;
      }
      case MSG.SET_LOADOUT: {
        if (this.state.phase !== "lobby" || !p) return;
        try {
          const l = validateLoadout(payload);
          this.loadouts.set(sid, l);
          Object.assign(p, {
            primaryWeapon: l.primary,
            secondaryWeapon: l.secondary,
            meleeWeapon: l.melee,
            utilityItem: l.utility ?? "",
            primaryAmmo: weaponById(l.primary)!.magazine,
            secondaryAmmo: weaponById(l.secondary)!.magazine,
            reserveAmmo: weaponById(l.primary)!.reserveAmmo,
            currentSlot: "primary",
            reloading: false,
          });
          this.emitState();
        } catch {
          this.emit(EVT.REJECT, { code: "invalid_loadout" }, sid);
        }
        break;
      }
      case MSG.FORCE_START: {
        if (this.state.phase !== "lobby" || sid !== this.state.creatorId) return;
        if (!this.canStart()) {
          this.emit(EVT.REJECT, { code: "need_enemy_team" }, sid);
          return;
        }
        this.startCountdown();
        break;
      }
      case MSG.CHOOSE_TEAM: {
        if (this.state.phase !== "lobby" || !p) return;
        const parsed = ChooseTeamSchema.safeParse(payload);
        if (!parsed.success) return;
        const cap = TEAM_SIZE[this.state.mode] ?? 4;
        const target = parsed.data.team;
        const count = [...this.state.players.values()].filter(
          (pl: any) => pl.team === target
        ).length;
        if (p.team !== target && count >= cap) {
          this.emit(EVT.REJECT, { code: "team_full" }, sid);
          return;
        }
        p.team = target;
        p.ready = false;
        this.emitState();
        break;
      }
      case MSG.TARGET_SEEN: {
        const parsed = TargetSeenSchema.safeParse(payload);
        if (!parsed.success) return;
        const { code, distanceM } = parsed.data;
        let m = this.lastSeen.get(sid);
        if (!m) this.lastSeen.set(sid, (m = new Map()));
        m.set(code, Date.now());
        let d = this.seenDistance.get(sid);
        if (!d) this.seenDistance.set(sid, (d = new Map()));
        if (typeof distanceM === "number") d.set(code, distanceM);
        break;
      }
      case MSG.SHOOT:
        this.handleShoot(sid, payload);
        break;
      case MSG.RELOAD:
        this.handleReload(sid);
        break;
      case MSG.PICKUP: {
        const parsed = PickupSchema.safeParse(payload);
        if (!parsed.success || !p) return;
        this.handlePickup(sid, parsed.data.code);
        break;
      }
      case MSG.USE_ITEM: {
        const parsed = UseItemSchema.safeParse(payload);
        if (!parsed.success || !p?.alive) return;
        const item = itemById(parsed.data.itemId);
        if (!item?.effect) return;
        if (item.effect.healHp) p.hp = Math.min(GAME.MAX_HP, p.hp + item.effect.healHp);
        if (item.effect.addArmor)
          p.armor = Math.min(GAME.MAX_ARMOR, p.armor + item.effect.addArmor);
        if (item.effect.ammoAmount) p.reserveAmmo += item.effect.ammoAmount;
        this.emit(EVT.KILL_FEED, { text: `Item dipakai: ${item.name}` });
        this.emitState();
        break;
      }
      case MSG.SWITCH_WEAPON: {
        const parsed = SwitchWeaponSchema.safeParse(payload);
        if (!parsed.success || !p?.alive || p.reloading) return;
        p.currentSlot = parsed.data.slot;
        break;
      }
      case MSG.POSITION: {
        const parsed = PositionSchema.safeParse(payload);
        if (!parsed.success || !p) return;
        const { lat, lng, insideZone } = parsed.data;
        if (typeof lat === "number" && typeof lng === "number") {
          p.lat = lat;
          p.lng = lng;
          p.hasGeo = true;
        }
        if (typeof insideZone === "boolean" && this.arena.lat != null)
          p.insideZone = insideZone;
        break;
      }
    }
  }

  // ----- combat (identical to BattleRoom) -----

  private weaponForSlot(p: any): WeaponDef | undefined {
    const id =
      p.currentSlot === "primary"
        ? p.primaryWeapon
        : p.currentSlot === "secondary"
        ? p.secondaryWeapon
        : p.meleeWeapon;
    return weaponById(id);
  }

  private ammoForSlot(p: any): number {
    return p.currentSlot === "primary"
      ? p.primaryAmmo
      : p.currentSlot === "secondary"
      ? p.secondaryAmmo
      : 1;
  }

  private handleShoot(sid: string, raw: unknown) {
    if (this.state.phase !== "live") return;
    const p = this.state.players.get(sid);
    if (!p) return;
    const parsed = ShootSchema.safeParse(raw);
    if (!parsed.success) return;
    const req = parsed.data;
    const weapon = this.weaponForSlot(p);
    if (!weapon) return;

    const now = Date.now();
    const log = this.fireLog.get(sid) ?? [];
    const recent = log.filter((t) => now - t < 1000);
    if (recent.length >= GAME.GLOBAL_FIRE_CAP_RPS) {
      this.emit(EVT.REJECT, { code: "rate_limited" }, sid);
      return;
    }
    recent.push(now);
    this.fireLog.set(sid, recent);

    const check = canFire({
      weapon,
      alive: p.alive,
      reloading: p.reloading,
      ammo: this.ammoForSlot(p),
      lastShotAt: this.lastShotAt.get(sid) ?? 0,
      now,
    });
    if (!check.ok) {
      this.emit(EVT.REJECT, { code: check.reason }, sid);
      return;
    }

    this.lastShotAt.set(sid, now);
    if (weapon.category !== "melee") {
      if (p.currentSlot === "primary") p.primaryAmmo -= 1;
      else p.secondaryAmmo -= 1;
    }

    let result: any = { hit: false, damage: 0, killed: false };
    const drone = req.targetCode ? this.state.drones.get(req.targetCode) : null;
    if (drone) {
      // training drones — no TARGET_SEEN required: aim accuracy comes from
      // the client-reported aimError (same trust level as seen-checks)
      const chance = hitChance(weapon, {
        aimError: req.aimError,
        distanceM: drone.dist,
      });
      if (Math.random() <= chance) {
        const dmg = damageAtDistance(weapon, drone.dist);
        drone.hp -= dmg;
        p.damageDealt += dmg;
        const killed = drone.hp <= 0;
        result = {
          targetId: drone.code,
          targetName: drone.name,
          hit: true,
          damage: dmg,
          killed,
        };
        if (killed) {
          this.state.drones.delete(drone.code);
          p.kills += 1;
          this.emit(EVT.KILL_FEED, { text: `${p.name} menghancurkan ${drone.name}` });
        }
      }
    } else if (req.targetCode) {
      const target = [...this.state.players.entries()].find(
        ([tsid, pl]: [string, any]) => pl.code === req.targetCode && tsid !== sid
      )?.[1];
      const seenAt = this.lastSeen.get(sid)?.get(req.targetCode) ?? 0;
      const seenValid = now - seenAt <= GAME.TARGET_SEEN_TTL_MS;
      const claimedDist =
        this.seenDistance.get(sid)?.get(req.targetCode) ??
        req.distanceM ??
        weapon.rangeMeters;

      if (!target || !target.alive) {
        result = { hit: false, damage: 0, killed: false, reason: "target_invalid" };
      } else if (p.team && target.team === p.team) {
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
            ([, pl]: [string, any]) => pl === target
          )![0];
          const killed = target.hp <= 0;
          result = {
            targetId: targetSid,
            targetName: target.name,
            hit: true,
            damage: applied.applied,
            killed,
          };
          this.emit(
            EVT.YOU_WERE_HIT,
            {
              from: p.name,
              weaponId: weapon.id,
              damage: applied.applied,
              hp: target.hp,
              armor: target.armor,
            },
            targetSid
          );
          if (killed) this.eliminate(targetSid, sid);
        }
      }
    }

    this.emit(EVT.SHOT, {
      shooterId: sid,
      shooterName: p.name,
      weaponId: weapon.id,
      ...result,
    });
    this.emitState();
  }

  private handleReload(sid: string) {
    const p = this.state.players.get(sid);
    if (!p || !p.alive || p.reloading || this.state.phase !== "live") return;
    const weapon = this.weaponForSlot(p);
    if (!weapon || weapon.category === "melee") return;
    const ammo = this.ammoForSlot(p);
    if (ammo >= weapon.magazine || p.reserveAmmo <= 0) return;
    p.reloading = true;
    this.emitState();
    this.timers.push(
      setTimeout(() => {
        const pl = this.state.players.get(sid);
        if (!pl) return;
        pl.reloading = false;
        const need = weapon.magazine - this.ammoForSlot(pl);
        const take = Math.min(need, pl.reserveAmmo);
        if (pl.currentSlot === "primary") pl.primaryAmmo += take;
        else pl.secondaryAmmo += take;
        pl.reserveAmmo -= take;
        this.emitState();
      }, weapon.reloadMs)
    );
  }

  private handlePickup(sid: string, code: string) {
    const p = this.state.players.get(sid);
    if (!p || !p.alive || this.state.phase !== "live") return;
    const loot = [...this.state.loot.values()].find(
      (l: any) => l.code === code.toUpperCase()
    );
    if (!loot || loot.taken) {
      this.emit(EVT.REJECT, { code: "loot_unavailable" }, sid);
      return;
    }
    loot.taken = true;
    loot.takenBy = sid;
    const def = itemById(loot.itemId);
    if (def?.effect) {
      if (def.effect.ammoAmount) p.reserveAmmo += def.effect.ammoAmount;
      if (def.effect.addArmor)
        p.armor = Math.min(GAME.MAX_ARMOR, p.armor + def.effect.addArmor);
      if (def.effect.healHp) p.hp = Math.min(GAME.MAX_HP, p.hp + def.effect.healHp);
    }
    this.emit(EVT.LOOT_TAKEN, {
      lootCode: loot.code,
      itemId: loot.itemId,
      byId: sid,
      byName: p.name,
    });
    this.emitState();
  }

  // ----- training drones (Light-Wars-style solo mode) -----

  private startDrones() {
    this.nextWaveAt = Date.now() + 2000; // breathing room after countdown
    this.droneTimer = setInterval(() => this.tickDrones(), 700);
  }

  private nextDroneWave() {
    const w = (this.state.wave += 1);
    const boss = w % 5 === 0;
    const count = boss ? 1 : Math.min(2 + w, 7);
    for (let i = 0; i < count; i++) {
      const code = `D${randCode(4)}`;
      const maxHp = boss ? 240 : 40 + w * 10;
      this.state.drones.set(code, {
        code,
        name: boss ? "BOSS DRONE" : `DRONE ${w}.${i + 1}`,
        hp: maxHp,
        maxHp,
        x: 0.15 + Math.random() * 0.7, // normalized screen coords
        y: 0.15 + Math.random() * 0.4,
        w: boss ? 0.2 : 0.11,
        h: boss ? 0.3 : 0.17,
        dist: boss ? 10 + Math.random() * 10 : 5 + Math.random() * 20,
        boss,
        nextAtk: Date.now() + 3000 + Math.random() * 4000,
      });
    }
    this.emit(EVT.KILL_FEED, {
      text: boss ? `BOSS DRONE — gelombang ${w}` : `Gelombang ${w}: ${count} drone masuk`,
    });
    this.emitState();
  }

  private tickDrones() {
    if (this.state.phase !== "live") return;
    const now = Date.now();
    if (this.state.drones.size === 0) {
      if (!this.nextWaveAt) this.nextWaveAt = now + 3000;
      if (now >= this.nextWaveAt) {
        this.nextWaveAt = 0;
        this.nextDroneWave();
      }
      return;
    }
    for (const d of this.state.drones.values()) {
      d.x = Math.min(0.92, Math.max(0.08, d.x + (Math.random() - 0.5) * 0.05));
      d.y = Math.min(0.65, Math.max(0.12, d.y + (Math.random() - 0.5) * 0.035));
      d.dist = Math.min(40, Math.max(4, d.dist + (Math.random() - 0.5) * 2.5));
      if (now >= d.nextAtk) {
        d.nextAtk = now + (d.boss ? 2000 : 3500) + Math.random() * 3000;
        this.droneStrike(d);
      }
    }
    this.emitState();
  }

  private droneStrike(d: any) {
    const alive = this.alivePlayers();
    if (!alive.length) return;
    const [sid, p] = alive[Math.floor(Math.random() * alive.length)];
    const dmg = d.boss ? 14 + Math.floor(Math.random() * 10) : 5 + Math.floor(Math.random() * 7);
    const applied = applyArmorAbsorb(p.hp, p.armor, dmg);
    p.hp = applied.hp;
    p.armor = applied.armor;
    this.emit(
      EVT.YOU_WERE_HIT,
      { from: d.name, weaponId: "drone", damage: applied.applied, hp: p.hp, armor: p.armor },
      sid
    );
    this.emit(EVT.KILL_FEED, { text: `${d.name} ▸ ${p.name} -${applied.applied}` });
    if (p.hp <= 0) this.eliminate(sid, "", d.name);
  }

  // ----- match lifecycle (identical to BattleRoom) -----

  private alivePlayers(): [string, any][] {
    return [...this.state.players.entries()].filter(([, p]: [string, any]) => p.alive);
  }

  private maybeStartCountdown() {
    const players = [...this.state.players.values()];
    if (
      players.length >= 1 &&
      players.every((p: any) => p.ready) &&
      this.canStart()
    ) {
      this.startCountdown();
    }
  }

  private startCountdown() {
    if (this.state.phase !== "lobby") return;
    this.state.phase = "countdown";
    this.state.countdownEndsAt = Date.now() + GAME.COUNTDOWN_SECONDS * 1000;
    this.emit(EVT.COUNTDOWN, { endsAt: this.state.countdownEndsAt });
    this.emitState();
    this.syncRegistry();
    this.timers.push(
      setTimeout(() => this.startMatch(), GAME.COUNTDOWN_SECONDS * 1000)
    );
  }

  private startMatch() {
    if (this.state.phase !== "countdown") return;
    this.state.phase = "live";
    this.state.startedAt = Date.now();
    this.state.playersAlive = this.alivePlayers().length;
    this.emitState();
    this.scheduleZone();
    if (this.state.mode === "training") this.startDrones();
    this.syncRegistry();
    this.timers.push(
      setTimeout(() => this.finishMatch(), GAME.MATCH_TIMEOUT_MIN * 60 * 1000)
    );
  }

  private spawnLoot() {
    const count = Math.max(6, this.state.players.size * 2);
    const pool = ITEMS.filter((i) =>
      ["medkit", "armor", "ammo", "utility"].includes(i.category)
    );
    for (let i = 0; i < count; i++) {
      const def = pool[i % pool.length];
      const code = `L${randCode(4)}`;
      this.state.loot.set(code, {
        code,
        itemId: def.id,
        name: def.name,
        rarity: def.rarity,
        taken: false,
        takenBy: "",
      });
    }
  }

  private scheduleZone() {
    let t = 0;
    GAME.ZONE_PHASES.forEach((ph, i) => {
      t += ph.waitSec * 1000;
      this.timers.push(
        setTimeout(() => {
          this.emit(EVT.ZONE, { event: "warn", phase: i + 1, inSec: ph.warnSec });
        }, t - ph.warnSec * 1000)
      );
      this.timers.push(
        setTimeout(() => {
          this.state.zonePhase = i + 1;
          this.state.zoneRadiusM = Math.round(this.state.zoneRadiusM * 0.7);
          this.emit(EVT.ZONE, {
            event: "shrink",
            phase: i + 1,
            radiusM: this.state.zoneRadiusM,
          });
          this.emitState();
          this.startZoneDamage();
        }, t)
      );
    });
  }

  private startZoneDamage() {
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    this.zoneTimer = setInterval(() => {
      if (this.state.phase !== "live") return;
      const dps = GAME.ZONE_DPS[Math.min(this.state.zonePhase - 1, 3)] ?? 2;
      let dirty = false;
      for (const [sid, p] of this.state.players) {
        if (p.alive && p.hasGeo && !p.insideZone) {
          p.hp = Math.max(0, p.hp - dps);
          dirty = true;
          if (p.hp <= 0) this.eliminate(sid, "");
        }
      }
      if (dirty) this.emitState();
    }, 1000);
  }

  private eliminate(sid: string, bySessionId: string, byNameOverride?: string) {
    const p = this.state.players.get(sid);
    if (!p || !p.alive) return;
    p.alive = false;
    p.placement = this.alivePlayers().length + 1;
    const killer = bySessionId ? this.state.players.get(bySessionId) : null;
    if (killer) killer.kills += 1;
    this.emit(EVT.ELIMINATED, {
      playerId: sid,
      name: p.name,
      byId: bySessionId || null,
      byName: killer?.name ?? byNameOverride ?? "ZONE",
      placement: p.placement,
    });
    this.state.playersAlive = this.alivePlayers().length;

    const joined = this.state.players.size;
    if (this.state.mode === "training") {
      // solo drone run ends when the player falls; group training ends like normal
      if (this.state.playersAlive === 0 || (joined >= 2 && this.state.playersAlive <= 1))
        this.finishMatch();
      this.emitState();
      return;
    }
    const aliveTeams = new Set(this.alivePlayers().map(([, pl]: [string, any]) => pl.team));
    if (joined >= 2 && aliveTeams.size <= 1) this.finishMatch();
    this.emitState();
  }

  private finishMatch() {
    if (this.state.phase !== "live") return;
    this.state.phase = "ended";
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    const alive = this.alivePlayers();
    const winner = alive[0]?.[0] ?? "";
    this.state.winnerId = winner;
    const winnerTeam = winner ? this.state.players.get(winner)!.team : "";
    for (const [, pl] of this.state.players) {
      if (pl.alive || (winnerTeam && pl.team === winnerTeam)) pl.placement = 1;
    }

    const now = Date.now();
    const entries: MatchResultEntry[] = [...this.state.players.entries()].map(
      ([sid, p]: [string, any]) => ({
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

    this.emit(EVT.MATCH_END, {
      winnerId: winner,
      winnerName: winner ? this.state.players.get(winner)!.name : "",
      results: entries,
      durationMs: now - this.state.startedAt,
    });
    this.emitState();
    this.syncRegistry();

    void fetch("/api/match/result", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: this.room.roomId,
        mode: this.state.mode,
        roomCode: this.state.roomCode,
        startedAt: this.state.startedAt,
        endedAt: now,
        entries,
      }),
    }).catch(() => {});
  }

  // ----- room registry (open_rooms) -----

  register() {
    this.startWatchdog();
    this.syncRegistry();
    this.registryTimer = setInterval(() => this.syncRegistry(true), 15000);
    // host heartbeat — clients use this to detect a dead host
    setInterval(() => {
      void this.room["post"]({
        k: "hb",
        from: this.room.sessionId,
        p: { host: true },
      });
    }, HB_MS);
  }

  private syncRegistry(heartbeatOnly = false) {
    const sb = getSupabase();
    if (!sb) return;
    const row: any = {
      code: this.state.roomCode,
      updated_at: new Date().toISOString(),
    };
    if (!heartbeatOnly) {
      row.mode = this.state.mode;
      row.priv = Boolean(this.opts.priv);
      row.phase = this.state.phase;
      row.clients = this.state.players.size;
      row.max_clients = GAME.MAX_PLAYERS;
      row.host_name =
        this.state.players.get(this.state.creatorId)?.name ?? null;
    }
    void sb.from("open_rooms").upsert(row).then(() => {});
  }

  dispose() {
    this.timers.forEach(clearTimeout);
    if (this.zoneTimer) clearInterval(this.zoneTimer);
    if (this.droneTimer) clearInterval(this.droneTimer);
    if (this.hbTimer) clearInterval(this.hbTimer);
    if (this.registryTimer) clearInterval(this.registryTimer);
    const sb = getSupabase();
    if (sb) {
      // match over → mark ended; died mid-match → delete row
      if (this.state.phase === "ended") {
        void sb.from("open_rooms").delete().eq("code", this.state.roomCode).then(() => {});
      } else {
        void this.room["post"]({ k: "leave", from: this.room.sessionId });
        void sb.from("open_rooms").delete().eq("code", this.state.roomCode).then(() => {});
      }
    }
  }
}
