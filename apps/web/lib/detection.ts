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
  kind: "player" | "loot" | "arena" | "person";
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

/**
 * Person detector — MediaPipe EfficientDet running fully on-device.
 * Emits `kind:"person"` boxes; the game maps a detected person to the
 * enemy ONLY when exactly one enemy is alive (1v1 / last man standing) —
 * AI can see "someone" but can't tell which account they are, so squad
 * modes still need the QR marker to disambiguate.
 */
export function createPersonDetector(intervalMs = 300) {
  let det: { detectForVideo: (v: HTMLVideoElement, t: number) => any } | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let cb: (m: DetectedMarker[]) => void = () => {};
  let lastVideoTime = -1;

  return {
    /** pre-load wasm + model (~20MB once, cached by browser) */
    async init(): Promise<boolean> {
      if (det) return true;
      try {
        const { FilesetResolver, ObjectDetector } = await import(
          "@mediapipe/tasks-vision"
        );
        const vision = await FilesetResolver.forVisionTasks("/mediapipe-wasm");
        const opts = (delegate: "GPU" | "CPU") => ({
          baseOptions: {
            modelAssetPath: "/models/efficientdet_lite0.tflite",
            delegate,
          },
          runningMode: "VIDEO" as const,
          scoreThreshold: 0.4,
          categoryAllowlist: ["person"],
        });
        try {
          det = await ObjectDetector.createFromOptions(vision, opts("GPU"));
        } catch {
          det = await ObjectDetector.createFromOptions(vision, opts("CPU"));
        }
        return true;
      } catch {
        return false;
      }
    },
    onDetect(fn: (m: DetectedMarker[]) => void) {
      cb = fn;
    },
    start(video: HTMLVideoElement) {
      this.stop();
      timer = setInterval(() => {
        if (!det || video.readyState < 2 || !video.videoWidth) return;
        if (video.currentTime === lastVideoTime) return;
        lastVideoTime = video.currentTime;
        try {
          const res = det.detectForVideo(video, performance.now());
          const found: DetectedMarker[] = [];
          for (const d of res.detections ?? []) {
            const b = d.boundingBox;
            if (!b) continue;
            found.push({
              kind: "person",
              code: "",
              cx: (b.originX + b.width / 2) / video.videoWidth,
              cy: (b.originY + b.height / 2) / video.videoHeight,
              w: b.width / video.videoWidth,
              h: b.height / video.videoHeight,
            });
          }
          if (found.length) cb(found);
        } catch { /* frame skipped */ }
      }, intervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

export type PersonDetector = ReturnType<typeof createPersonDetector>;

/* ================= Face ID — identify WHICH player a body is ================= */

export interface IdentifiedFace {
  /** matched player's profile UUID */
  playerId: string;
  /** match distance — lower = more confident */
  score: number;
  /** normalized face box */
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * Face-ID targeting: enrolled embeddings (from player_faces) are matched
 * against detected faces each tick. Enrollment stores several pose samples
 * per player (concatenated 128-dim vectors) so matching tolerates angles.
 * A match resolves the *account* behind the body — works even with multiple
 * enemies, unlike person detection.
 */
export function createFaceIdentifier(intervalMs = 350) {
  let api: typeof import("@vladmandic/face-api") | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let cb: (faces: IdentifiedFace[]) => void = () => {};
  let roster: { playerId: string; emb: Float32Array }[] = [];
  let lastVideoTime = -1;
  let busy = false;

  const THRESHOLD = 0.55; // euclidean distance — lower = stricter match

  return {
    /** load ~12MB of models once + set the roster to match against */
    async init(
      enrolled: { playerId: string; embedding: number[] }[]
    ): Promise<boolean> {
      try {
        api ??= await import("@vladmandic/face-api");
        if (!api.nets.ssdMobilenetv1.isLoaded) {
          const base = "/models/face";
          await Promise.all([
            api.nets.ssdMobilenetv1.loadFromUri(base),
            api.nets.faceLandmark68Net.loadFromUri(base),
            api.nets.faceRecognitionNet.loadFromUri(base),
          ]);
        }
        // an embedding may hold several pose samples concatenated (128 dims
        // each, from guided enrollment) — split into per-sample roster entries
        roster = enrolled.flatMap((e) => {
          const out: { playerId: string; emb: Float32Array }[] = [];
          for (let i = 0; i + 128 <= e.embedding.length; i += 128)
            out.push({
              playerId: e.playerId,
              emb: new Float32Array(e.embedding.slice(i, i + 128)),
            });
          return out;
        });
        return roster.length > 0;
      } catch {
        return false;
      }
    },
    onMatch(fn: (faces: IdentifiedFace[]) => void) {
      cb = fn;
    },
    start(video: HTMLVideoElement) {
      this.stop();
      timer = setInterval(() => {
        if (
          !api || busy || roster.length === 0 ||
          video.readyState < 2 || !video.videoWidth ||
          video.currentTime === lastVideoTime
        )
          return;
        lastVideoTime = video.currentTime;
        busy = true;
        void (async () => {
          try {
            const faces = await api!
              .detectAllFaces(video)
              .withFaceLandmarks()
              .withFaceDescriptors();
            const out: IdentifiedFace[] = [];
            for (const f of faces) {
              let best: IdentifiedFace | null = null;
              for (const r of roster) {
                const d = api!.euclideanDistance(f.descriptor, r.emb);
                if (d < THRESHOLD && (!best || d < best.score)) {
                  const b = f.detection.box;
                  best = {
                    playerId: r.playerId,
                    score: d,
                    cx: (b.x + b.width / 2) / video.videoWidth,
                    cy: (b.y + b.height / 2) / video.videoHeight,
                    w: b.width / video.videoWidth,
                    h: b.height / video.videoHeight,
                  };
                }
              }
              if (best) out.push(best);
            }
            if (out.length) cb(out);
          } catch { /* frame skipped */ } finally {
            busy = false;
          }
        })();
      }, intervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

export type FaceIdentifier = ReturnType<typeof createFaceIdentifier>;
