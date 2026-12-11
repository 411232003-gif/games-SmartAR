"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Play,
  Crosshair,
  Backpack,
  Trophy,
  Users,
  BotMessageSquare,
  Settings,
  QrCode,
  LogOut,
  Coins,
  Skull,
  Target,
  ScanFace,
} from "lucide-react";
import { useProfile } from "@/components/useProfile";
import { GlassPanel, DevBadge } from "@/components/ui";
import { signOut, getStoredLoadout, hasFaceEnrolled } from "@/lib/player";
import { getSupabase } from "@/lib/supabase";
import { isDevMode } from "@/lib/env";
import InviteListener from "@/components/InviteListener";
import { weaponById, itemById, MODE_LABEL } from "@kasatgas/shared";
import { sfx } from "@/lib/audio";

const menu = [
  { href: "/play", icon: Play, label: "PLAY", desc: "Cari match & room", ember: true },
  { href: "/arsenal", icon: Crosshair, label: "ARSENAL", desc: "Senjata andalan" },
  { href: "/inventory", icon: Backpack, label: "INVENTORY", desc: "Item & gear" },
  { href: "/marker", icon: QrCode, label: "MARKER", desc: "QR identitas & loot" },
  { href: "/face", icon: ScanFace, label: "FACE ID", desc: "Daftarkan wajah — musuh bisa dikenali kamera" },
  { href: "/leaderboard", icon: Trophy, label: "LEADERBOARD", desc: "Peringkat" },
  { href: "/friends", icon: Users, label: "SQUAD", desc: "Teman & tim" },
  { href: "/ai", icon: BotMessageSquare, label: "AI NAVIGATOR", desc: "Asisten game" },
  { href: "/settings", icon: Settings, label: "SETTINGS", desc: "Profil & status" },
];

interface HistoryRow {
  id: string;
  placement: number | null;
  kills: number;
  damage_dealt: number;
  survival_ms: number;
  xp_gained: number;
  created_at: string;
  matches: { mode: string; started_at: string | null; ended_at: string | null } | null;
}

