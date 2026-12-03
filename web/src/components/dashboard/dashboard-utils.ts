import { tr, tx } from '../../lib/i18n';
import { formatDateIn, withPercent } from '../../lib/format-locale';

/** A campaign as "À faire" names it — `sent`/`recipients` counted by the API (on the reader's people when scoped). */
export type AttentionCampaign = { id: string; name: string; sent: number; recipients: number };

/** "À faire maintenant", already counted by the API (api/src/dashboard/dashboard.repository.ts): never the whole campaign
 * list, course list or report list downloaded to derive five lines. A part is null when the reader may not see it. */
export type AttentionFacts = {
  campaigns: {
    failed: { count: number; names: string[] };
    paused: { count: number; top: AttentionCampaign[] };
    sending: AttentionCampaign[];
    nextScheduled: { id: string; name: string; scheduledAt: string } | null;
    drafts: number;
    activeOrScheduled: boolean;
    nothingStarted: boolean;
  } | null;
  realReportsToQualify: { count: number; oldestAt: string | null } | null;
};

export type AttentionItem = {
  id: string;
  tone: 'alert' | 'warn' | 'info';
  title: string;
  detail?: string;
  href: string;
  cta: string;
  /** 0–100, only for a sending campaign. */
  progress?: number;
};

const DAY = 86_400_000;
const sentOf = (c: AttentionCampaign) => tr('{sent, plural, one {{sent} e-mail envoyé} other {{sent} e-mails envoyés}} sur {recipients}', { sent: c.sent, recipients: c.recipients });

/**
 * What needs the administrator's attention RIGHT NOW, computed only from facts already in the product (campaign states and real
 * employee reports). Nothing is invented, and an empty list means "nothing to do". Ordered by urgency.
 */
