import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAuthClient } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/auth/admin";
import { coachCategories, contactFields, isMissingCampaignColumn, type CategoryField, type CoachOptions, type CoachProfile, type LocalizedText } from "./model";

export async function findCoachProfileId(client: SupabaseClient) {
  // The table exposes only profile_id and RLS resolves the caller's own row.
  const { data, error } = await client.from("coach_accounts").select("profile_id").maybeSingle();
  if (error) throw new Error("Coach account lookup failed");
  return (data?.profile_id as string | undefined) ?? null;
}

export async function coachIdentity(client = createAuthClient()) {
  const { data: { user }, error } = await client.auth.getUser();
  if (error && error.status !== 401 && error.status !== 403 && error.name !== "AuthSessionMissingError") {
    throw new Error("Coach session lookup failed");
  }
  if (!user?.email_confirmed_at) return null;
  const profileId = await findCoachProfileId(client);
  return { user, profileId };
}

export async function loadCoachName(profileId: string) {
  const { data, error } = await createAdminClient().from("profiles").select("name").eq("id", profileId).single();
  if (error) throw new Error("Coach name unavailable");
  return typeof data?.name === "string" ? data.name : "";
}

export async function loadCoachProfile(profileId: string, email: string) {
  const admin = createAdminClient();
  const profileColumns = "name,profession,photo,description,awards,awards_en,gender,age,hour,year,client,price,contact," +
    "profile_specialities(speciality),profile_methods(method),profile_client_types(client_type),profile_prices(price)";
  const profileQuery = admin.from("profiles").select(`campaign_active,${profileColumns}`).eq("id", profileId);
  const [profile, ...categories] = await Promise.all([
    (async () => {
      const result = await profileQuery.single();
      return isMissingCampaignColumn(result.error) ? profileQuery.select(profileColumns).single() : result;
    })(),
    ...Object.entries(coachCategories).map(async ([field, table]) => {
      const result = await admin.from(table).select("id,name").order("id");
      if (result.error) throw new Error("Coach category lookup failed");
      return [field, result.data] as const;
    }),
  ]);
  if (profile.error || !profile.data) throw new Error("Coach profile unavailable");
  const row = profile.data as unknown as Record<string, unknown>;
  const asText = (value: unknown) => typeof value === "string" ? value : "";
  const value = (key: string) => asText(row[key]);
  const related = (table: string, key: string) => {
    const entries = Array.isArray(row[table]) ? row[table] as Record<string, unknown>[] : [];
    return Array.from(new Set(entries.map(item => asText(item[key])).filter(Boolean)));
  };
  const priceGroups = related("profile_prices", "price");
  const contact = row.contact && typeof row.contact === "object" ? row.contact as Record<string, unknown> : {};
  const description = row.description && typeof row.description === "object"
    ? row.description as LocalizedText : { id: value("description"), en: value("description") };
  const options = Object.fromEntries(categories) as CoachOptions;
  for (const key in options) {
    options[key as CategoryField].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  }
  const values: CoachProfile = {
    name: value("name"), profession: value("profession"), photo: value("photo"), email,
    campaignActive: typeof row.campaign_active === "boolean" ? row.campaign_active : null,
    gender: value("gender"), age: value("age"), hour: value("hour"), year: value("year"), client: value("client"),
    contact: Object.fromEntries(contactFields.map(key => [key, asText(contact[key])])) as CoachProfile["contact"],
    specialities: related("profile_specialities", "speciality"), methods: related("profile_methods", "method"),
    clientTypes: related("profile_client_types", "client_type"),
    prices: priceGroups.length ? priceGroups : [value("price")].filter(Boolean),
    awards: value("awards"), awards_en: value("awards_en"), description,
  };
  return { values, options };
}

export const historyPageSize = 12;
export async function loadCoachHistory(profileId: string, tab: "sessions" | "reviews", page: number) {
  const start = (page - 1) * historyPageSize;
  const end = start + historyPageSize - 1;
  if (tab === "reviews") {
    const result = await createAdminClient().from("reviews").select("review_id,description,reviewer_name,timestamp", { count: "exact" })
      .eq("profile_id", profileId).order("timestamp", { ascending: false, nullsFirst: false })
      .order("review_id", { ascending: false }).range(start, end);
    if (result.error) throw new Error("Coach reviews unavailable");
    return { reviews: result.data, sessions: [], count: result.count ?? 0 };
  }
  const result = await createAuthClient().rpc("coach_session_history", {}, { count: "exact" })
    .order("created_at", { ascending: false, nullsFirst: false }).order("id", { ascending: false }).range(start, end);
  if (result.error) throw new Error("Coach sessions unavailable");
  const sessions = result.data as CoachSession[];
  return { sessions, reviews: [], count: result.count ?? 0 };
}

type CoachSession = {
  id: string;
  status: string | null;
  session_date: string | null;
  created_at: string | null;
  client_name: string | null;
};
