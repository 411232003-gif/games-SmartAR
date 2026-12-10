# AR SYSTEM

## Prinsip

Tidak ada map 3D. Lingkungan nyata via `getUserMedia({facingMode:'environment'})`
adalah arena; semua objek game adalah overlay 2D + marker fisik.

## Deteksi target — abstraction layer

`lib/detection.ts` mengekspor interface `TargetDetector`:

```ts
interface TargetDetector {
  start(video: HTMLVideoElement): void;
  stop(): void;
  onDetect(cb: (markers: DetectedMarker[]) => void): void;
}
```

Implementasi aktif: **`createQrDetector`** — jsQR atas frame video yang
di-downscale (≤480px) tiap ~130ms. Cukup untuk bermain nyata tanpa native app.

### Format marker

| Prefix | Arti | Contoh |
|---|---|---|
| `KSTG:P:<code>` | pemain terverifikasi | `KSTG:P:XUADM9` |
| `KSTG:L:<code>` | loot | `KSTG:L:L7QXA` |
| `KSTG:A:<id>` | beacon arena (reserved) | — |

Kode pemain diberikan server saat join (bukan dipilih client). Marker hanya
bisa didecode ke pemain yang benar-benar ada di room — orang biasa / QR
sembarang otomatis tidak bisa dijadikan target.

### Estimasi jarak

`dist ≈ 0.07 / normalizedMarkerWidth` (meter). Aproksimasi kasar tanpa
kalibrasi focal length — cukup untuk cek `range` senjata. Jika tracking tidak
valid/marker hilang > 900ms → target expired → tembakan ditolak.

### Swap ke detector lain

Implementasi alternatif (MediaPipe person tracking + korelasi marker,
MindAR, AR.js) cukup memenuhi interface yang sama; tidak ada kode gameplay
yang perlu diubah.

## FX layer

`lib/fx.ts` — canvas 2D di atas video: muzzle flash, tracer, hitmarker,
damage number, **retakan digital** saat tertembak, vignette merah.
Semuanya overlay; tidak menyentuh stream kamera.

## Audio

`lib/audio.ts` — seluruh SFX disintesis via Web Audio (noise burst + osc):
tembak, hit, reload, pickup, eliminasi, zone warn, menang. Tanpa file aset.

## Kompatibilitas

- Butuh HTTPS untuk kamera (Vercel menyediakan).
- iOS Safari: `playsinline` + gesture untuk AudioContext + izin
  `DeviceOrientationEvent.requestPermission` untuk kompas.
- Perangkat tanpa kamera/permission ditolak → pesan error jelas, bukan
  fitur palsu. Geolocation & kompas sepenuhnya opsional.
