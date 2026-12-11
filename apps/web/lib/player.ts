"use client";

import { getSupabase } from "./supabase";
import { isDevMode } from "./env";
import type { Loadout } from "@kasatgas/shared";

export interface Profile {
  id: string;
  username: string;
  email?: string;
  level: number;
  xp: number;
  coins: number;
  wins: number;
  matches: number;
  kills: number;
  devMode: boolean;
}

const LS_KEY = "kstg_profile";
const LS_LOADOUT = "kstg_loadout";
const LS_UNLOCKS = "kstg_unlocks";
const LS_INVENTORY = "kstg_inventory";

const defaultLoadout: Loadout = {
  primary: "vortex-ar01",
  secondary: "nova-pistol",
  melee: "pulse-blade",
  utility: "medkit-s",
};

export function getStoredLoadout(): Loadout {
  if (typeof window === "undefined") return defaultLoadout;
  try {
    return { ...defaultLoadout, ...JSON.parse(localStorage.getItem(LS_LOADOUT) ?? "{}") };
  } catch {
    return defaultLoadout;
  }
}

export function storeLoadout(l: Loadout) {
  localStorage.setItem(LS_LOADOUT, JSON.stringify(l));
}

export function getUnlocks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(LS_UNLOCKS) ?? "[]");
  } catch {
    return [];
  }
}

export function addUnlock(weaponId: string) {
  const u = new Set(getUnlocks());
  u.add(weaponId);
  localStorage.setItem(LS_UNLOCKS, JSON.stringify([...u]));
}

export interface InvEntry {
  itemId: string;
  qty: number;
}

export function getInventory(): InvEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(LS_INVENTORY) ?? "null");
    if (Array.isArray(v)) return v;
  } catch {
    /* fallthrough */
  }
  const seed: InvEntry[] = [
    { itemId: "medkit-s", qty: 2 },
    { itemId: "armor-plate", qty: 1 },
    { itemId: "ammo-box", qty: 3 },
    { itemId: "scan-pulse", qty: 1 },
  ];
  localStorage.setItem(LS_INVENTORY, JSON.stringify(seed));
  return seed;
}

export function storeInventory(inv: InvEntry[]) {
  localStorage.setItem(LS_INVENTORY, JSON.stringify(inv));
}

// ---------- auth ----------

export async function devSignIn(username: string): Promise<Profile> {
  const existing = localStorage.getItem(LS_KEY);
  if (existing) return JSON.parse(existing);
  const p: Profile = {
    id: `dev-${Math.random().toString(36).slice(2, 10)}`,
    username: username.trim() || "Operator",
    level: 1,
    xp: 0,
    coins: 1500,
    wins: 0,
    matches: 0,
    kills: 0,
    devMode: true,
  };
  localStorage.setItem(LS_KEY, JSON.stringify(p));
  return p;
}

export function getDevProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function updateDevProfile(patch: Partial<Profile>) {
  const p = getDevProfile();
  if (!p) return;
  localStorage.setItem(LS_KEY, JSON.stringify({ ...p, ...patch }));
}

export function devSignOut() {
  localStorage.removeItem(LS_KEY);
}

export async function getProfile(): Promise<Profile | null> {
  const sb = getSupabase();
  if (!sb || isDevMode) return getDevProfile();

  const { data: sessionData } = await sb.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) return null;

  const { data: prof } = await sb
    .from("profiles")
    .select("id, username, avatar_url")
    .eq("id", user.id)
    .single();
  const { data: stats } = await sb
    .from("player_stats")
    .select("level, xp, coins, wins, matches_played, kills")
    .eq("player_id", user.id)
    .single();

  return {
    id: user.id,
    username: prof?.username ?? user.email?.split("@")[0] ?? "Operator",
    email: user.email ?? undefined,
    level: stats?.level ?? 1,
    xp: stats?.xp ?? 0,
    coins: stats?.coins ?? 0,
    wins: stats?.wins ?? 0,
    matches: stats?.matches_played ?? 0,
    kills: stats?.kills ?? 0,
    devMode: false,
  };
}

export async function signOut() {
  const sb = getSupabase();
  if (sb) await sb.auth.signOut();
  devSignOut();
}

/** True when the player has enrolled a face embedding (required to play). */
export async function hasFaceEnrolled(playerId: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || isDevMode || !playerId) return true; // dev mode exempt
  const { data } = await sb
    .from("player_faces")
    .select("player_id")
    .eq("player_id", playerId)
    .maybeSingle();
  return !!data;
}
