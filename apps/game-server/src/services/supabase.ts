import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, persistenceEnabled } from "../config/env";
import type { MatchResultEntry, MatchMode } from "@kasatgas/shared";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!persistenceEnabled) return null;
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false },
    });
  }
  return client;
}

/**
 * Persist a finished match. Best-effort: failures are logged, never thrown,
 * so a DB outage can never corrupt a live match.
 */
export async function persistMatchResult(args: {
  roomId: string;
  mode: MatchMode;
  roomCode: string;
  startedAt: number;
  endedAt: number;
  entries: MatchResultEntry[];
}) {
  const sb = getSupabase();
  if (!sb) return;

  try {
    const { data: match, error: mErr } = await sb
      .from("matches")
      .insert({
        room_id: args.roomId,
        mode: args.mode,
        room_code: args.roomCode,
        started_at: new Date(args.startedAt).toISOString(),
        ended_at: new Date(args.endedAt).toISOString(),
        status: "finished",
      })
      .select("id")
      .single();

    if (mErr || !match) {
      console.error("[persist] matches insert failed:", mErr?.message);
      return;
    }

    const rows = args.entries.map((e) => ({
      match_id: match.id,
      player_id: e.playerId || null,
      player_name: e.name,
      placement: e.placement,
      kills: e.kills,
      damage_dealt: Math.round(e.damageDealt),
      survival_ms: e.survivalMs,
      xp_gained: e.xpGained,
    }));

    const { error: pErr } = await sb.from("match_results").insert(rows);
    if (pErr) console.error("[persist] match_results insert failed:", pErr.message);
    else console.log(`[persist] match ${match.id} saved (${rows.length} players)`);
  } catch (err) {
    console.error("[persist] unexpected error:", err);
  }
}
