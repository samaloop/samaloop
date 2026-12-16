import { NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/auth/admin";
import { privateJson, validMutation } from "@/lib/auth/request";
import { findCoachProfileId } from "@/lib/coach/server";
import { sendBookingConfirmation } from "@/lib/email/send-booking-confirmation";

const couponErrors = [
  "COUPON_INVALID",
  "COUPON_EXHAUSTED",
  "COUPON_ALREADY_USED",
  "COUPON_PRICE_CHANGED",
  "COUPON_COACH_INELIGIBLE",
  "COUPON_COACH_LIMIT_REACHED",
];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  if (!validMutation(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const deadline = AbortSignal.timeout(18_000);
  const bookingFetch: typeof fetch = (input, init) => fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([deadline, init.signal]) : deadline,
  });
  let stage = "auth";
  try {
    const supabase = createAuthClient(bookingFetch);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError && authError.name !== "AuthSessionMissingError" &&
      authError.status !== 401 && authError.status !== 403) throw authError;
    if (!user?.email_confirmed_at) return privateJson({ error: "AUTH_REQUIRED" }, 401);
    stage = "coach-account";
    if (await findCoachProfileId(supabase)) return privateJson({ error: "COACH_CANNOT_BOOK" }, 403);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return privateJson({ error: "INVALID_BOOKING" }, 400);
    if (typeof body.coach_id !== "string" || !uuid.test(body.coach_id)) return privateJson({ error: "INVALID_BOOKING" }, 400);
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

    stage = "coach-profile";
    const { data: coach, error: coachError } = await supabase.from("profiles").select("id,consultation_fee").eq("id", body.coach_id).eq("status", "active").maybeSingle();
    if (coachError) throw coachError;
    if (!coach) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    let fee = Number(coach.consultation_fee ?? 150000);
    if (!Number.isFinite(fee) || fee <= 0) return privateJson({ error: "COACH_UNAVAILABLE" }, 400);
    const requestId = body.requestId;
    if ((requestId !== undefined && (typeof requestId !== "string" || !uuid.test(requestId))) ||
      (coupon && (!requestId || !Number.isFinite(body.originalAmount) || !Number.isFinite(body.finalAmount)))) {
      return privateJson({ error: "INVALID_BOOKING" }, 400);
    }

    const admin = createAdminClient(bookingFetch);
    stage = "save-booking";
    const { data, error } = coupon
      ? await admin.rpc("create_booking_with_coupon", {
        p_actor: user.id, p_coach: coach.id, p_details: body, p_code: coupon,
        p_original_amount: body.originalAmount, p_final_amount: body.finalAmount, p_request_id: requestId,
      })
      : await supabase.rpc("create_public_booking", {
        p_coach: coach.id, p_details: body, ...(requestId && { p_request_id: requestId }),
      });
    if (error?.message === "COACH_CANNOT_BOOK") return privateJson({ error: error.message }, 403);
    if (error && couponErrors.includes(error.message)) return privateJson({ error: error.message }, 409);
    if (error?.message === "PROFILE_INCOMPLETE") return privateJson({ error: error.message }, 409);
    if (error?.message === "AUTH_REQUIRED") return privateJson({ error: error.message }, 401);
    if (error?.code === "23514") return privateJson({ error: "INVALID_BOOKING" }, 400);
    if (error) throw error;
    const registrationId = typeof data === "string" ? data : data.id;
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
    stage = "load-booking";
    const { data: registration, error: lookupError } = await admin.from("coaching_registrations")
      .select("id,user_id,name,email,phone_number,payment_status").eq("id", registrationId).single();
    if (lookupError) throw lookupError;
    if (data.created === false) {
      stage = "load-payment";
      const { data: payment, error: paymentError } = await admin.from("payments").select("payment_link").eq("registration_id", registrationId).maybeSingle();
      if (paymentError) throw paymentError;
      if (payment?.payment_link) return privateJson({ success: true, id: registrationId, paymentUrl: payment.payment_link });
      const failed = registration.payment_status === "PAYMENT_SETUP_FAILED";
      return privateJson({ error: failed ? "PAYMENT_SETUP_FAILED" : "PAYMENT_SETUP_PENDING", id: registrationId }, failed ? 503 : 409);
    }
    try {
      stage = "create-invoice";
      const secretKey = process.env.XENDIT_SECRET_KEY;
      if (!secretKey) {
        console.error("Booking invoice credentials missing");
        throw new Error("Xendit key is unavailable");
      }
      const externalId = `SMLP-${registration.id}`;
      const response = await bookingFetch("https://api.xendit.co/v2/invoices/", {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          external_id: externalId, amount: fee, payer_email: registration.email,
          description: `Sesi Konsultasi Coaching Samaloop — ${registration.name}`,
          customer: { given_names: registration.name, mobile_number: registration.phone_number },
        }),
        signal: AbortSignal.timeout(7_000),
      });
      if (!response.ok) {
        console.error("Xendit rejected booking invoice", { registrationId, status: response.status });
        throw new Error("Invoice request failed");
      }
      const invoice = await response.json();
      if (typeof invoice.id !== "string" || typeof invoice.invoice_url !== "string" || !invoice.invoice_url) {
        throw new Error("Incomplete invoice response");
      }
      stage = "save-payment";
      const { error: paymentError } = await admin.from("payments").insert({
        registration_id: registration.id, user_id: registration.user_id,
        xendit_id: invoice.id, external_id: externalId, amount: fee,
        payment_link: invoice.invoice_url, payment_method: "XENDIT", status: "PENDING",
      });
      if (paymentError) throw paymentError;
      return privateJson({ success: true, id: registration.id, paymentUrl: invoice.invoice_url });
    } catch (error) {
      console.error("Booking payment setup failed", { stage, registrationId, timeout: deadline.aborted || (error instanceof Error && error.name === "TimeoutError") });
      // Preserve the submitted booking for support/history without pretending payment succeeded.
      const { error: statusError } = await admin.from("coaching_registrations")
        .update({ payment_status: "PAYMENT_SETUP_FAILED" }).eq("id", registration.id).eq("payment_status", "PENDING");
      if (statusError) console.error("Booking payment status update failed", { registrationId, code: statusError.code });
      return privateJson({ error: "PAYMENT_SETUP_FAILED", id: registration.id }, 503);
    }
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    console.error("Booking request failed", { stage, code, timeout: deadline.aborted });
    return privateJson({ error: "BOOKING_UNAVAILABLE" }, 503);
  }
}
