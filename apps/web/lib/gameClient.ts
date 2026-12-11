"use client";

/**
 * Game "client" facade — serverless edition.
 * Multiplayer runs over Supabase Realtime (RealtimeRoom), the room
 * creator's device is the authoritative host. Same call surface as
 * the old Colyseus client so pages don't change.
 */

import { RealtimeRoom, type RoomJoinOptions } from "./net/realtimeRoom";

export { listRooms, findRoomByCode, type ListedRoom } from "./net/registry";

export function getGameClient() {
  return {
    create: (_roomName: string, opts: RoomJoinOptions) =>
      RealtimeRoom.create(opts),
    joinOrCreate: (_roomName: string, opts: RoomJoinOptions) =>
      RealtimeRoom.joinOrCreate(opts),
    joinById: (roomId: string, opts: RoomJoinOptions) =>
      RealtimeRoom.joinById(roomId, opts),
  };
}
