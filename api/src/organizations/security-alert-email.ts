// The e-mail of a security-sensitive change in an organisation (its deletion requested or cancelled, its MFA policy changed), sent to the people who manage it. PURE module
// (Jest-testable), built on the shared e-mail design system (common/email-kit). Plain and factual: what happened, who did it, when, what to do if it was not expected.
// No tracking, the link printed in clear. The only e-mails with the rose "alert" label.
import { STANDARD_FOOTER, assertSafeUrl, messageEmail, messageText, oneLine, type MessageEmail } from '../common/email-kit/email-kit';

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

export function renderSecurityAlertEmail(a: SecurityAlert): { subject: string; html: string; text: string } {
  assertSafeUrl(a.url);
  const org = oneLine(a.orgName) || 'Votre organisation';
  const when = a.at.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });
  const mail: MessageEmail = {
    preheader: `${oneLine(a.title)} — par ${a.actorEmail}, le ${when}.`,
    eyebrow: `Alerte de sécurité · ${org}`,
    tone: 'alert',
    title: oneLine(a.title),
    paragraphs: a.lines,
    details: [`Par ${a.actorEmail}, le ${when} (heure de Paris).`],
    button: { label: 'Voir dans Humely', url: a.url },
    notice: { heading: 'Ce changement n’était pas prévu ?', points: ['Si vous n’êtes pas à l’origine de ce changement et qu’il ne vous a pas été annoncé, connectez-vous et vérifiez-le sans attendre ; prévenez un propriétaire de l’organisation.'] },
    footer: STANDARD_FOOTER,
  };
  return { subject: `[Sécurité] ${org} · ${oneLine(a.title)}`, html: messageEmail(mail), text: messageText(mail) };
}
