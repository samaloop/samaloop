import { NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { safeReturnPath } from "@/lib/auth/config";
import { authOrigin } from "@/lib/auth/request";

// Token-hash templates also support confirmation on a different browser/device.
export async function GET(request: NextRequest) {
  const origin = authOrigin(request);
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const prefix = request.nextUrl.searchParams.get("locale") === "en" ? "/en" : "";
  if (token_hash && (type === "email" || type === "signup" || type === "recovery" || type === "email_change")) {
    const supabase = createAuthClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash, type });
    if (!error && data.user?.email_confirmed_at) {
      const next = type === "recovery" ? `${prefix}/reset-password` : safeReturnPath(request.nextUrl.searchParams.get("next"), `${prefix}/search`);
      return NextResponse.redirect(new URL(next, origin), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
  }
  return NextResponse.redirect(new URL(`${prefix}/login?notice=link_expired`, origin), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
