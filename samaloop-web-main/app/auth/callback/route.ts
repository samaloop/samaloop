import { NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { safeReturnPath } from "@/lib/auth/config";
import { authOrigin } from "@/lib/auth/request";

export async function GET(request: NextRequest) {
  const origin = authOrigin(request);
  const prefix = request.nextUrl.searchParams.get("locale") === "en" ? "/en" : "";
  const code = request.nextUrl.searchParams.get("code");
  const supabase = createAuthClient();
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email_confirmed_at) {
      const next = request.nextUrl.searchParams.get("recovery") === "1" ? `${prefix}/reset-password` : safeReturnPath(request.nextUrl.searchParams.get("next"), `${prefix}/search`);
      return NextResponse.redirect(new URL(next, origin), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
  }
  return NextResponse.redirect(new URL(`${prefix}/login?notice=link_expired`, origin), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
