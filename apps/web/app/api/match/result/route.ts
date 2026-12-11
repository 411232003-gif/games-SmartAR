import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * Persists a finished match on behalf of the room host.
 * The realtime host can't write match tables directly (service-role only),
 * so it POSTs results here and this route writes with the service key.
 */

const Entry = z.object({
  playerId: z.string().max(64).optional(),
  name: z.string().max(32),
  team: z.string().max(4).optional(),
  placement: z.number().int().min(0).max(64),
  kills: z.number().int().min(0).max(999),
  damageDealt: z.number().min(0).max(1_000_000),
  survivalMs: z.number().min(0),
  xpGained: z.number().int().min(0).max(100_000),
});

const Body = z.object({
  roomId: z.string().max(32),
  mode: z.enum(["training", "1v1", "2v2", "4v4"]),
  roomCode: z.string().max(12),
  startedAt: z.number(),
  endedAt: z.number(),
  entries: z.array(Entry).min(1).max(32),
});

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, reason: "persistence_disabled" });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const b = parsed.data;
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { data: match, error: mErr } = await sb
    .from("matches")
    .insert({
      room_id: b.roomId,
      mode: b.mode,
      room_code: b.roomCode,
      started_at: new Date(b.startedAt).toISOString(),
      ended_at: new Date(b.endedAt).toISOString(),
      status: "finished",
    })
    .select("id")
    .single();
  if (mErr || !match) {
    return NextResponse.json({ error: "insert_failed" }, { status: 500 });
  }

  const rows = b.entries.map((e) => ({
    match_id: match.id,
    player_id: e.playerId && UUID.test(e.playerId) ? e.playerId : null,
    player_name: e.name,
    placement: e.placement,
    kills: e.kills,
    damage_dealt: Math.round(e.damageDealt),
    survival_ms: Math.round(e.survivalMs),
    xp_gained: e.xpGained,
  }));

  const { error: pErr } = await sb.from("match_results").insert(rows);
  if (pErr) {
    return NextResponse.json({ error: "results_failed" }, { status: 500 });
  }

  // accumulate lifetime stats — without this XP/wins/matches stay 0 forever
  const ids = rows.map((r) => r.player_id).filter((x): x is string => !!x);
  if (ids.length) {
    const { data: stats } = await sb
      .from("player_stats")
      .select("player_id, xp, wins, matches_played, kills")
      .in("player_id", ids);
    const byId = new Map((stats ?? []).map((r: any) => [r.player_id, r]));
    for (const e of b.entries) {
      if (!e.playerId || !UUID.test(e.playerId)) continue;
      const cur = byId.get(e.playerId);
      const xp = (cur?.xp ?? 0) + e.xpGained;
      await sb.from("player_stats").upsert(
        {
          player_id: e.playerId,
          xp,
          level: 1 + Math.floor(xp / 1000),
          wins: (cur?.wins ?? 0) + (e.placement === 1 ? 1 : 0),
          matches_played: (cur?.matches_played ?? 0) + 1,
          kills: (cur?.kills ?? 0) + e.kills,
        },
        { onConflict: "player_id" }
      );
    }
  }

  return NextResponse.json({ ok: true, matchId: match.id });
}
