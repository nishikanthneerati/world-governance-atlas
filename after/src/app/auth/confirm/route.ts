import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";

/**
 * Landing point for links in auth emails (confirm sign-up, reset password, change email).
 * Supports both link styles Supabase can send: `?code=` (PKCE) and `?token_hash=&type=`.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"), "/onboarding");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const supabase = await supabaseServer();

  let failed = searchParams.get("error_description");
  if (!failed) {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      // Opened on a different device than the one that signed up: the address is confirmed,
      // but there is no session here, so ask them to sign in.
      if (error) return NextResponse.redirect(new URL("/login?notice=confirmed", request.url));
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) failed = "That link has expired or was already used. Request a new one.";
    } else {
      failed = "That link is not valid.";
    }
  }

  if (failed) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(failed)}`, request.url));
  }
  return NextResponse.redirect(new URL(next, request.url));
}
