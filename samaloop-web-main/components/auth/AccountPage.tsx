import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createAuthClient } from "@/lib/auth/server";
import { PROFILE_FIELDS, type PublicProfile } from "@/lib/booking/profile";
import { findCoachProfileId } from "@/lib/coach/server";
import ProfileDashboard from "./ProfileDashboard";

export default async function AccountPage({ locale = "id" }: { locale?: string }) {
  const prefix = locale === "en" ? "/en" : "";
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) redirect(`${prefix}/login?next=${prefix}/account`);
  if (await findCoachProfileId(supabase)) redirect(`${prefix}/coach-account`);
  const { data, error } = await supabase.from("user_publik").select(PROFILE_FIELDS).eq("auth_user_id", user.id).maybeSingle();
  
  return <Suspense 
  fallback={<div className="container p-5" role="status">Loading…</div>}><ProfileDashboard email={user.email || ""} initialProfile={data as PublicProfile | null} locale={locale} profileError={Boolean(error)} />
  </Suspense>;
}