export function buildAttention(facts: AttentionFacts | null | undefined, now = new Date()): AttentionItem[] {
  const out: AttentionItem[] = [];
  const c = facts?.campaigns ?? null;

  if (c && c.failed.count) out.push({ id: 'failed', tone: 'alert', title: tr('{count, plural, one {{count} campagne en échec} other {{count} campagnes en échec}}', { count: c.failed.count }), detail: c.failed.names.join(' · '), href: '/campaigns', cta: tr('Voir') });

  // Only what still waits for a verdict — a report already qualified (phishing, spam, legitimate) is dealt with, however recent;
  // one still unqualified after a week is precisely the one not to forget.
  const reports = facts?.realReportsToQualify;
  if (reports && reports.count) {
    const oldestDays = reports.oldestAt ? Math.floor((now.getTime() - new Date(reports.oldestAt).getTime()) / DAY) : 0;
    const since = oldestDays >= 1 ? ` ${tr('Le plus ancien attend depuis {days, plural, one {{days} jour} other {{days} jours}}.', { days: oldestDays })}` : '';
    out.push({ id: 'real-reports', tone: 'alert', title: tr('{count, plural, one {{count} signalement réel à examiner} other {{count} signalements réels à examiner}}', { count: reports.count }), detail: `${tr('Reçus via le bouton « Signaler », pas encore qualifiés : menaces potentiellement réelles.')}${since}`, href: '/phishing-reports', cta: tr('Examiner') });
  }
  if (!c) return out;

  // "Reprendre" opens the paused campaign itself, where the resume button is — one item per campaign, like the sending ones.
  for (const p of c.paused.top) out.push({ id: `paused-${p.id}`, tone: 'warn', title: tr('« {name} » est en pause', { name: p.name }), detail: tr('{progress} avant la pause', { progress: sentOf(p) }), href: `/campaigns/${p.id}`, cta: tr('Reprendre') });
  if (c.paused.count > c.paused.top.length) out.push({ id: 'paused-more', tone: 'warn', title: tr('{count, plural, one {{count} autre campagne en pause} other {{count} autres campagnes en pause}}', { count: c.paused.count - c.paused.top.length }), href: '/campaigns', cta: tr('Voir') });

  for (const r of c.sending) {
    const progress = r.recipients > 0 ? Math.min(100, Math.round((r.sent / r.recipients) * 100)) : 0;
    out.push({ id: `run-${r.id}`, tone: 'info', title: tr('« {name} » est en cours d’envoi', { name: r.name }), detail: sentOf(r), href: `/campaigns/${r.id}`, cta: tr('Suivre'), progress });
  }

  if (c.nextScheduled) out.push({ id: `sched-${c.nextScheduled.id}`, tone: 'info', title: tr('Prochaine campagne : « {name} »', { name: c.nextScheduled.name }), detail: tr('Prévue {when}', { when: formatDateIn(new Date(c.nextScheduled.scheduledAt), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }), href: `/campaigns/${c.nextScheduled.id}`, cta: tr('Voir') });

  if (c.drafts && !c.activeOrScheduled) out.push({ id: 'drafts', tone: 'info', title: tr('{count, plural, one {{count} brouillon prêt à lancer} other {{count} brouillons prêts à lancer}}', { count: c.drafts }), detail: tr('Aucune campagne n’est en cours ni planifiée.'), href: '/campaigns', cta: tr('Lancer') });

  return out;
}

export const PERIODS = [
  { id: '7d', label: tx('7 jours'), vs: tx('les 7 jours précédents') },
  { id: '30d', label: tx('30 jours'), vs: tx('les 30 jours précédents') },
  { id: '90d', label: tx('90 jours'), vs: tx('les 90 jours précédents') },
] as const;
export type PeriodId = (typeof PERIODS)[number]['id'];

// --- How people reacted to the simulated e-mails: one vocabulary shared by every chart of the dashboard. ---

/** Colours are the fixed status palette (good / neutral / warning / critical); each is always paired with a label, never alone. */
export const REACTION_GROUPS = [
  // Each send in ONE group, by its final reaction — so the labels say where a group stops ("sans saisir", "sans signaler"):
  // otherwise "Ont cliqué 9 %" here would seem to contradict "13 % ont cliqué" in the hero, which counts every step reached.
  { id: 'reported', label: tx('Ont signalé avant de cliquer'), hint: tx('Le signalement précède tout clic ou saisie'), color: 'var(--reaction-reported)', keys: ['REPORTED'] },
  { id: 'passive', label: tx('N’ont pas donné suite'), hint: tx('Message ignoré ou seulement ouvert'), color: 'var(--reaction-passive)', keys: ['IGNORED', 'OPENED_ONLY'] },
  { id: 'clicked', label: tx('Ont cliqué, sans saisir'), hint: tx('Un signalement ultérieur est compté ici'), color: 'var(--reaction-clicked)', keys: ['CLICKED_OR_VISITED'] },
  { id: 'submitted', label: tx('Ont saisi leur mot de passe'), hint: tx('Même s’ils ont signalé ensuite'), color: 'var(--reaction-submitted)', keys: ['SUBMITTED'] },
] as const;
export type ReactionId = (typeof REACTION_GROUPS)[number]['id'];

export type BehaviorBreakdown = Record<string, number>;
export type ReactionSummary = { total: number; groups: Array<{ id: ReactionId; count: number; percent: number }> };

/** What a square of the reaction chart is worth, said plainly: a person only when there were exactly 100 sends. */
export function waffleCaption(total: number): string {
  if (total === 100) return tr('Sur 100 destinataires, chaque case représente une personne.');
  return tr('{total, plural, one {{total} envoi sur la période, ramené à 100 cases : chaque case vaut 1 %.} other {{total} envois sur la période, ramenés à 100 cases : chaque case vaut 1 %.}}', { total });
}

/** Largest-remainder rounding: the parts always add up to exactly 100 (or all 0 when there is nothing to split). */
export function allocateHundred(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((c) => (c / total) * 100);
  const floors = exact.map(Math.floor);
  let missing = 100 - floors.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((value, index) => ({ index, remainder: value - floors[index] })).sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (missing <= 0) break;
    floors[index] += 1;
    missing -= 1;
  }
  return floors;
}

