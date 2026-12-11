"use client";

import type { RealtimeRoom } from "./net/realtimeRoom";

/**
 * Holds the active room across SPA navigation
 * (play → waiting room → match → results).
 */
let activeRoom: RealtimeRoom | null = null;

export function setActiveRoom(r: RealtimeRoom | null) {
  activeRoom = r;
  if (typeof window !== "undefined") {
    (window as any).__kstgRoom = r;
  }
}

export function getActiveRoom(): RealtimeRoom | null {
  if (activeRoom) return activeRoom;
  if (typeof window !== "undefined") return (window as any).__kstgRoom ?? null;
  return null;
}
