export function escapeEmailHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export function emailLayout({ title, subtitle, body, footer, lang = "id" }: {
  title: string;
  subtitle?: string;
  body: string;
  footer?: string;
  lang?: "id" | "en";
}) {
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeEmailHtml(title)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-gutter { padding: 16px 10px !important; }
      .email-content { padding-left: 18px !important; padding-right: 18px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f6f3ef;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f6f3ef">
    <tr><td class="email-gutter" align="center" style="padding:32px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:600px;border:1px solid #e9e1d7;border-top:4px solid #f5842a;border-radius:16px;font-family:Arial,Helvetica,sans-serif;color:#27231e;">
        <tr><td class="email-content" style="padding:24px 28px 20px;border-bottom:1px solid #ede6dd;">
          <img src="https://samaloop.com/images/logo.png" width="150" height="46" alt="Samaloop" style="display:block;border:0;color:#27231e;font-size:18px;font-weight:bold;">
        </td></tr>
        <tr><td class="email-content" style="padding:24px 28px 28px;font-size:15px;line-height:1.6;color:#27231e;">
          <h1 style="margin:0 0 8px;font-size:26px;line-height:1.2;color:#27231e;">${escapeEmailHtml(title)}</h1>
          ${subtitle ? `<p style="margin:0 0 20px;color:#61564b;font-size:14px;">${escapeEmailHtml(subtitle)}</p>` : ""}
          ${body}
        </td></tr>
        ${footer ? `<tr><td class="email-content" style="padding:16px 28px;border-top:1px solid #ede6dd;font-size:12px;line-height:1.6;color:#61564b;">${escapeEmailHtml(footer)}</td></tr>` : ""}
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
}

export function emailButton(label: string, href: string, primary = true) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="display:inline-table;margin:0 8px 8px 0;vertical-align:top;">
    <tr><td bgcolor="${primary ? "#ff9a3c" : "#fff4e7"}" style="border:1px solid ${primary ? "#ff9a3c" : "#eac5a5"};border-radius:8px;mso-padding-alt:12px 16px;">
      <a href="${escapeEmailHtml(href)}" style="display:block;padding:12px 16px;color:#302213;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.4;font-weight:bold;text-decoration:none;mso-padding-alt:0;">${escapeEmailHtml(label)}</a>
    </td></tr>
  </table>`;
}
