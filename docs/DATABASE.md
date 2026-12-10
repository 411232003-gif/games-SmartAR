# DATABASE

Sumber kebenaran: **Supabase PostgreSQL**. Firestore hanya telemetri opsional.

## Tabel

| Tabel | Isi | Ditulis oleh |
|---|---|---|
| profiles | username, avatar | user (RLS: update milik sendiri) |
| player_stats | level, xp, coins, wins, kills | **service role saja** (game server) |
| weapons | katalog senjata (seeded) | admin |
| weapon_skins | skin per senjata | admin |
| player_loadouts | loadout aktif per pemain | user |
| game_items | katalog item | admin |
| player_inventory | item + qty + equipped | user (cek constraint qty>0) |
| matches | record pertandingan | service role (game server) |
| match_players | peserta + loadout per match | service role |
| match_results | placement, kills, damage, xp | service role |
| friendships | relasi teman | user |
| player_settings | jsonb settings | user |
| ai_conversations / ai_messages | riwayat chat AI | user |
| arena_zones / arena_markers | definisi arena + marker | owner |

## Prinsip keamanan

- **RLS aktif di semua tabel.**
- `player_stats`, `matches`, `match_results` **tidak bisa ditulis client** —
  hanya game server memakai `SUPABASE_SERVICE_ROLE_KEY`. Pemain tidak bisa
  menambah koin, mengubah hasil match, atau curang damage lewat DB.
- Trigger `handle_new_user` membuat profile + stats otomatis saat signup
  (500 coins awal).

## Menjalankan

```bash
# opsi A: SQL Editor di dashboard Supabase (copy-paste 2 file)
# opsi B: supabase CLI
supabase link --project-ref <ref>
supabase db push    # membaca supabase/migrations/
psql $DATABASE_URL -f supabase/seed.sql
```