export function summarizeReactions(breakdown: BehaviorBreakdown | null | undefined): ReactionSummary {
  const counts = REACTION_GROUPS.map((g) => g.keys.reduce((sum, key) => sum + (breakdown?.[key] ?? 0), 0));
  const percents = allocateHundred(counts);
  return { total: counts.reduce((a, b) => a + b, 0), groups: REACTION_GROUPS.map((g, i) => ({ id: g.id, count: counts[i], percent: percents[i] })) };
}

// --- The one score of the page: the awareness score, higher is better. ---

export type ScoreLevel = 'SOLID' | 'TO_REINFORCE' | 'FRAGILE';
export const SCORE_BANDS = [
  { level: 'FRAGILE', from: 0, to: 40, label: tx('Fragile'), tint: 'var(--tint-fragile)' },
  { level: 'TO_REINFORCE', from: 40, to: 75, label: tx('À renforcer'), tint: 'var(--tint-reinforce)' },
  { level: 'SOLID', from: 75, to: 100, label: tx('Solide'), tint: 'var(--tint-solid)' },
] as const satisfies ReadonlyArray<{ level: ScoreLevel; from: number; to: number; label: string; tint: string }>;

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 75) return 'SOLID';
  if (score >= 40) return 'TO_REINFORCE';
  return 'FRAGILE';
}
export const scoreLabel = (score: number) => tr(SCORE_BANDS.find((b) => b.level === scoreLevel(score))!.label);

export type Verdict = { level: ScoreLevel; headline: string; sentence: string; facts: string[] };

const VERDICT_TEXT: Record<ScoreLevel, { headline: string; sentence: string }> = {
  SOLID: { headline: tx('Vigilance solide'), sentence: tx('Vos équipes résistent bien aux faux messages.') },
  TO_REINFORCE: { headline: tx('Vigilance à renforcer'), sentence: tx('Une partie des équipes se laisse encore piéger.') },
  FRAGILE: { headline: tx('Vigilance fragile'), sentence: tx('Vos équipes se laissent piéger trop souvent.') },
};

/** The period's rates, 0–1 — the Reports page's own (each person counted in every step they reached). `deltas`: their change
 * vs the previous period in 0–1 units, null without a period to compare with. */
export type PeriodRates = {
  sent: number; submissionRate: number; clickRate: number; reportRate: number;
  deltas?: { submissionRate: number | null; clickRate: number | null; reportRate: number | null };
};

/** " (+3 pts)", " (stable)" — empty without a comparison. */
export function pointsDelta(delta: number | null | undefined): string {
  if (delta === null || delta === undefined) return '';
  const points = Math.round(delta * 100);
  if (points === 0) return ` (${tr('stable')})`;
  return ` (${points > 0 ? '+' : '−'}${tr('{points, plural, one {{points} pt} other {{points} pts}}', { points: Math.abs(points) })})`;
}

/** Plain-language reading of the score. Only restates measured figures, never invents one. The facts are the Reports page's
 * rates — the compromise rate and the reporting rate in particular — not the reaction chart's exclusive groups: someone who
 * entered their password and then reported the message counts among those who entered it (the chart files them under
 * "reported", which hid compromised accounts from this sentence). Each says how it moved since the previous period. */
export function buildVerdict(score: number, rates: PeriodRates | null): Verdict {
  const level = scoreLevel(score);
  const pct = (rate: number) => Math.round(rate * 100);
  const facts = rates && rates.sent > 0 ? [
    tr('{rate} % ont saisi leur mot de passe{delta}', { rate: pct(rates.submissionRate), delta: pointsDelta(rates.deltas?.submissionRate) }),
    tr('{rate} % ont cliqué{delta}', { rate: pct(rates.clickRate), delta: pointsDelta(rates.deltas?.clickRate) }),
    tr('{rate} % ont signalé le message{delta}', { rate: pct(rates.reportRate), delta: pointsDelta(rates.deltas?.reportRate) }),
  ] : [];
  return { level, headline: tr(VERDICT_TEXT[level].headline), sentence: tr(VERDICT_TEXT[level].sentence), facts };
}

