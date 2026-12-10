# KASATGAS — Real-World AR Battle Royale

Game multiplayer Battle Royale berbasis Augmented Reality di browser HP.
Kamera belakang = tampilan permainan. Pemain adalah karakternya sendiri —
bidik lawan lewat **marker QR terverifikasi**, tembak lewat HUD, dan semua
damage dihitung **server** (server-authoritative), bukan di client.

> Semua efek tembakan, damage, dan "retakan layar" adalah 100% efek visual
> digital. Tidak ada senjata fisik apa pun yang terlibat.

## Stack

| Bagian | Teknologi |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind, Framer Motion, lucide |
| Multiplayer | Colyseus 0.16 + WebSocket (server terpisah, persistent process) |
| Target detection | QR marker via jsQR (abstraction layer — bisa ditukar MediaPipe/AR.js) |
| Database/Auth | Supabase (opsional — tanpa env, app jalan dalam **DEV MODE**) |
| AI | Gemini API via route server-side (fallback offline rule-based) |
| Firestore | Opsional, via REST API (tanpa SDK berat) |

## Struktur

```
apps/web            → Next.js (deploy ke Vercel)
apps/game-server    → Colyseus server (deploy ke Render/Railway/Fly)
packages/shared     → types, data senjata/item, combat math, skema pesan
supabase/           → migrations + seed.sql
docs/               → dokumentasi detail
```

## Quick Start (DEV MODE — tanpa API key apa pun)

```bash
npm install
npm run dev          # menjalankan web (3000) + game server (2567) sekaligus
```

Buka http://localhost:3000 → login pakai callsign apa saja (DEV MODE) →
Arsenal → Play → buat room → Ready → Force Start → kamera.

Untuk 2 pemain lokal: buka `http://localhost:3000` di dua tab/device dalam
jaringan yang sama (pakai IP LAN untuk HP), join room yang sama.

### Game server saja

```bash
npm run dev:server         # tsx watch, port 2567
npm run start:server       # production run
```

### Konfigurasi (opsional)

```bash
cp apps/web/.env.local.example apps/web/.env.local
cp apps/game-server/.env.example apps/game-server/.env
```

Isi sesuai kebutuhan — lihat `docs/DEPLOYMENT.md`. Yang **belum** diisi akan
otomatis fallback ke mock/dev mode dan diberi label jelas di UI (Settings →
status integrasi).

## Alur Match

1. Arsenal → pilih Primary/Secondary/Melee/Utility (divalidasi server).
2. Play → Quick Match / Buat Room / Join dengan kode 4-6 huruf.
3. Staging → semua player READY → countdown → masuk `/game`.
4. Izinkan kamera → HUD landscape muncul.
5. Lawan menampilkan marker QR (`/marker`); memindai = target terverifikasi.
6. Tembak: server cek ammo, fire-rate, visibilitas target (< 2 dtk), jarak,
   akurasi → hit/miss + damage + HP update real-time.
7. Loot: pindai marker `KSTG:L:xxxx` → item masuk state.
8. Zone mengecil bertahap; eliminasi sampai 1 pemenang → hasil + XP.

## Verifikasi yang sudah lulus

- `next build` production sukses (19 routes)
- `tsc --noEmit` bersih di shared, game-server, web
- Simulasi 2 client Colyseus: join, ready, countdown, live, tembak,
  damage server-side, eliminasi, matchEnd — semua PASS
- Tembakan ke target yang tidak terlihat → ditolak (anti-cheat dasar)
- Semua route mengembalikan 200 di production server

### Pending external verification

- Deteksi QR di kamera HP fisik (perlu device nyata + marker)
- Geolocation safe-zone (perlu arena dengan lat/lng)
- Supabase/Gemini/Firestore live (perlu API key)
- Load testing >10 pemain

Lihat `docs/` untuk detail tiap subsistem.
# games-SmartAR
