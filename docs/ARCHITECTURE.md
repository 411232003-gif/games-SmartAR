# ARCHITECTURE

```
┌──────────────┐  Realtime      ┌──────────────────┐
│  apps/web    │  Broadcast     │    Supabase      │
│  (Vercel)    │◄──────────────►│  Auth + Postgres │
│              │  kstg-room:*   │  + Realtime      │
│  Next.js 15  │                └────────▲─────────┘
│  React 19    │                         │
│  Tailwind    │  HostSim (wasit)        │ /api/match/result
│  jsQR /      │  di browser host ───────┘ service role
│  WebAudio    │
└──────┬───────┘
       │
       ▼
┌──────────────────┐        ┌──────────────────┐
│ Supabase (client)│        │  Gemini / Firestore│ ← server-side only
└──────────────────┘        └──────────────────┘

packages/shared  →  satu sumber kebenaran:
   weapons/items data, combat math, zod schemas, message names,
   constants — diimpor web (dan game-server opsional).
```

## Keputusan desain

1. **Shared package** — statistik senjata yang dipakai UI == statistik yang
   menghitung damage di wasit. Tidak ada duplikasi angka.
2. **QR-marker detection** — satu-satunya cara browser-murni membedakan
   peserta terverifikasi dari orang biasa tanpa face recognition. Interface
   `TargetDetector` memungkinkan upgrade ke CV yang lebih canggih.
3. **Firestore via REST** — modular, opsional, tanpa SDK 300KB+.
4. **DEV MODE** — tanpa Supabase, auth berjalan pada profil lokal berlabel
   jelas, sehingga semua fitur tetap bisa diuji.
5. **Host-authoritative Realtime** — tidak ada server game terpisah:
   pemain pembuat room menjalankan `HostSim` (port `BattleRoom`) di
   browser; transport = Supabase Realtime Broadcast. Konsekuensinya:
   match mati bila host menutup tab — dapat diterima untuk main bareng
   teman. `apps/game-server` (Colyseus) tetap tersedia sebagai opsi
   wasit terpisah bila skala/kebutuhan integritas meningkat.