/** "64 %" from a 0–1 share; an em dash when there is nothing to divide. */
export const percent = (share: number | null) => (share === null ? '—' : withPercent(Math.round(share * 100)));

export type TrendPhrase = { direction: 'up' | 'down' | 'flat' | 'none'; text: string };

/** Compares with the previous period only if that period actually had completed campaigns (otherwise a "+40" from nothing would mislead). */
export function trendPhrase(delta: number, hadPreviousPeriod: boolean, vs: string): TrendPhrase {
  if (!hadPreviousPeriod) return { direction: 'none', text: tr('Première mesure : pas encore de période de comparaison') };
  const points = Math.abs(Math.round(delta));
  if (points === 0) return { direction: 'flat', text: tr('Stable vs {period}', { period: vs }) };
  return { direction: delta > 0 ? 'up' : 'down', text: delta > 0
    ? tr('{points, plural, one {En hausse de {points} pt vs {period}} other {En hausse de {points} pts vs {period}}}', { points, period: vs })
    : tr('{points, plural, one {En baisse de {points} pt vs {period}} other {En baisse de {points} pts vs {period}}}', { points, period: vs }) };
}

// --- Campaigns whose results are not final yet (api/src/reports/measurement.ts): outside every figure, always said. ---

export type PendingCampaign = { campaignId: string; name: string; status: string; measuredAt: string | null };

const shortDay = (iso: string) => formatDateIn(new Date(iso), { day: 'numeric', month: 'long' });

/** "« Colis » : résultats définitifs le 30 octobre" / "en cours d’envoi" — one clause per campaign, at most two named. */
/** One sentence, whatever the number of campaigns: how many are being measured and when the first final results arrive (the
 * campaigns themselves are listed, with their own date, under "Dernières campagnes"). */
export function pendingSummary(pending: PendingCampaign[]): string {
  if (pending.length === 1) {
    const [p] = pending;
    const state = p.measuredAt ? tr('résultats définitifs le {date}', { date: shortDay(p.measuredAt) }) : p.status === 'PAUSED' ? tr('campagne en pause') : tr('envoi en cours');
    return tr('« {name} » est en cours de mesure, hors score : {state}.', { name: p.name, state });
  }
  const first = pending.map((p) => p.measuredAt).filter((d): d is string => Boolean(d)).sort()[0];
  const sending = pending.filter((p) => !p.measuredAt).length;
  const vars = { count: pending.length, sending, date: first ? shortDay(first) : '' };
  if (first && sending > 0) return tr('{count} campagnes en cours de mesure, hors score : premiers résultats définitifs le {date} (dont {sending} encore en cours d’envoi ou en pause).', vars);
  if (first) return tr('{count} campagnes en cours de mesure, hors score : premiers résultats définitifs le {date}.', vars);
  if (sending > 0) return tr('{count} campagnes en cours de mesure, hors score (dont {sending} encore en cours d’envoi ou en pause).', vars);
  return tr('{count} campagnes en cours de mesure, hors score.', vars);
}

/** Why a campaign's figures wait: every recipient who has not reacted YET would count as having ignored the message. */
export const measuringReason = (observationDays: number) => tr('Le score attend la fin de la fenêtre d’observation ({days} jours après le dernier envoi) : avant, chaque personne qui n’a pas encore réagi compterait comme ayant ignoré le message, et le score paraîtrait meilleur qu’il ne l’est.', { days: observationDays });

// --- Reading a change: is it good news? The direction of an arrow never says it — the polarity of the figure does. ---

export type Judgement = 'better' | 'worse' | 'same';

/** A rise of the vigilance score, of the reporting rate, of coverage or of training completion is good; a rise of the click rate or of
 * the password-entry rate is bad. `higherIsBetter` says which one this figure is; `points` is the change in points (any sign). */
