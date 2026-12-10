"use client";

import type { Room } from "colyseus.js";

/**
 * Holds the active Colyseus room across SPA navigation
 * (play → waiting room → match → results).
 */
let activeRoom: Room | null = null;

export function setActiveRoom(r: Room | null) {
  activeRoom = r;
  if (typeof window !== "undefined") {
    (window as any).__kstgRoom = r;
  }
}

export function getActiveRoom(): Room | null {
  if (activeRoom) return activeRoom;
  if (typeof window !== "undefined") return (window as any).__kstgRoom ?? null;
  return null;
}
