"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageShell, GlassPanel, EmberButton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { getProfile } from "@/lib/player";
import { isDevMode } from "@/lib/env";
import { ScanFace, Check, CameraOff } from "lucide-react";

const SAMPLES_NEEDED = 3;

export default function FaceEnrollPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "scanning" | "saving" | "done" | "enrolled" | "error">("idle");
  const [samples, setSamples] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const p = await getProfile();
      if (!p?.id || p.devMode || isDevMode) return;
      const sb = getSupabase();
      const { data } = await sb!
        .from("player_faces")
        .select("player_id")
        .eq("player_id", p.id)
        .maybeSingle();
      if (data) setStatus("enrolled");
    })();
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  async function startScan() {
    setErr("");
    setStatus("loading");
    try {
      const api = await import("@vladmandic/face-api");
      const base = "/models/face";
      await Promise.all([
        api.nets.ssdMobilenetv1.loadFromUri(base),
        api.nets.faceLandmark68Net.loadFromUri(base),
        api.nets.faceRecognitionNet.loadFromUri(base),
      ]);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      videoRef.current!.srcObject = stream;
      await videoRef.current!.play();
      setStatus("scanning");
      setSamples(0);

      const collected: Float32Array[] = [];
      const timer = setInterval(async () => {
        const v = videoRef.current;
        if (!v || v.readyState < 2 || collected.length >= SAMPLES_NEEDED) return;
        try {
          const det = await api
            .detectSingleFace(v)
            .withFaceLandmarks()
            .withFaceDescriptor();
          if (!det || det.detection.score < 0.8) return;
          // reject tiny faces — need a clear close-up sample
          if (det.detection.box.width < v.videoWidth * 0.15) return;
          collected.push(det.descriptor);
          setSamples(collected.length);
        } catch { /* retry next tick */ }
      }, 600);

      // wait for enough samples then save
      while (collected.length < SAMPLES_NEEDED) {
        await new Promise((r) => setTimeout(r, 300));
      }
      clearInterval(timer);

      // average the samples into one enrollment embedding
      const emb = new Float32Array(128);
      for (const d of collected) for (let i = 0; i < 128; i++) emb[i] += d[i] / collected.length;

      setStatus("saving");
      const p = await getProfile();
      const sb = getSupabase();
      if (!p?.id || !sb) throw new Error("Akun tidak ditemukan");
      const { error } = await sb.from("player_faces").upsert(
        {
          player_id: p.id,
          embedding: Array.from(emb),
          samples: collected.length,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "player_id" }
      );
      if (error) throw new Error(error.message);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setStatus("done");
      setTimeout(() => router.replace("/lobby"), 1500);
    } catch (e) {
      setStatus("error");
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <PageShell
      title="Face ID — Wajib"
      subtitle="Langkah wajib sebelum bermain: daftarkan wajahmu sekali. Setelah itu musuh bisa dikenali kamera — dan kamu pun bisa ditembak lewat wajah."
    >
      <GlassPanel ember className="p-5 text-center">
        <ScanFace size={32} className="mx-auto text-ember" />

        {status === "enrolled" && (
          <>
            <p className="font-display mt-3 text-sm font-bold uppercase tracking-widest text-emerald-400">
              Wajah sudah terdaftar
            </p>
            <p className="mt-1 text-[11px] text-white/45">
              Musuh sekarang bisa mengenalimu lewat kamera. Daftar ulang kalau
              tampilanmu berubah (kacamata, dll).
            </p>
          </>
        )}

        {/* video stays mounted (hidden) — srcObject is assigned before
            status flips to "scanning", so it must exist in the DOM */}
        <div className={`mt-4 ${status === "scanning" || status === "saving" ? "" : "hidden"}`}>
          <div className="relative mx-auto w-full max-w-xs overflow-hidden rounded-2xl border border-ember/40">
            <video ref={videoRef} playsInline muted className="w-full" />
            <div className="pointer-events-none absolute inset-6 rounded-full border-2 border-ember/60" />
          </div>
          <p className="mt-2 text-[11px] text-white/55">
            {status === "saving"
              ? "Menyimpan sidik wajah…"
              : `Dekatkan wajahmu ke lingkaran — sampel ${samples}/${SAMPLES_NEEDED}`}
          </p>
          <div className="mx-auto mt-2 h-1.5 w-40 overflow-hidden rounded bg-white/10">
            <div
              className="h-full bg-ember transition-all"
              style={{ width: `${(samples / SAMPLES_NEEDED) * 100}%` }}
            />
          </div>
        </div>

        {status === "done" && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-bold uppercase tracking-widest text-emerald-400">
            <Check size={15} /> Face ID aktif — tubuhmu sekarang bisa dikenali!
          </p>
        )}

        {status === "error" && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-danger">
            <CameraOff size={13} /> {err || "Gagal — pastikan izin kamera aktif dan wajah terlihat jelas."}
          </p>
        )}

        {(status === "idle" || status === "enrolled" || status === "done" || status === "error") && (
          <EmberButton onClick={startScan} className="mt-4 w-full">
            <span className="flex items-center justify-center gap-2">
              <ScanFace size={15} />
              {status === "enrolled" ? "Daftar Ulang Wajah" : "Mulai Scan Wajah"}
            </span>
          </EmberButton>
        )}

        <p className="mt-4 text-[10px] leading-relaxed text-white/35">
          Yang disimpan hanya 128 angka sidik wajah (~1KB) — bukan foto.
          Semua deteksi jalan di HP, tidak ada video yang keluar dari perangkat.
        </p>
      </GlassPanel>
    </PageShell>
  );
}
