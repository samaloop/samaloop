import "server-only";
import { Resend } from "resend";
import { paymentEmailHtml } from "./payment";

type Booking = Parameters<typeof paymentEmailHtml>[0]["client"] & {
  profiles?: { name?: string | null; contact?: { email?: string; phone?: string } } | null;
};

export async function sendBookingConfirmation(booking: Booking, complimentary = false) {
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = "SamaLoop <admin@samaloop.com>";
    const coachEmail = booking.profiles?.contact?.email || "loop.samaloop@gmail.com";
    const { clientHtml, coachHtml } = paymentEmailHtml({
      client: booking,
      coachName: booking.profiles?.name || "Coach SamaLoop",
      coachEmail,
      coachPhone: booking.profiles?.contact?.phone || "Belum tersedia",
      adminWhatsApp: "6285770916736",
      clientFeedbackUrl: "https://forms.gle/6dHzg2znbJ5LPoZd8",
      coachFeedbackUrl: "https://forms.gle/yEfL9uBVs3wBuvYw6",
      complimentary,
    });
    const { error } = await resend.batch.send([
      {
        from,
        to: booking.email!,
        subject: complimentary ? "[SamaLoop] Konfirmasi Booking · Rp0" : "[SamaLoop] Konfirmasi Pembayaran & Detail Sesi Coaching",
        html: clientHtml,
      },
      {
        from,
        to: coachEmail,
        cc: "loop.samaloop@gmail.com",
        subject: `[SamaLoop] Inkuiri Klien Baru (Terkonfirmasi): ${booking.name}`,
        html: coachHtml,
      },
    ]);
    if (error) console.error("Booking confirmation email rejected", error.name);
  } catch {
    console.error("Booking confirmation email delivery failed");
  }
}
