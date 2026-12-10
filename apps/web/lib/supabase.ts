import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, configStatus } from "./env";

let client: SupabaseClient | null = null;

/** Browser Supabase client. Returns null when env is not configured (dev mode). */
export function getSupabase(): SupabaseClient | null {
  if (!configStatus.supabase) return null;
  if (!client) client = createClient(env.supabaseUrl, env.supabaseAnonKey);
  return client;
}
