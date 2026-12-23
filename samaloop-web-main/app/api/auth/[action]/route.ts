import { NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { handleCoachRegistration } from "@/lib/coach/register";
import { coachIdentity, findCoachProfileId, loadCoachName } from "@/lib/coach/server";
import { PASSWORD_MIN_LENGTH, POLICY_VERSION, safeReturnPath } from "@/lib/auth/config";
import { authOrigin } from "@/lib/auth/request";

import { checkTurnstile } from "@/lib/auth/turnstile";

export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const emailValid = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function GET(_request: NextRequest, { params }: { params: { action: string } }) {
  if (params.action !== "session") return reply({ error: "not_found" }, 404);
  try {
    const supabase = createAuthClient();
    const identity = await coachIdentity(supabase);
    if (!identity) return reply({ user: null });
    const { user, profileId } = identity;
    const metadataName: unknown = user.user_metadata?.full_name ?? user.user_metadata?.name;
    let profileName: string | null | undefined;
    try {
      if (profileId) {
        profileName = await loadCoachName(profileId);
      } else {
        const { data } = await supabase.from("user_publik").select("nama_lengkap")
          .eq("auth_user_id", user.id).maybeSingle<{ nama_lengkap: string | null }>();
        profileName = data?.nama_lengkap;
      }
    } catch {
      // A display-name lookup failure should not hide a verified session.
    }
    const displayName = profileName?.trim() || (typeof metadataName === "string" ? metadataName.trim() : "");
    return reply({ user: { id: user.id, email: user.email, displayName: displayName || null, kind: profileId ? "coach" : "public" } });
  } catch { return reply({ error: "session_unavailable" }, 503); }
}

export async function POST(request: NextRequest, { params }: { params: { action: string } }) {
  if (params.action === "register-coach") return handleCoachRegistration(request);

  // Cookie-authenticated mutations require an exact same-origin browser request.
  const origin = authOrigin(request);
  if (request.headers.get("origin") !== origin) return reply({ error: "invalid_origin" }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "invalid_request" }, 415);
  if (Number(request.headers.get("content-length") || 0) > 8192) return reply({ error: "invalid_request" }, 413);
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const en = body.locale === "en";
    const prefix = en ? "/en" : "";
    const next = safeReturnPath(body.next, `${prefix}/search`);
    const supabase = createAuthClient();
    const callback = new URL("/auth/callback", origin);
    callback.searchParams.set("locale", en ? "en" : "id");
    callback.searchParams.set("next", next);
    const protectedActions = ["register", "login", "coach-login", "resend", "forgot-password"];
    const captcha = protectedActions.includes(params.action) ? await checkTurnstile(body.captchaToken) : { allowed: true };
    if (!captcha.allowed) return reply({ error: "captcha_failed" }, 400);
    const { captchaToken } = captcha;
    const authError = (error: { status?: number; code?: string }) => reply({ error: error.status === 429 ? "rate_limit" : error.code === "captcha_failed" ? "captcha_failed" : "auth_failed" }, error.status === 429 ? 429 : 400);

    switch (params.action) {
      case "register": {
        const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
        if (!emailValid(email) || fullName.length < 2 || fullName.length > 150 || password.length < PASSWORD_MIN_LENGTH || password.length > 128 || password !== body.confirmPassword || body.acceptTerms !== true || body.acknowledgePrivacy !== true || body.adultConfirmed !== true) return reply({ error: "invalid_registration" }, 400);
        const { data, error } = await supabase.auth.signUp({ email, password, options: {
          emailRedirectTo: callback.href,
          captchaToken,
          data: { account_kind: "public", full_name: fullName, terms_accepted: true, adult_confirmed: true, terms_version: POLICY_VERSION, privacy_notice_version: POLICY_VERSION },
        } });
        if (error) return authError(error);
        // Fail closed if dashboard confirmation is accidentally disabled.
        if (data.session) {
          await supabase.auth.signOut({ scope: "local" });
          return reply({ error: "confirmation_configuration" }, 503);
        }
        return reply({ success: true, message: "check_email" });
      }
      case "coach-login":
      case "login": {
        if (!emailValid(email) || !password || password.length > 128) return reply({ error: "invalid_login" }, 400);
        const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error?.code === "captcha_failed") return authError(error);
        if (error) return reply({ error: error.status === 429 ? "rate_limit" : error.code === "email_not_confirmed" ? "email_not_confirmed" : "invalid_login" }, error.status === 429 ? 429 : 400);
        if (!data.user.email_confirmed_at) {
          await supabase.auth.signOut({ scope: "local" });
          return reply({ error: "email_not_confirmed" }, 403);
        }
        let profileId;
        try { profileId = await findCoachProfileId(supabase); }
        catch {
          await supabase.auth.signOut({ scope: "local" });
          return reply({ error: "auth_failed" }, 503);
        }
        if (params.action === "coach-login" && !profileId) {
          await supabase.auth.signOut({ scope: "local" });
          return reply({ error: "invalid_coach_login" }, 403);
        }
        return reply({ success: true, next: profileId ? `${prefix}/coach-account` : next });
      }
      case "resend": {
        if (!emailValid(email)) return reply({ error: "invalid_email" }, 400);
        const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: callback.href, captchaToken } });
        if (error && (error.status === 429 || error.code === "captcha_failed")) return authError(error);
        // Do not disclose whether this address is registered.
        return reply({ success: true, message: "check_email" });
      }
      case "forgot-password": {
        if (!emailValid(email)) return reply({ error: "invalid_email" }, 400);
        callback.searchParams.set("next", `${prefix}/reset-password`);
        callback.searchParams.set("recovery", "1");
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback.href, captchaToken });
        if (error && (error.status === 429 || error.code === "captcha_failed")) return authError(error);
        return reply({ success: true, message: "recovery_sent" });
      }
      case "reset-password": {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !user.email_confirmed_at) return reply({ error: "session_expired" }, 401);
        if (password.length < PASSWORD_MIN_LENGTH || password.length > 128 || password !== body.confirmPassword) return reply({ error: "invalid_password" }, 400);
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return authError(error);
        await supabase.auth.signOut({ scope: "global" });
        return reply({ success: true });
      }
      case "logout": {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) return authError(error);
        return reply({ success: true });
      }
      default: return reply({ error: "not_found" }, 404);
    }
  } catch { return reply({ error: "auth_failed" }, 400); }
}
