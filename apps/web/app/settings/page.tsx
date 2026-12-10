"use client";

import { useEffect, useState } from "react";
import { PageShell, GlassPanel } from "@/components/ui";
import { configStatus, env } from "@/lib/env";
import { firestoreStatus } from "@/lib/firebase";
import { useProfile } from "@/components/useProfile";

interface ServerStatus {
  gemini?: boolean;
  supabaseService?: boolean;
}

export default function SettingsPage() {
  const { profile } = useProfile();
  const [srv, setSrv] = useState<ServerStatus>({});

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setSrv).catch(() => {});
  }, []);

  const rows: { label: string; ok: boolean | string; note: string }[] = [
    {
      label: "Supabase Auth & DB",
      ok: configStatus.supabase,
      note: configStatus.supabase ? "terhubung" : "belum dikonfigurasi — DEV MODE aktif",
    },
    {
      label: "Game Server",
      ok: configStatus.gameServer,
      note: env.gameServerUrl,
    },
    {
      label: "Gemini AI",
      ok: srv.gemini ?? false,
      note: srv.gemini ? "aktif" : "fallback lokal (rule-based)",
    },
    {
      label: "Firestore (opsional)",
      ok: firestoreStatus.enabled,
      note: firestoreStatus.configured
        ? firestoreStatus.enabled ? "enabled" : "configured, disabled"
        : "belum dikonfigurasi",
    },
    {
      label: "Supabase Service Role",
      ok: srv.supabaseService ?? false,
      note: srv.supabaseService ? "aktif (server-side)" : "tidak diset",
    },
  ];

  return (
    <PageShell title="Settings" subtitle="Status integrasi & profil operator.">
      {profile && (
        <GlassPanel ember className="p-4">
          <p className="text-[9px] uppercase tracking-[0.3em] text-white/40">Operator</p>
          <p className="font-display text-lg font-bold uppercase">{profile.username}</p>
          <p className="text-xs text-white/45">
            LV {profile.level} · {profile.xp} XP · {profile.coins} coins
          </p>
        </GlassPanel>
      )}

      <GlassPanel className="mt-4 divide-y divide-white/5 p-0">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="font-display text-sm font-bold uppercase tracking-wider">{r.label}</p>
              <p className="text-[10px] text-white/40">{r.note}</p>
            </div>
            <span
              className={`h-2.5 w-2.5 rounded-full ${r.ok ? "bg-emerald-400" : "bg-white/20"}`}
              style={r.ok ? { boxShadow: "0 0 8px #34d399" } : undefined}
            />
          </div>
        ))}
      </GlassPanel>

      <p className="mt-4 text-[10px] leading-relaxed text-white/35">
        Semua variabel dikontrol lewat <code>.env.local</code> (lihat{" "}
        <code>.env.local.example</code>). Secret seperti GEMINI_API_KEY dan
        SUPABASE_SERVICE_ROLE_KEY tidak pernah diekspos ke browser.
      </p>
    </PageShell>
  );
}
