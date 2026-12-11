"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { X } from "lucide-react";

/**
 * Fullscreen QR scanner overlay — opens the rear camera, runs jsQR on a
 * downscaled frame, calls onResult once with the decoded text, then stops.
 * Used for scan-to-join room codes.
 */
export default function QrScanner({
  onResult,
  onClose,
}: {
  onResult: (text: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let done = false;
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
      } catch {
        setErr("Kamera tidak tersedia — izinkan akses kamera lalu coba lagi.");
        return;
      }
      const v = videoRef.current;
      if (!v) return;
      v.srcObject = stream;
      await v.play().catch(() => {});

      timer = setInterval(() => {
        if (done || !g || v.readyState < 2 || !v.videoWidth) return;
        const scale = Math.min(1, 480 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        g.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = g.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(img.data, img.width, img.height);
        if (qr?.data) {
          done = true;
          onResult(qr.data);
        }
      }, 160);
    })();

    return () => {
      done = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/95 p-4">
      <button
        onClick={onClose}
        className="absolute right-4 top-4 z-10 rounded-full border border-white/30 p-2 text-white/70"
        aria-label="Tutup"
      >
        <X size={18} />
      </button>
      <div className="w-full max-w-sm">
        <p className="font-display mb-3 text-center text-[10px] uppercase tracking-[0.3em] text-ember">
          Scan QR Kode Arena
        </p>
        <div className="relative overflow-hidden rounded-2xl border border-ember/40">
          <video ref={videoRef} playsInline muted className="w-full" />
          <div className="pointer-events-none absolute inset-8 rounded-xl border-2 border-ember/60" />
        </div>
        <p className="mt-3 text-center text-[11px] text-white/50">
          {err || "Arahkan ke QR yang ditampilkan layar temanmu."}
        </p>
      </div>
    </div>
  );
}
