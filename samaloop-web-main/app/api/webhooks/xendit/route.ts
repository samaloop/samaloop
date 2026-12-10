import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/auth/admin';
import { sendBookingConfirmation } from '@/lib/email/send-booking-confirmation';

const apacWebhookUrl = 'https://apacconference2027.com/api/xendit/webhook';
const samaloopReference = /^(?:SMLP-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function validCallbackToken(received: string | null): received is string {
  const expected = process.env.XENDIT_CALLBACK_TOKEN;
  if (!received || !expected) return false;
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return receivedBytes.length === expectedBytes.length && timingSafeEqual(receivedBytes, expectedBytes);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

async function forwardToApac(body: string, token: string, invoiceId: string) {
  try {
    const response = await fetch(apacWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-callback-token': token },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      const result = await response.json().catch(() => null);
      if (result?.alreadyProcessedOrMissing || result?.ticketsLoadFailed) {
        console.warn('APAC webhook acknowledged with an ambiguous processing result', { invoiceId });
      }
      return NextResponse.json({ received: true });
    }
    console.error('APAC webhook rejected the callback', { invoiceId, status: response.status });
  } catch {
    console.error('APAC webhook delivery failed', { invoiceId });
  }
  // Let Xendit retry when delivery to APAC fails.
  return NextResponse.json({ message: 'APAC webhook delivery failed' }, { status: 502 });
}

export async function POST(req: NextRequest) {
  try {
    const callbackToken = req.headers.get('x-callback-token');
    if (!validCallbackToken(callbackToken)) {
      console.error("WEBHOOK ERROR: Unauthorized callback token!");
      return NextResponse.json({ message: "Invalid callback token" }, { status: 401 });
    }

    const rawBody = await req.text();
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 });
    }
    if (!isObject(body)) return NextResponse.json({ message: 'Invalid callback payload' }, { status: 400 });
    const payload = isObject(body.data) ? body.data : body;
    const rawStatus = payload.status || body.status;
    const status = typeof rawStatus === 'string' ? rawStatus.toUpperCase() : '';
    const externalId = payload.external_id || body.external_id;
    const invoiceId = payload.id || body.id;

    // Xendit's dashboard "Test and save" sends a sample invoice with fixed IDs.
    if (invoiceId === '579c8d61f23fa4ca35e52da4' && externalId === 'invoice_123124123') {
      return NextResponse.json({ received: true, ignored: 'dashboard_test_invoice' });
    }

    if (typeof externalId === 'string' && externalId.startsWith('reg-')) {
      if (typeof invoiceId !== 'string' || !invoiceId || !status) {
        return NextResponse.json({ message: 'Invalid APAC invoice callback' }, { status: 400 });
      }
      // APAC reads invoice fields at the top level. Keep flat callbacks byte-for-byte.
      const apacBody = body.external_id === externalId && body.id === invoiceId && body.status === status
        ? rawBody
        : JSON.stringify({ ...payload, id: invoiceId, external_id: externalId, status });
      return forwardToApac(apacBody, callbackToken, invoiceId);
    }

    // Eksekusi jika status PAID / SETTLED atau event invoice.paid
    if (status === 'PAID' || status === 'SETTLED' || body.event === 'invoice.paid') {
      if (externalId && (typeof externalId !== 'string' || !samaloopReference.test(externalId))) {
        console.warn('Unrecognized Xendit invoice reference', { invoiceId });
        return NextResponse.json({ message: 'Unrecognized invoice reference' }, { status: 422 });
      }
      if (typeof invoiceId !== 'string' || !invoiceId) {
        return NextResponse.json({ message: 'Missing Xendit invoice ID' }, { status: 400 });
      }

      const supabaseAdmin = createAdminClient();
      const { data: paymentData, error: payFindError } = await supabaseAdmin
        .from('payments')
        .select('id,registration_id,status,amount')
        .eq('xendit_id', invoiceId)
        .single();

      if (payFindError || !paymentData) {
        console.error("ERROR - Data pembayaran tidak ditemukan di tabel payments:", payFindError);
        return NextResponse.json({ message: "Payment tracking record not found" }, { status: 404 });
      }

      if (paymentData.status === 'PAID') return NextResponse.json({ received: true });
      if (Number(payload.amount ?? body.amount) !== Number(paymentData.amount)) {
        return NextResponse.json({ message: 'Payment amount mismatch' }, { status: 400 });
      }
      const targetRegistrationId = paymentData.registration_id;

      // 2. Ambil data registrasi coachee secara lengkap menggunakan registration_id hasil tracker
      const { data: reg, error: regFindError } = await supabaseAdmin
        .from('coaching_registrations')
        .select('*, profiles(name, contact)')
        .eq('id', targetRegistrationId)
        .single();

      if (regFindError || !reg) {
        console.error("ERROR - Data registrasi tidak ditemukan:", regFindError);
        return NextResponse.json({ message: "Registration profile not found" }, { status: 404 });
      }

      // Accounts are created only through public registration and verified email.
      // A completed payment must never create a phone-number password or bypass verification.

      // 4. Update status pembayaran di database dengan UUID Registrasi yang valid
      const { data: updatedPayment, error: payUpdateError } = await supabaseAdmin
        .from('payments')
        .update({ status: 'PAID', paid_at: new Date().toISOString() })
        .eq('id', paymentData.id).neq('status', 'PAID').select('id').maybeSingle();

      if (payUpdateError) return NextResponse.json({ message: 'Payment update failed' }, { status: 500 });
      if (!updatedPayment) return NextResponse.json({ received: true });

      const { error: regUpdateError } = await supabaseAdmin
        .from('coaching_registrations')
        .update({ payment_status: 'SUCCESS' })
        .eq('id', targetRegistrationId);

      const updateSuccess = !payUpdateError && !regUpdateError;
      if (!updateSuccess) return NextResponse.json({ message: 'Payment update failed' }, { status: 500 });
      
      await sendBookingConfirmation(reg);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("CRITICAL WEBHOOK ERROR:", err);
    return NextResponse.json({ error: "Webhook Server Error" }, { status: 500 });
  }
}
