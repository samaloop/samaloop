import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { privateJson, validMutation } from "@/lib/auth/request";
export async function POST(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    const body = await request.json();
    if (
      body.confirmed !== true ||
      (body.anonymous !== undefined && typeof body.anonymous !== "boolean") ||
      typeof body.review !== "string" ||
      body.review.trim().length < 10 ||
      body.review.trim().length > 2000 ||
      typeof body.sessionId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(body.sessionId)
    ) return privateJson({ error: "INVALID_REVIEW" }, 400);
    const { data, error } = await supabase.rpc("complete_public_session", {
      p_session: body.sessionId,
      p_review: body.review,
      p_confirmed: body.confirmed,
      // Older clients omitted this field and told users their review would be anonymous.
      p_anonymous: body.anonymous ?? true,
    });
    if (error) return privateJson({ error: ["SESSION_NOT_ACTIVE", "SESSION_NOT_STARTED", "PAYMENT_REQUIRED"].includes(error.message) ? error.message : "COMPLETION_FAILED" }, 400);
    return privateJson({ success: true, reviewId: data });
  } catch { return privateJson({ error: "INVALID_REVIEW" }, 400); }
}
