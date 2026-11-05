// The end-of-season recap e-mail of the Cyber League: "your points, what counted, the collective goal". A PURE module (no Nest/DB)
// so the exact markup can be unit-tested. Same principles as the course e-mail (training/course-invite-email.ts): the
// organisation's own sender identity, a calm tone (no urgency, nothing negative), every link printed in clear, no remote image —
// EXCEPT the optional open-measure pixel, only when the sender explicitly chose it, and then said so in the e-mail itself.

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

const BRAND = '#6d28d9';
const BRAND_SOFT = '#f5f3ff';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const e = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const oneLine = (value: string) => value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();

function safeUrl(url: string): string {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error('Lien du récapitulatif invalide.');
  return url;
}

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

  const p = (html: string, extra = '') => `<p style="margin:0 0 14px;font:15px/1.6 ${FONT};color:${INK};${extra}">${html}</p>`;
  const actionRows = actions.map((a) => `<tr><td style="padding:6px 0;font:14px/1.5 ${FONT};color:${INK};">${e(a.label)}</td><td align="right" style="padding:6px 0;font:600 14px/1.5 ${FONT};color:${INK};">× ${a.count}</td></tr>`).join('');
  const challengeRows = d.teamChallenges.map((c) => `<li style="margin:0 0 4px;">${e(c.title)} — ${c.reached ? '<strong>objectif atteint</strong>' : 'objectif non atteint cette fois'}</li>`).join('');

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:#f8fafc;">
<span style="display:none;max-height:0;overflow:hidden;">${e(headline)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
${d.logoCid ? `<tr><td style="padding:28px 32px 0;"><img src="cid:${e(d.logoCid)}" alt="${e(org)}" height="40" style="display:block;height:40px;width:auto;max-width:220px;border:0;"></td></tr>` : ''}
<tr><td style="padding:${d.logoCid ? '12px' : '28px'} 32px 8px;font:700 13px/1.4 ${FONT};color:${BRAND};letter-spacing:.04em;text-transform:uppercase;">${e(org)} · Cyber League</td></tr>
<tr><td style="padding:8px 32px 0;">
${p(e(greeting))}
<p style="margin:0 0 18px;font:700 20px/1.4 ${FONT};color:${INK};">${e(headline)}</p>
${lines.map((l) => p(e(l))).join('')}
${actions.length > 0 ? `<p style="margin:8px 0 4px;font:700 14px/1.4 ${FONT};color:${INK};">Ce qui a compté</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;margin:0 0 18px;">${actionRows}</table>` : ''}
${collective ? `<div style="margin:0 0 18px;padding:14px 16px;background:${BRAND_SOFT};border-radius:12px;font:14px/1.6 ${FONT};color:${INK};">${e(collective)}</div>` : ''}
${challengeRows ? `<p style="margin:0 0 4px;font:700 14px/1.4 ${FONT};color:${INK};">Défis d’équipe</p><ul style="margin:0 0 18px;padding-left:18px;font:14px/1.6 ${FONT};color:${INK};">${challengeRows}</ul>` : ''}
${p(`La saison de ${e(oneLine(d.nextSeasonLabel))} a commencé : chaque bon réflexe compte, sans pression.`)}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 10px;"><tr><td style="background:${BRAND};border-radius:10px;"><a href="${e(spaceUrl)}" style="display:inline-block;padding:12px 22px;font:600 15px/1 ${FONT};color:#ffffff;text-decoration:none;">Voir mon espace</a></td></tr></table>
<p style="margin:0 0 22px;font:12px/1.5 ${FONT};color:${MUTED};word-break:break-all;">Ou copiez ce lien : ${e(spaceUrl)}</p>
</td></tr>
<tr><td style="padding:16px 32px 26px;border-top:1px solid #e2e8f0;font:12px/1.6 ${FONT};color:${MUTED};">
Ces points récompensent vos bonnes pratiques et ne servent jamais à évaluer ni à sanctionner qui que ce soit. Ce message ne vous demande aucun identifiant ni mot de passe.<br>
${pixelUrl ? 'Ce message contient une image de mesure d’ouverture, utilisée uniquement pour des statistiques globales.<br>' : ''}
Vous ne souhaitez plus recevoir ce récapitulatif ? <a href="${e(unsubscribeUrl)}" style="color:${MUTED};">Se désabonner</a> (${e(unsubscribeUrl)})
</td></tr>
</table></td></tr></table>
${pixelUrl ? `<img src="${e(pixelUrl)}" width="1" height="1" alt="" style="border:0">` : ''}
</body></html>`;

  const text = [
    greeting,
    '',
    headline,
    ...lines,
    '',
    ...(actions.length > 0 ? ['Ce qui a compté :', ...actions.map((a) => `- ${a.label} × ${a.count}`), ''] : []),
    ...(collective ? [collective, ''] : []),
    ...(d.teamChallenges.length > 0 ? ['Défis d’équipe :', ...d.teamChallenges.map((c) => `- ${c.title} — ${c.reached ? 'objectif atteint' : 'objectif non atteint cette fois'}`), ''] : []),
    `La saison de ${oneLine(d.nextSeasonLabel)} a commencé : chaque bon réflexe compte, sans pression.`,
    '',
    `Voir mon espace : ${spaceUrl}`,
    '',
    'Ces points récompensent vos bonnes pratiques et ne servent jamais à évaluer ni à sanctionner qui que ce soit.',
    `Se désabonner : ${unsubscribeUrl}`,
  ].join('\n');

  return { subject, html, text };
}

/** Actions of the month, grouped by kind, most frequent first (counts only: the season points are the one figure shown). */
export function recapActions(counted: { eventType: string }[]): RecapAction[] {
  const n = new Map<string, number>();
  for (const e of counted) if (e.eventType !== 'BADGE_UNLOCKED') n.set(e.eventType, (n.get(e.eventType) ?? 0) + 1);
  return [...n.entries()].map(([type, count]) => ({ label: XP_LABELS[type as XpEventType] ?? type, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
}
