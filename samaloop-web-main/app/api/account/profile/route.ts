import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { findCoachProfileId } from "@/lib/coach/server";
import { privateJson, validMutation } from "@/lib/auth/request";
import { PROFILE_FIELDS, PROFILE_FIELD_LIMITS, missingProfileFields, normalizePhone, validProfilePhone, type PublicProfile } from "@/lib/booking/profile";
export const dynamic = "force-dynamic";
export async function GET() {
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    if (await findCoachProfileId(supabase)) return privateJson({ error: "COACH_CANNOT_BOOK" }, 403);
  } catch { return privateJson({ error: "PROFILE_UNAVAILABLE" }, 503); }
  const { data, error } = await supabase.from("user_publik").select(PROFILE_FIELDS).eq("auth_user_id", user.id).maybeSingle();
  if (error) return privateJson({ error: "PROFILE_UNAVAILABLE" }, 503);
  const profile = data as PublicProfile | null;
  return privateJson({ profile, email: user.email, missing: missingProfileFields(profile) });
}
export async function PATCH(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    if (await findCoachProfileId(supabase)) return privateJson({ error: "COACH_CANNOT_BOOK" }, 403);
  } catch { return privateJson({ error: "PROFILE_UNAVAILABLE" }, 503); }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return privateJson({ error: "INVALID_PROFILE" }, 400);
  }
  const fields = body as Record<string, unknown>;
  const field = (key: keyof PublicProfile) => {
    const value = fields[key];
    if (value === null && key !== "nama_lengkap") return "";
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length <= PROFILE_FIELD_LIMITS[key] ? trimmed : null;
  };
  const name = field("nama_lengkap");
  if (name === null || name.length < 2) return privateJson({ error: "INVALID_PROFILE_NAME" }, 400);
  const phone = field("nomor_telpon");
  const normalizedPhone = phone === null ? null : normalizePhone(phone);
  if (phone === null || (phone !== "" && !validProfilePhone(normalizedPhone))) {
    return privateJson({ error: "INVALID_PROFILE_PHONE" }, 400);
  }
  const domicile = field("alamat_domisili");
  const gender = field("jenis_kelamin");
  const role = field("peran_saat_ini");
  const organization = field("organisasi_perusahaan");
  if (domicile === null || gender === null || role === null || organization === null) {
    return privateJson({ error: "INVALID_PROFILE" }, 400);
  }
  const profile: PublicProfile = {
    nama_lengkap: name,
    nomor_telpon: normalizedPhone,
    jenis_kelamin: gender,
    alamat_domisili: domicile,
    peran_saat_ini: role,
    organisasi_perusahaan: organization,
  };
  try {
    const { error } = await supabase.rpc("save_public_profile", { p_profile: profile });
    if (error) return privateJson({ error: "PROFILE_SAVE_FAILED" }, 503);
    return privateJson({ profile, email: user.email, missing: missingProfileFields(profile) });
  } catch { return privateJson({ error: "PROFILE_SAVE_FAILED" }, 503); }
}
