// The invitation e-mail — PURE (Jest-testable), built on the shared e-mail design system (common/email-kit). It says who invited, to which organisation, with which role, and for how
// long; no tracking, the link printed in clear.
import { STANDARD_FOOTER, assertSafeUrl, messageEmail, messageText, oneLine, type MessageEmail } from '../common/email-kit/email-kit';

export function renderInvitationEmail(input: { url: string; organizationName: string; inviterName: string; roleLabel: string; days: number; accountExists: boolean }): { subject: string; html: string; text: string } {
  assertSafeUrl(input.url);
  const org = oneLine(input.organizationName);
  const inviter = oneLine(input.inviterName) || 'Un administrateur';
  const mail: MessageEmail = {
    preheader: `${inviter} vous invite à rejoindre « ${org} ». Le lien est valable ${input.days} jours.`,
    eyebrow: 'Invitation',
    title: `Rejoindre ${org}`,
    paragraphs: [
      `${inviter} vous invite à rejoindre l’organisation « ${org} » sur Humely, avec le rôle : ${oneLine(input.roleLabel)}.`,
      input.accountExists
        ? 'Vous avez déjà un compte Humely avec cette adresse : le lien vous demandera votre mot de passe habituel pour confirmer.'
        : 'Le lien vous permet de créer votre compte et de choisir votre mot de passe.',
      `Il ne fonctionne qu’une fois et pendant ${input.days} jours.`,
    ],
    button: { label: 'Accepter l’invitation', url: input.url },
    notice: { heading: 'Vous ne connaissez pas cette organisation ?', points: ['Si vous ne connaissez pas cette organisation, ignorez cet e-mail : sans ce lien, personne ne peut ouvrir un accès à votre place.'] },
    footer: STANDARD_FOOTER,
  };
  return { subject: `Humely · ${inviter} vous invite à rejoindre ${org}`, html: messageEmail(mail), text: messageText(mail) };
}
