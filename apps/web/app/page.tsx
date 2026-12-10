"use client";

import { motion } from "framer-motion";
import {
  Crosshair,
  ScanFace,
  Shield,
  Radio,
  BotMessageSquare,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";

const features = [
  {
    icon: Crosshair,
    title: "Kamera = Medan Perang",
    desc: "Lingkungan nyata lewat kamera belakang jadi arena. Bidik lewat garis bidik, tembak lewat tombol di layar.",
  },
  {
    icon: ScanFace,
    title: "Target Terverifikasi",
    desc: "Hanya pemain resmi dengan marker QR arena yang bisa dibidik. Orang biasa tidak akan jadi target.",
  },
  {
    icon: Shield,
    title: "Sistem Fair Play",
    desc: "Damage, HP, ammo, dan eliminasi dihitung pusat resmi — mustahil dicurangi dari HP pemain.",
  },
  {
    icon: Radio,
    title: "Mabar Real-Time",
    desc: "Solo, duo, squad. Room publik & privat dengan kode arena hingga 10 pemain.",
  },
  {
    icon: BotMessageSquare,
    title: "AI Navigator",
    desc: "Asisten AI yang paham game — tanya strategi, senjata, atau minta dibukakan halaman.",
  },
];

const steps = [
  "Pilih loadout senjatamu di Weapon Arsenal",
  "Masuk room — solo atau bareng squad",
  "Tampilkan marker QR-mu, pindai marker lawan",
  "Bidik lewat kamera, tembak, loot, menangkan",
];

export default function Landing() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* backdrop: grid + ember beam, echoes the loading art */}
      <div className="grid-bg absolute inset-0" />
      <div className="beam-v absolute left-1/2 top-0 h-full w-px -translate-x-1/2 opacity-30" />
      <div className="absolute -bottom-40 left-1/2 h-80 w-[36rem] -translate-x-1/2 rounded-full bg-ember/25 blur-[120px]" />

      {/* nav */}
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 grid-cols-2 gap-1">
            {[1, 0.65, 0.65, 0.9].map((o, i) => (
              <i
                key={i}
                className="block rounded-sm bg-ember"
                style={{ opacity: o, boxShadow: "0 0 10px rgba(255,64,0,.5)" }}
              />
            ))}
          </span>
          <span className="font-display text-lg font-bold tracking-[0.25em]">
            KASATGAS
          </span>
        </div>
        <nav className="hidden items-center gap-6 rounded-full border border-ember/50 bg-black/30 px-6 py-2 text-[11px] font-medium tracking-wider text-white/70 sm:flex">
          <a href="#fitur" className="transition-colors hover:text-ember">FITUR</a>
          <a href="#cara" className="transition-colors hover:text-ember">CARA MAIN</a>
          <Link href="/arsenal" className="transition-colors hover:text-ember">ARSENAL</Link>
        </nav>
        <Link
          href="/login"
          className="font-display rounded-lg border border-ember/60 px-4 py-2 text-xs font-semibold uppercase tracking-widest text-[#ffcfad] transition-all hover:bg-ember hover:text-black"
        >
          Login
        </Link>
      </header>

      {/* hero */}
      <main className="relative z-10 mx-auto max-w-5xl px-5 pb-24 pt-10 text-center sm:pt-16">
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-display text-[11px] uppercase tracking-[0.4em] text-arcyan"
        >
          Battle Royale di Dunia Nyata
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="font-display mt-4 text-5xl font-bold leading-[0.95] tracking-tight sm:text-7xl"
        >
          <span className="ember-text">DUNIA NYATA</span>
          <br />
          ADALAH ARENAMU
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-white/55"
        >
          Tanpa joystick. Tanpa map virtual. Kamu adalah karakternya — kamera HP
          adalah mata senjatamu. Bidik lawan lewat layar, bertahan di zona,
          jadi yang terakhir berdiri.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <Link
            href="/register"
            className="font-display group flex items-center gap-2 rounded-xl border border-ember/70 bg-ember/10 px-8 py-4 text-sm font-bold uppercase tracking-[0.2em] text-[#ffcfad] shadow-ember transition-all hover:bg-ember hover:text-black"
          >
            Main Sekarang
            <ChevronRight size={16} className="transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            href="/login"
            className="font-display rounded-xl border border-white/15 px-8 py-4 text-sm font-bold uppercase tracking-[0.2em] text-white/70 transition-colors hover:border-ember/60 hover:text-ember"
          >
            Sudah Terdaftar
          </Link>
        </motion.div>

        {/* features */}
        <section id="fitur" className="mt-20 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06 }}
              className="glass rounded-2xl p-5"
            >
              <f.icon className="text-ember" size={22} />
              <h3 className="font-display mt-3 text-sm font-bold uppercase tracking-widest">
                {f.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-white/50">{f.desc}</p>
            </motion.div>
          ))}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="glass glass-ember flex flex-col justify-center rounded-2xl p-5"
          >
            <p className="font-display text-3xl font-bold ember-text">10</p>
            <p className="text-xs text-white/50">
              pemain per arena. Battle Royale murni — satu pemenang.
            </p>
          </motion.div>
        </section>

        {/* how to play */}
        <section id="cara" className="mt-16">
          <h2 className="font-display text-xl font-bold uppercase tracking-[0.3em] text-white/80">
            Cara Bermain
          </h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            {steps.map((s, i) => (
              <div key={i} className="glass rounded-xl p-4 text-left">
                <span className="font-display text-2xl font-bold text-ember/70">
                  0{i + 1}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-white/55">{s}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-6 text-center text-[10px] uppercase tracking-[0.3em] text-white/30">
        KASATGAS — semua efek tembakan & damage adalah digital. Main aman, main sportif.
      </footer>
    </div>
  );
}
