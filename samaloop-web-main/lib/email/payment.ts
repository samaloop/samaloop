import { emailButton, emailLayout, escapeEmailHtml } from "./layout";

type PaymentEmailDetails = {
  client: {
    name: string;
    email?: string | null;
    phone_number?: string | null;
    domicile?: string | null;
    position?: string | null;
    organization?: string | null;
    coaching_goal?: string | null;
    focus_areas?: string | string[] | null;
    expected_result?: string | null;
    language_preference?: string | null;
    session_format?: string | null;
    session_frequency?: string | null;
    readiness_to_start?: string | null;
  };
  coachName: string;
  coachEmail: string;
  coachPhone: string;
  adminWhatsApp: string;
  clientFeedbackUrl: string;
  coachFeedbackUrl: string;
  complimentary?: boolean;
};

const detail = (value?: string | null) => escapeEmailHtml(value || "-");
const whatsapp = (phone: string) => "https://wa.me/" + phone.replace(/\D/g, "");

function emailSection(title: string, body: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0;border:1px solid #e9e1d7;border-radius:10px;table-layout:fixed;">
    <tr><td bgcolor="#fff4e7" style="padding:10px 14px;border-bottom:1px solid #e9e1d7;border-radius:10px 10px 0 0;">
      <h2 style="margin:0;color:#6e3e1c;font-size:16px;line-height:1.4;">${escapeEmailHtml(title)}</h2>
    </td></tr>
    <tr><td style="padding:6px 14px 12px;">${body}</td></tr>
  </table>`;
}

function detailsTable(rows: [label: string, value: string][]) {
  return `<table width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed;border-collapse:collapse;">
    ${rows.map(([label, value], index) => {
      const border = index < rows.length - 1 ? "border-bottom:1px solid #eee7de;" : "";
      return `<tr>
        <th scope="row" width="40%" align="left" style="padding:7px 8px 7px 0;vertical-align:top;color:#61564b;font-size:13px;overflow-wrap:anywhere;${border}">${label}</th>
        <td style="padding:7px 0;vertical-align:top;font-size:14px;word-wrap:break-word;overflow-wrap:anywhere;${border}">${value}</td>
      </tr>`;
    }).join("")}
  </table>`;
}

function feedbackPanel(href: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fff4e7" style="margin-top:20px;border-radius:10px;">
    <tr><td style="padding:14px;">
      <p style="margin:0 0 10px;">Untuk membantu kami terus meningkatkan kualitas pelayanan Samaloop, mohon kesediaan Anda untuk meluangkan waktu mengisi formulir umpan balik pada tautan berikut:</p>
      <p style="margin:0 0 10px;"><a href="${escapeEmailHtml(href)}" target="_blank" style="color:#88400f;font-weight:bold;text-decoration:underline;">Buat Umpan Balik</a></p>
      <p style="margin:0;font-weight:bold;">Masukan Anda sangat berharga bagi kami</p>
    </td></tr>
  </table>`;
}

const coachSteps = [
  ["Hubungi Klien", "Melalui kontak yang tersedia."],
  ["Sepakati Jadwal", "Tentukan waktu untuk Sesi Perkenalan."],
  ["Pelaksanaan Sesi", "Menggunakan ruang virtual (Zoom/GMeet)."],
  ["Isi Feedback", "Melalui tautan formulir pada email ini."],
  ["Konfirmasi Admin", "Konfirmasi ke Admin Samaloop setelah selesai."],
  ["Klaim Fee", "Proses pengiriman fee oleh Admin."],
];

