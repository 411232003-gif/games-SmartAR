# DEPLOYMENT — 100% Free Tier

## 1. Frontend → Vercel (gratis)

1. Push repo ke GitHub.
2. Vercel → **Add New Project** → import repo.
3. **Root Directory** = `apps/web` (Vercel mendeteksi npm workspaces otomatis).
4. Environment Variables (Project Settings):
   ```
   NEXT_PUBLIC_APP_URL=https://<project>.vercel.app
   NEXT_PUBLIC_GAME_SERVER_URL=wss://<server>.onrender.com
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-1.5-flash
   SUPABASE_SERVICE_ROLE_KEY=...   (opsional)
   ```
5. Deploy. `apps/web/vercel.json` sudah berisi install/build command yang benar.

> Catatan: PWA `orientation: landscape` — tambahkan ke home screen untuk
> pengalaman fullscreen.

## 2. Game Server → Render (free, WebSocket OK)

Vercel serverless **tidak bisa** menahan WebSocket — server Colyseus wajib
hosting persistent. Render free tier cukup untuk development.

1. Render → **New Web Service** → repo yang sama.
2. Root Directory: `apps/game-server`
3. Build Command: `cd ../.. && npm install`
4. Start Command: `npx tsx src/index.ts`
5. Env:
   ```
   GAME_SERVER_PORT=2567
   GAME_SERVER_HOST=0.0.0.0
   GAME_SERVER_ALLOWED_ORIGINS=https://<project>.vercel.app
   SUPABASE_URL=...                  (opsional — simpan hasil match)
   SUPABASE_SERVICE_ROLE_KEY=...
   ```
6. Set `PORT` → Render injects `PORT`; tambahkan `GAME_SERVER_PORT` yang sama,
   atau ubah env.ts membaca `process.env.PORT` (sudah fallback-friendly:
   ganti default bila Render memberi PORT lain).

Alternatif gratis: Railway trial, Fly.io free allowance, Glitch (sleep),
Oracle/AWS free VM.

## 3. Supabase (gratis)

1. supabase.com → New Project.
2. SQL Editor → jalankan `supabase/migrations/0001_init.sql`.
3. Jalankan `supabase/seed.sql`.
4. Ambil `URL` + `anon key` + `service_role key` di Project Settings → API.
5. Isi ke Vercel env (anon = NEXT_PUBLIC_) dan Render env (service_role).

## 4. Gemini (gratis)

1. ai.google.dev → Get API Key (free tier cukup untuk chat).
2. `GEMINI_API_KEY` di Vercel env (server-side only — jangan NEXT_PUBLIC).

## 5. Firebase Firestore (opsional)

Hanya untuk telemetri ringan lewat REST — bukan duplikasi Supabase.
Isi `NEXT_PUBLIC_FIREBASE_*` + `FIRESTORE_ENABLED=true`. Tanpa ini app
berjalan normal (lihat `lib/firebase.ts`).

## Checklist produksi

- [ ] `wss://` (bukan ws://) untuk NEXT_PUBLIC_GAME_SERVER_URL di production
- [ ] `GAME_SERVER_ALLOWED_ORIGINS` dibatasi domain Vercel
- [ ] RLS migration + seed sudah dijalankan
- [ ] Kamera & geolocation butuh HTTPS — Vercel/Render sudah menyediakan
