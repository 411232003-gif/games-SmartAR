import { NextResponse } from "next/server";

/**
 * Supabase auth callback (email verification / password reset).
 * Forwards the code exchange to the client-side flow; when Supabase is not
 * configured the app runs in DEV MODE and this is never hit.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next") ?? "/lobby";
  const code = url.searchParams.get("code");
  // The anon client picks the session up from the URL hash on the target page.
  return NextResponse.redirect(new URL(code ? `${next}?code=${code}` : "/login", url.origin));
}
