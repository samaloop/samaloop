import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, authCookieOptions, authCookieAttributes } from "@/lib/auth/config";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const accountPage = /^\/(?:en\/|id\/)?account\/?$/.test(request.nextUrl.pathname);
  const bookingApi = request.nextUrl.pathname === "/api/coach_registration";
  const hasSession = request.cookies.getAll().some(cookie => cookie.name === AUTH_COOKIE_NAME || cookie.name.startsWith(`${AUTH_COOKIE_NAME}.`));
  if (hasSession) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookieOptions: authCookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: values => {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          values.forEach(({ name, value, options }) => response.cookies.set(name, value, { ...options, ...authCookieAttributes }));
        },
      },
    });
    // getUser validates with Auth; cookie contents alone never authorize access.
    const { data: { user } } = await supabase.auth.getUser();
    if (bookingApi && !user?.email_confirmed_at) {
      const denied = NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
      response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie));
      return denied;
    }
    if (accountPage && (!user || !user.email_confirmed_at)) {
      const target = request.nextUrl.clone();
      target.pathname = request.nextUrl.pathname.startsWith("/en/") ? "/en/login" : "/login";
      target.search = "";
      target.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
      const redirect = NextResponse.redirect(target);
      response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
      return redirect;
    }
    response.headers.set("Cache-Control", "private, no-store");
  } else if (bookingApi) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  } else if (accountPage) {
    const target = request.nextUrl.clone();
    target.pathname = request.nextUrl.pathname.startsWith("/en/") ? "/en/login" : "/login";
    target.search = "";
    target.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(target);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|api/webhooks/).*)"],
};
