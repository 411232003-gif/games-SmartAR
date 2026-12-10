"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { isDevMode } from "@/lib/env";
import { devSignIn } from "@/lib/player";
import { EmberButton } from "@/components/ui";
import { AuthShell, Field } from "@/components/auth";
import { sfx } from "@/lib/audio";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isDevMode) {
        if (!username.trim()) throw new Error("Isi callsign dulu.");
        await devSignIn(username);
      } else {
        const sb = getSupabase()!;
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      sfx.uiClick();
      router.push("/lobby");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="MASUK ARENA" subtitle="Verifikasi identitas operator kamu.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {isDevMode ? (
          <>
            <Field label="CALLSIGN">
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nama operator"
                className="auth-input"
                maxLength={20}
              />
            </Field>
            <p className="text-[10px] leading-relaxed text-arcyan/70">
              Supabase belum dikonfigurasi — DEV MODE aktif. Profil disimpan
              lokal di perangkat ini.
            </p>
          </>
        ) : (
          <>
            <Field label="EMAIL">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@kasatgas.id"
                className="auth-input"
              />
            </Field>
            <Field label="PASSWORD">
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="auth-input"
              />
            </Field>
            <Link
              href="/forgot-password"
              className="self-end text-[10px] uppercase tracking-widest text-white/40 hover:text-ember"
            >
              Lupa password?
            </Link>
          </>
        )}
        {error && <p className="text-xs text-danger">{error}</p>}
        <EmberButton type="submit" disabled={busy} className="w-full">
          {busy ? "Memverifikasi…" : "Masuk"}
        </EmberButton>
        <p className="text-center text-[10px] uppercase tracking-widest text-white/40">
          Belum punya akun?{" "}
          <Link href="/register" className="text-ember hover:underline">
            Daftar
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}



