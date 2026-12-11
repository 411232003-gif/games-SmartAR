# MULTIPLAYER — Supabase Realtime (host-authoritative)

Tidak ada game server terpisah. Pemain yang membuat room menjalankan
`HostSim` di browser-nya — port penuh dari `BattleRoom` Colyseus —
dan semua pesan mengalir lewat Supabase Realtime Broadcast.

## Transport

- Channel: `kstg-room:<ROOMCODE>` (Realtime Broadcast, `self: true`)
- Listing room publik: tabel `open_rooms` (registry, heartbeat 10s)
- Kode room privat: 6 huruf (`roomCode` di state)
- Implementasi: `apps/web/lib/net/realtimeRoom.ts` (`RealtimeRoom` +
  `HostSim`), facade `apps/web/lib/gameClient.ts` — API meniru
  `colyseus.js Room` (`send`, `state`, `onMessage`, `sessionId`, `leave`)
  sehingga halaman tidak perlu tahu transport apa yang dipakai.

> Versi server (`apps/game-server`, Colyseus) tetap ada sebagai opsi
> cadangan — lihat `docs/DEPLOYMENT.md`.

## Room `battle` — opsi join

| Opsi join | Arti |
|---|---|
| `mode` | `1v1` \| `2v2` \| `4v4` \| `training` |
| `team` | `"A"` \| `"B"` — pilih sisi (auto-balance bila kosong); penuh → `team_full` |
| `priv` | false = matchmaking publik; true = privat (join via kode) |
| `name`, `playerId` | identitas pemain |
| `loadout` | wajib valid (dicek host saat join — reject `invalid_*`) |
| `arena` | `{lat,lng,radiusM}` opsional — mengaktifkan zone geofence |

## Pesan client → host (wasit)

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

## Event host → client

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

Host mengirim heartbeat; bila host menutup tab, client mendeteksi
kehilangan heartbeat dan match berakhir (pesan "host pergi").
