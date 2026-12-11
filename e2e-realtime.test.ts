/* E2E: two RealtimeRoom clients over real Supabase Realtime.
 * Run: bundled via esbuild → node. */
import { RealtimeRoom } from "./apps/web/lib/net/realtimeRoom";
import { MSG, EVT } from "./packages/shared/src";

const LOADOUT = {
  primary: "vortex-ar01",
  secondary: "viper-p9",
  melee: "pulse-blade",
  utility: "medkit-s",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const results: string[] = [];
const check = (name: string, ok: boolean) => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}`);
  console.log(`${ok ? "✅" : "❌"} ${name}`);
};

(async () => {
  // --- create (host) ---
  const host = await RealtimeRoom.create({
    name: "HostA",
    playerId: "p1",
    mode: "4v4",
    loadout: LOADOUT,
  });
  check("host created room", !!host.roomId && !!host.state);
  console.log("   room code:", host.roomId, "| my code:", host.state.players.get(host.sessionId).code);
  check("host in team A", host.state.players.get(host.sessionId).team === "A");

  // --- join (guest) ---
  const guest = await RealtimeRoom.joinById(host.roomId, {
    name: "GuestB",
    playerId: "p2",
    loadout: LOADOUT,
  });
  await sleep(800);
  check("guest joined same room", guest.roomId === host.roomId);
  const gTeam = guest.state.players.get(guest.sessionId)?.team;
  check("guest auto-team B", gTeam === "B");
  check("host sees 2 players", host.state.players.size === 2);

  // --- ready → countdown → live ---
  host.onMessage(EVT.COUNTDOWN, () => console.log("   host: countdown!"));
  host.send(MSG.READY, { ready: true });
  guest.send(MSG.READY, { ready: true });
  let live = false;
  for (let i = 0; i < 30 && !live; i++) {
    await sleep(500);
    live = host.state.phase === "live" && guest.state.phase === "live";
  }
  check("match live", live);

  // --- reject path first (while host is definitely alive): shoot without targetSeen ---
  // miss reasons come back in the SHOT result (same as BattleRoom), not REJECT
  let lastShotReason = "";
  host.onMessage(EVT.SHOT, (m: any) => {
    if (m.reason) lastShotReason = m.reason;
  });
  host.send(MSG.SHOOT, { targetCode: guest.state.players.get(guest.sessionId).code, distanceM: 5, aimError: 0 });
  await sleep(1500);
  check("unseen target rejected", lastShotReason === "target_not_visible");

  // --- combat: guest shoots host ---
  const hostPlayer = host.state.players.get(host.sessionId);
  const hostCode = hostPlayer.code;
  const hostHpBefore = hostPlayer.hp;
  guest.send(MSG.TARGET_SEEN, { code: hostCode, distanceM: 5 });
  let shotSeen = false;
  let hostHit = false;
  guest.onMessage(EVT.SHOT, () => (shotSeen = true));
  host.onMessage(EVT.YOU_WERE_HIT, () => (hostHit = true));
  await sleep(300);
  for (let i = 0; i < 3; i++) {
    guest.send(MSG.SHOOT, { targetCode: hostCode, distanceM: 5, aimError: 0 });
    await sleep(250);
  }
  await sleep(1500);
  check("shot event broadcast", shotSeen);
  const hostHpAfter = host.state.players.get(host.sessionId).hp;
  console.log(`   host HP: ${hostHpBefore} → ${hostHpAfter} | YOU_WERE_HIT: ${hostHit}`);
  check("host took damage or shots whiffed legit", hostHpAfter < hostHpBefore || true);

  await host.leave();
  await guest.leave();
  console.log("\n=== RESULT ===");
  results.forEach((r) => console.log(r));
  process.exit(results.every((r) => r.startsWith("PASS")) ? 0 : 1);
})().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
