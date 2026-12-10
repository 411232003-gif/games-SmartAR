# DEPLOYMENT — tinggal 3 langkah, semua config sudah disiapkan

Repo sudah berisi `render.yaml` (blueprint), `apps/web/vercel.json`, dan
`supabase/SETUP.sql` (migration + seed digabung). Yang tersisa hanya aksi
di dashboard masing-masing layanan — semuanya gratis.

## 0. Push repo ke GitHub (prasyarat)

```bash
git remote add origin https://github.com/<user>/kasatgas.git
git push -u origin main
```

> File `.env` / `.env.local` **tidak** ikut ter-push (sudah `.gitignore`).
> Semua API key diisi ulang lewat dashboard, bukan file.

## 1. Supabase — 1 paste, 1× Run

1. supabase.com → project `zjonodslyadwcphqrdnt` → **SQL Editor** → **New query**
2. Buka `supabase/SETUP.sql` → **Copy All** → paste → **Run**
3. Selesai — 16 tabel + RLS + trigger + seed langsung ada.

Key sudah ada di `.env` root Anda:
`NEXT_PUBLIC_SUPABASE_URL` = `https://zjonodslyadwcphqrdnt.supabase.co`,
anon = `sb_publishable_...`, service = `sb_secret_...`.

## 2. Game Server → Render — klik Blueprint

1. render.com → **New** → **Blueprint** → pilih repo
2. Render membaca `render.yaml` — semua build/start command otomatis
3. Saat diminta env vars (`sync: false`), isi:
   ```
   GAME_SERVER_ALLOWED_ORIGINS = https://<nama-app>.vercel.app   (isi setelah langkah 3, lalu redeploy)
   SUPABASE_URL                = https://zjonodslyadwcphqrdnt.supabase.co
   SUPABASE_SERVICE_ROLE_KEY   = sb_secret_...   (dari .env root)
   ```
4. Deploy → catat URL: `https://kasatgas-game-server.onrender.com`
5. Cek `https://<server>.onrender.com/health` → `{"ok":true}`

> Free tier Render sleep setelah idle — pemain pertama menunggu ~30s
> "waking up", lalu normal. Upgrade $7/bln menghilangkan ini.

## 3. Frontend → Vercel — import & isi env

1. vercel.com → **Add New Project** → import repo
2. **Root Directory** = `apps/web` (Vercel auto-detect npm workspaces;
   `vercel.json` sudah berisi install dari root monorepo)
3. Environment Variables (salin dari `.env` root Anda):
   ```
   NEXT_PUBLIC_APP_URL            = https://<nama-app>.vercel.app
   NEXT_PUBLIC_GAME_SERVER_URL    = wss://kasatgas-game-server.onrender.com
   NEXT_PUBLIC_SUPABASE_URL       = https://zjonodslyadwcphqrdnt.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY  = sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY      = sb_secret_...
   NEXT_PUBLIC_FIREBASE_*         = (7 variabel, dari .env root)
   FIRESTORE_ENABLED              = true
   GEMINI_API_KEY                 = AQ.Ab8...
   GEMINI_MODEL                   = gemini-3.5-flash
   PIER_API_KEY                   = AQ.Ab8... (cadangan)
   ```
4. **Deploy**
5. Kembali ke Render → update `GAME_SERVER_ALLOWED_ORIGINS` dengan
   domain Vercel final → **Manual Deploy → Clear cache & deploy**

## Checklist produksi

- [ ] `wss://` (bukan `ws://`) pada `NEXT_PUBLIC_GAME_SERVER_URL`
- [ ] `GAME_SERVER_ALLOWED_ORIGINS` = domain Vercel persis (tanpa trailing slash)
- [ ] `SETUP.sql` sudah Run tanpa error di SQL Editor
- [ ] Uji: register akun → login → main 2 tab, Team A vs B → Force Start

## Alternatif hosting game server

Railway trial / Fly.io free allowance / Oracle free VM — semua pakai
start command yang sama: `npx tsx apps/game-server/src/index.ts`
dari root repo, port via env `PORT`.
