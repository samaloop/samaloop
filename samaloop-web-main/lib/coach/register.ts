import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/auth/admin";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/config";
import { privateJson, validMutation } from "@/lib/auth/request";
import { checkTurnstile } from "@/lib/auth/turnstile";
import { validCoachEmail } from "@/lib/coach/model";
import { coachVerificationEmail } from "@/lib/email/coach-verification";

function registrationStoreError(code: string) {
  return privateJson({ error: code === "PGRST202" ? "coach_otp_setup_required" : "auth_failed" }, 503);
}

async function linkCoachProfile(admin: ReturnType<typeof createAdminClient>, userId: string, claimId: string) {
  const { data: profileId, error } = await admin.rpc("claim_coach_registration", { p_user: userId, p_claim: claimId });
  if (error || !profileId) return privateJson({ error: "coach_registration_unavailable" }, 409);
  return privateJson({ success: true });
}

export async function handleCoachRegistration(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "invalid_request" }, 403);
  if (Number(request.headers.get("content-length") || 0) > 8192) return privateJson({ error: "invalid_request" }, 413);

  try {
    const { action, email, code, password, confirmPassword, locale, captchaToken } = await request.json();
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!validCoachEmail(normalizedEmail)) return privateJson({ error: "invalid_email" }, 400);

    const captcha = await checkTurnstile(captchaToken, action === "send-code" ? false : undefined);
    if (!captcha.allowed) return privateJson({ error: "captcha_failed" }, 400);

    const secret = process.env.COACH_OTP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return privateJson({ error: "auth_failed" }, 503);
    const digest = (value: string) => createHmac("sha256", secret).update(`coach-registration:${normalizedEmail}:${value}`).digest("hex");
    const admin = createAdminClient();

    if (action === "send-code") {
      const apiKey = process.env.RESEND_API_KEY;
      if (!apiKey) return privateJson({ error: "auth_failed" }, 503);
      const otp = String(randomInt(1_000_000)).padStart(6, "0");
      const issued = await admin.rpc("issue_coach_registration_code", {
        p_email: normalizedEmail, p_code_hash: digest(otp),
      });
      if (issued.error) return registrationStoreError(issued.error.code);
      if (issued.data) {
        try {
          const result = await new Resend(apiKey).emails.send({
            from: "Samaloop <admin@samaloop.com>",
            to: normalizedEmail,
            ...coachVerificationEmail(otp, locale === "en"),
          });
          if (result.error) console.error("Coach registration code delivery failed");
        } catch {
          console.error("Coach registration code delivery failed");
        }
      }
      // Give the same response for unknown, used, and rate-limited addresses.
      return privateJson({ success: true });
    }

    if (action !== "register" || typeof code !== "string" || !/^\d{6}$/.test(code) ||
        typeof password !== "string" || !password || password.length > 128 || password.includes("\0") || password !== confirmPassword) {
      return privateJson({ error: "invalid_coach_registration" }, 400);
    }

    const verified = await admin.rpc("verify_coach_registration_code", {
      p_email: normalizedEmail, p_code_hash: digest(code),
    });
    if (verified.error) return registrationStoreError(verified.error.code);
    if (!verified.data) return privateJson({ error: "invalid_coach_code" }, 400);
    const { claimId, hasAccount } = verified.data as { claimId: string; hasAccount: boolean };

    if (!hasAccount) {
      if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, "utf8") > 72) {
        return privateJson({ error: "invalid_coach_password" }, 400);
      }
      const created = await admin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        app_metadata: { samaloop_coach_registration: claimId },
      });
      if (!created.error) {
        const userId = created.data.user?.id;
        if (!userId) return privateJson({ error: "coach_registration_unavailable" }, 409);

        // Auth may create a confirmed user without running the coach provisioning trigger.
        const { data: link, error } = await admin.from("coach_accounts").select("profile_id")
          .eq("auth_user_id", userId).maybeSingle();
        if (error) return registrationStoreError(error.code);
        if (link) return privateJson({ success: true });
        return await linkCoachProfile(admin, userId, claimId);
      }
      if (created.error.status === 429) return privateJson({ error: "rate_limit" }, 429);
      if (!["email_exists", "user_already_exists"].includes(created.error.code || "")) {
        return privateJson({ error: "coach_registration_unavailable" }, 409);
      }
    }

    const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const existing = await auth.auth.signInWithPassword({ email: normalizedEmail, password, options: { captchaToken: captcha.captchaToken } });
    if (existing.error?.code === "captcha_failed") return privateJson({ error: "captcha_failed" }, 400);
    if (existing.error?.status === 429) return privateJson({ error: "rate_limit" }, 429);
    if (existing.error?.code === "invalid_credentials") return privateJson({ error: "coach_existing_login" }, 409);
    if (existing.error?.code === "email_not_confirmed") return privateJson({ error: "coach_existing_unconfirmed" }, 409);
    if (!existing.data.user) return privateJson({ error: "coach_registration_unavailable" }, 409);
    try {
      if (!existing.data.user.email_confirmed_at) return privateJson({ error: "coach_existing_unconfirmed" }, 409);
      return await linkCoachProfile(admin, existing.data.user.id, claimId);
    } finally {
      await auth.auth.signOut({ scope: "local" });
    }
  } catch {
    return privateJson({ error: "auth_failed" }, 400);
  }
}
