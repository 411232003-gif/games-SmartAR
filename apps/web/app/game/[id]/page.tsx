"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import QRCode from "react-qr-code";
import {
  MSG,
  EVT,
  GAME,
  weaponById,
  itemById,
  markerText,
  fireIntervalMs,
  type MatchResultEntry,
} from "@kasatgas/shared";
import { getActiveRoom, setActiveRoom } from "@/lib/roomStore";
import { getSupabase } from "@/lib/supabase";
import { createQrDetector, createPersonDetector, createFaceIdentifier, type DetectedMarker } from "@/lib/detection";
import { FxLayer } from "@/lib/fx";
import { sfx } from "@/lib/audio";
import WeaponView from "@/components/WeaponView";
import {
  Crosshair,
  Camera,
  CameraOff,
  RotateCcw,
  Backpack,
  X,
  QrCode,
  Package,
  RefreshCw,
  Cross,
} from "lucide-react";

type Stage = "setup" | "live" | "eliminated" | "ended";

const SHOT_REASON: Record<string, string> = {
  target_not_visible: "Target belum terkunci — tahan QR musuh di layar",
  friendly_fire: "Itu rekan satu tim — tidak kena damage",
  out_of_range: "Terlalu jauh untuk senjata ini",
  target_invalid: "Target tidak valid",
};

interface HudPrefs {
  scale: number;
  fireLeft: boolean;
  radar: boolean;
  feed: boolean;
}

function loadHudPrefs(): HudPrefs {
  const d = { scale: 1, fireLeft: false, radar: true, feed: true };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem("kstg_hud") ?? "{}") };
  } catch {
    return d;
  }
}

interface SeenTarget extends DetectedMarker {
  name: string;
  hp: number;
  dist: number;
  lastAt: number;
}

