// The invitation e-mail — PURE (Jest-testable). Same visual family as the other transactional mails (password-reset-email.ts): plain,
// no tracking, no remote image, the link printed in clear. It says who invited, to which organisation, with which role, and for how long.
import { frame } from '../auth/password-reset-email';

const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

export function renderInvitationEmail(input: { url: string; organizationName: string; inviterName: string; roleLabel: string; days: number; accountExists: boolean }): { subject: string; html: string; text: string } {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(input.url)) throw new Error('Lien invalide.');
  const org = oneLine(input.organizationName);
  const inviter = oneLine(input.inviterName) || 'Un administrateur';
  const subject = `Humely · ${inviter} vous invite à rejoindre ${org}`;
  const lines = [
    `${inviter} vous invite à rejoindre l’organisation « ${org} » sur Humely, avec le rôle : ${oneLine(input.roleLabel)}.`,
    input.accountExists
      ? 'Vous avez déjà un compte Humely avec cette adresse : le lien vous demandera votre mot de passe habituel pour confirmer.'
      : 'Le lien vous permet de créer votre compte et de choisir votre mot de passe.',
    `Il ne fonctionne qu’une fois et pendant ${input.days} jours.`,
  ];
  const footer = 'Si vous ne connaissez pas cette organisation, ignorez cet e-mail : sans ce lien, personne ne peut ouvrir un accès à votre place.';
  return {
    subject,
    html: frame('Humely · Invitation', `Rejoindre ${org}`, lines, { label: 'Accepter l’invitation', url: input.url }, footer),
    text: ['Humely · Invitation', '', `Rejoindre ${org}`, '', ...lines, '', input.url, '', footer].join('\n'),
  };
}
