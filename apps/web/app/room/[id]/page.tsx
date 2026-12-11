"use client";

import { useEffect, useReducer, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { MSG, EVT, TEAM_SIZE, MODE_LABEL, weaponById, itemById, GAME } from "@kasatgas/shared";
import { getActiveRoom, setActiveRoom } from "@/lib/roomStore";
import { getStoredLoadout } from "@/lib/player";
import { GlassPanel, EmberButton, PageShell } from "@/components/ui";
import { sfx } from "@/lib/audio";
import { Check, Copy, QrCode, Shield, Zap, ArrowLeftRight, UserPlus, X } from "lucide-react";
import QRCode from "react-qr-code";
import { sendInvite } from "@/lib/invites";

export default function WaitingRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [, force] = useReducer((x) => x + 1, 0);
  const [copied, setCopied] = useState(false);
  const [inviteMsg, setInviteMsg] = useState("");
  const [showJoinQr, setShowJoinQr] = useState(false);
  const room = getActiveRoom();

  useEffect(() => {
    if (!room || room.roomId !== params.id) {
      router.replace("/play");
      return;
    }
    const offState = room.onStateChange(() => force());
    const offCd = room.onMessage(EVT.COUNTDOWN, () => {
      sfx.countdown();
      router.push(`/game/${room.roomId}`);
    });
    const offRej = room.onMessage(EVT.REJECT, (m: any) => {
      if (m.code === "need_enemy_team") setInviteMsg("Match butuh minimal 1 musuh di tim lawan (kecuali Training).");
      if (m.code === "team_full") setInviteMsg("Team itu sudah penuh.");
    });
    return () => {
      [offState, offCd, offRej].forEach((f) => typeof f === "function" && f());
    };
  }, [room, params.id, router]);

  if (!room || room.roomId !== params.id) return null;

  const s = room.state as any;
  const me = s.players.get(room.sessionId);
  const players = Array.from(s.players.entries()) as [string, any][];
  const isCreator = s.creatorId === room.sessionId;
  const cap = TEAM_SIZE[s.mode] ?? 4;
  const teamA = players.filter(([, p]) => p.team === "A");
  const teamB = players.filter(([, p]) => p.team === "B");
  const needsEnemy = s.mode !== "training" && (teamA.length === 0 || teamB.length === 0);

  if (me?.code && typeof window !== "undefined") {
    localStorage.setItem("kstg_mycode", me.code);
  }

  function toggleReady() {
    room!.send(MSG.READY, { ready: !me?.ready });
    sfx.uiClick();
  }

  function chooseTeam(t: "A" | "B") {
    room!.send(MSG.CHOOSE_TEAM, { team: t });
    sfx.uiClick();
  }

  function copyCode() {
    navigator.clipboard?.writeText(s.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function invite() {
    const to = prompt("Username teman yang diundang:");
    if (!to?.trim()) return;
    const ok = await sendInvite(to.trim(), {
      from: me?.name ?? "Operator",
      roomCode: s.roomCode,
      team: me?.team ?? "",
      mode: s.mode,
    });
    setInviteMsg(ok ? `Undangan terkirim ke ${to.trim()}` : "Invite gagal — minta dia masuk manual pakai kode arena.");
  }

  const loadout = getStoredLoadout();

  return (
    <PageShell title={`Ruang Siaga — ${MODE_LABEL[s.mode] ?? s.mode}`} subtitle="Bagi tim, tekan READY. Match jalan saat kedua tim terisi (kecuali Training).">
      {/* room code */}
      <GlassPanel ember className="flex items-center justify-between p-4">
        <div>
          <p className="text-[9px] uppercase tracking-[0.3em] text-white/40">Kode Arena</p>
          <p className="font-display text-3xl font-bold tracking-[0.4em] text-ember">{s.roomCode}</p>
        </div>
        <div className="flex gap-2">
          <EmberButton variant="cyan" onClick={invite} className="px-3 py-2">
            <span className="flex items-center gap-1.5"><UserPlus size={14} /> Invite</span>
          </EmberButton>
          <EmberButton variant="ghost" onClick={copyCode} className="px-3 py-2">
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </EmberButton>
          <EmberButton variant="cyan" onClick={() => setShowJoinQr(true)} className="px-3 py-2">
            <span className="flex items-center gap-1.5"><QrCode size={14} /> QR Join</span>
          </EmberButton>
          <EmberButton variant="ghost" onClick={() => router.push("/marker")} className="px-3 py-2">
            Marker
          </EmberButton>
        </div>
      </GlassPanel>

      {/* join QR overlay — friend scans with phone camera or in-app scanner */}
      {showJoinQr && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/95 p-4">
          <button
            onClick={() => setShowJoinQr(false)}
            className="absolute right-4 top-4 rounded-full border border-white/30 p-2 text-white/70"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
          <div className="text-center">
            <div className="inline-block rounded-2xl bg-white p-5">
              <QRCode
                value={`${window.location.origin}/play?code=${s.roomCode}`}
                size={220}
              />
              <p className="font-display mt-3 text-2xl font-bold tracking-[0.4em] text-black">
                {s.roomCode}
              </p>
            </div>
            <p className="mt-3 text-[11px] text-white/55">
              Teman scan pakai kamera HP → link langsung terbuka → tekan Join.
              <br />
              Atau di dalam game: halaman Play → tombol Scan.
            </p>
          </div>
        </div>
      )}

      {inviteMsg && <p className="mt-2 text-xs text-arcyan">{inviteMsg}</p>}

      {/* teams */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        {(["A", "B"] as const).map((t) => {
          const members = t === "A" ? teamA : teamB;
          const isMyTeam = me?.team === t;
          return (
            <GlassPanel key={t} className={`p-0 ${isMyTeam ? "glass-ember" : ""}`}>
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                <p className={`font-display text-xs font-bold tracking-[0.3em] ${t === "A" ? "text-ember" : "text-arcyan"}`}>
                  TEAM {t} <span className="text-white/35">{members.length}/{cap}</span>
                </p>
                {!isMyTeam && s.mode !== "training" && (
                  <button
                    onClick={() => chooseTeam(t)}
                    disabled={members.length >= cap}
                    className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-white/45 hover:text-ember disabled:opacity-30"
                  >
                    <ArrowLeftRight size={11} /> Gabung
                  </button>
                )}
              </div>
              <div className="min-h-[7rem] divide-y divide-white/5">
                {members.length === 0 && (
                  <p className="px-3 py-4 text-center text-[10px] uppercase tracking-widest text-white/25">
                    {t === "B" && s.mode !== "training" ? "Menunggu musuh…" : "Kosong"}
                  </p>
                )}
                {members.map(([sid, p]) => (
                  <div key={sid} className="flex items-center gap-2 px-3 py-2">
                    <span className={`h-1.5 w-1.5 rounded-full ${p.ready ? "bg-emerald-400" : "bg-white/25"}`} />
                    <span className="font-display flex-1 truncate text-xs font-bold uppercase tracking-wider">
                      {p.name}
                      {sid === s.creatorId && <span className="ml-1 text-[8px] text-arcyan">HOST</span>}
                      {sid === room.sessionId && <span className="ml-1 text-[8px] text-ember">KAMU</span>}
                    </span>
                    <span className={`font-display text-[9px] ${p.ready ? "text-emerald-400" : "text-white/30"}`}>
                      {p.ready ? "RDY" : "…"}
                    </span>
                  </div>
                ))}
              </div>
            </GlassPanel>
          );
        })}
      </div>

      {needsEnemy && (
        <p className="mt-3 rounded-lg border border-ember/40 bg-ember/10 p-2.5 text-center text-[11px] text-ember">
          Tim musuh masih kosong — match tidak bisa mulai sampai minimal 1 lawan bergabung. Share kode arena atau undang teman.
        </p>
      )}

      {/* my loadout */}
      <GlassPanel className="mt-4 p-4">
        <p className="text-[9px] uppercase tracking-[0.3em] text-white/40">Loadout Kamu</p>
        <div className="font-display mt-2 grid grid-cols-4 gap-2 text-center text-[10px] uppercase">
          {[
            ["PRI", weaponById(loadout.primary)?.name],
            ["SEC", weaponById(loadout.secondary)?.name],
            ["MELEE", weaponById(loadout.melee)?.name],
            ["UTIL", itemById(loadout.utility)?.name],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/10 py-2">
              <span className="text-white/35">{k}</span>
              <p className="mt-0.5 font-bold text-white/85">{v ?? "—"}</p>
            </div>
          ))}
        </div>
        <button onClick={() => router.push("/arsenal")} className="mt-2 text-[10px] uppercase tracking-widest text-arcyan hover:underline">
          Ubah loadout →
        </button>
      </GlassPanel>

      <div className="mt-5 flex gap-2">
        <EmberButton onClick={toggleReady} className="flex-1">
          <span className="flex items-center justify-center gap-2">
            <Shield size={15} /> {me?.ready ? "Batalkan Ready" : "READY"}
          </span>
        </EmberButton>
        {isCreator && (
          <EmberButton
            variant="cyan"
            onClick={() => room.send(MSG.FORCE_START)}
            className="flex-1"
            disabled={needsEnemy}
          >
            <span className="flex items-center justify-center gap-2">
              <Zap size={15} /> Mulai Paksa ({players.length} pemain)
            </span>
          </EmberButton>
        )}
      </div>

      <button
        onClick={async () => {
          await room.leave();
          setActiveRoom(null);
          router.push("/play");
        }}
        className="mt-4 w-full text-center text-[10px] uppercase tracking-widest text-white/35 hover:text-danger"
      >
        Tinggalkan room
      </button>
    </PageShell>
  );
}
