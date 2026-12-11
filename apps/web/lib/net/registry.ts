"use client";

/** Room registry over the open_rooms table — replaces /api/rooms listing. */

import { getSupabase } from "../supabase";

export interface ListedRoom {
  roomId: string; // === room code
  clients: number;
  maxClients: number;
  metadata?: { roomCode?: string; mode?: string; phase?: string };
}

const FRESH_MS = 45_000;

export async function listRooms(): Promise<ListedRoom[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const freshSince = new Date(Date.now() - FRESH_MS).toISOString();
  const { data, error } = await sb
    .from("open_rooms")
    .select("code, mode, priv, phase, clients, max_clients")
    .eq("priv", false)
    .gt("updated_at", freshSince)
    .order("updated_at", { ascending: false });
  if (error || !data) return [];
  return data.map((r) => ({
    roomId: r.code,
    clients: r.clients,
    maxClients: r.max_clients,
    metadata: { roomCode: r.code, mode: r.mode, phase: r.phase },
  }));
}

export async function findRoomByCode(code: string): Promise<ListedRoom | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const c = code.trim().toUpperCase();
  const freshSince = new Date(Date.now() - FRESH_MS).toISOString();
  const { data, error } = await sb
    .from("open_rooms")
    .select("code, mode, priv, phase, clients, max_clients")
    .eq("code", c)
    .gt("updated_at", freshSince)
    .maybeSingle();
  if (error || !data) return null;
  return {
    roomId: data.code,
    clients: data.clients,
    maxClients: data.max_clients,
    metadata: { roomCode: data.code, mode: data.mode, phase: data.phase },
  };
}
