// The end-of-season recap e-mail of the Cyber League: "your points, what counted, the collective goal". A PURE module (no Nest/DB)
// so the exact markup can be unit-tested, built on the shared e-mail design system (common/email-kit). Same principles as the course e-mail (training/course-invite-email.ts): the
// organisation's own sender identity, a calm tone (no urgency, nothing negative), every link printed in clear, no remote image —
// EXCEPT the optional open-measure pixel, only when the sender explicitly chose it, and then said so in the e-mail itself.

import { HUMELY_LOGO_CID, assertSafeUrl, button, callout, custom, divider, emailDocument, esc, eyebrow, fallbackLink, heading, oneLine, paragraph, plainText, rows, title as titleBlock, bulletsHtml } from '../common/email-kit/email-kit';
import { XP_LABELS } from './engine/config';
import type { XpEventType } from './engine/types';

export type RecapAction = { label: string; count: number };

export type LeagueRecapData = {
  orgName: string;
  firstName: string;
  seasonLabel: string;
  nextSeasonLabel: string;
  /** Season points of the month (scoreSeason: weekly quotas and bonuses applied — the same figure as the League). */
  score: number;
  previousScore: number;
  actions: RecapAction[];
  /** Only for a person who takes part in a ranking the organisation shows; private to them. */
  rank: { rank: number; total: number } | null;
  onPodium: boolean;
  title: boolean;
  collective: { percent: number; target: number; reached: boolean } | null;
  teamChallenges: { title: string; reached: boolean }[];
  /** "Mon espace" button (a per-e-mail link that opens the person's space). */
  spaceUrl: string;
  unsubscribeUrl: string;
  /** Present only when the sender chose to measure opens. */
  pixelUrl?: string | null;
  /** Content-ID of the organisation's logo attached inline (organizations/branding.ts), or none: the name only. */
  logoCid?: string | null;
};

const safeUrl = (url: string) => assertSafeUrl(url, 'Lien du récapitulatif invalide.');

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** The headline sentence — never negative: a month with no points is "a new season starts". */
export function recapHeadline(d: Pick<LeagueRecapData, 'score' | 'previousScore' | 'seasonLabel' | 'nextSeasonLabel'>): string {
  if (d.score <= 0) return `Pas encore de points en ${d.seasonLabel} : la saison de ${d.nextSeasonLabel} repart de zéro pour tout le monde.`;
  if (d.previousScore > 0 && d.score > d.previousScore) return `${plural(d.score, 'point', 'points')} en ${d.seasonLabel}, ${d.score - d.previousScore} de plus que le mois précédent.`;
  return `${plural(d.score, 'point', 'points')} en ${d.seasonLabel}. Merci pour vos bons réflexes.`;
}

