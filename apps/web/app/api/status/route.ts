import { NextResponse } from "next/server";

/** Reports which server-side integrations are configured (booleans only — never values). */
export async function GET() {
  return NextResponse.json({
    gemini: Boolean(process.env.GEMINI_API_KEY),
    supabaseService: Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL
    ),
  });
}
