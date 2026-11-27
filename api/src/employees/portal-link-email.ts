// The e-mail that carries a person's "Mon espace" link. Pure module (no Nest/DB), built on the shared e-mail design system (common/email-kit). Same principles as
// course-invite-email.ts: the organisation's own sender, no tracking, the link printed in clear, a calm tone, and an explicit "if in doubt, do not click".
import { HUMELY_LOGO_CID, assertSafeUrl, button, emailDocument, esc, eyebrow, fallbackLink, notice, oneLine, paragraphHtml, plainText, strong, title as titleBlock } from '../common/email-kit/email-kit';
import { EMAIL_LINK_DAYS } from './portal-link';

export type PortalLinkEmailData = { orgName: string; firstName: string; url: string; logoCid?: string | null };

export function renderPortalLinkEmail(data: PortalLinkEmailData): { subject: string; html: string; text: string } {
  assertSafeUrl(data.url, 'Lien de l’espace invalide.');
  const org = oneLine(data.orgName) || 'Votre organisation';
  const first = oneLine(data.firstName);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const subject = `${org} · Le lien de votre espace de formation`;
  const validity = `Ce lien vous est personnel : ne le transférez pas. Il reste valable ${EMAIL_LINK_DAYS} jours. Passé ce délai, vous pourrez en demander un autre depuis la page.`;
  const doubt = 'Vous n’avez rien demandé ? Votre lien reste privé tant que personne d’autre n’a accès à ce message : vous pouvez l’ignorer. En cas de doute, ne cliquez pas et demandez confirmation à votre équipe informatique ou sécurité.';
  const html = emailDocument({
    title: subject,
    preheader: `Votre espace de formation chez ${org} : formations, progression et certificats.`,
    logo: data.logoCid ? { cid: data.logoCid, alt: org, kind: 'organization' } : { cid: HUMELY_LOGO_CID, alt: 'Humely', kind: 'humely' },
    blocks: [
      eyebrow('Votre espace de formation'),
      titleBlock(greeting),
      paragraphHtml(`Voici le lien de votre espace de formation chez ${strong(org)} : vos formations, votre progression et vos certificats, sans compte à créer.`, { top: 20 }),
      button('Ouvrir mon espace', data.url),
      fallbackLink(data.url),
      notice('Ce lien est personnel', [esc(validity), esc(doubt)]),
    ],
    footer: ['Vous recevez cet e-mail car le lien de votre espace a été demandé sur Humely.', 'Aucun suivi de lecture n’est intégré à ce message.'],
  });
  const text = plainText([greeting, [`Voici le lien de votre espace de formation chez ${org} :`, data.url], validity, doubt, `— ${org}, via Humely`]);
  return { subject, html, text };
}

export type PortalLinksEmailData = { firstName: string; spaces: Array<{ orgName: string; url: string }> };

/**
 * One e-mail when the same address belongs to several organisations (a person asked for their link without saying which one): a button per organisation instead of one
 * e-mail each, so that nobody has to guess which message is which. Sent from Humely itself, since no single organisation owns it.
 */
export function renderPortalLinksEmail(data: PortalLinksEmailData): { subject: string; html: string; text: string } {
  const spaces = data.spaces.map((s) => ({ orgName: oneLine(s.orgName) || 'Votre organisation', url: assertSafeUrl(s.url, 'Lien de l’espace invalide.') }));
  const first = oneLine(data.firstName);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const subject = `Humely · Le lien de votre espace de formation (${spaces.length} organisations)`;
  const validity = `Chaque lien vous est personnel : ne le transférez pas. Il reste valable ${EMAIL_LINK_DAYS} jours. Passé ce délai, vous pourrez en demander un autre depuis la page.`;
  const doubt = 'Vous n’avez rien demandé ? Vos liens restent privés tant que personne d’autre n’a accès à ce message : vous pouvez l’ignorer. En cas de doute, ne cliquez pas et demandez confirmation à votre équipe informatique ou sécurité.';
  const html = emailDocument({
    title: subject,
    preheader: `Votre adresse est connue de ${spaces.length} organisations : un lien pour chacune.`,
    logo: { cid: HUMELY_LOGO_CID, alt: 'Humely', kind: 'humely' },
    blocks: [
      eyebrow('Vos espaces de formation'),
      titleBlock(greeting),
      paragraphHtml(`Votre adresse est connue de ${spaces.length} organisations. Choisissez l’espace que vous souhaitez ouvrir : vos formations, votre progression et vos certificats, sans compte à créer.`, { top: 20 }),
      ...spaces.flatMap((s, i) => [
        paragraphHtml(strong(s.orgName), { top: i === 0 ? 24 : 28 }),
        button(`Ouvrir mon espace chez ${s.orgName}`, s.url, 10),
        fallbackLink(s.url, 'Ou copiez ce lien :', 10),
      ]),
      notice('Ces liens sont personnels', [esc(validity), esc(doubt)]),
    ],
    footer: ['Vous recevez cet e-mail car le lien de votre espace a été demandé sur Humely.', 'Aucun suivi de lecture n’est intégré à ce message.'],
  });
  const text = plainText([greeting, `Votre adresse est connue de ${spaces.length} organisations. Un lien pour chacune :`, ...spaces.map((s) => [s.orgName, s.url]), validity, doubt, '— Humely']);
  return { subject, html, text };
}
