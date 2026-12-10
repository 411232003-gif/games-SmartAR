import "dotenv/config";

export const env = {
  // Render/Railway/Fly inject PORT automatically — honor it first.
  port: Number(process.env.PORT ?? process.env.GAME_SERVER_PORT ?? 2567),
  host: process.env.GAME_SERVER_HOST ?? "0.0.0.0",
  publicUrl: process.env.GAME_SERVER_PUBLIC_URL ?? "",
  allowedOrigins: (process.env.GAME_SERVER_ALLOWED_ORIGINS ??
    "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
};

export const persistenceEnabled = Boolean(
  env.supabaseUrl && env.supabaseServiceKey
);

export function logEnvStatus() {
  console.log(`[env] persistence (Supabase): ${persistenceEnabled ? "ON" : "OFF — match results will not be saved"}`);
}
