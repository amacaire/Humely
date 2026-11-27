// E-mails the PLATFORM sends about an organisation's subscription (payment failed now; the trial sequence next). A pure module (no framework, no database)
// so the exact wording and markup are unit-tested. They are addressed to the people who manage the subscription, leave from Humely's own sender (never the
// customer's SMTP), carry one action, and promise nothing the product does not do: dates come from the resolver, never from the wording.

import { STANDARD_FOOTER, assertSafeUrl, messageEmail, messageText, oneLine, type MessageEmail } from '../common/email-kit/email-kit';

export type BillingEmailContent = { subject: string; preheader: string; heading: string; paragraphs: string[]; cta: { label: string; url: string }; orgName: string };
export type RenderedEmail = { subject: string; html: string; text: string };

/** Built on the shared e-mail design system (common/email-kit); Humely's own logo, since the platform — not the customer — is the sender. */
export function renderBillingEmail(c: BillingEmailContent): RenderedEmail {
  const url = assertSafeUrl(c.cta.url);
  const org = oneLine(c.orgName);
  const why = `Ce message concerne l’abonnement de l’organisation ${org}. Vous le recevez parce que vous pouvez gérer cet abonnement.`;
  const mail: MessageEmail = {
    preheader: c.preheader,
    eyebrow: 'Abonnement Humely',
    title: c.heading,
    paragraphs: c.paragraphs,
    button: { label: c.cta.label, url },
    footer: [why, STANDARD_FOOTER[1]],
  };
  return { subject: oneLine(c.subject), html: messageEmail(mail), text: messageText({ ...mail, eyebrow: '', footer: [why] }) };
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
