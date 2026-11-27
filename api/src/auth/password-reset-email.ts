// The two e-mails of "Mot de passe oublié": the one-time link, and the confirmation once the password changed. PURE module (Jest-testable), built on the shared
// e-mail design system (common/email-kit). Plain and factual, no tracking, the link printed in clear under the button (some mail clients rewrite or block buttons).
import { STANDARD_FOOTER, assertSafeUrl, messageEmail, messageText, type MessageEmail } from '../common/email-kit/email-kit';

const done = (m: MessageEmail) => ({ html: messageEmail(m), text: messageText(m) });

/** The one-time link. `minutes`: how long it works. */
export function renderPasswordResetEmail(input: { url: string; minutes: number }): { subject: string; html: string; text: string } {
  assertSafeUrl(input.url);
  const mail: MessageEmail = {
    preheader: `Ce lien ne fonctionne qu’une fois, pendant ${input.minutes} minutes.`,
    eyebrow: 'Votre compte Humely',
    title: 'Choisir un nouveau mot de passe',
    paragraphs: [
      'Une demande de réinitialisation du mot de passe de votre compte Humely a été faite.',
      `Ce lien permet de choisir un nouveau mot de passe. Il ne fonctionne qu’une fois et pendant ${input.minutes} minutes.`,
    ],
    button: { label: 'Choisir un nouveau mot de passe', url: input.url },
    notice: { heading: 'Vous n’avez rien demandé ?', points: ['Si vous n’avez rien demandé, ignorez cet e-mail : votre mot de passe actuel reste valable et personne ne peut le changer sans ce lien.'] },
    footer: STANDARD_FOOTER,
  };
  return { subject: 'Humely · Réinitialiser votre mot de passe', ...done(mail) };
}

/** Sent once the password changed through the link: the real owner learns of it even if someone else used the link. */
export function renderPasswordChangedEmail(input: { at: Date }): { subject: string; html: string; text: string } {
  const when = input.at.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });
  const mail: MessageEmail = {
    preheader: 'Les sessions ouvertes ont été fermées.',
    eyebrow: 'Alerte de sécurité',
    tone: 'alert',
    title: 'Mot de passe modifié',
    paragraphs: [
      `Le mot de passe de votre compte Humely a été réinitialisé le ${when} (heure de Paris), à l’aide d’un lien envoyé à cette adresse.`,
      'Toutes les sessions ouvertes ont été fermées : il faut désormais se connecter avec le nouveau mot de passe.',
    ],
    notice: { heading: 'Ce n’était pas vous ?', points: ['Si ce n’était pas vous, prévenez sans attendre un administrateur de votre organisation : votre boîte e-mail est peut-être compromise.'] },
    footer: STANDARD_FOOTER,
  };
  return { subject: '[Sécurité] Humely · Votre mot de passe a été modifié', ...done(mail) };
}
