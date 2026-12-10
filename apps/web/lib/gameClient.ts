"use client";

import * as Colyseus from "colyseus.js";
import { env } from "./env";

let client: Colyseus.Client | null = null;

export function getGameClient(): Colyseus.Client {
  if (!client) client = new Colyseus.Client(env.gameServerUrl);
  return client;
}

/** HTTP base of the game server (for the /api/rooms listing). */
export function gameServerHttp(): string {
  return env.gameServerUrl
    .replace(/^ws(s?):\/\//, (_m, s) => (s ? "https://" : "http://"))
    .replace(/\/$/, "");
}

export interface ListedRoom {
  roomId: string;
  clients: number;
  maxClients: number;
  metadata?: { roomCode?: string; mode?: string; phase?: string };
}

export async function listRooms(): Promise<ListedRoom[]> {
  try {
    const res = await fetch(`${gameServerHttp()}/api/rooms`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    return (await res.json()) as ListedRoom[];
  } catch {
    return [];
  }
}

export async function findRoomByCode(code: string): Promise<ListedRoom | null> {
  const rooms = await listRooms();
  const c = code.trim().toUpperCase();
  return rooms.find((r) => r.metadata?.roomCode === c) ?? null;
}