export default function GamePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const room = getActiveRoom();

  const videoRef = useRef<HTMLVideoElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<FxLayer | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef(createQrDetector());
  const personDetRef = useRef(createPersonDetector());
  const faceIdRef = useRef(createFaceIdentifier());
  const firingRef = useRef(false);
  const fireTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastShotRef = useRef(0);
  const geoWatchRef = useRef<number | null>(null);
  const lastPosSentRef = useRef(0);
  const targetsRef = useRef<Map<string, SeenTarget>>(new Map());

  const [stage, setStage] = useState<Stage>("setup");
  const [camError, setCamError] = useState("");
  const [camOn, setCamOn] = useState(false);
  const [tick, setTick] = useState(0);
  const [targets, setTargets] = useState<SeenTarget[]>([]);
  const [feed, setFeed] = useState<string[]>([]);
  const [zoneMsg, setZoneMsg] = useState("");
  const [results, setResults] = useState<MatchResultEntry[]>([]);
  const [winner, setWinner] = useState("");
  const [showMarker, setShowMarker] = useState(false);
  const [showInv, setShowInv] = useState(false);
  const [heading, setHeading] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [portrait, setPortrait] = useState(false);
  const [hud] = useState<HudPrefs>(loadHudPrefs);
  const noTargetHintRef = useRef(0);
  const [fireTick, setFireTick] = useState(0);
  const [tagCard, setTagCard] = useState<{ from: string; weaponId?: string; damage: number } | null>(null);
  const tagTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const s = room?.state as any;
  const me = s?.players.get(room!.sessionId);

  const pushFeed = useCallback((t: string) => {
    setFeed((f) => [t, ...f].slice(0, 4));
  }, []);

  /* ---------- room guard + listeners ---------- */
  useEffect(() => {
    if (!room || room.roomId !== params.id) {
      router.replace("/play");
      return;
    }
    const offState = room.onStateChange(() => {
      setTick((t) => t + 1);
      const st = (room.state as any).phase;
      if (st === "live" && stage === "setup") {
        // waiting room already routes here on countdown end
      }
    });
    const offShot = room.onMessage(EVT.SHOT, (m: any) => {
      if (m.shooterId !== room.sessionId) {
        // enemy tracers get a faint directional flash
        fxRef.current?.damageFlash();
      }
      if (m.hit && m.shooterId === room.sessionId) {
        sfx.hitConfirm();
        const t = targetsRef.current.get(m.targetId);
        const dr = (room.state as any)?.drones?.get(m.targetId);
        const hx = t?.cx ?? dr?.x ?? 0.5;
        const hy = t?.cy ?? dr?.y ?? 0.5;
        fxRef.current?.hitMarker(hx, hy, m.killed);
        fxRef.current?.damageNumber(hx, hy - 0.1, m.damage);
        if (m.killed) { sfx.kill(); pushFeed(`Kamu mengeliminasi ${m.targetName}`); }
        else pushFeed(`Hit ${m.targetName} -${m.damage}`);
      } else if (!m.hit && m.shooterId === room.sessionId) {
        pushFeed(SHOT_REASON[m.reason] ?? "Meleset");
      }
    });
    const offHit = room.onMessage(EVT.YOU_WERE_HIT, (m: any) => {
      sfx.damaged();
      fxRef.current?.damageFlash();
      fxRef.current?.crack(0.35 + Math.random() * 0.3, 0.3 + Math.random() * 0.4);
      pushFeed(`${m.from} menembakmu -${m.damage}`);
      // tag card — who shot you, like Light Wars
      setTagCard({ from: m.from, weaponId: m.weaponId, damage: m.damage });
      if (tagTimerRef.current) clearTimeout(tagTimerRef.current);
      tagTimerRef.current = setTimeout(() => setTagCard(null), 3200);
    });
    const offFeed = room.onMessage(EVT.KILL_FEED, (m: any) => pushFeed(m.text));
    const offElim = room.onMessage(EVT.ELIMINATED, (m: any) => {
      pushFeed(`${m.byName} ▸ ${m.name} (#${m.placement})`);
      if (m.playerId === room.sessionId) {
        sfx.eliminated();
        stopFiring();
        setStage("eliminated");
      }
    });
    const offZone = room.onMessage(EVT.ZONE, (m: any) => {
      if (m.event === "warn") {
        setZoneMsg(`ZONA MENGECIL DALAM ${m.inSec}s`);
        sfx.zoneWarn();
      } else {
        setZoneMsg(`ZONA FASE ${m.phase} — radius ${m.radiusM}m`);
        setTimeout(() => setZoneMsg(""), 4000);
      }
    });
    const offEnd = room.onMessage(EVT.MATCH_END, (m: any) => {
      setResults(m.results);
      setWinner(m.winnerName);
      if (m.winnerId === room.sessionId) sfx.win();
      setStage("ended");
    });
    const offRej = room.onMessage(EVT.REJECT, (m: any) => {
      if (m.code === "no_ammo") sfx.dryFire();
      if (m.code === "target_not_visible") pushFeed("Target tidak terverifikasi");
    });
    return () => {
      [offState, offShot, offHit, offFeed, offElim, offZone, offEnd, offRej].forEach(
        (f) => typeof f === "function" && f()
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, params.id]);

  /* ---------- camera ---------- */
  async function startCamera() {
    setCamError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Browser tidak mendukung kamera.");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      videoRef.current!.srcObject = stream;
      await videoRef.current!.play();
      setCamOn(true);
      fxRef.current = new FxLayer(fxCanvasRef.current!);
      fxRef.current.start();
      startDetection();
      startGeo();
      setStage("live");
      sfx.unlock();
      // iOS orientation permission (for compass) — best effort
      try {
        const DE = DeviceOrientationEvent as any;
        if (DE?.requestPermission) await DE.requestPermission();
      } catch { /* optional */ }
      // best-effort landscape lock — works on Android PWA; iOS ignores it
      try {
        await document.documentElement.requestFullscreen?.();
        await (screen.orientation as any)?.lock?.("landscape");
      } catch { /* unsupported — portrait overlay handles it */ }
    } catch (e) {
      setCamError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Izin kamera ditolak. Aktifkan di pengaturan browser lalu coba lagi."
          : `Kamera gagal: ${e instanceof Error ? e.message : e}`
      );
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    detectorRef.current.stop();
    personDetRef.current.stop();
    faceIdRef.current.stop();
    fxRef.current?.stop();
    if (geoWatchRef.current != null) navigator.geolocation.clearWatch(geoWatchRef.current);
  }

  /* ---------- detection ---------- */
  function startDetection() {
    const det = detectorRef.current;
    det.onDetect((markers) => {
      const now = Date.now();
      const st = room?.state as any;
      for (const m of markers) {
        if (m.kind === "player") {
          // map marker code → verified participant
          let targetName = "", targetHp = 0, targetSid = "";
          st?.players.forEach((p: any, sid: string) => {
            if (p.code === m.code) { targetName = p.name; targetHp = p.hp; targetSid = sid; }
          });
          if (!targetSid || targetSid === room!.sessionId) continue; // self/unknown → not targetable
          const dist = Math.min(100, Math.max(0.5, 0.07 / Math.max(0.01, m.w)));
          const prev = targetsRef.current.get(targetSid);
          targetsRef.current.set(targetSid, {
            ...m, name: targetName, hp: targetHp, dist, lastAt: now,
          });
          room!.send(MSG.TARGET_SEEN, { code: m.code, distanceM: dist, cx: m.cx, cy: m.cy });
        } else if (m.kind === "loot") {
          room!.send(MSG.PING_MARKER, { code: m.code }); // ignored by server; keeps schema open
          const l = { ...m, name: "LOOT", hp: 0, dist: 2, lastAt: now } as SeenTarget;
          l.code = m.code;
          targetsRef.current.set(`loot:${m.code}`, l);
        }
      }
      // expire stale targets
      for (const [k, v] of targetsRef.current) {
        if (now - v.lastAt > 900) targetsRef.current.delete(k);
      }
      setTargets([...targetsRef.current.values()]);
    });
    det.start(videoRef.current!);

    // person AI — resolves to the enemy only when exactly 1 is alive (1v1 /
    // last-man). Squads stay QR-only: a camera can't tell which account a body is.
    const pd = personDetRef.current;
    pd.onDetect((markers) => {
      const now = Date.now();
      const st = room?.state as any;
      const mySid = room!.sessionId;
      const meP = st?.players.get(mySid);
      const enemies = [...(st?.players.entries() ?? [])].filter(
        ([sid, p]: [string, any]) =>
          sid !== mySid && p.alive && (!p.team || p.team !== meP?.team)
      );
      if (enemies.length !== 1) return; // ambiguous — QR disambiguates
      const [esid, ep] = enemies[0] as [string, any];
      for (const m of markers) {
        const dist = Math.min(40, Math.max(0.5, 0.8 / Math.max(0.05, m.h)));
        targetsRef.current.set(esid, {
          ...m, kind: "player", code: ep.code, name: ep.name, hp: ep.hp, dist, lastAt: now,
        });
        room!.send(MSG.TARGET_SEEN, { code: ep.code, distanceM: dist, cx: m.cx, cy: m.cy });
      }
      setTargets([...targetsRef.current.values()]);
    });
    void pd.init().then((ok) => {
      if (ok && videoRef.current) pd.start(videoRef.current);
    });

    // Face ID — enrolled faces identify WHICH account a body is, so squad
    // members can be hit without QR too. Loads models + roster in background.
    const fid = faceIdRef.current;
    fid.onMatch((faces) => {
      const now = Date.now();
      const st = room?.state as any;
      const mySid = room!.sessionId;
      const meP = st?.players.get(mySid);
      for (const f of faces) {
        const found = [...(st?.players.entries() ?? [])].find(
          ([sid, p]: [string, any]) =>
            sid !== mySid && p.playerId === f.playerId && p.alive &&
            (!p.team || p.team !== meP?.team)
        );
        if (!found) continue;
        const [fsid, fp] = found as [string, any];
        // face box → estimated full-body region (whole body becomes shootable)
        const dist = Math.min(40, Math.max(0.5, 0.22 / Math.max(0.03, f.h)));
        const bodyH = Math.min(1 - Math.max(0, f.cy - f.h * 1.2), f.h * 4);
        targetsRef.current.set(fsid, {
          kind: "player",
          code: fp.code,
          name: fp.name,
          hp: fp.hp,
          dist,
          lastAt: now,
          cx: f.cx,
          cy: Math.min(0.98, f.cy + f.h * 1.4),
          w: Math.min(1, f.w * 2.2),
          h: bodyH,
        });
        room!.send(MSG.TARGET_SEEN, { code: fp.code, distanceM: dist, cx: f.cx, cy: f.cy });
      }
      setTargets([...targetsRef.current.values()]);
    });
    (async () => {
      const st = room?.state as any;
      const mySid = room!.sessionId;
      const ids = [...(st?.players.values() ?? [])]
        .filter((p: any) => p.playerId)
        .map((p: any) => p.playerId as string);
      const sb = getSupabase();
      if (!sb || ids.length === 0) return;
      const { data } = await sb
        .from("player_faces")
        .select("player_id, embedding")
        .in("player_id", ids);
      if (!data?.length) return;
      const ok = await fid.init(data.map((d: any) => ({ playerId: d.player_id, embedding: d.embedding })));
      if (ok && videoRef.current) fid.start(videoRef.current);
    })();
  }

  /* ---------- geolocation → zone ---------- */
  function startGeo() {
    if (!navigator.geolocation) return;
    geoWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastPosSentRef.current < GAME.POSITION_UPDATE_MS) return;
        lastPosSentRef.current = now;
        const st = room?.state as any;
        let inside: boolean | undefined;
        if (st?.hasArena) {
          const d = haversineM(pos.coords.latitude, pos.coords.longitude, st.arenaLat, st.arenaLng);
          inside = d <= st.zoneRadiusM;
        }
        room!.send(MSG.POSITION, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          insideZone: inside,
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  }

  /* ---------- compass + clock + orientation ---------- */
  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      const anyE = e as any;
      const h = anyE.webkitCompassHeading ?? (e.alpha != null ? 360 - e.alpha : null);
      if (h != null) {
        // circular low-pass — raw magnetometer jumps ±30° indoors
        setHeading((prev) => {
          if (prev == null) return Math.round(h);
          const d = ((h - prev + 540) % 360) - 180;
          return Math.round(prev + d * 0.2);
        });
      }
      setPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("resize", onOrient as any);
    const clock = setInterval(() => {
      const st = room?.state as any;
      if (st?.startedAt) setElapsed(Math.floor((Date.now() - st.startedAt) / 1000));
    }, 1000);
    return () => {
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("resize", onOrient as any);
      clearInterval(clock);
    };
  }, [room]);

  useEffect(() => () => { stopCamera(); stopFiring(); }, []);

  /* ---------- shooting ---------- */
  const bestTarget = useMemo(() => {
    // nearest-to-crosshair verified player target
    const players = targets.filter((t) => t.hp > 0 || t.name !== "LOOT");
    let best: SeenTarget | null = null;
    let bestErr = 1;
    for (const t of players) {
      if (t.name === "LOOT") continue;
      const err = Math.hypot(t.cx - 0.5, t.cy - 0.5) * 2;
      if (err < bestErr) { bestErr = err; best = t; }
    }
    return best ? { target: best, aimError: Math.min(1, bestErr) } : null;
  }, [targets]);

  const myWeapon = me ? weaponById(me.currentSlot === "primary" ? me.primaryWeapon : me.currentSlot === "secondary" ? me.secondaryWeapon : me.meleeWeapon) : undefined;
  const myAmmo = me ? (me.currentSlot === "primary" ? me.primaryAmmo : me.currentSlot === "secondary" ? me.secondaryAmmo : 0) : 0;

  const fire = useCallback(() => {
    if (!room || !me?.alive || !myWeapon) return;
    const now = Date.now();
    if (now - lastShotRef.current < fireIntervalMs(myWeapon) - 4) return;
    lastShotRef.current = now;

    const cat = myWeapon.category;
    if (cat === "shotgun") sfx.shotgunBlast();
    else if (cat === "sniper_rifle") sfx.sniperShot();
    else if (cat === "melee") sfx.melee();
    else sfx.shot();
    fxRef.current?.muzzleFlash();
    setFireTick((t) => t + 1);

    let targetCode = bestTarget?.target.code;
    let distanceM = bestTarget?.target.dist;
    let aimError = bestTarget?.aimError ?? 1;
    const drones: any[] = (room.state as any)?.drones
      ? [...(room.state as any).drones.values()]
      : [];
    // training drones: valid target when the crosshair is inside its box
    const drone =
      !targetCode &&
      drones.find(
        (d) =>
          Math.abs(d.x - 0.5) < d.w / 2 + 0.04 &&
          Math.abs(d.y - 0.5) < d.h / 2 + 0.04
      );
    if (drone) {
      targetCode = drone.code;
      distanceM = drone.dist;
      aimError = Math.min(1, Math.hypot(drone.x - 0.5, drone.y - 0.5) * 2.2);
    }

    const loot = targets.find((t) => t.name === "LOOT");
    if (!bestTarget && !drone && now - noTargetHintRef.current > 2500) {
      noTargetHintRef.current = now;
      pushFeed(
        drones.length
          ? "Bidik drone ke tengah crosshair lalu tembak"
          : "Bidik wajah/tubuh musuh atau tahan QR-nya di layar"
      );
    }
    room.send(MSG.SHOOT, { targetCode, distanceM, aimError });
    if (loot) { /* loot shown via separate button */ }
  }, [room, me, myWeapon, bestTarget, targets]);

  function startFiring() {
    if (firingRef.current) return;
    firingRef.current = true;
    fire();
    if (myWeapon && fireIntervalMs(myWeapon) < 400) {
      fireTimerRef.current = setInterval(fire, fireIntervalMs(myWeapon));
    }
  }
  function stopFiring() {
    firingRef.current = false;
    if (fireTimerRef.current) clearInterval(fireTimerRef.current);
    fireTimerRef.current = null;
  }

  function reload() {
    room?.send(MSG.RELOAD);
    sfx.reload();
  }

  function switchSlot(slot: "primary" | "secondary" | "melee") {
    room?.send(MSG.SWITCH_WEAPON, { slot });
    sfx.uiClick();
  }

  const lootTarget = targets.find((t) => t.name === "LOOT");
  const drones: any[] = s?.drones ? [...s.drones.values()] : [];

  async function exitMatch() {
    stopCamera();
    stopFiring();
    try { await room?.leave(); } catch { /* already closed */ }
    setActiveRoom(null);
    router.push("/lobby");
  }

  if (!room || room.roomId !== params.id) return null;

  /* ================= RENDER ================= */

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black">
      {/* camera feed */}
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      {/* FX layer */}
      <canvas ref={fxCanvasRef} className="fx-canvas z-10" />

      {/* setup / camera-permission overlay */}
      {stage === "setup" && (
        <div className="grid-bg absolute inset-0 z-50 grid place-items-center bg-void/95 px-5">
          <div className="glass glass-ember w-full max-w-md rounded-2xl p-6 text-center">
            <Camera size={28} className="mx-auto text-ember" />
            <h1 className="font-display mt-3 text-xl font-bold uppercase tracking-[0.2em]">
              Kalibrasi Kamera
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-white/50">
              Kamera belakang adalah mata senjatamu. Izinkan akses kamera, lalu
              pegang HP <b>landscape</b>. <b>1v1</b>: cukup bidik orangnya.
              <b>Face ID</b>: wajah musuh yang terdaftar dikenali — seluruh
              tubuh bisa ditembak. Sisanya: musuh tampilkan <b>QR-KU</b> (kiri bawah).
            </p>
            {camError && (
              <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-2 text-xs text-danger">
                <CameraOff size={12} className="mr-1 inline" /> {camError}
              </p>
            )}
            <button
              onClick={startCamera}
              className="font-display mt-5 w-full rounded-xl border border-ember/70 bg-ember/15 py-4 text-sm font-bold uppercase tracking-[0.2em] text-[#ffcfad] shadow-ember transition-all hover:bg-ember hover:text-black"
            >
              Izinkan Kamera & Mulai
            </button>
            <button onClick={exitMatch} className="mt-3 block w-full text-[10px] uppercase tracking-widest text-white/35 hover:text-danger">
              Batalkan
            </button>
          </div>
        </div>
      )}

      {/* my marker overlay */}
      {showMarker && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-black/90">
          <div className="rounded-2xl bg-white p-6">
            {me?.code && <QRCode value={markerText("P", me.code)} size={220} />}
            <p className="font-display mt-3 text-center text-2xl font-bold tracking-[0.4em] text-black">{me?.code}</p>
          </div>
          <button onClick={() => setShowMarker(false)} className="absolute right-4 top-4 rounded-full border border-white/30 p-2 text-white/70">
            <X size={18} />
          </button>
        </div>
      )}

      {/* portrait warning — iOS cannot lock orientation; make it unmissable */}
      {portrait && stage === "live" && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/55">
          <div className="glass glass-ember flex items-center gap-3 rounded-xl px-5 py-4">
            <RotateCcw size={20} className="text-ember" />
            <p className="font-display text-sm font-bold uppercase tracking-[0.2em]">
              Putar HP ke landscape
            </p>
          </div>
        </div>
      )}

      {/* ======= HUD ======= */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{ zoom: hud.scale }}
      >
        {/* top bar */}
        <div className="safe-t flex items-start justify-between px-3 pt-3">
          {/* HP/armor */}
          <div className="glass w-40 rounded-xl p-2.5 sm:w-52">
            <div className="flex items-center gap-2">
              <span className="font-display text-[9px] uppercase tracking-widest text-white/50">HP</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-white/10">
                <div className="h-full bg-gradient-to-r from-danger to-ember transition-all" style={{ width: `${me?.hp ?? 0}%` }} />
              </div>
              <span className="font-display text-xs font-bold">{me?.hp}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="font-display text-[9px] uppercase tracking-widest text-white/50">AR</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-white/10">
                <div className="h-full bg-arcyan transition-all" style={{ width: `${me?.armor ?? 0}%` }} />
              </div>
              <span className="font-display text-xs font-bold">{me?.armor}</span>
            </div>
          </div>

          {/* center info */}
          <div className="flex flex-col items-center gap-1">
            <span className="hud-chip text-ember">{mm}:{ss}</span>
            <span className="hud-chip">{s?.playersAlive ?? 0} ALIVE · {me?.kills ?? 0} KILLS</span>
            {(s?.wave ?? 0) > 0 && (
              <span className="hud-chip border-danger/50 text-danger">DRONE WAVE {s.wave}</span>
            )}
            {zoneMsg && <span className="hud-chip animate-pulse border-ember/60 text-ember">{zoneMsg}</span>}
            {heading != null && (
              <span className="hud-chip text-arcyan">{compassLabel(heading)} {heading}°</span>
            )}
          </div>

          {/* exit + radar + weapon chip */}
          <div className="flex flex-col items-end gap-2">
            <button onClick={exitMatch} className="pointer-events-auto glass rounded-lg p-2 text-white/60 hover:text-danger">
              <X size={16} />
            </button>
            {hud.radar && (
              <div className="glass h-16 w-16 rounded-full border-white/10 p-1">
                <RadarCanvas targets={targets} heading={heading} />
              </div>
            )}
            <div className="glass rounded-xl px-3 py-1.5 text-right">
              <p className="font-display max-w-[120px] truncate text-[8px] uppercase tracking-[0.2em] text-ember">
                {myWeapon?.name ?? "—"}
              </p>
              <p className="font-display text-sm font-bold leading-none">
                {myWeapon?.category === "melee" ? "∞" : myAmmo}
                <span className="text-[9px] font-normal text-white/40"> /{me?.reserveAmmo ?? 0}</span>
              </p>
            </div>
          </div>
        </div>

        {/* crosshair */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <Crosshair
            size={44}
            strokeWidth={1.4}
            className={bestTarget ? "text-ember" : "text-white/80"}
            style={bestTarget ? { filter: "drop-shadow(0 0 6px #ff5500)" } : undefined}
          />
        </div>

        {/* target markers */}
        {targets.filter((t) => t.name !== "LOOT").map((t) => (
          <div
            key={t.code}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${t.cx * 100}%`, top: `${t.cy * 100}%` }}
          >
            <div
              className="rounded border-2 border-ember/80 px-2 py-0.5"
              style={{
                width: `${Math.max(80, t.w * 100 * 1.3)}vw`,
                height: `${Math.max(80, t.h * 100 * 1.3)}vh`,
                boxShadow: "0 0 14px rgba(255,85,0,.35) inset",
              }}
            >
              <div className="hud-chip absolute -top-7 left-0 flex items-center gap-2 whitespace-nowrap border-ember/60">
                <span className="text-ember">{t.name}</span>
                <span className="text-white/60">{t.hp}hp</span>
                <span className="text-arcyan">~{Math.round(t.dist)}m</span>
              </div>
            </div>
          </div>
        ))}
        {/* training drones */}
        {drones.map((d: any) => (
          <div
            key={d.code}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${d.x * 100}%`, top: `${d.y * 100}%` }}
          >
            <div className="drone-bob flex flex-col items-center">
              <DroneSprite boss={d.boss} size={d.boss ? 110 : 72} />
              <div className={`mt-0.5 h-1 overflow-hidden rounded bg-white/15 ${d.boss ? "w-24" : "w-14"}`}>
                <div className="h-full bg-danger transition-all" style={{ width: `${(d.hp / d.maxHp) * 100}%` }} />
              </div>
              <span className="hud-chip mt-1 whitespace-nowrap text-[8px]">
                <span className={d.boss ? "text-danger" : "text-ember"}>{d.name}</span>
                <span className="text-arcyan"> ~{Math.round(d.dist)}m</span>
              </span>
            </div>
          </div>
        ))}

        {/* tag card — who just shot you */}
        {tagCard && (
          <div className="absolute left-1/2 top-[15%] -translate-x-1/2">
            <div className="glass glass-ember flex items-center gap-3 rounded-xl px-4 py-2.5">
              <div className="font-display grid h-9 w-9 place-items-center rounded-full border border-danger/50 bg-danger/20 text-sm font-bold text-danger">
                {tagCard.from.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="font-display text-[8px] uppercase tracking-[0.3em] text-white/45">
                  Kamu ditembak oleh
                </p>
                <p className="font-display text-sm font-bold leading-tight">{tagCard.from}</p>
                <p className="text-[10px] text-white/50">
                  {weaponById(tagCard.weaponId ?? "")?.name ?? tagCard.weaponId ?? "—"} · -{tagCard.damage} HP
                </p>
              </div>
            </div>
          </div>
        )}

        {lootTarget && (
          <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${lootTarget.cx * 100}%`, top: `${lootTarget.cy * 100}%` }}>
            <button
              onClick={() => { room.send(MSG.PICKUP, { code: lootTarget.code }); sfx.pickup(); }}
              className="pointer-events-auto hud-chip flex items-center gap-1.5 border-arcyan/60 text-arcyan"
            >
              <Package size={12} /> AMBIL {lootTarget.code}
            </button>
          </div>
        )}

        {/* kill feed */}
        {hud.feed && (
          <div className="absolute left-3 top-[38%] flex flex-col gap-1">
            {feed.map((f, i) => (
              <span key={i} className="hud-chip text-[10px] text-white/70">{f}</span>
            ))}
          </div>
        )}

        {/* eliminated overlay */}
        {stage === "eliminated" && (
          <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/70">
            <div className="glass glass-ember w-72 rounded-2xl p-6 text-center">
              <p className="font-display text-2xl font-bold uppercase text-danger">Eliminated</p>
              <p className="font-display mt-1 text-sm text-white/60">#{me?.placement} · {me?.kills} kills</p>
              <div className="mt-4 flex gap-2">
                <button onClick={exitMatch} className="font-display flex-1 rounded-lg border border-ember/60 py-2.5 text-xs font-bold uppercase tracking-widest text-ember">
                  Lobby
                </button>
                <button onClick={() => setStage("live")} className="font-display flex-1 rounded-lg border border-arcyan/50 py-2.5 text-xs font-bold uppercase tracking-widest text-arcyan">
                  Spectate
                </button>
              </div>
            </div>
          </div>
        )}

        {/* results overlay */}
        {stage === "ended" && (
          <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/80 p-4">
            <div className="glass glass-ember w-full max-w-sm rounded-2xl p-5">
              <p className="font-display text-center text-2xl font-bold uppercase tracking-[0.2em]">
                <span className="ember-text">{winner === me?.name ? "VICTORY" : "MATCH END"}</span>
              </p>
              <p className="text-center text-xs text-white/50">Pemenang: {winner || "—"}</p>
              <div className="mt-4 divide-y divide-white/5">
                {results.slice(0, 6).map((r) => (
                  <div key={r.playerId} className="flex items-center gap-2 py-1.5 text-xs">
                    <span className="font-display w-6 text-ember">#{r.placement}</span>
                    <span className="flex-1 font-semibold">{r.name}</span>
                    <span className="text-white/50">{r.kills}K</span>
                    <span className="text-white/50">{Math.round(r.damageDealt)}dmg</span>
                    <span className="text-arcyan">+{r.xpGained}xp</span>
                  </div>
                ))}
              </div>
              <button onClick={exitMatch} className="font-display mt-4 w-full rounded-xl border border-ember/70 bg-ember/15 py-3 text-sm font-bold uppercase tracking-[0.2em] text-[#ffcfad] hover:bg-ember hover:text-black">
                Kembali ke Lobby
              </button>
            </div>
          </div>
        )}

        {/* inventory drawer */}
        {showInv && (
          <div className="pointer-events-auto absolute bottom-24 left-3 glass w-44 rounded-xl p-3">
            <p className="font-display text-[9px] uppercase tracking-[0.3em] text-white/40">Loadout</p>
            {(["primary", "secondary", "melee"] as const).map((slot) => {
              const wid = slot === "primary" ? me?.primaryWeapon : slot === "secondary" ? me?.secondaryWeapon : me?.meleeWeapon;
              const w = weaponById(wid ?? "");
              return (
                <button
                  key={slot}
                  onClick={() => switchSlot(slot)}
                  className={`mt-1.5 w-full rounded-lg border px-2 py-1.5 text-left font-display text-[10px] uppercase tracking-wider transition-colors ${
                    me?.currentSlot === slot ? "border-ember/70 text-ember" : "border-white/10 text-white/50"
                  }`}
                >
                  {w?.name ?? "—"}
                </button>
              );
            })}
            {me?.utilityItem && (
              <button
                onClick={() => { room.send(MSG.USE_ITEM, { itemId: me.utilityItem }); sfx.pickup(); }}
                className="mt-2 w-full rounded-lg border border-arcyan/50 px-2 py-1.5 font-display text-[10px] uppercase tracking-wider text-arcyan"
              >
                Pakai: {itemById(me.utilityItem)?.name ?? me.utilityItem}
              </button>
            )}
          </div>
        )}

        {/* first-person weapon viewmodel */}
        {me?.alive && (
          <WeaponView
            category={myWeapon?.category}
            fireTick={fireTick}
            reloading={me?.reloading}
            flip={hud.fireLeft}
          />
        )}

        {/* bottom controls */}
        <div className={`safe-b absolute inset-x-0 bottom-0 flex items-end justify-between px-4 pb-4 ${hud.fireLeft ? "flex-row-reverse" : ""}`}>
          {/* left cluster */}
          <div className="pointer-events-auto flex flex-col gap-2">
            <button onClick={() => setShowInv((v) => !v)} className="glass flex h-12 w-12 items-center justify-center rounded-xl text-white/70">
              <Backpack size={18} />
            </button>
            {me?.utilityItem && (
              <button
                onClick={() => { room.send(MSG.USE_ITEM, { itemId: me.utilityItem }); sfx.pickup(); }}
                className="glass flex h-12 w-12 flex-col items-center justify-center rounded-xl text-emerald-400"
                title={`Pakai ${itemById(me.utilityItem)?.name ?? me.utilityItem}`}
              >
                <Cross size={18} />
                <span className="mt-0.5 text-[7px] font-bold tracking-widest">MED</span>
              </button>
            )}
            <button onClick={() => setShowMarker(true)} className="glass flex h-12 w-12 flex-col items-center justify-center rounded-xl text-arcyan">
              <QrCode size={18} />
              <span className="mt-0.5 text-[7px] font-bold tracking-widest">QR-KU</span>
            </button>
          </div>

          {/* weapon + ammo */}
          <div className="glass rounded-xl px-4 py-2 text-center">
            <p className="font-display text-[9px] uppercase tracking-[0.25em] text-white/45">
              {myWeapon?.name ?? "—"}
            </p>
            <p className="font-display text-2xl font-bold leading-none">
              {myWeapon?.category === "melee" ? "∞" : myAmmo}
              <span className="text-xs text-white/40">/{me?.reserveAmmo ?? 0}</span>
            </p>
            {me?.reloading && <p className="text-[9px] uppercase tracking-widest text-arcyan">reloading…</p>}
          </div>

          {/* fire cluster */}
          <div className="pointer-events-auto flex items-end gap-2">
            <button onClick={reload} className="glass flex h-11 w-11 items-center justify-center rounded-xl text-white/70">
              <RefreshCw size={16} />
            </button>
            <button
              onPointerDown={startFiring}
              onPointerUp={stopFiring}
              onPointerLeave={stopFiring}
              onPointerCancel={stopFiring}
              disabled={!me?.alive}
              className="glass glass-ember flex h-20 w-20 items-center justify-center rounded-full border-ember/70 text-ember shadow-ember transition-transform active:scale-90 disabled:opacity-30"
              aria-label="Fire"
            >
              <Crosshair size={30} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compassLabel(h: number) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(h / 45) % 8];
}

/** quadcopter drone overlay for training mode */
function DroneSprite({ boss, size }: { boss?: boolean; size: number }) {
  const body = boss ? "#3a1015" : "#22262f";
  const glow = boss ? "#ff2244" : "#ff5500";
  return (
    <svg
      viewBox="0 0 100 64"
      style={{ width: size, height: size * 0.64, filter: `drop-shadow(0 0 10px ${glow}88)` }}
    >
      {/* arms */}
      <line x1="30" y1="30" x2="14" y2="16" stroke="#10131a" strokeWidth="5" strokeLinecap="round" />
      <line x1="70" y1="30" x2="86" y2="16" stroke="#10131a" strokeWidth="5" strokeLinecap="round" />
      <line x1="30" y1="34" x2="14" y2="48" stroke="#10131a" strokeWidth="5" strokeLinecap="round" />
      <line x1="70" y1="34" x2="86" y2="48" stroke="#10131a" strokeWidth="5" strokeLinecap="round" />
      {/* rotors */}
      {[14, 86].flatMap((x) =>
        [14, 50].map((y) => (
          <g key={`${x}-${y}`}>
            <ellipse cx={x} cy={y} rx="13" ry="4" fill={glow} opacity="0.35" />
            <circle cx={x} cy={y} r="4.5" fill="#10131a" stroke={glow} strokeWidth="1.2" />
          </g>
        ))
      )}
      {/* body */}
      <rect x="32" y="22" width="36" height="20" rx="7" fill={body} stroke="#10131a" strokeWidth="2" />
      {/* eye / camera */}
      <circle cx="50" cy="32" r="6" fill="#0a0c10" stroke={glow} strokeWidth="2" />
      <circle cx="50" cy="32" r="2.4" fill={glow} />
      {/* legs */}
      <line x1="38" y1="42" x2="34" y2="52" stroke="#10131a" strokeWidth="3" strokeLinecap="round" />
      <line x1="62" y1="42" x2="66" y2="52" stroke="#10131a" strokeWidth="3" strokeLinecap="round" />
      {boss && <rect x="42" y="14" width="16" height="6" rx="2" fill={glow} />}
    </svg>
  );
}

function RadarCanvas({ targets, heading }: { targets: SeenTarget[]; heading: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext("2d")!;
    const size = c.width = c.height = 128;
    g.clearRect(0, 0, size, size);
    g.strokeStyle = "rgba(34,211,238,.4)";
    g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(size / 2, size / 2, size / 4, 0, Math.PI * 2); g.stroke();
    // player dots: bearing from screen position + heading when available
    targets.forEach((t) => {
      if (t.name === "LOOT") return;
      const ang = (t.cx - 0.5) * 1.2 + ((heading ?? 0) * Math.PI) / 180;
      const r = (size / 2 - 6) * Math.min(1, t.dist / 60);
      g.fillStyle = "#ff5500";
      g.beginPath();
      g.arc(size / 2 + Math.cos(ang - Math.PI / 2) * r, size / 2 + Math.sin(ang - Math.PI / 2) * r, 4, 0, Math.PI * 2);
      g.fill();
    });
  }, [targets, heading]);
  return <canvas ref={ref} className="h-full w-full opacity-90" />;
}