export function renderLeagueRecapEmail(d: LeagueRecapData): { subject: string; html: string; text: string } {
  const spaceUrl = safeUrl(d.spaceUrl);
  const unsubscribeUrl = safeUrl(d.unsubscribeUrl);
  const pixelUrl = d.pixelUrl ? safeUrl(d.pixelUrl) : null;
  const org = oneLine(d.orgName) || 'Votre organisation';
  const first = oneLine(d.firstName);
  const season = oneLine(d.seasonLabel);
  const subject = `${org} · Cyber League : votre bilan de ${season}`;
  const headline = recapHeadline(d);
  const greeting = first ? `Bonjour ${first},` : 'Bonjour,';
  const actions = d.actions.filter((a) => a.count > 0);

  const lines: string[] = [];
  if (d.title) lines.push(`Vous êtes l’Employé Cyber du Mois de ${season}. Bravo !`);
  else if (d.onPodium && d.rank) lines.push(`Vous terminez sur le podium (${d.rank.rank}e place).`);
  else if (d.rank) lines.push(`Vous terminez ${d.rank.rank}e sur ${d.rank.total} participants (visible par vous seul).`);
  const collective = d.collective
    ? d.collective.reached
      ? `Objectif collectif atteint : ${d.collective.percent} % des collaborateurs ont agi ce mois-ci (objectif ${d.collective.target} %).`
      : `Objectif collectif : ${d.collective.percent} % des collaborateurs ont agi ce mois-ci, pour un objectif de ${d.collective.target} %. Chaque signalement compte.`
    : null;

  const challengeItems = d.teamChallenges.map((c) => `${esc(oneLine(c.title))} — ${c.reached ? '<strong>objectif atteint</strong>' : 'objectif non atteint cette fois'}`);
  const html = emailDocument({
    title: subject,
    preheader: headline,
    logo: d.logoCid ? { cid: d.logoCid, alt: org, kind: 'organization' } : { cid: HUMELY_LOGO_CID, alt: 'Humely', kind: 'humely' },
    blocks: [
      eyebrow(`${org} · Cyber League`),
      titleBlock(`Votre bilan de ${season}`),
      paragraph(greeting, { top: 20 }),
      custom(`<p style="margin:0;font-size:18px;line-height:28px;font-weight:700;color:#1E1B4B;">${esc(headline)}</p>`, 12),
      ...lines.map((l) => paragraph(l, { top: 12 })),
      ...(actions.length > 0 ? [heading('Ce qui a compté'), rows(actions.map((a) => ({ label: a.label, value: `× ${a.count}` })))] : []),
      ...(collective ? [callout(esc(collective))] : []),
      ...(challengeItems.length > 0 ? [heading('Défis d’équipe'), bulletsHtml(challengeItems, 10)] : []),
      paragraph(`La saison de ${oneLine(d.nextSeasonLabel)} a commencé : chaque bon réflexe compte, sans pression.`, { top: 24 }),
      button('Voir mon espace', spaceUrl, 28),
      fallbackLink(spaceUrl, 'Ou copiez ce lien dans votre navigateur :'),
      divider(32),
      paragraph('Ces points récompensent vos bonnes pratiques et ne servent jamais à évaluer ni à sanctionner qui que ce soit. Ce message ne vous demande aucun identifiant ni mot de passe.', { size: 'small', top: 20 }),
    ],
    footer: [
      pixelUrl ? 'Ce message contient une image de mesure d’ouverture, utilisée uniquement pour des statistiques globales.' : 'Aucun suivi de lecture n’est intégré à ce message.',
      `Vous ne souhaitez plus recevoir ce récapitulatif ? <a href="${esc(unsubscribeUrl)}" style="color:#6B6A80;text-decoration:underline;">Se désabonner</a> (<span style="word-break:break-all;">${esc(unsubscribeUrl)}</span>)`,
    ],
  }).replace('</body>', `${pixelUrl ? `<img src="${esc(pixelUrl)}" width="1" height="1" alt="" style="border:0">\n` : ''}</body>`);

  const text = plainText([
    greeting,
    [headline, ...lines],
    actions.length > 0 && ['Ce qui a compté :', ...actions.map((a) => `- ${a.label} × ${a.count}`)],
    collective,
    d.teamChallenges.length > 0 && ['Défis d’équipe :', ...d.teamChallenges.map((c) => `- ${c.title} — ${c.reached ? 'objectif atteint' : 'objectif non atteint cette fois'}`)],
    `La saison de ${oneLine(d.nextSeasonLabel)} a commencé : chaque bon réflexe compte, sans pression.`,
    `Voir mon espace : ${spaceUrl}`,
    ['Ces points récompensent vos bonnes pratiques et ne servent jamais à évaluer ni à sanctionner qui que ce soit.', `Se désabonner : ${unsubscribeUrl}`],
  ]);

  return { subject, html, text };
}

/** Actions of the month, grouped by kind, most frequent first (counts only: the season points are the one figure shown). */
export function recapActions(counted: { eventType: string }[]): RecapAction[] {
  const n = new Map<string, number>();
  for (const e of counted) if (e.eventType !== 'BADGE_UNLOCKED') n.set(e.eventType, (n.get(e.eventType) ?? 0) + 1);
  return [...n.entries()].map(([type, count]) => ({ label: XP_LABELS[type as XpEventType] ?? type, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
}
