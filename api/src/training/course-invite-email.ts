// The e-mail that carries a person's personal course link. A PURE module (no Nest/DB) so the exact markup can be unit-tested.
//
// Design choices, deliberately different from a phishing simulation (this product teaches people to distrust e-mails with links, so
// this one must be beyond reproach):
//  - the sender is the organization's own configured identity (decided by the caller), never a spoofed one;
//  - no tracking pixel, no remote image, no link shortener: the brand is the organisation's logo EMBEDDED in the message (an inline
//    `cid:` attachment, never fetched from a server) when it has one, otherwise Humely's own (also embedded); the full link is ALWAYS printed in
//    clear under the button;
//  - a calm tone — no urgency, no threat, no countdown;
//  - a "how to recognize a legitimate e-mail" box, and an explicit "if in doubt, do not click".
// Layout: the shared e-mail design system (common/email-kit/email-kit.ts) — one 600px column, inline styles, system fonts, a bulletproof button.
// This is the reference message of that system: the other e-mails follow the same order (mark, label, title, words, one button, the link in clear,
// the reassurance, the small print).

import { HUMELY_LOGO_CID, assertSafeUrl, button, custom, divider, emailDocument, esc, eyebrow, fallbackLink, notice, oneLine, paragraph, paragraphHtml, plainText, strong, title as titleBlock, truncate } from '../common/email-kit/email-kit';

export type CourseInviteData = {
  orgName: string;
  firstName: string;
  courseTitle: string;
  category?: string | null;
  description?: string | null;
  durationMinutes?: number | null;
  difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null;
  questionCount?: number;
  url: string;
  /** The "Mon espace" entry page: not a personal link, so a forwarded e-mail opens nothing there; the page sends the link to the
   * person's own address. Optional: a draft/preview render has none, and the line below is then left out. */
  portalUrl?: string | null;
  /** A reminder for a course still not finished: same link and content, flagged in the subject and preheader. */
  reminder?: boolean;
  /** From courseEmailSettings (training/engine/settings.ts), already token-substituted by the caller. Null/undefined
   * when the organization uses the default theme — the hardcoded subject/copy below then stays exactly as before. */
  customSubject?: string | null;
  customBody?: string | null;
  /** Additive override of the organization's own SMTP identity (never a replacement transport) — see EmailService.sendTransactional. */
  senderNameOverride?: string | null;
  senderEmailOverride?: string | null;
  /** Content-ID of the organisation's logo attached inline to the message (organizations/branding.ts), or none: text wordmark. */
  logoCid?: string | null;
};

const DIFFICULTY_LABEL = { BEGINNER: 'Niveau débutant', INTERMEDIATE: 'Niveau intermédiaire', ADVANCED: 'Niveau avancé' } as const;

/** Kept under this name: other renderers (portal link, reports, league recap) import it from here. */
export const escapeHtml = esc;

function metaParts(data: CourseInviteData): string[] {
  const parts: string[] = [];
  if (data.durationMinutes && data.durationMinutes > 0) parts.push(`${data.durationMinutes} min`);
  if (data.difficulty) parts.push(DIFFICULTY_LABEL[data.difficulty]);
  if (data.questionCount && data.questionCount > 0) parts.push(`${data.questionCount} question${data.questionCount > 1 ? 's' : ''}`);
  return parts;
}

