import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/auth/admin";
import { privateJson, validMutation } from "@/lib/auth/request";
import { findCoachProfileId } from "@/lib/coach/server";
import { sendBookingConfirmation } from "@/lib/email/send-booking-confirmation";
import { Xendit } from "xendit-node";

const couponErrors = ["COUPON_INVALID", "COUPON_EXHAUSTED", "COUPON_ALREADY_USED", "COUPON_PRICE_CHANGED"];

export async function POST(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const supabase = createAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
  try {
    if (await findCoachProfileId(supabase)) return privateJson({ error: "COACH_CANNOT_BOOK" }, 403);
    const body = await request.json();
    if (!body || typeof body !== "object") return privateJson({ error: "INVALID_BOOKING" }, 400);
    if (typeof body.coach_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.coach_id)) return privateJson({ error: "INVALID_BOOKING" }, 400);
    const coupon = typeof body.couponCode === "string" ? body.couponCode.trim().toUpperCase() : "";
    if (body.couponCode !== undefined && !/^[A-Z0-9_-]{3,40}$/.test(coupon)) {
      return privateJson({ error: "COUPON_INVALID" }, 400);
    }
    if (body.action === "quote") {
      if (!coupon) return privateJson({ error: "COUPON_INVALID" }, 400);
      const { data, error } = await supabase.rpc("quote_booking_coupon", {
        p_coach: body.coach_id, p_code: coupon,
      });
      if (error && couponErrors.includes(error.message)) return privateJson({ error: error.message }, 409);
      if (error?.message === "COACH_UNAVAILABLE") return privateJson({ error: error.message }, 400);
      if (error) return privateJson({ error: "COUPON_UNAVAILABLE" }, 503);
      return privateJson(data);
    }

    const { data: coach, error: coachError } = await supabase.from("profiles").select("id,consultation_fee").eq("id", body.coach_id).eq("status", "active").maybeSingle();
    if (coachError || !coach) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    let fee = Number(coach.consultation_fee ?? 150000);
    if (!Number.isFinite(fee) || fee <= 0) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    if (coupon && (!Number.isFinite(body.originalAmount) || !Number.isFinite(body.finalAmount) ||
      typeof body.requestId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.requestId))) {
      return privateJson({ error: "INVALID_BOOKING" }, 400);
    }

    const admin = createAdminClient();
    const { data, error } = coupon
      ? await admin.rpc("create_booking_with_coupon", {
        p_actor: user.id, p_coach: coach.id, p_details: body, p_code: coupon,
        p_original_amount: body.originalAmount, p_final_amount: body.finalAmount, p_request_id: body.requestId,
      })
      : await supabase.rpc("create_public_booking", { p_coach: coach.id, p_details: body });
    if (error?.message === "COACH_CANNOT_BOOK") return privateJson({ error: error.message }, 403);
    if (error && couponErrors.includes(error.message)) return privateJson({ error: error.message }, 409);
    if (error) return privateJson({ error: error.message === "PROFILE_INCOMPLETE" ? "PROFILE_INCOMPLETE" : "INVALID_BOOKING" }, error.message === "PROFILE_INCOMPLETE" ? 409 : 400);
    const registrationId = coupon ? data.id : data;
    if (coupon) {
      fee = Number(data.amount);
      if (fee === 0) {
        if (data.created) {
          const { data: booking, error: lookupError } = await admin.from("coaching_registrations")
            .select("*,profiles(name,contact)").eq("id", registrationId).single();
          if (lookupError || !booking) console.error("Could not load complimentary booking for confirmation email");
          else await sendBookingConfirmation(booking, true);
        }
        return privateJson({ success: true, id: registrationId, complimentary: true });
      }
    }
    const { data: registration, error: lookupError } = await admin.from("coaching_registrations")
      .select("id,user_id,name,email,phone_number,payment_status").eq("id", registrationId).single();
    if (lookupError) throw new Error("Registration lookup failed");
    if (coupon && !data.created) {
      const { data: payment } = await admin.from("payments").select("payment_link").eq("registration_id", registrationId).maybeSingle();
      if (payment?.payment_link) return privateJson({ success: true, id: registrationId, paymentUrl: payment.payment_link });
      const failed = registration.payment_status === "PAYMENT_SETUP_FAILED";
      return privateJson({ error: failed ? "PAYMENT_SETUP_FAILED" : "PAYMENT_SETUP_PENDING", id: registrationId }, failed ? 502 : 409);
    }
    try {
      const xendit = new Xendit({ secretKey: process.env.XENDIT_SECRET_KEY! });
      const invoice = await xendit.Invoice.createInvoice({ data: {
        externalId: `SMLP-${registration.id}`, amount: fee, payerEmail: registration.email,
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
