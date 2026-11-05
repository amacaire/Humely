// The e-mail sent to an organization's configured recipients when a new periodic report is generated. A PURE module (no
// Nest/DB) so the exact markup can be unit-tested — same layout discipline as training/course-invite-email.ts (one 600px
// table, inline styles, system fonts). Unlike that one, this is admin-facing (the organization's own security/IT team
// notifying itself), so there is no "how to recognize this e-mail is legitimate" box — that concern is specific to an
// e-mail asking an EMPLOYEE to click a personal link.

export type ReportReadyData = {
  orgName: string;
  reportName: string;
  periodLabel: string;
  clickRatePercent: number | null;
  reportRatePercent: number | null;
  awarenessScore: number | null;
  url: string;
};

const BRAND = '#6d28d9';
const BRAND_SOFT = '#f5f3ff';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function assertSafeUrl(url: string): string {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error('Lien de rapport invalide.');
  return url;
}

function metric(label: string, value: number | null, suffix: string): string {
  if (value === null) return '';
  return `<td align="center" style="padding:14px 10px;"><div style="font-size:22px;line-height:28px;font-weight:700;color:${INK};">${value}${suffix}</div><div style="margin-top:2px;font-size:11px;line-height:16px;color:${MUTED};">${label}</div></td>`;
}

export function renderReportReadyEmail(data: ReportReadyData): { subject: string; html: string; text: string } {
  const url = assertSafeUrl(data.url);
  const e = escapeHtml;
  const subject = `${data.orgName} · ${data.reportName} disponible`;
  const preheader = `Votre ${data.periodLabel} est prêt à consulter dans Humely.`;
  const metrics = [
    metric('Taux de clic', data.clickRatePercent, ' %'),
    metric('Taux de signalement', data.reportRatePercent, ' %'),
    metric('Score de sensibilisation', data.awarenessScore, '/100'),
  ].filter(Boolean).join('');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f3f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f4f3f8;">${e(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f3f8;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:0 4px 16px 4px;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:-0.5px;color:${BRAND};">humely</td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e7e4f4;border-radius:16px;overflow:hidden;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td style="height:6px;background:${BRAND};font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:32px 36px 8px 36px;font-family:${FONT};">
          <span style="display:inline-block;background:${BRAND_SOFT};color:${BRAND};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;padding:5px 10px;border-radius:999px;">Nouveau rapport</span>
          <h1 style="margin:16px 0 0 0;font-size:22px;line-height:30px;font-weight:700;color:${INK};">${e(data.reportName)}</h1>
          <p style="margin:12px 0 0 0;font-size:15px;line-height:24px;color:${MUTED};">Le rapport de sensibilisation au phishing de <strong style="color:${INK};">${e(data.orgName)}</strong> pour ${e(data.periodLabel)} est prêt.</p>
        </td></tr>
        ${metrics ? `<tr><td style="padding:20px 36px 4px 36px;font-family:${FONT};"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BRAND_SOFT};border-radius:10px;"><tr>${metrics}</tr></table></td></tr>` : ''}
        <tr><td align="center" style="padding:28px 36px 8px 36px;font-family:${FONT};">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr><td align="center" bgcolor="${BRAND}" style="border-radius:10px;background:${BRAND};">
              <a href="${e(url)}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">Voir le rapport</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:16px 36px 32px 36px;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};text-align:center;">
          Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br>
          <a href="${e(url)}" target="_blank" style="color:${BRAND};word-break:break-all;text-decoration:underline;">${e(url)}</a>
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:20px 12px 0 12px;font-family:${FONT};font-size:12px;line-height:19px;color:#8b8aa0;">
      Vous recevez cet e-mail car l’envoi automatique des rapports est activé pour ${e(data.orgName)} sur Humely.<br>Configurable depuis Rapports → Archives des rapports.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    `${data.reportName} — ${data.orgName}`,
    '',
    `Le rapport de sensibilisation au phishing de ${data.orgName} pour ${data.periodLabel} est prêt.`,
    '',
    ...(data.clickRatePercent !== null ? [`Taux de clic : ${data.clickRatePercent} %`] : []),
    ...(data.reportRatePercent !== null ? [`Taux de signalement : ${data.reportRatePercent} %`] : []),
    ...(data.awarenessScore !== null ? [`Score de sensibilisation : ${data.awarenessScore}/100`] : []),
    '',
    'Pour le consulter :',
    url,
    '',
    `— ${data.orgName}, via Humely`,
  ].join('\n');

  return { subject, html, text };
}
