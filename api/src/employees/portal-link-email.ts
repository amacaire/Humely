// The e-mail that carries a person's "Mon espace" link. Pure module (no Nest/DB). Same principles as course-invite-email.ts: the
// organisation's own sender, no tracking, the link printed in clear, a calm tone, and an explicit "if in doubt, do not click".
import { escapeHtml } from '../training/course-invite-email';
import { EMAIL_LINK_DAYS } from './portal-link';

export type PortalLinkEmailData = { orgName: string; firstName: string; url: string; logoCid?: string | null };

const BRAND = '#6d28d9';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

export function renderPortalLinkEmail(data: PortalLinkEmailData): { subject: string; html: string; text: string } {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(data.url)) throw new Error('Lien de l’espace invalide.');
  const e = escapeHtml;
  const org = oneLine(data.orgName) || 'Votre organisation';
  const first = oneLine(data.firstName);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const subject = `${org} · Le lien de votre espace de formation`;
  const validity = `Ce lien vous est personnel : ne le transférez pas. Il reste valable ${EMAIL_LINK_DAYS} jours. Passé ce délai, vous pourrez en demander un autre depuis la page.`;
  const doubt = 'Vous n’avez rien demandé ? Votre lien reste privé tant que personne d’autre n’a accès à ce message : vous pouvez l’ignorer. En cas de doute, ne cliquez pas et demandez confirmation à votre équipe informatique ou sécurité.';
  const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f3f8;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f3f8;"><tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:0 4px 16px 4px;font-family:${FONT};font-size:22px;font-weight:700;color:${BRAND};">${data.logoCid ? `<img src="cid:${e(data.logoCid)}" alt="${e(org)}" height="40" style="display:block;height:40px;width:auto;max-width:220px;border:0;">` : 'humely'}</td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e7e4f4;border-radius:16px;padding:32px 36px;font-family:${FONT};">
      <h1 style="margin:0;font-size:24px;line-height:32px;font-weight:700;color:${INK};">${e(greeting)}</h1>
      <p style="margin:12px 0 24px 0;font-size:16px;line-height:26px;color:${MUTED};">Voici le lien de votre espace de formation chez <strong style="color:${INK};">${e(org)}</strong> : vos formations, votre progression et vos certificats, sans compte à créer.</p>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td align="center" bgcolor="${BRAND}" style="border-radius:10px;background:${BRAND};">
        <a href="${e(data.url)}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:10px;">Ouvrir mon espace</a>
      </td></tr></table>
      <p style="margin:20px 0 0 0;font-size:13px;line-height:20px;color:${MUTED};text-align:center;">Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br><a href="${e(data.url)}" target="_blank" style="color:${BRAND};word-break:break-all;text-decoration:underline;">${e(data.url)}</a></p>
      <p style="margin:24px 0 0 0;font-size:13px;line-height:21px;color:${MUTED};">${e(validity)}</p>
      <p style="margin:12px 0 0 0;font-size:13px;line-height:21px;color:${MUTED};">${e(doubt)}</p>
    </td></tr>
    <tr><td align="center" style="padding:20px 12px 0 12px;font-family:${FONT};font-size:12px;line-height:19px;color:#8b8aa0;">Vous recevez cet e-mail car le lien de votre espace a été demandé sur Humely.<br>Aucun suivi de lecture n’est intégré à ce message.</td></tr>
  </table>
</td></tr></table>
</body>
</html>`;
  const text = [greeting, '', `Voici le lien de votre espace de formation chez ${org} :`, data.url, '', validity, '', doubt, '', `— ${org}, via Humely`].join('\n');
  return { subject, html, text };
}