export function judgeChange(points: number, higherIsBetter: boolean): Judgement {
  const rounded = Math.round(points);
  if (rounded === 0) return 'same';
  return (rounded > 0) === higherIsBetter ? 'better' : 'worse';
}

/** One of the three behaviours behind the vigilance score: the Reports page's own rate (each person counted in every step reached) and its change in
 * points since the previous period (null without a period to compare with). */
export type BehaviorFact = { id: 'submitted' | 'clicked' | 'reported'; percent: number; points: number | null; judgement: Judgement | null; higherIsBetter: boolean };

export function behaviorFacts(rates: PeriodRates | null): BehaviorFact[] {
  if (!rates || rates.sent <= 0) return [];
  const fact = (id: BehaviorFact['id'], rate: number, delta: number | null | undefined, higherIsBetter: boolean): BehaviorFact => {
    const points = delta === null || delta === undefined ? null : Math.round(delta * 100);
    return { id, percent: Math.round(rate * 100), points, judgement: points === null ? null : judgeChange(points, higherIsBetter), higherIsBetter };
  };
  return [
    fact('submitted', rates.submissionRate, rates.deltas?.submissionRate, false),
    fact('clicked', rates.clickRate, rates.deltas?.clickRate, false),
    fact('reported', rates.reportRate, rates.deltas?.reportRate, true),
  ];
}

// --- What to do next: the API's own advice (never invented), plus coverage when most people were never tested. ---

export type Recommendation = { id: 'click' | 'report' | 'healthy' | 'coverage' | 'other'; headline: string; action: string | null; href: string | null; cta: string | null };

/** Over half of the active collaborators never received a simulation: the one recommendation the page derives itself, from the coverage figures it already shows. */
export const LOW_COVERAGE = 0.5;
export function coverageGap(coverage: { population: number; tested: number; rate: number | null }): number {
  if (coverage.population <= 0 || coverage.rate === null || coverage.rate >= LOW_COVERAGE) return 0;
  return Math.max(0, coverage.population - coverage.tested);
}

const ADVICE: Array<{ prefix: string; id: Recommendation['id']; href: string | null; cta: string | null }> = [
  { prefix: 'Votre taux de clic', id: 'click', href: '/campaigns?create=1', cta: tx('Nouvelle campagne') },
  { prefix: 'Peu d’employés signalent', id: 'report', href: '/formations', cta: tx('Voir les formations') },
  { prefix: 'Vos indicateurs sont sains', id: 'healthy', href: null, cta: null },
];

/** At most two: the API's advice first (it comes from the period's rates), then coverage. A sentence is split into what is observed and what to do. */
export function buildRecommendations(advice: string[] | undefined, coverage: { population: number; tested: number; rate: number | null }, max = 2): Recommendation[] {
  const out: Recommendation[] = [];
  for (const text of advice ?? []) {
    const known = ADVICE.find((a) => text.startsWith(a.prefix));
    const cut = text.indexOf('. ');
    out.push({ id: known?.id ?? 'other', headline: cut > 0 ? text.slice(0, cut + 1) : text, action: cut > 0 ? text.slice(cut + 2) : null, href: known?.href ?? null, cta: known?.cta ? tr(known.cta) : null });
  }
  const gap = coverageGap(coverage);
  // A healthy verdict never crowds out a real gap.
  const list = gap > 0 ? out.filter((r) => r.id !== 'healthy') : out;
  if (gap > 0) {
    return [...list.slice(0, max - 1), { id: 'coverage' as const, headline: tr('{count, plural, one {{count} collaborateur sur {population} n’a reçu aucune simulation sur les {days} derniers jours.} other {{count} collaborateurs sur {population} n’ont reçu aucune simulation sur les {days} derniers jours.}}', { count: gap, population: coverage.population, days: 90 }), action: tr('Incluez-les dans votre prochaine campagne.'), href: '/campaigns?create=1', cta: tr('Planifier une campagne') }];
  }
  return list.slice(0, max);
}
