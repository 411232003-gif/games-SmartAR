"use client";

import jsQR from "jsqr";
import { MARKER_PREFIX } from "@kasatgas/shared";

/**
 * Target-detection abstraction layer.
 *
 * Current implementation: QR marker detection over a downscaled video frame.
 * Each participant displays a marker `KSTG:P:<code>` on their device (the
 * /marker screen), so only verified match participants are targetable —
 * random bystanders can never resolve to a player code.
 *
 * Swap point: implement `TargetDetector` with MediaPipe person tracking or
 * AR.js markers without touching gameplay code.
 */

export interface DetectedMarker {
  kind: "player" | "loot" | "arena";
  code: string;
  /** normalized center on screen, 0..1 */
  cx: number;
  cy: number;
  /** bounding box in normalized coords */
  w: number;
  h: number;
}

export interface TargetDetector {
  start(video: HTMLVideoElement): void;
  stop(): void;
  onDetect(cb: (markers: DetectedMarker[]) => void): void;
}

export function parseMarkerText(text: string): { kind: DetectedMarker["kind"]; code: string } | null {
  const m = text.match(new RegExp(`^${MARKER_PREFIX}:(P|L|A):([A-Z0-9]{4,12})$`));
  if (!m) return null;
  return { kind: m[1] === "P" ? "player" : m[1] === "L" ? "loot" : "arena", code: m[2] };
}

export function createQrDetector(intervalMs = 130): TargetDetector {
  let timer: ReturnType<typeof setInterval> | null = null;
  let cb: (m: DetectedMarker[]) => void = () => {};
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d", { willReadFrequently: true });

  return {
    onDetect(fn) {
      cb = fn;
    },
    start(video) {
      this.stop();
      timer = setInterval(() => {
        if (!g || video.readyState < 2 || !video.videoWidth) return;
        const scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        g.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = g.getImageData(0, 0, canvas.width, canvas.height);
        const found: DetectedMarker[] = [];
        const qr = jsQR(img.data, img.width, img.height, {
          inversionAttempts: "attemptBoth",
        });
        if (qr) {
          const parsed = parseMarkerText(qr.data);
          if (parsed) {
            const xs = [qr.location.topLeftCorner.x, qr.location.topRightCorner.x, qr.location.bottomRightCorner.x, qr.location.bottomLeftCorner.x];
            const ys = [qr.location.topLeftCorner.y, qr.location.topRightCorner.y, qr.location.bottomRightCorner.y, qr.location.bottomLeftCorner.y];
            const x0 = Math.min(...xs), x1 = Math.max(...xs);
            const y0 = Math.min(...ys), y1 = Math.max(...ys);
            found.push({
              ...parsed,
              cx: (x0 + x1) / 2 / canvas.width,
              cy: (y0 + y1) / 2 / canvas.height,
              w: (x1 - x0) / canvas.width,
              h: (y1 - y0) / canvas.height,
            });
          }
        }
        cb(found);
      }, intervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
