// E-mails the PLATFORM sends about an organisation's subscription (payment failed now; the trial sequence next). A pure module (no framework, no database)
// so the exact wording and markup are unit-tested. They are addressed to the people who manage the subscription, leave from Humely's own sender (never the
// customer's SMTP), carry one action, and promise nothing the product does not do: dates come from the resolver, never from the wording.

const BRAND = '#6d28d9';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function assertSafeUrl(url: string): string {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error('Lien invalide.');
  return url;
}

export type BillingEmailContent = { subject: string; preheader: string; heading: string; paragraphs: string[]; cta: { label: string; url: string }; orgName: string };
export type RenderedEmail = { subject: string; html: string; text: string };

export function renderBillingEmail(c: BillingEmailContent): RenderedEmail {
  const url = assertSafeUrl(c.cta.url);
  const e = escapeHtml;
  const paragraphs = c.paragraphs.map((p) => `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:24px;color:${MUTED};">${e(p)}</p>`).join('');
  const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f3f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#f4f3f8;">${e(c.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f3f8;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
    <tr><td style="padding:0 4px 16px 4px;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:-0.5px;color:${BRAND};">humely</td></tr>
    <tr><td style="background:#ffffff;border-radius:14px;padding:28px 28px 22px 28px;">
      <h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:20px;line-height:28px;color:${INK};">${e(c.heading)}</h1>
      ${paragraphs}
      <p style="margin:20px 0 6px 0;"><a href="${url}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-family:${FONT};font-size:15px;font-weight:600;padding:12px 22px;border-radius:999px;">${e(c.cta.label)}</a></p>
    </td></tr>
    <tr><td style="padding:14px 6px 0 6px;font-family:${FONT};font-size:12px;line-height:18px;color:#64748b;">Ce message concerne l’abonnement de l’organisation ${e(c.orgName)}. Vous le recevez parce que vous pouvez gérer cet abonnement.</td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  const text = [c.heading, '', ...c.paragraphs.flatMap((p) => [p, '']), `${c.cta.label} : ${url}`, '', `Ce message concerne l’abonnement de l’organisation ${c.orgName}. Vous le recevez parce que vous pouvez gérer cet abonnement.`].join('\n');
  return { subject: c.subject, html, text };
}

const dateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

/**
 * "The payment of your subscription failed." `graceEndsAt` is the date until which access is kept (null when there is no grace period: access is then paused
 * already). The text never says Stripe will retry: whether and when it does is a setting of the payment provider, so the one reliable action is named.
 */
export function paymentFailedEmail(input: { orgName: string; subscriptionUrl: string; graceEndsAt: Date | null }): RenderedEmail {
  const kept = input.graceEndsAt
    ? `Votre accès reste ouvert jusqu’au ${dateFr(input.graceEndsAt)}. Passé cette date sans paiement, vos données restent consultables 30 jours (lecture et export), mais plus rien ne peut être créé ni envoyé. Rien n’est supprimé.`
    : 'Tant que le paiement n’est pas régularisé, vos données restent consultables (lecture et export), mais plus rien ne peut être créé ni envoyé. Rien n’est supprimé.';
  return renderBillingEmail({
    subject: 'Le paiement de votre abonnement Humely a échoué',
    preheader: 'Mettez à jour votre moyen de paiement pour éviter une interruption.',
    heading: 'Le paiement de votre abonnement a échoué',
    paragraphs: [
      'Nous n’avons pas pu prélever le montant de votre abonnement Humely. Cela arrive le plus souvent quand une carte a expiré ou qu’un plafond est atteint.',
      kept,
      'Le plus simple est de mettre à jour votre moyen de paiement : le paiement est alors repris automatiquement.',
    ],
    cta: { label: 'Mettre à jour mon moyen de paiement', url: input.subscriptionUrl },
    orgName: input.orgName,
  });
}
