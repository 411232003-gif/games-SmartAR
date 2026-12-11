"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ROOM_NAME, TEAM_SIZE, MODE_LABEL, weaponById, type MatchMode } from "@kasatgas/shared";
import { getGameClient, listRooms, findRoomByCode, type ListedRoom } from "@/lib/gameClient";
import { getStoredLoadout, getProfile, hasFaceEnrolled } from "@/lib/player";
import { setActiveRoom } from "@/lib/roomStore";
import { PageShell, GlassPanel, EmberButton } from "@/components/ui";
import { sfx } from "@/lib/audio";
import { Zap, Plus, KeyRound, RefreshCw, Users, GraduationCap, ScanLine } from "lucide-react";
import QrScanner from "@/components/QrScanner";

const MODES: { id: MatchMode; icon: typeof Users; desc: string }[] = [
  { id: "1v1", icon: Zap, desc: "Duel satu lawan satu" },
  { id: "2v2", icon: Users, desc: "Tim 2 lawan 2" },
  { id: "4v4", icon: Users, desc: "Squad 4 lawan 4" },
  { id: "training", icon: GraduationCap, desc: "Latihan solo — serbuan drone AR" },
];

function PlayPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<MatchMode>("4v4");
  const [team, setTeam] = useState<"A" | "B" | "">("");
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState<ListedRoom[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  // invite link: ?code=XXXX&team=A pre-fills join
  useEffect(() => {
    const c = params.get("code");
    const t = params.get("team");
    if (c) setCode(c.toUpperCase());
    if (t === "A" || t === "B") setTeam(t);
  }, [params]);

  async function joinOptions() {
    const profile = await getProfile();
    return {
      name: profile?.username ?? "Operator",
      playerId: profile?.id ?? "",
      mode,
      team: team || undefined,
      loadout: getStoredLoadout(),
    };
  }

  async function guardLoadout(): Promise<boolean> {
    const l = getStoredLoadout();
    if (!weaponById(l.primary) || !weaponById(l.secondary) || !weaponById(l.melee)) {
      setError("Loadout belum valid — pilih senjata di Arsenal dulu.");
      return false;
    }
    return true;
  }

  async function quickMatch() {
    if (!(await guardLoadout())) return;
    setBusy(true);
    setError("");
    try {
      const opts = await joinOptions();
      const room = await getGameClient().joinOrCreate(ROOM_NAME, { ...opts, priv: false });
      setActiveRoom(room);
      sfx.go();
      router.push(`/room/${room.roomId}`);
    } catch (e) {
      setError(`Gagal masuk room: ${e instanceof Error ? e.message : e}. Koneksi arena terganggu — coba lagi.`);
    } finally {
      setBusy(false);
    }
  }

  async function createPrivate() {
    if (!(await guardLoadout())) return;
    setBusy(true);
    setError("");
    try {
      const opts = await joinOptions();
      const room = await getGameClient().create(ROOM_NAME, {
        ...opts,
        priv: true,
        roomCode: code.trim().toUpperCase() || undefined,
      });
      setActiveRoom(room);
      sfx.go();
      router.push(`/room/${room.roomId}`);
    } catch (e) {
      setError(`Gagal membuat room: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  }

  async function joinByCode(raw?: string) {
    const c = (raw ?? code).trim().toUpperCase();
    if (!(await guardLoadout())) return;
    setBusy(true);
    setError("");
    try {
      const found = await findRoomByCode(c);
      if (!found) throw new Error(`Room dengan kode "${c}" tidak ditemukan.`);
      const opts = await joinOptions();
      const room = await getGameClient().joinById(found.roomId, { ...opts, priv: true });
      setActiveRoom(room);
      sfx.go();
      router.push(`/room/${room.roomId}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg.includes("team_full") ? "Team yang kamu pilih sudah penuh." : msg);
    } finally {
      setBusy(false);
    }
  }

  function onScanResult(text: string) {
    setScanning(false);
    // accept: join URL (?code=XXXX), KSTG:ROOM:XXXX, or a bare room code
    const m =
      text.match(/[?&]code=([A-Za-z0-9]{4,6})\b/i) ??
      text.match(/KSTG:ROOM:([A-Z0-9]{4,6})/i) ??
      text.trim().match(/^([A-Za-z0-9]{4,6})$/);
    if (!m) {
      setError("QR itu bukan kode arena — scan QR dari Ruang Siaga teman.");
      return;
    }
    setCode(m[1].toUpperCase());
    void joinByCode(m[1]);
  }

  async function refreshRooms() {
    setRooms(await listRooms());
  }

  useEffect(() => {
    void refreshRooms();
    // Face ID is mandatory — bounce to enrollment if missing
    void (async () => {
      const p = await getProfile();
      if (p && !p.devMode && !(await hasFaceEnrolled(p.id))) {
        router.replace("/face");
      }
    })();
  }, []);

  return (
    <PageShell title="Masuk Arena" subtitle="Pilih mode tim, lalu cari pertandingan atau pakai kode room privat.">
      {/* mode select */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); sfx.uiClick(); }}
            className={`glass rounded-xl p-3 text-left transition-colors ${
              mode === m.id ? "glass-ember" : "hover:border-white/25"
            }`}
          >
            <m.icon size={16} className={mode === m.id ? "text-ember" : "text-white/50"} />
            <p className="font-display mt-1 text-sm font-bold tracking-[0.2em]">
              {MODE_LABEL[m.id].toUpperCase()}
            </p>
            <p className="mt-0.5 text-[10px] text-white/40">{m.desc}</p>
          </button>
        ))}
      </div>

      {/* team pick */}
      {mode !== "training" && (
        <div className="mt-3 flex items-center gap-3">
          <span className="font-display text-[10px] uppercase tracking-[0.3em] text-white/40">
            Pilih Team (opsional)
          </span>
          {(["A", "B"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTeam(team === t ? "" : t)}
              className={`font-display rounded-lg border px-4 py-1.5 text-xs font-bold tracking-widest transition-colors ${
                team === t
                  ? "border-ember/70 bg-ember/15 text-ember"
                  : "border-white/15 text-white/50 hover:border-white/30"
              }`}
            >
              TEAM {t} <span className="text-white/30">· max {TEAM_SIZE[mode]}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <GlassPanel ember className="flex flex-col gap-3 p-5">
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-ember">Quick Match</p>
          <p className="text-xs text-white/50">
            Langsung dicarikan room publik {MODE_LABEL[mode]} yang sedang menunggu.
          </p>
          <EmberButton onClick={quickMatch} disabled={busy} className="mt-auto">
            <span className="flex items-center justify-center gap-2"><Zap size={15} /> Cari Pertandingan</span>
          </EmberButton>
        </GlassPanel>

        <GlassPanel className="flex flex-col gap-3 p-5">
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-arcyan">Room Privat</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="KODE (opsional utk buat)"
            maxLength={6}
            className="h-10 rounded-lg border border-white/15 bg-black/35 px-3 font-display text-sm tracking-[0.4em] outline-none focus:border-ember/60"
          />
          <div className="mt-auto flex gap-2">
            <EmberButton variant="ghost" onClick={createPrivate} disabled={busy} className="flex-1">
              <span className="flex items-center justify-center gap-1.5"><Plus size={14} /> Buat</span>
            </EmberButton>
            <EmberButton variant="cyan" onClick={() => joinByCode()} disabled={busy || code.length < 4} className="flex-1">
              <span className="flex items-center justify-center gap-1.5"><KeyRound size={14} /> Join</span>
            </EmberButton>
          </div>
          <button
            onClick={() => setScanning(true)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-arcyan/40 py-2 text-[10px] uppercase tracking-widest text-arcyan hover:bg-arcyan/10"
          >
            <ScanLine size={13} /> Scan QR dari layar teman
          </button>
        </GlassPanel>
      </div>

      {scanning && (
        <QrScanner onResult={onScanResult} onClose={() => setScanning(false)} />
      )}

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      {/* open rooms */}
      <div className="mt-6 flex items-center justify-between">
        <p className="font-display text-[10px] uppercase tracking-[0.3em] text-white/40">Room Terbuka</p>
        <button onClick={refreshRooms} className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-white/40 hover:text-ember">
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
      <GlassPanel className="mt-2 divide-y divide-white/5 p-0">
        {rooms.filter((r) => r.metadata?.phase === "lobby").length === 0 && (
          <p className="px-4 py-3 text-xs text-white/40">Tidak ada room menunggu. Buat satu!</p>
        )}
        {rooms
          .filter((r) => r.metadata?.phase === "lobby")
          .map((r) => (
            <div key={r.roomId} className="flex items-center gap-3 px-4 py-3">
              <Users size={14} className="text-white/40" />
              <span className="font-display font-bold tracking-widest">{r.metadata?.roomCode}</span>
              <span className="text-[10px] uppercase text-white/40">{MODE_LABEL[r.metadata?.mode ?? ""] ?? r.metadata?.mode}</span>
              <span className="flex-1 text-right text-xs text-white/50">
                {r.clients}/{r.maxClients}
              </span>
            </div>
          ))}
      </GlassPanel>
    </PageShell>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={null}>
      <PlayPageInner />
    </Suspense>
  );
}
