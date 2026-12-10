"use client";

import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export function GlassPanel({
  children,
  className = "",
  ember = false,
}: {
  children: ReactNode;
  className?: string;
  ember?: boolean;
}) {
  return (
    <div className={`glass rounded-2xl ${ember ? "glass-ember" : ""} ${className}`}>
      {children}
    </div>
  );
}

export function EmberButton({
  children,
  onClick,
  variant = "primary",
  className = "",
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger" | "cyan";
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const styles: Record<string, string> = {
    primary:
      "border-ember/70 text-[#ffcfad] hover:bg-ember hover:text-black shadow-ember",
    ghost:
      "border-white/15 text-white/80 hover:border-ember/60 hover:text-ember-bright",
    cyan: "border-arcyan/60 text-arcyan hover:bg-arcyan hover:text-black shadow-cyan",
    danger:
      "border-danger/60 text-danger hover:bg-danger hover:text-black",
  };
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`font-display rounded-xl border px-5 py-3 text-sm font-semibold uppercase tracking-[0.15em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function StatBar({
  label,
  value,
  max = 100,
  color = "#ff5500",
}: {
  label: string;
  value: number;
  max?: number;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-display w-16 text-[10px] uppercase tracking-widest text-white/50">
        {label}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${Math.min(100, (value / max) * 100)}%`,
            background: color,
            boxShadow: `0 0 8px ${color}`,
          }}
        />
      </div>
      <span className="font-display w-8 text-right text-xs text-white/80">
        {value}
      </span>
    </div>
  );
}

export function BackButton({ label = "Kembali" }: { label?: string }) {
  const router = useRouter();
  return (
    <button
      onClick={() => router.back()}
      className="font-display flex items-center gap-1 text-xs uppercase tracking-widest text-white/50 transition-colors hover:text-ember"
    >
      <ChevronLeft size={14} /> {label}
    </button>
  );
}

export function DevBadge() {
  return (
    <span className="font-display rounded border border-arcyan/50 bg-arcyan/10 px-2 py-0.5 text-[10px] uppercase tracking-widest text-arcyan">
      MODE LATIHAN
    </span>
  );
}

export function PageShell({
  children,
  title,
  subtitle,
}: {
  children: ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="grid-bg relative min-h-dvh">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-ember/10 to-transparent" />
      <div className="relative mx-auto w-full max-w-3xl px-4 py-6 pb-24">
        <BackButton />
        <h1 className="font-display mt-4 text-3xl font-bold uppercase tracking-wide">
          <span className="ember-text">{title}</span>
        </h1>
        {subtitle && <p className="mt-1 text-xs text-white/45">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