export function paymentEmailHtml({
  client, coachName, coachEmail, coachPhone, adminWhatsApp, clientFeedbackUrl, coachFeedbackUrl, complimentary,
}: PaymentEmailDetails) {
  const coachDisplayName = escapeEmailHtml(coachName);
  const clientWhatsApp = whatsapp(client.phone_number || "");
  const adminLink = whatsapp(adminWhatsApp);
  const schedulingLink = `${adminLink}?text=Halo%20Admin%20Samaloop,%20saya%20telah%20berdiskusi%20dengan%20Klien%20${encodeURIComponent(client.name)}%20dan%20menentukan%20jadwal%20Sesi%20Perkenalan.%20Mohon%20bantuannya%20untuk%20menyiapkan%20tautan%20Zoom%20pertemuannya.`;
  const focusAreas = Array.isArray(client.focus_areas) ? client.focus_areas.join(", ") : client.focus_areas;

  const clientHtml = emailLayout({
    title: complimentary ? "Konfirmasi Booking · Rp0" : "Konfirmasi Pembayaran",
    subtitle: "Inkuiri Coaching SamaLoop",
    body: `
      <p style="margin:0 0 12px;">Yth. <strong>Bpk/Ibu ${escapeEmailHtml(client.name)}</strong>,</p>
      <p style="margin:0 0 16px;">${complimentary
        ? "Booking konsultasi Anda sudah terkonfirmasi dengan kupon. Total biaya <strong>Rp0</strong>."
        : "Terima kasih telah mempercayakan perjalanan pengembangan diri Anda bersama Samaloop. Kami ingin menginformasikan bahwa pembayaran administrasi untuk inkuiri sesi coaching Anda telah <strong>berhasil kami terima</strong>."}</p>
      ${emailSection("Detail Coach Anda", detailsTable([
        ["Nama Coach", coachDisplayName],
        ["Email Coach", escapeEmailHtml(coachEmail).replace("@", "@<wbr>")],
        ["No. Kontak", escapeEmailHtml(coachPhone)],
      ]))}
      <p style="margin:0 0 6px;"><strong>Langkah Selanjutnya:</strong></p>
      <p style="margin:0 0 16px;">Silahkan hubungi coach melalui tombol kontak WhatsApp dibawah ini untuk konfirmasi jadwal sesi dengan coach ${coachDisplayName}. Jika ada pertanyaan atau kendala hubungi admin samaloop melalui kontak yang tersedia</p>
      <div>${emailButton("Hubungi Coach", whatsapp(coachPhone))}${emailButton("Hubungi Admin Samaloop", adminLink, false)}</div>
      ${feedbackPanel(clientFeedbackUrl)}`,
    footer: "Email ini dibuat secara otomatis. Mohon tidak membalas langsung ke alamat email ini.",
  });

  const coachHtml = emailLayout({
    title: "Inkuiri Coaching Baru",
    subtitle: "Detail Form Inkuiri Klien SamaLoop",
    body: `
      <p style="margin:0 0 12px;">Halo <strong>Coach ${coachDisplayName}</strong>,</p>
      <p style="margin:0 0 16px;">Anda telah menerima inkuiri sesi coaching baru. Berikut adalah detail lengkap dari form inkuiri klien untuk Anda pelajari sebelum sesi dimulai:</p>
      ${emailSection("Informasi Pribadi", detailsTable([
        ["Nama Lengkap", detail(client.name)],
        ["Email", detail(client.email).replace("@", "@<wbr>")],
        ["WhatsApp", `<a href="${escapeEmailHtml(clientWhatsApp)}" style="color:#88400f;text-decoration:underline;">${detail(client.phone_number)}</a>`],
        ["Domisili", detail(client.domicile)],
        ["Jabatan", detail(client.position)],
        ["Perusahaan/<wbr>Organisasi", detail(client.organization)],
      ]))}
      ${emailSection("Tujuan & Kebutuhan Coaching", `
        <p style="margin:8px 0 4px;font-weight:bold;">Apa yang mendorong mencari coaching saat ini?</p>
        <p style="margin:0 0 12px;overflow-wrap:anywhere;">${detail(client.coaching_goal)}</p>
        <p style="margin:0 0 4px;font-weight:bold;">Area Fokus:</p>
        <p style="margin:0 0 12px;overflow-wrap:anywhere;">${detail(focusAreas)}</p>
        <p style="margin:0 0 4px;font-weight:bold;">Hasil yang ingin dicapai:</p>
        <p style="margin:0;overflow-wrap:anywhere;">${detail(client.expected_result)}</p>`)}
      ${emailSection("Preferensi Coach & Logistik", detailsTable([
        ["Bahasa Sesi:", detail(client.language_preference)],
        ["Format Sesi:", detail(client.session_format)],
        ["Frekuensi Sesi:", detail(client.session_frequency)],
        ["Kesiapan Memulai:", detail(client.readiness_to_start)],
      ]))}
      ${emailSection("Langkah Anda Berikutnya:", `
        <ol style="margin:8px 0 0;padding-left:22px;color:#42352b;">
          ${coachSteps.map(([title, description]) => `<li style="padding:4px 0;font-size:14px;"><strong>${title}</strong><br>${description}</li>`).join("")}
        </ol>`)}
      <div>${emailButton("Hubungi Client", clientWhatsApp)}${emailButton("Konfirmasi Admin", schedulingLink, false)}</div>
      ${feedbackPanel(coachFeedbackUrl)}`,
    footer: "Email otomatis dari sistem Samaloop. Admin telah menerima salinan (CC) dari email ini.",
  });

  return { clientHtml, coachHtml };
}
