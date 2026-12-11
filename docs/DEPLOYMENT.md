# DEPLOYMENT — 2 layanan saja, semuanya gratis

Arsitektur produksi: **tanpa game server**. Multiplayer berjalan lewat
**Supabase Realtime** — pemain yang membuat room menjadi "wasit"
(browser-nya menjalankan logika match yang sama dengan BattleRoom).
Yang perlu di-deploy hanya frontend (Vercel) + database (Supabase).

> Paket `apps/game-server` + `render.yaml`/`Dockerfile` tetap ada sebagai
> opsi cadangan bila suatu saat ingin wasit server terpisah — lihat bagian
> terakhir dokumen ini.

## 0. Push repo ke GitHub (prasyarat)

```bash
git remote add origin https://github.com/<user>/kasatgas.git
git push -u origin main
```

> File `.env` / `.env.local` **tidak** ikut ter-push (sudah `.gitignore`).
> Semua API key diisi ulang lewat dashboard, bukan file.

## 1. Supabase — SQL + Auth URL

### 1a. Database

1. supabase.com → project Anda → **SQL Editor** → **New query**
2. Jalankan `supabase/SETUP.sql` (16 tabel + RLS + trigger + seed)
3. Jalankan `supabase/migrations/0002_open_rooms.sql` (tabel listing room)

Key sudah ada di `.env` root Anda:
`NEXT_PUBLIC_SUPABASE_URL`, anon `sb_publishable_...`,
service `sb_secret_...`.

### 1b. Auth redirect (wajib — kalau tidak, link email jatuh ke localhost)

**Authentication → URL Configuration**:

- Site URL: `https://<nama-app>.vercel.app`
- Redirect URLs: `https://<nama-app>.vercel.app/**` dan
  `http://localhost:3000/**`

## 2. Frontend → Vercel — import & isi env

1. vercel.com → **Add New Project** → import repo
2. **Root Directory** = `apps/web`
3. Environment Variables (salin dari `.env` root):
   ```
   NEXT_PUBLIC_APP_URL            = https://<nama-app>.vercel.app
   NEXT_PUBLIC_SUPABASE_URL       = https://<nama-project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY  = sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY      = sb_secret_...
   NEXT_PUBLIC_FIREBASE_*         = (7 variabel, opsional — pencatat statistik)
   FIRESTORE_ENABLED              = true
   GEMINI_API_KEY                 = AQ.Ab8...
   GEMINI_MODEL                   = gemini-3.5-flash
   ```
   `NEXT_PUBLIC_GAME_SERVER_URL` **tidak dipakai lagi** — jangan diisi.
4. **Deploy**

## Checklist produksi

- [ ] `SETUP.sql` + `0002_open_rooms.sql` sudah Run tanpa error
- [ ] Auth redirect URLs terdaftar (link konfirmasi email → domain Vercel)
- [ ] Settings page: "Akun Online" + "Koneksi Arena" hijau
- [ ] Uji: register → login → Play di 2 tab — satu buat room, satu join
      pakai kode → ready berdua → match jalan

## Cara kerja tanpa server (ringkas)

- **Listing room publik**: tabel `open_rooms` (heartbeat tiap 10s, dibersihkan
  saat room tutup). Room privat masuk via kode 6 huruf.
- **Transport**: Supabase Realtime Broadcast di channel `kstg-room:<kode>`.
- **Wasit**: class `HostSim` di `apps/web/lib/net/realtimeRoom.ts` —
  port penuh `BattleRoom` (loadout, tim, countdown, damage, armor,
  hit-chance, zone, loot, eliminasi, hasil match).
- **Persist hasil**: host POST ke `/api/match/result`; route menulis via
  service-role key (tabel `matches`/`match_results` sengaja tanpa insert
  policy untuk anon).
- **Konsekuensi**: kalau pemain-host menutup tab, match ikut mati —
  pemain lain melihat pesan "host pergi". Untuk main bareng teman,
  ini dapat diterima.

## Opsi cadangan — dedicated game server

`apps/game-server` (Colyseus) + `render.yaml` + `Dockerfile` tetap
tersedia dan portable. Deploy di host Docker mana pun, lalu ganti
`apps/web/lib/gameClient.ts` agar kembali memakai `colyseus.js` client.
Env yang dibutuhkan server: `PORT`, `GAME_SERVER_ALLOWED_ORIGINS`,
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (blok 2 di `.env` root).
