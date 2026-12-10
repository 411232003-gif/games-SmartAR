# AI GAME NAVIGATOR

## Arsitektur

- UI: `app/ai/page.tsx` — chat, suggested questions, typing indicator,
  eksekusi aksi navigasi.
- Endpoint: `POST /api/ai/chat` — server-side only; `GEMINI_API_KEY` tidak
  pernah sampai ke browser.
- Knowledge base: `lib/aiKnowledge.ts` — dibangun dari katalog senjata/item
  yang sama dengan yang dipakai game server → jawaban AI konsisten dengan
  data nyata.

## Function calling (navigasi aman)

AI boleh memanggil SATU fungsi: `navigate(path)` — dan path dibatasi
whitelist `ALLOWED_PATHS` (`/lobby`, `/arsenal`, `/inventory`, `/play`,
`/leaderboard`, `/friends`, `/settings`, `/marker`, `/ai`).

AI **tidak bisa** mengubah HP, damage, koin, inventory, atau state match —
tidak ada fungsi untuk itu, titik.

## Mode fallback

Tanpa `GEMINI_API_KEY`, endpoint menjawab via rule-based responder
(`offlineAnswer`) yang juga mendukung navigasi (keyword Indonesia & Inggris)
dan rekomendasi senjata dari data katalog. Respon ditandai `source:"offline"`.

## Model

Default `gemini-1.5-flash` (free tier). Ubah via `GEMINI_MODEL`.
