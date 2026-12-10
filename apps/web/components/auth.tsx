"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { GlassPanel } from "./ui";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-display text-[10px] uppercase tracking-[0.25em] text-white/60">
        {label}
      </span>
      {children}
    </label>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid-bg relative grid min-h-dvh place-items-center px-4 py-8">
      <div className="beam-v absolute left-1/2 top-0 h-full w-px -translate-x-1/2 opacity-20" />
      <div className="absolute -bottom-32 left-1/2 h-64 w-[28rem] -translate-x-1/2 rounded-full bg-ember/20 blur-[110px]" />
      <GlassPanel ember className="relative w-full max-w-sm p-7">
        <Link href="/" className="font-display text-[10px] uppercase tracking-[0.3em] text-white/40 hover:text-ember">
          ← KASATGAS
        </Link>
        <h1 className="font-display mt-4 text-2xl font-bold uppercase tracking-wide">
          <span className="ember-text">{title}</span>
        </h1>
        <p className="mb-6 mt-1 text-[11px] text-white/45">{subtitle}</p>
        {children}
      </GlassPanel>
      <style>{`
        .auth-input{
          width:100%;height:46px;border-radius:10px;border:1px solid rgba(255,255,255,.15);
          background:rgba(0,0,0,.35);padding:0 14px;font-size:13px;color:#fff;outline:none;
          transition:.25s;
        }
        .auth-input:focus{border-color:rgba(255,85,0,.6);box-shadow:inset 0 0 18px rgba(255,85,0,.18);}
        .auth-input::placeholder{color:rgba(255,255,255,.25);}
      `}</style>
    </div>
  );
}
