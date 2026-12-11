import { createAuthClient } from "@/lib/auth/server";
import { privateJson } from "@/lib/auth/request";
import { NextRequest } from "next/server";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  const { data: identity, error: identityError } = await supabase.from("users").select("id").eq("uid", user.id).maybeSingle();
  if (identityError) return privateJson({ error: "HISTORY_UNAVAILABLE" }, 503);
  if (!identity) return privateJson({ bookings: [], hasMore: false });
  const page = Math.max(0, Math.min(10000, Number.parseInt(request.nextUrl.searchParams.get("page") || "0", 10) || 0));
  const { data, error } = await supabase.from("coaching_registrations")
    .select("id,created_at,payment_status,coupon_code,original_amount,discount_amount,final_amount,profiles(id,name,slug,photo),payments(id,status,amount,payment_link,paid_at,created_at),coaching_sessions(id,status,session_date,completed_at,cancelled_at,cancellation_reason,reviews(review_id,description))")
    .eq("user_id", identity.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(page * 20, page * 20 + 20);
  if (error) return privateJson({ error: "HISTORY_UNAVAILABLE" }, 503);
  const asArray = <T,>(value: T | T[] | null): T[] => Array.isArray(value) ? value : value ? [value] : [];
  const bookings = (data || []).slice(0, 20).map(row => ({ ...row, coaching_sessions: asArray(row.coaching_sessions).map(session => ({ ...session, reviews: asArray(session.reviews) })) }));
  return privateJson({ bookings, hasMore: (data || []).length > 20 });
}
