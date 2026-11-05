// The two e-mails of "Mot de passe oublié": the one-time link, and the confirmation once the password changed. PURE module
// (Jest-testable). Plain and factual, no tracking, no remote image, the link printed in clear (some mail clients rewrite or block
// buttons). Same visual family as the security alerts (organizations/security-alert-email.ts).

const e = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function frame(eyebrow: string, title: string, paragraphs: string[], button: { label: string; url: string } | null, footer: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f8fafc;font-family:${FONT};color:#0f172a;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:14px;">
<tr><td style="padding:24px 28px 8px;font:700 12px/1.4 ${FONT};color:#6d28d9;letter-spacing:.05em;text-transform:uppercase;">${e(eyebrow)}</td></tr>
<tr><td style="padding:4px 28px 0;font:700 19px/1.4 ${FONT};">${e(title)}</td></tr>
<tr><td style="padding:12px 28px 0;font:14px/1.6 ${FONT};">${paragraphs.map((p) => `<p style="margin:0 0 10px;">${e(oneLine(p))}</p>`).join('')}</td></tr>
${button ? `<tr><td style="padding:6px 28px 0;"><a href="${e(button.url)}" style="display:inline-block;padding:11px 18px;background:#0f172a;border-radius:9px;color:#fff;font:600 14px/1 ${FONT};text-decoration:none;">${e(button.label)}</a>
<p style="margin:8px 0 0;font:12px/1.5 ${FONT};color:#64748b;word-break:break-all;">${e(button.url)}</p></td></tr>` : ''}
<tr><td style="padding:18px 28px 24px;font:12px/1.6 ${FONT};color:#64748b;">${e(footer)}</td></tr>
</table></td></tr></table></body></html>`;
}

/** The one-time link. `minutes`: how long it works. */
export function renderPasswordResetEmail(input: { url: string; minutes: number }): { subject: string; html: string; text: string } {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(input.url)) throw new Error('Lien invalide.');
  const subject = 'Humely · Réinitialiser votre mot de passe';
  const lines = [
    'Une demande de réinitialisation du mot de passe de votre compte Humely a été faite.',
    `Ce lien permet de choisir un nouveau mot de passe. Il ne fonctionne qu’une fois et pendant ${input.minutes} minutes.`,
  ];
  const footer = 'Si vous n’avez rien demandé, ignorez cet e-mail : votre mot de passe actuel reste valable et personne ne peut le changer sans ce lien.';
  return {
    subject,
    html: frame('Humely · Votre compte', 'Choisir un nouveau mot de passe', lines, { label: 'Choisir un nouveau mot de passe', url: input.url }, footer),
    text: ['Humely · Votre compte', '', 'Choisir un nouveau mot de passe', '', ...lines, '', input.url, '', footer].join('\n'),
  };
}

/** Sent once the password changed through the link: the real owner learns of it even if someone else used the link. */
export function renderPasswordChangedEmail(input: { at: Date }): { subject: string; html: string; text: string } {
  const when = input.at.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });
  const subject = '[Sécurité] Humely · Votre mot de passe a été modifié';
  const lines = [
    `Le mot de passe de votre compte Humely a été réinitialisé le ${when} (heure de Paris), à l’aide d’un lien envoyé à cette adresse.`,
    'Toutes les sessions ouvertes ont été fermées : il faut désormais se connecter avec le nouveau mot de passe.',
  ];
  const footer = 'Si ce n’était pas vous, prévenez sans attendre un administrateur de votre organisation : votre boîte e-mail est peut-être compromise.';
  return {
    subject,
    html: frame('Alerte de sécurité', 'Mot de passe modifié', lines, null, footer),
    text: ['Alerte de sécurité', '', 'Mot de passe modifié', '', ...lines, '', footer].join('\n'),
  };
}
