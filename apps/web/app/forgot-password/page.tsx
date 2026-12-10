"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import { isDevMode } from "@/lib/env";
import { EmberButton } from "@/components/ui";
import { AuthShell, Field } from "@/components/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const sb = getSupabase()!;
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}/auth/callback?next=/settings`,
      });
      if (error) throw error;
      setMsg("Link reset dikirim ke email kamu.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim reset");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="RESET AKSES" subtitle="Kirim link reset password ke email terdaftar.">
      {isDevMode ? (
        <p className="text-xs text-white/50">
          Mode latihan tidak memakai password.{" "}
          <Link href="/login" className="text-ember">Kembali ke login</Link>
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="EMAIL">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="auth-input" placeholder="operator@kasatgas.id" />
          </Field>
          {error && <p className="text-xs text-danger">{error}</p>}
          {msg && <p className="text-xs text-arcyan">{msg}</p>}
          <EmberButton type="submit" disabled={busy} className="w-full">
            {busy ? "Mengirim…" : "Kirim Link Reset"}
          </EmberButton>
          <p className="text-center text-[10px] uppercase tracking-widest text-white/40">
            <Link href="/login" className="text-ember hover:underline">← Kembali login</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
