import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/auth/admin";
import { privateJson, validMutation } from "@/lib/auth/request";
import { findCoachProfileId } from "@/lib/coach/server";
import { Xendit } from "xendit-node";

export async function POST(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    if (await findCoachProfileId(supabase)) return privateJson({ error: "COACH_CANNOT_BOOK" }, 403);
    const body = await request.json();
    if (typeof body.coach_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.coach_id)) return privateJson({ error: "INVALID_BOOKING" }, 400);
    const { data: coach, error: coachError } = await supabase.from("profiles").select("id,consultation_fee").eq("id", body.coach_id).eq("status", "active").maybeSingle();
    if (coachError || !coach) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    const fee = Number(coach.consultation_fee ?? 150000);
    if (!Number.isFinite(fee) || fee <= 0) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    // The RPC ignores submitted personal details and resolves the profile snapshot itself.
    const { data: registrationId, error } = await supabase.rpc("create_public_booking", { p_coach: coach.id, p_details: body });
    if (error?.message === "COACH_CANNOT_BOOK") return privateJson({ error: error.message }, 403);
    if (error) return privateJson({ error: error.message === "PROFILE_INCOMPLETE" ? "PROFILE_INCOMPLETE" : "INVALID_BOOKING" }, error.message === "PROFILE_INCOMPLETE" ? 409 : 400);
    const admin = createAdminClient();
    const { data: registration, error: lookupError } = await admin.from("coaching_registrations").select("id,user_id,name,email,phone_number").eq("id", registrationId).single();
    if (lookupError) throw new Error("Registration lookup failed");
    try {
      const xendit = new Xendit({ secretKey: process.env.XENDIT_SECRET_KEY! });
      const invoice = await xendit.Invoice.createInvoice({ data: {
        externalId: registration.id, amount: fee, payerEmail: registration.email,
        description: `Sesi Konsultasi Coaching Samaloop — ${registration.name}`,
        customer: { givenNames: registration.name, mobileNumber: registration.phone_number },
      } });
      const { error: paymentError } = await admin.from("payments").insert({
        registration_id: registration.id, user_id: registration.user_id,
        xendit_id: invoice.id, external_id: invoice.externalId, amount: fee,
        payment_link: invoice.invoiceUrl, payment_method: "XENDIT", status: "PENDING",
      });
      if (paymentError) throw new Error("Payment record failed");
      return privateJson({ success: true, id: registration.id, paymentUrl: invoice.invoiceUrl });
    } catch {
      // Preserve the submitted booking for support/history without pretending payment succeeded.
      await admin.from("coaching_registrations").update({ payment_status: "PAYMENT_SETUP_FAILED" }).eq("id", registration.id);
      return privateJson({ error: "PAYMENT_SETUP_FAILED", id: registration.id }, 502);
    }
  } catch { return privateJson({ error: "BOOKING_FAILED" }, 500); }
}
