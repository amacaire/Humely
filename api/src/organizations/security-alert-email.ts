// The e-mail of a security-sensitive change in an organisation (its deletion requested or cancelled, its MFA policy changed),
// sent to the people who manage it. PURE module (Jest-testable). Plain and factual: what happened, who did it, when, what to do
// if it was not expected. No tracking, no remote image, the link printed in clear.

export type SecurityAlert = {
  orgName: string;
  title: string;
  /** What happened, one short sentence per line. */
  lines: string[];
  actorEmail: string;
  at: Date;
  /** Where to act in the app (absolute URL). */
  url: string;
};

const e = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function renderSecurityAlertEmail(a: SecurityAlert): { subject: string; html: string; text: string } {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(a.url)) throw new Error('Lien invalide.');
  const org = oneLine(a.orgName) || 'Votre organisation';
  const when = a.at.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });
  const subject = `[Sécurité] ${org} · ${oneLine(a.title)}`;
  const footer = 'Si vous n’êtes pas à l’origine de ce changement et qu’il ne vous a pas été annoncé, connectez-vous et vérifiez-le sans attendre ; prévenez un propriétaire de l’organisation.';
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f8fafc;font-family:${FONT};color:#0f172a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:14px;">
<tr><td style="padding:24px 28px 8px;font:700 12px/1.4 ${FONT};color:#be123c;letter-spacing:.05em;text-transform:uppercase;">Alerte de sécurité · ${e(org)}</td></tr>
<tr><td style="padding:4px 28px 0;font:700 19px/1.4 ${FONT};">${e(oneLine(a.title))}</td></tr>
<tr><td style="padding:12px 28px 0;font:14px/1.6 ${FONT};">${a.lines.map((l) => `<p style="margin:0 0 8px;">${e(oneLine(l))}</p>`).join('')}
<p style="margin:0 0 8px;color:#475569;">Par ${e(a.actorEmail)}, le ${e(when)} (heure de Paris).</p></td></tr>
<tr><td style="padding:10px 28px 0;"><a href="${e(a.url)}" style="display:inline-block;padding:11px 18px;background:#0f172a;border-radius:9px;color:#fff;font:600 14px/1 ${FONT};text-decoration:none;">Voir dans Humely</a>
<p style="margin:8px 0 0;font:12px/1.5 ${FONT};color:#64748b;word-break:break-all;">${e(a.url)}</p></td></tr>
<tr><td style="padding:18px 28px 24px;font:12px/1.6 ${FONT};color:#64748b;">${e(footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`Alerte de sécurité · ${org}`, '', oneLine(a.title), '', ...a.lines.map(oneLine), `Par ${a.actorEmail}, le ${when} (heure de Paris).`, '', `Voir dans Humely : ${a.url}`, '', footer].join('\n');
  return { subject, html, text };
}
