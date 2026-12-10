# GAMEPLAY & COMBAT

## Server-authoritative

Client TIDAK PERNAH menjadi sumber kebenaran untuk: damage, HP, armor, ammo,
fire rate, inventory, kepemilikan loot, kills, hasil match.

### Validasi tembakan (`handleShoot`, BattleRoom.ts)

1. `phase === 'live'` dan penembak `alive`.
2. **Rate limit**: maks `GLOBAL_FIRE_CAP_RPS` (20) tembakan/detik — anti-macro.
3. `canFire()`: ammo > 0, tidak sedang reload, interval `60000/rpm` terpenuhi.
4. Ammo dikurangi di server.
5. Hit hanya mungkin bila `targetCode` diberikan DAN:
   - target adalah pemain lain yang `alive`, **dan**
   - shooter mengirim `targetSeen(code)` dalam `TARGET_SEEN_TTL_MS` (2 dtk)
     — yaitu marker QR target benar-benar terlihat di kamera shooter, **dan**
   - jarak klaim ≤ `rangeMeters × 1.15`.
6. Hit chance = `weapon.accuracy × distFactor × aimFactor` → RNG server.
7. Damage = `damage × pellets × falloff(distance)`; armor menyerap 60%.
8. Broadcast `shot` (semua) + `youWereHit` (korban) → FX + HUD sync.
9. HP = 0 → `eliminated` → placement, kill credit, check winner.

### Kenapa `targetSeen` penting

Tanpa ini, cheater bisa mengirim `shoot` dengan `targetCode` sembarangan.
Dengan TTL 2 detik, tembakan hanya sah terhadap target yang BARU SAJA
terlihat lewat marker QR — aproksimasi line-of-sight versi browser.

### Loadout

- primary: AR / SMG / Shotgun / Sniper
- secondary: Pistol
- melee: Melee
- utility: item

Divalidasi saat `onAuth` (join gagal kalau invalid) dan saat `setLoadout`
(hanya fase lobby). Tidak bisa diganti saat match.

### Zone

`ZONE_PHASES` di `packages/shared/src/constants` — warn → shrink → DPS.
Zone damage hanya berlaku bila arena dikonfigurasi dengan `lat/lng` DAN
client membagikan geolocation (`insideZone` dihitung client via haversine,
radius dari state). Tanpa GPS → dianggap dalam zona (didokumentasikan).

### Loot

Marker `KSTG:L:xxxx` di-spawn saat room dibuat (8 marker). Print dari
`/marker`, tempel di arena, pindai in-game → `pickup` → server menandai
`takenBy` secara atomik (tidak bisa double-pickup).

### Hasil match

`matchEnd` broadcast berisi placement, kills, damage, survival, XP
(`XP` constants). Jika `SUPABASE_*` terisi di game server → `persistMatchResult`
insert ke `matches` + `match_results`.