export default function LobbyPage() {
  const { profile, loading } = useProfile();
  const router = useRouter();
  const [history, setHistory] = useState<HistoryRow[]>([]);

  useEffect(() => {
    if (!loading && !profile) router.replace("/login");
  }, [loading, profile, router]);

  // Face ID is mandatory — account owners must enroll before playing
  useEffect(() => {
    if (!profile || profile.devMode) return;
    void hasFaceEnrolled(profile.id).then((ok) => {
      if (!ok) router.replace("/face");
    });
  }, [profile, router]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || isDevMode || !profile || profile.devMode) return;
    sb.from("match_results")
      .select("id, placement, kills, damage_dealt, survival_ms, xp_gained, created_at, matches(mode, started_at, ended_at)")
      .eq("player_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(6)
      .then(({ data }) => setHistory((data as unknown as HistoryRow[]) ?? []));
  }, [profile]);

  if (loading || !profile) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="h-8 w-8 animate-pulse-ember rounded-full bg-ember" />
      </div>
    );
  }

  const loadout = getStoredLoadout();
  const primary = weaponById(loadout.primary);
  const winRate = profile.matches ? Math.round((profile.wins / profile.matches) * 100) : 0;

  return (
    <div className="grid-bg relative min-h-dvh">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-ember/15 to-transparent" />

      <div className="relative mx-auto w-full max-w-4xl px-4 pb-28 pt-6 sm:px-6">
        {/* header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="glass glass-ember grid h-12 w-12 place-items-center rounded-xl font-display text-lg font-bold text-ember">
              {profile.username.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold uppercase tracking-wider">
                  {profile.username}
                </h1>
                {profile.devMode && <DevBadge />}
              </div>
              <p className="font-display text-[10px] uppercase tracking-[0.25em] text-arcyan">
                LV {profile.level} · {profile.xp} XP
              </p>
            </div>
          </div>
          <button
            onClick={async () => { await signOut(); router.push("/"); }}
            className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-white/40 hover:text-danger"
          >
            <LogOut size={14} /> Keluar
          </button>
        </header>

        {/* stats strip */}
        <GlassPanel className="mt-5 grid grid-cols-4 divide-x divide-white/10 p-0 py-3">
          {[
            { icon: Trophy, label: "WINS", v: profile.wins },
            { icon: Play, label: "MATCH", v: profile.matches },
            { icon: Target, label: "WINRATE", v: `${winRate}%` },
            { icon: Coins, label: "COINS", v: profile.coins },
          ].map((s) => (
            <div key={s.label} className="flex flex-col items-center gap-0.5">
              <s.icon size={14} className="text-ember" />
              <span className="font-display text-base font-bold">{s.v}</span>
              <span className="text-[9px] uppercase tracking-widest text-white/40">
                {s.label}
              </span>
            </div>
          ))}
        </GlassPanel>

        {/* loadout card */}
        <GlassPanel ember className="mt-4 flex items-center justify-between p-4">
          <div>
            <p className="text-[9px] uppercase tracking-[0.3em] text-white/40">
              Loadout Aktif
            </p>
            <p className="font-display text-xl font-bold uppercase tracking-wider text-ember">
              {primary?.name ?? "—"}
            </p>
            <p className="text-[10px] text-white/45">
              + {weaponById(loadout.secondary)?.name} · {weaponById(loadout.melee)?.name}
              {loadout.utility ? ` · ${itemById(loadout.utility)?.name}` : ""}
            </p>
          </div>
          <Link
            href="/play"
            className="font-display group flex items-center gap-2 rounded-xl border border-ember/70 bg-ember/15 px-6 py-4 text-sm font-bold uppercase tracking-[0.2em] text-[#ffcfad] shadow-ember transition-all hover:bg-ember hover:text-black"
            onClick={() => sfx.uiClick()}
          >
            <Play size={18} /> MAIN
          </Link>
        </GlassPanel>

        {/* match history */}
        {history.length > 0 && (
          <GlassPanel className="mt-4 p-0">
            <p className="border-b border-white/10 px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.3em] text-white/40">
              Riwayat Match
            </p>
            <div className="divide-y divide-white/5">
              {history.map((h) => {
                const mins = Math.floor(h.survival_ms / 60000);
                const secs = Math.floor((h.survival_ms % 60000) / 1000);
                const matchMins = h.matches?.started_at && h.matches?.ended_at
                  ? Math.round((new Date(h.matches.ended_at).getTime() - new Date(h.matches.started_at).getTime()) / 60000)
                  : null;
                return (
                  <div key={h.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                    <span className={`font-display w-8 font-bold ${h.placement === 1 ? "text-ember" : "text-white/40"}`}>
                      #{h.placement ?? "—"}
                    </span>
                    <span className="font-display flex-1 uppercase tracking-wider">
                      {MODE_LABEL[h.matches?.mode ?? ""] ?? h.matches?.mode ?? "—"}
                    </span>
                    <span className="text-white/50">{h.kills}K · {h.damage_dealt}dmg</span>
                    <span className="text-white/40">
                      {mins}:{String(secs).padStart(2, "0")}
                      {matchMins != null && <span className="text-white/25"> /{matchMins}m</span>}
                    </span>
                    <span className="text-arcyan">+{h.xp_gained}xp</span>
                  </div>
                );
              })}
            </div>
          </GlassPanel>
        )}

        {/* menu grid — landscape friendly 4-col */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {menu.map((m, i) => (
            <motion.div
              key={m.href}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
            >
              <Link
                href={m.href}
                onClick={() => sfx.uiClick()}
                className={`glass block rounded-xl p-4 transition-transform hover:-translate-y-0.5 ${
                  m.ember ? "glass-ember" : ""
                }`}
              >
                <m.icon size={20} className={m.ember ? "text-ember" : "text-white/70"} />
                <p className="font-display mt-2 text-xs font-bold tracking-[0.2em]">
                  {m.label}
                </p>
                <p className="mt-0.5 text-[10px] text-white/40">{m.desc}</p>
              </Link>
            </motion.div>
          ))}
        </div>

        <p className="mt-6 flex items-center gap-2 text-center text-[10px] uppercase tracking-[0.25em] text-white/30">
          <Skull size={12} /> Last one standing wins. Efek tembakan 100% digital.
        </p>
      </div>

      <InviteListener />

      {/* floating AI assistant */}
      <Link
        href="/ai"
        aria-label="AI Navigator"
        className="fixed bottom-6 right-5 z-40 grid h-14 w-14 place-items-center rounded-full border border-arcyan/60 bg-charcoal/80 text-arcyan shadow-cyan backdrop-blur transition-transform hover:scale-105"
      >
        <BotMessageSquare size={22} />
      </Link>
    </div>
  );
}
