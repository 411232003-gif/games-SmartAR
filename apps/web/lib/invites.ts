"use client";

import { getSupabase } from "./supabase";
import { isDevMode } from "./env";

/**
 * Squad invite notifications via Supabase Realtime Broadcast — free tier,
 * no extra service needed. Channel per username: `invite:<username>`.
 *
 * Fallback when Supabase isn't configured: invites aren't routable →
 * sendInvite returns false and the UI tells the user to share the room code.
 */

export interface InvitePayload {
  from: string;
  roomCode: string;
  team: string;
  mode: string;
}

export function subscribeInvites(
  username: string,
  cb: (p: InvitePayload) => void
): () => void {
  const sb = getSupabase();
  if (!sb || isDevMode || !username) return () => {};
  const ch = sb
    .channel(`invite:${username}`)
    .on("broadcast", { event: "invite" }, ({ payload }) => cb(payload as InvitePayload))
    .subscribe();
  return () => {
    void sb.removeChannel(ch);
  };
}

export async function sendInvite(
  toUsername: string,
  payload: InvitePayload
): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || isDevMode) return false;
  try {
    const ch = sb.channel(`invite:${toUsername}`, {
      config: { broadcast: { ack: true } },
    });
    await ch.subscribe();
    await ch.send({ type: "broadcast", event: "invite", payload });
    await sb.removeChannel(ch);
    return true;
  } catch {
    return false;
  }
}
