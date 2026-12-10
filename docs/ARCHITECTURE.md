# ARCHITECTURE

```
┌──────────────┐   WSS + HTTP    ┌──────────────────┐
│  apps/web    │◄───────────────►│ apps/game-server │
│  (Vercel)    │   colyseus.js   │  (Render/Fly)    │
│              │                 │  Colyseus 0.16   │
│  Next.js 15  │                 └────────┬─────────┘
│  React 19    │                          │ service role
│  Tailwind    │                          ▼
│  jsQR /      │                 ┌──────────────────┐
│  WebAudio    │                 │    Supabase      │
└──────┬───────┘                 │  Auth + Postgres │
       │ anon key                └──────────────────┘
       ▼
┌──────────────────┐        ┌──────────────────┐
│ Supabase (client)│        │  Gemini / Firestore│ ← server-side only
└──────────────────┘        └──────────────────┘

packages/shared  →  satu sumber kebenaran:
   weapons/items data, combat math, zod schemas, message names,
   constants — diimpor web DAN server.
```

## Keputusan desain

1. **Shared package** — statistik senjata yang dipakai UI == statistik yang
   menghitung damage di server. Tidak ada duplikasi angka.
2. **QR-marker detection** — satu-satunya cara browser-murni membedakan
   peserta terverifikasi dari orang biasa tanpa face recognition. Interface
   `TargetDetector` memungkinkan upgrade ke CV yang lebih canggih.
3. **Firestore via REST** — modular, opsional, tanpa SDK 300KB+.
4. **DEV MODE** — tanpa Supabase, auth berjalan pada profil lokal berlabel
   jelas, sehingga semua fitur tetap bisa diuji.
5. **Server terpisah** — Vercel serverless tidak dapat mempertahankan
   room WebSocket; game server berjalan di host persistent.
