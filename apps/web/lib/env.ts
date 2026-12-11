/**
 * Central env access + configuration status.
 * Anything missing falls back to a clearly-labeled DEV MODE — the app
 * stays fully usable for local development without external services.
 */

export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  firebaseApiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  firebaseAuthDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  firebaseProjectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  firestoreEnabled: process.env.FIRESTORE_ENABLED === "true",
};

export const configStatus = {
  supabase: Boolean(env.supabaseUrl && env.supabaseAnonKey),
  firebase: Boolean(env.firebaseApiKey && env.firebaseProjectId),
  // "Koneksi Arena" — multiplayer now runs over Supabase Realtime,
  // no dedicated game server required.
  gameServer: Boolean(env.supabaseUrl && env.supabaseAnonKey),
};

/** True when no Supabase credentials → auth runs on local dev profiles. */
export const isDevMode = !configStatus.supabase;
