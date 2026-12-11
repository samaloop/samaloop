import { NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { safeReturnPath } from "@/lib/auth/config";

export async function GET(request: NextRequest) {
  const prefix = request.nextUrl.searchParams.get("locale") === "en" ? "/en" : "";
  const code = request.nextUrl.searchParams.get("code");
  const supabase = createAuthClient();
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email_confirmed_at) {
      const next = request.nextUrl.searchParams.get("recovery") === "1" ? `${prefix}/reset-password` : safeReturnPath(request.nextUrl.searchParams.get("next"), `${prefix}/search`);
      return NextResponse.redirect(new URL(next, request.url), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
  }
  return NextResponse.redirect(new URL(`${prefix}/login?notice=link_expired`, request.url), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
