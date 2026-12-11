"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageShell, GlassPanel, EmberButton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { getProfile } from "@/lib/player";
import { isDevMode } from "@/lib/env";
import { ScanFace, Check, CameraOff } from "lucide-react";

/**
 * Guided multi-pose enrollment — like iOS/Android Face ID.
 * 5 poses are captured (front/left/right/up/down) and stored as five
 * concatenated 128-dim embeddings, so in-match matching tolerates angles.
 */

type Pose = "front" | "left" | "right" | "up" | "down";

const POSES: { id: Pose; label: string }[] = [
  { id: "front", label: "Hadap lurus ke kamera" },
  { id: "left", label: "Putar kepala pelan ke KIRI" },
  { id: "right", label: "Putar kepala pelan ke KANAN" },
  { id: "up", label: "Angkat dagu (tengadah)" },
  { id: "down", label: "Tundukkan kepala pelan" },
];

/** classify head pose from 68 landmarks: nose tip vs eye/jaw geometry */
function classifyPose(lm: {
  getNose: () => { x: number; y: number }[];
  getLeftEye: () => { x: number; y: number }[];
  getRightEye: () => { x: number; y: number }[];
  getJawOutline: () => { x: number; y: number }[];
}): Pose | null {
  const nose = lm.getNose();
  const tip = nose[nose.length - 3]; // nose tip (~point 33)
  const eyes = [...lm.getLeftEye(), ...lm.getRightEye()];
  const eyeMid = {
    x: eyes.reduce((s, p) => s + p.x, 0) / eyes.length,
    y: eyes.reduce((s, p) => s + p.y, 0) / eyes.length,
  };
  const jaw = lm.getJawOutline();
  const jawMid = (jaw[0].x + jaw[16].x) / 2;
  const faceW = jaw[16].x - jaw[0].x;
  const chin = jaw[8];

  // front camera is a mirror view: user turning LEFT moves the nose tip
  // toward image RIGHT → positive yaw = "left"
  const yaw = (tip.x - jawMid) / faceW;
  const eyeChin = chin.y - eyeMid.y || 1;
  // nose tip nears the eye line when looking UP, nears the chin when looking DOWN
  const pitch = (tip.y - eyeMid.y) / eyeChin;

  if (yaw < -0.07) return "right";
  if (yaw > 0.07) return "left";
  if (pitch < 0.38) return "up";
  if (pitch > 0.6) return "down";
  if (Math.abs(yaw) < 0.04 && pitch > 0.4 && pitch < 0.56) return "front";
  return null;
}

export default function FaceEnrollPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "scanning" | "saving" | "done" | "enrolled" | "error">("idle");
  const [step, setStep] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [err, setErr] = useState("");
  const collectedRef = useRef<Float32Array[]>([]);
  const stepRef = useRef(0);
  const stuckAtRef = useRef(0);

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

  async function save() {
    setStatus("saving");
    try {
      // concatenate all pose descriptors → one row, 128 floats per sample
      const all = collectedRef.current;
      const flat = Array.from({ length: all.length * 128 }, (_, i) =>
        all[Math.floor(i / 128)][i % 128]
      );
      const p = await getProfile();
      const sb = getSupabase();
      if (!p?.id || !sb) throw new Error("Akun tidak ditemukan");
      const { error } = await sb.from("player_faces").upsert(
        {
          player_id: p.id,
          embedding: flat,
          samples: all.length,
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

  async function startScan() {
    setErr("");
    setStatus("loading");
    setStep(0);
    stepRef.current = 0;
    setSkipped(0);
    collectedRef.current = [];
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

      let stable = 0; // consecutive frames matching the wanted pose
      stuckAtRef.current = Date.now();

      const timer = setInterval(async () => {
        const poseIdx = stepRef.current;
        const v = videoRef.current;
        if (poseIdx >= POSES.length) { clearInterval(timer); return; }
        if (!v || v.readyState < 2) return;
        try {
          const det = await api
            .detectSingleFace(v)
            .withFaceLandmarks()
            .withFaceDescriptor();
          if (!det || det.detection.score < 0.75) { stable = 0; return; }
          if (det.detection.box.width < v.videoWidth * 0.15) { stable = 0; return; }

          const pose = classifyPose(det.landmarks);
          if (pose === POSES[poseIdx].id) {
            stable += 1;
          } else {
            stable = 0;
          }
          // require the pose held 2 consecutive frames → captures the right angle
          if (stable >= 2) {
            collectedRef.current.push(det.descriptor);
            stable = 0;
            advanceStep();
            if (stepRef.current >= POSES.length) clearInterval(timer);
          }
          if (Date.now() - stuckAtRef.current > 8000) setSkipped(poseIdx + 1);
        } catch { /* retry next tick */ }
      }, 350);
    } catch (e) {
      setStatus("error");
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  function advanceStep() {
    const next = stepRef.current + 1;
    stepRef.current = next;
    stuckAtRef.current = Date.now();
    setStep(next);
    setSkipped(0);
    if (next >= POSES.length) {
      if (collectedRef.current.length > 0) void save();
      else {
        setStatus("error");
        setErr("Tidak ada sampel wajah terekam — coba lagi dengan pencahayaan lebih baik.");
      }
    }
  }

  // let a stuck user move on — fewer samples = slightly less accurate
  const skipPose = advanceStep;

  const progress = Math.min(1, step / POSES.length);
  const C = 2 * Math.PI * 54;

  return (
    <PageShell
      title="Face ID — Wajib"
      subtitle="Langkah wajib sekali sebelum bermain: putar kepala mengikuti petunjuk supaya sidik wajahmu akurat dari segala sudut."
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

        {/* video stays mounted (hidden) — srcObject is attached before "scanning" */}
        <div className={`mt-4 ${status === "scanning" || status === "saving" ? "" : "hidden"}`}>
          <div className="relative mx-auto h-56 w-56">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full rounded-full object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
            <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="5" />
              <circle
                cx="60" cy="60" r="54" fill="none" stroke="#ff5500" strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress)}
                style={{ transition: "stroke-dashoffset .3s" }}
              />
            </svg>
          </div>
          <p className="font-display mt-3 text-xs font-bold uppercase tracking-[0.25em] text-ember">
            {status === "saving" ? "Menyimpan sidik wajah…" : POSES[Math.min(step, POSES.length - 1)].label}
          </p>
          <p className="mt-1 text-[10px] text-white/45">
            Langkah {Math.min(step + 1, POSES.length)}/{POSES.length}
            {skipped > 0 && status === "scanning" && (
              <button onClick={skipPose} className="ml-2 text-arcyan underline">
                lewati langkah ini
              </button>
            )}
          </p>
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
          Yang disimpan hanya angka sidik wajah (~1KB) — bukan foto.
          Semua deteksi jalan di HP, tidak ada video yang keluar dari perangkat.
        </p>
      </GlassPanel>
    </PageShell>
  );
}
