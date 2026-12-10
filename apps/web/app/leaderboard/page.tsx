"use client";

import { useEffect, useState } from "react";
import { PageShell, GlassPanel } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { isDevMode } from "@/lib/env";
import { Trophy } from "lucide-react";

interface Row {
  name: string;
  wins: number;
  kills: number;
  xp: number;
}

const MOCK: Row[] = [
  { name: "Reaper_X", wins: 41, kills: 380, xp: 12400 },
  { name: "NightOwl", wins: 33, kills: 290, xp: 9800 },
  { name: "Viper_01", wins: 27, kills: 310, xp: 8900 },
  { name: "GhostLine", wins: 19, kills: 205, xp: 6400 },
  { name: "AshWalker", wins: 12, kills: 150, xp: 4100 },
];

export default function LeaderboardPage() {
  const [rows, setRows] = useState<Row[]>(MOCK);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || isDevMode) return;
    sb.from("player_stats")
      .select("xp, wins, kills, profiles(username)")
      .order("xp", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (data?.length) {
          setRows(
            data.map((d: any) => ({
              name: d.profiles?.username ?? "—",
              wins: d.wins,
              kills: d.kills,
              xp: d.xp,
            }))
          );
          setLive(true);
        }
      });
  }, []);

  return (
    <PageShell
      title="Leaderboard"
      subtitle={live ? "Peringkat live resmi." : "Menampilkan data contoh — peringkat live aktif setelah akun online."}
    >
      <GlassPanel className="divide-y divide-white/5 p-0">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3">
            <span className={`font-display w-7 text-center text-lg font-bold ${i === 0 ? "text-ember" : i < 3 ? "text-arcyan" : "text-white/35"}`}>
              {i + 1}
            </span>
            {i === 0 && <Trophy size={16} className="text-ember" />}
            <span className="font-display flex-1 font-bold uppercase tracking-wider">{r.name}</span>
            <span className="text-xs text-white/50">{r.wins} W</span>
            <span className="text-xs text-white/50">{r.kills} K</span>
            <span className="font-display text-sm font-bold text-ember">{r.xp} XP</span>
          </div>
        ))}
      </GlassPanel>
    </PageShell>
  );
}
