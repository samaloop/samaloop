import { createAuthClient } from "@/lib/auth/server";
import { privateJson } from "@/lib/auth/request";
import { NextRequest } from "next/server";
export const dynamic = "force-dynamic";
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return privateJson({ error: "NOT_FOUND" }, 404);
  const { data, error } = await supabase.from("coaching_registrations").select("payment_status").eq("id", params.id).maybeSingle();
  if (error || !data) return privateJson({ error: "NOT_FOUND" }, 404);
  return privateJson(data);
}