export function renderCourseInviteEmail(data: CourseInviteData): { subject: string; html: string; text: string } {
  const url = assertSafeUrl(data.url, 'Lien de formation invalide.');
  const portalUrl = data.portalUrl ? assertSafeUrl(data.portalUrl, 'Lien de formation invalide.') : null;
  const org = oneLine(data.orgName) || 'Votre organisation';
  const courseTitle = oneLine(data.courseTitle) || 'Formation';
  // "—" is what an import leaves for a first name the file did not give: greet without it rather than say "Bonjour —,".
  const first = oneLine(data.firstName).replace(/^—$/, '');
  const description = data.description ? truncate(oneLine(data.description), 220) : '';
  const category = data.category ? oneLine(data.category) : '';
  const meta = metaParts(data);
  const subject = truncate(data.customSubject || (data.reminder ? `Rappel · ${org} · Formation à terminer : « ${courseTitle} »` : `${org} · Formation à suivre : « ${courseTitle} »`), 150);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const preheader = data.reminder
    ? `Rappel : votre formation « ${courseTitle} » est toujours à terminer.`
    : `Votre formation « ${courseTitle} » vous attend${meta[0] ? ` — environ ${meta[0]}` : ''}.`;
  // Custom copy replaces only the explanatory paragraph(s) below the greeting — the layout, button, reassurance and footer stay identical either
  // way, so there is always a single renderer, never a parallel one.
  const customParagraphs = data.customBody ? data.customBody.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : [];
  const intro = `${org} vous propose de suivre une formation de sensibilisation à la cybersécurité. Elle se fait en ligne, à votre rythme, sans compte à créer.`;
  const action = data.reminder ? 'Reprendre la formation' : 'Commencer la formation';

  // The card: what the course is about and how long it takes. Left out entirely when there is nothing to put in it.
  const card = category || description || meta.length
    ? custom(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F8F7FE" style="background:#F8F7FE;border:1px solid #E7E5F5;border-radius:10px;"><tr><td style="padding:18px 20px;">${
        category ? `<div style="font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#6B6A80;">${esc(category)}</div>` : ''}${
        description ? `<div style="margin-top:${category ? 8 : 0}px;font-size:15px;line-height:24px;color:#475569;">${esc(description)}</div>` : ''}${
        meta.length ? `<div style="margin-top:${category || description ? 12 : 0}px;font-size:14px;line-height:20px;font-weight:600;color:#1E1B4B;">${esc(meta.join('  ·  '))}</div>` : ''}</td></tr></table>`, 24)
    : '';

  const html = emailDocument({
    title: subject,
    preheader,
    logo: data.logoCid ? { cid: data.logoCid, alt: org, kind: 'organization' } : { cid: HUMELY_LOGO_CID, alt: 'Humely', kind: 'humely' },
    blocks: [
      eyebrow(data.reminder ? 'Rappel · Formation à terminer' : 'Nouvelle formation'),
      titleBlock(courseTitle),
      paragraph(greeting, { top: 20 }),
      ...(customParagraphs.length ? customParagraphs.map((p) => paragraph(p, { top: 12 })) : [paragraphHtml(`${strong(org)} vous propose de suivre une formation de sensibilisation à la cybersécurité. Elle se fait en ligne, à votre rythme, sans compte à créer.`, { top: 12 })]),
      card,
      button(action, url),
      fallbackLink(url),
      notice('Comment savoir que cet e-mail est légitime ?', [
        `Cette formation vous a été assignée par ${strong(org)}. Le lien ci-dessus vous est ${strong('personnel')} : ne le transmettez pas.`,
        `Un doute sur ce message ? ${strong('Ne cliquez pas')} et demandez confirmation à votre équipe informatique ou sécurité.`,
      ]),
      ...(portalUrl
        ? [divider(28), paragraphHtml(`Toutes vos formations et vos certificats sont sur <a href="${esc(portalUrl)}" target="_blank" style="color:#6D28D9;text-decoration:underline;">votre espace personnel</a> : indiquez votre adresse, le lien vous est envoyé par e-mail.`, { size: 'small', top: 20 })]
        : []),
    ],
    footer: [`Vous recevez cet e-mail car ${esc(org)} vous a assigné une formation sur Humely.`, 'Aucun suivi de lecture n’est intégré à ce message.'],
  });

  const text = plainText([
    greeting,
    customParagraphs.length ? customParagraphs.join('\n\n') : intro,
    [`Formation : ${courseTitle}`, ...(category ? [`Catégorie : ${category}`] : []), ...(description ? [description] : []), ...(meta.length ? [meta.join(' · ')] : [])],
    ['Pour commencer, ouvrez ce lien :', url],
    ['Comment savoir que cet e-mail est légitime ?', `Cette formation vous a été assignée par ${org}. Le lien est personnel : ne le transmettez pas. Un doute sur ce message ? Ne cliquez pas et demandez confirmation à votre équipe informatique ou sécurité.`],
    portalUrl && `Toutes vos formations et vos certificats sont sur votre espace personnel : ${portalUrl} (indiquez votre adresse, le lien vous est envoyé par e-mail).`,
    `— ${org}, via Humely`,
  ]);

  return { subject, html, text };
}
