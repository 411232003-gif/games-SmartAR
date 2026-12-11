"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { isDevMode } from "@/lib/env";
import { EmberButton } from "@/components/ui";
import { AuthShell, Field } from "@/components/auth";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: { username },
          emailRedirectTo: `${location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      setMsg("Cek email kamu untuk verifikasi, lalu login.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registrasi gagal");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // No Supabase → no accounts needed; send user to dev login.
    if (isDevMode) router.replace("/login");
  }, [router]);

  if (isDevMode) return null;

  return (
    <AuthShell title="REKRUT OPERATOR" subtitle="Buat akun untuk menyimpan progres, loadout, dan statistik.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="CALLSIGN / USERNAME">
          <input required minLength={3} maxLength={20} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Viper_01" className="auth-input" />
        </Field>
        <Field label="EMAIL">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="operator@kasatgas.id" className="auth-input" />
        </Field>
        <Field label="PASSWORD">
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="minimal 6 karakter" className="auth-input" />
        </Field>
        {error && <p className="text-xs text-danger">{error}</p>}
        {msg && <p className="text-xs text-arcyan">{msg}</p>}
        <p className="rounded-lg border border-arcyan/30 bg-arcyan/5 p-2 text-center text-[10px] uppercase tracking-widest text-arcyan/80">
          Aturan: setelah daftar, kamu wajib scan Face ID sekali sebelum bisa main
        </p>
        <EmberButton type="submit" disabled={busy} className="w-full">
          {busy ? "Mendaftarkan…" : "Daftar"}
        </EmberButton>
        <p className="text-center text-[10px] uppercase tracking-widest text-white/40">
          Sudah terdaftar?{" "}
          <Link href="/login" className="text-ember hover:underline">
            Login
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
