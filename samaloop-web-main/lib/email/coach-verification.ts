import { emailLayout, escapeEmailHtml } from "./layout";

export function coachVerificationEmail(otp: string, en: boolean) {
  const title = en ? "Your Samaloop coach verification code" : "Kode verifikasi akun coach Samaloop";
  const introduction = en ? "Your verification code is" : "Kode verifikasi Anda adalah";
  const expiration = en ? "It expires in 10 minutes." : "Kode berlaku selama 10 menit.";
  const footer = en ? "If you did not request this code, you can ignore this email." : "Jika Anda tidak meminta kode ini, abaikan email ini.";

  return {
    subject: title,
    text: `${introduction} ${otp}. ${expiration}\n\n${footer}`,
    html: emailLayout({
      title,
      lang: en ? "en" : "id",
      body: `<p style="margin:16px 0 12px;">${introduction}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fff4e7" style="border:1px solid #eac5a5;border-radius:10px;">
          <tr><td align="center" style="padding:18px 8px;color:#302213;font-family:Consolas,'Courier New',monospace;font-size:30px;line-height:1.2;font-weight:bold;letter-spacing:5px;">${escapeEmailHtml(otp)}</td></tr>
        </table>
        <p style="margin:12px 0 0;color:#61564b;">${expiration}</p>`,
      footer,
    }),
  };
}
