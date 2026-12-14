import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { findCoachProfileId } from "@/lib/coach/server";
import { authOrigin, privateJson, validMutation } from "@/lib/auth/request";
export async function POST(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    const { email, locale } = await request.json();
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return privateJson({ error: "INVALID_EMAIL" }, 400);
    const prefix = locale === "en" ? "/en" : "";
    const callback = new URL("/auth/callback", authOrigin(request));
    const profileId = await findCoachProfileId(supabase);
    callback.searchParams.set("next", `${prefix}/${profileId ? "coach-account" : "account"}`);
    callback.searchParams.set("locale", locale === "en" ? "en" : "id");
    const { error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() }, { emailRedirectTo: callback.href });
    if (error) return privateJson({ error: "EMAIL_UPDATE_FAILED" }, 400);
    return privateJson({ success: true });
  } catch { return privateJson({ error: "EMAIL_UPDATE_FAILED" }, 400); }
}
