# MULTIPLAYER — Colyseus

## Endpoint

- WS: `NEXT_PUBLIC_GAME_SERVER_URL` (default `ws://localhost:2567`)
- HTTP: `GET /health`, `GET /api/rooms` (listing room + metadata `roomCode`)

## Room `battle` (filterBy: `mode`, `priv`)

| Opsi join | Arti |
|---|---|
| `mode` | `1v1` \| `2v2` \| `4v4` \| `training` |
| `team` | `"A"` \| `"B"` — pilih sisi (auto-balance bila kosong); penuh → `team_full` |
| `priv` | false = matchmaking publik; true = privat (join via `joinById` + kode) |
| `name`, `playerId` | identitas pemain |
| `loadout` | wajib valid (dicek di `onAuth`) |
| `arena` | `{lat,lng,radiusM}` opsional — mengaktifkan zone geofence |

## Pesan client → server

| MSG | Payload | Keterangan |
|---|---|---|
| `ready` | `{ready}` | toggle siap (lobby) |
| `chooseTeam` | `{team:"A"\|"B"}` | pindah sisi di lobby (reset ready) |
| `setLoadout` | `Loadout` | ubah loadout (lobby saja) |
| `forceStart` | — | host saja; mulai countdown walau < MIN_PLAYERS |
| `targetSeen` | `{code, distanceM?, cx?, cy?}` | marker target terlihat → syarat hit |
| `shoot` | `{targetCode?, distanceM?, aimError?}` | tembakan |
| `reload` | — | reload senjata aktif |
| `pickup` | `{code}` | ambil loot marker |
| `useItem` | `{itemId}` | pakai utility |
| `switchWeapon` | `{slot}` | ganti slot senjata |
| `position` | `{lat?, lng?, insideZone?}` | geofence opsional |

## Event server → client

`shot` · `youWereHit` · `eliminated` · `zone` (warn/shrink) · `lootTaken` ·
`countdown` · `matchEnd` (dengan tabel hasil) · `reject` (kode error) ·
`killFeed`.

## Lifecycle

lobby → (semua ready & **kedua tim terisi** — kecuali `training` — atau host
forceStart) → countdown 5s → live → ended (satu tim tersisa / timeout 12 mnt)
→ hasil broadcast + persist.

Friendly fire dimatikan: menembak marker rekan satu tim → `friendly_fire`, tanpa damage.

## Invite squad

`lib/invites.ts` — Supabase Realtime Broadcast pada channel `invite:<username>`.
Invite membawa `{from, roomCode, team, mode}` → penerima menekan "Gabung" →
`/play?code=…&team=…` → `joinById` ke sisi pengundang.

Reconnect: 20 detik `allowReconnection` saat match live; gagal → dianggap
terelimimasi.
