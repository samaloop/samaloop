import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/auth/admin';
import { Resend } from 'resend';
import { paymentEmailHtml } from '@/lib/email/payment';

const resend = new Resend(process.env.RESEND_API_KEY);
const UmpanBalikClient= "https://forms.gle/6dHzg2znbJ5LPoZd8";
const UmpanBalikCoach= "https://forms.gle/yEfL9uBVs3wBuvYw6";

const supabaseAdmin = createAdminClient();

export async function POST(req: NextRequest) {
  try {
    // =========================================================================
    // 1. VERIFIKASI KEAMANAN WEBHOOK (XENDIT CALLBACK TOKEN)
    // =========================================================================
    const callbackToken = req.headers.get('x-callback-token');
    const expectedToken = process.env.XENDIT_CALLBACK_TOKEN;

    // Verify the configured callback token in every environment.
    if (!expectedToken || callbackToken !== expectedToken) {
      console.error("WEBHOOK ERROR: Unauthorized callback token!");
      return NextResponse.json({ message: "Invalid callback token" }, { status: 401 });
    }

    const body = await req.json();

    // =========================================================================
    // 2. PARSING PAYLOAD (Mendukung Xendit API v2 / SDK Terbaru & Lama)
    // =========================================================================
    const payload = body.data || body;
    const status = (payload.status || body.status || '').toUpperCase();
    const external_id = payload.external_id || body.external_id;
    const xendit_invoice_id = payload.id || body.id;

    // Eksekusi jika status PAID / SETTLED atau event invoice.paid
    if (status === 'PAID' || status === 'SETTLED' || body.event === 'invoice.paid') {
      
      // 1. Cari data di tabel payments terlebih dahulu untuk mendapatkan registration_id asli
      // Xendit mengirimkan UUID registrasi di field 'external_id' atau ID Invoice di field 'id'
      const { data: paymentData, error: payFindError } = await supabaseAdmin
        .from('payments')
        .select('id,registration_id,status,amount')
        .eq('xendit_id', String(xendit_invoice_id || ''))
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
      
      // 5. Kirim Batch Email via Resend
      if (updateSuccess) {
        // const isAppProduction = process.env.NEXT_PUBLIC_APP_ENV === 'production';
        //  const fromEmail = isAppProduction ? 'SamaLoop <admin@samaloop.com>' : 'onboarding@resend.dev';
        const fromEmail ='SamaLoop <admin@samaloop.com>'

        const coachEmail = reg.profiles?.contact?.email || 'loop.samaloop@gmail.com';
        const coachPhone = reg.profiles?.contact?.phone || 'Belum tersedia'; 
        const coachName = reg.profiles?.name || 'Coach SamaLoop';
        
        const adminWhatsApp = '6285770916736';

        try {
          const { clientHtml, coachHtml } = paymentEmailHtml({
            client: reg,
            coachName,
            coachEmail,
            coachPhone,
            adminWhatsApp,
            clientFeedbackUrl: UmpanBalikClient,
            coachFeedbackUrl: UmpanBalikCoach,
          });
          await resend.batch.send([
            // EMAIL UNTUK USER (KLIEN)
            {
              from: fromEmail,
              to: reg.email,
              // to: isAppProduction ? reg.email : 'loop.samaloop@gmail.com',
              subject: `[SamaLoop] Konfirmasi Pembayaran & Detail Sesi Coaching`,
              html: clientHtml,
            },
            // EMAIL UNTUK COACH (DENGAN DATA COACHEE LENGKAP)
            {
              from: fromEmail,
              to: coachEmail,
              // to: isAppProduction ? coachEmail : 'loop.samaloop@gmail.com',
              // cc: isAppProduction ? 'loopindonesia@gmail.com' : 'loop.samaloop@gmail.com',
              cc: 'loop.samaloop@gmail.com',
              subject: `[SamaLoop] Inkuiri Klien Baru (Terkonfirmasi): ${reg.name}`,
              html: coachHtml,
            }
          ]);
          console.log("DEBUG - Webhook sukses diproses dan Email terkirim.");
        } catch (emailErr) {
          console.error("ERROR - Gagal mengirim email via Resend:", emailErr);
        }
      } else {
        console.error("ERROR - Gagal sinkronisasi data database status.", { payUpdateError, regUpdateError });
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("CRITICAL WEBHOOK ERROR:", err);
    return NextResponse.json({ error: "Webhook Server Error" }, { status: 500 });
  }
}
