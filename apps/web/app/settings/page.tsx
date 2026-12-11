"use client";

import { useEffect, useState } from "react";
import { PageShell, GlassPanel } from "@/components/ui";
import { configStatus } from "@/lib/env";
import { firestoreStatus } from "@/lib/firebase";
import { useProfile } from "@/components/useProfile";

interface ServerStatus {
  gemini?: boolean;
  supabaseService?: boolean;
}

interface HudPrefs {
  scale: number;
  fireLeft: boolean;
  radar: boolean;
  feed: boolean;
}

const HUD_DEFAULT: HudPrefs = { scale: 1, fireLeft: false, radar: true, feed: true };

export default function SettingsPage() {
  const { profile } = useProfile();
  const [srv, setSrv] = useState<ServerStatus>({});
  const [hud, setHud] = useState<HudPrefs>(HUD_DEFAULT);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setSrv).catch(() => {});
    try {
      setHud({ ...HUD_DEFAULT, ...JSON.parse(localStorage.getItem("kstg_hud") ?? "{}") });
    } catch { /* defaults */ }
  }, []);

  function saveHud(next: Partial<HudPrefs>) {
    const merged = { ...hud, ...next };
    setHud(merged);
    localStorage.setItem("kstg_hud", JSON.stringify(merged));
  }

  const rows: { label: string; ok: boolean | string; note: string }[] = [
    {
      label: "Akun Online",
      ok: configStatus.supabase,
      note: configStatus.supabase ? "tersambung" : "mode latihan — profil di HP ini saja",
    },
    {
      label: "Koneksi Arena",
      ok: configStatus.gameServer,
      note: configStatus.gameServer ? "siap" : "belum disambungkan",
    },
    {
      label: "Asisten AI",
      ok: srv.gemini ?? false,
      note: srv.gemini ? "aktif" : "mode jawab lokal",
    },
    {
      label: "Pencatat Statistik",
      ok: firestoreStatus.enabled,
      note: firestoreStatus.configured
        ? firestoreStatus.enabled ? "aktif" : "siap, sedang nonaktif"
        : "belum diaktifkan",
    },
    {
      label: "Penyimpan Hasil Match",
      ok: srv.supabaseService ?? false,
      note: srv.supabaseService ? "aktif" : "belum diset",
    },
  ];

  return (
    <PageShell title="Settings" subtitle="Kondisi sistem & profil operator.">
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

      {/* HUD customization */}
      <GlassPanel className="mt-4 p-4">
        <p className="text-[9px] uppercase tracking-[0.3em] text-white/40">
          Kustomisasi HUD
        </p>

        <div className="mt-3 flex items-center justify-between">
          <p className="font-display text-xs font-bold uppercase tracking-wider">Ukuran HUD</p>
          <div className="flex gap-1.5">
            {([["Kecil", 0.85], ["Normal", 1], ["Besar", 1.15]] as const).map(([label, v]) => (
              <button
                key={label}
                onClick={() => saveHud({ scale: v })}
                className={`font-display rounded-lg border px-3 py-1.5 text-[10px] uppercase tracking-widest ${
                  hud.scale === v ? "border-ember/70 bg-ember/15 text-ember" : "border-white/15 text-white/45"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="font-display text-xs font-bold uppercase tracking-wider">Tombol Tembak</p>
          <div className="flex gap-1.5">
            {([["Kanan", false], ["Kiri", true]] as const).map(([label, v]) => (
              <button
                key={label}
                onClick={() => saveHud({ fireLeft: v })}
                className={`font-display rounded-lg border px-3 py-1.5 text-[10px] uppercase tracking-widest ${
                  hud.fireLeft === v ? "border-ember/70 bg-ember/15 text-ember" : "border-white/15 text-white/45"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {([["Radar", "radar"], ["Kill Feed", "feed"]] as const).map(([label, key]) => (
          <div key={key} className="mt-3 flex items-center justify-between">
            <p className="font-display text-xs font-bold uppercase tracking-wider">{label}</p>
            <button
              onClick={() => saveHud({ [key]: !hud[key] })}
              className={`font-display rounded-lg border px-3 py-1.5 text-[10px] uppercase tracking-widest ${
                hud[key] ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-400" : "border-white/15 text-white/45"
              }`}
            >
              {hud[key] ? "Tampil" : "Sembunyi"}
            </button>
          </div>
        ))}
      </GlassPanel>

      <p className="mt-4 text-[10px] leading-relaxed text-white/35">
        Lampu hijau = fitur online. Lampu abu-abu = fitur jalan mode lokal.
        Semua konfigurasi teknis dikelola admin di balik layar.
      </p>
    </PageShell>
  );
}
