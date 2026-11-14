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
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const when = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const sentOf = (c: AttentionCampaign) => `${c.sent} e-mail${c.sent > 1 ? 's' : ''} envoyé${c.sent > 1 ? 's' : ''} sur ${c.recipients}`;

/**
 * What needs the administrator's attention RIGHT NOW, computed only from facts already in the product (campaign states and real
 * employee reports). Nothing is invented, and an empty list means "nothing to do". Ordered by urgency.
 */
export function buildAttention(facts: AttentionFacts | null | undefined, now = new Date()): AttentionItem[] {
  const out: AttentionItem[] = [];
  const c = facts?.campaigns ?? null;

  if (c && c.failed.count) out.push({ id: 'failed', tone: 'alert', title: plural(c.failed.count, 'campagne en échec', 'campagnes en échec'), detail: c.failed.names.join(' · '), href: '/campaigns', cta: 'Voir' });

  // Only what still waits for a verdict — a report already qualified (phishing, spam, legitimate) is dealt with, however recent;
  // one still unqualified after a week is precisely the one not to forget.
  const reports = facts?.realReportsToQualify;
  if (reports && reports.count) {
    const oldestDays = reports.oldestAt ? Math.floor((now.getTime() - new Date(reports.oldestAt).getTime()) / DAY) : 0;
    const since = oldestDays >= 1 ? ` Le plus ancien attend depuis ${plural(oldestDays, 'jour', 'jours')}.` : '';
    out.push({ id: 'real-reports', tone: 'alert', title: plural(reports.count, 'signalement réel à examiner', 'signalements réels à examiner'), detail: `Reçus via le bouton « Signaler », pas encore qualifiés : menaces potentiellement réelles.${since}`, href: '/phishing-reports', cta: 'Examiner' });
  }
  if (!c) return out;

  // "Reprendre" opens the paused campaign itself, where the resume button is — one item per campaign, like the sending ones.
  for (const p of c.paused.top) out.push({ id: `paused-${p.id}`, tone: 'warn', title: `« ${p.name} » est en pause`, detail: `${sentOf(p)} avant la pause`, href: `/campaigns/${p.id}`, cta: 'Reprendre' });
  if (c.paused.count > c.paused.top.length) out.push({ id: 'paused-more', tone: 'warn', title: plural(c.paused.count - c.paused.top.length, 'autre campagne en pause', 'autres campagnes en pause'), href: '/campaigns', cta: 'Voir' });

  for (const r of c.sending) {
    const progress = r.recipients > 0 ? Math.min(100, Math.round((r.sent / r.recipients) * 100)) : 0;
    out.push({ id: `run-${r.id}`, tone: 'info', title: `« ${r.name} » est en cours d’envoi`, detail: sentOf(r), href: `/campaigns/${r.id}`, cta: 'Suivre', progress });
  }

  if (c.nextScheduled) out.push({ id: `sched-${c.nextScheduled.id}`, tone: 'info', title: `Prochaine campagne : « ${c.nextScheduled.name} »`, detail: `Prévue ${when.format(new Date(c.nextScheduled.scheduledAt))}`, href: `/campaigns/${c.nextScheduled.id}`, cta: 'Voir' });

  if (c.drafts && !c.activeOrScheduled) out.push({ id: 'drafts', tone: 'info', title: plural(c.drafts, 'brouillon prêt à lancer', 'brouillons prêts à lancer'), detail: 'Aucune campagne n’est en cours ni planifiée.', href: '/campaigns', cta: 'Lancer' });

  return out;
}

export const PERIODS = [
  { id: '7d', label: '7 jours', vs: 'les 7 jours précédents' },
  { id: '30d', label: '30 jours', vs: 'les 30 jours précédents' },
  { id: '90d', label: '90 jours', vs: 'les 90 jours précédents' },
] as const;
export type PeriodId = (typeof PERIODS)[number]['id'];

// --- How people reacted to the simulated e-mails: one vocabulary shared by every chart of the dashboard. ---

/** Colours are the fixed status palette (good / neutral / warning / critical); each is always paired with a label, never alone. */
export const REACTION_GROUPS = [
  // Each send in ONE group, by its final reaction — so the labels say where a group stops ("sans saisir", "sans signaler"):
  // otherwise "Ont cliqué 9 %" here would seem to contradict "13 % ont cliqué" in the hero, which counts every step reached.
  { id: 'reported', label: 'Ont signalé avant de cliquer', hint: 'Le signalement précède tout clic ou saisie', color: 'var(--reaction-reported)', keys: ['REPORTED'] },
  { id: 'passive', label: 'N’ont pas donné suite', hint: 'Message ignoré ou seulement ouvert', color: 'var(--reaction-passive)', keys: ['IGNORED', 'OPENED_ONLY'] },
  { id: 'clicked', label: 'Ont cliqué, sans saisir', hint: 'Un signalement ultérieur est compté ici', color: 'var(--reaction-clicked)', keys: ['CLICKED_OR_VISITED'] },
  { id: 'submitted', label: 'Ont saisi leur mot de passe', hint: 'Même s’ils ont signalé ensuite', color: 'var(--reaction-submitted)', keys: ['SUBMITTED'] },
] as const;
export type ReactionId = (typeof REACTION_GROUPS)[number]['id'];

export type BehaviorBreakdown = Record<string, number>;
export type ReactionSummary = { total: number; groups: Array<{ id: ReactionId; count: number; percent: number }> };

/** What a square of the reaction chart is worth, said plainly: a person only when there were exactly 100 sends. */
export function waffleCaption(total: number): string {
  if (total === 100) return 'Sur 100 destinataires, chaque case représente une personne.';
  return `${total} envoi${total > 1 ? 's' : ''} sur la période, ramené${total > 1 ? 's' : ''} à 100 cases : chaque case vaut 1 %.`;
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
  { level: 'FRAGILE', from: 0, to: 40, label: 'Fragile', tint: 'var(--tint-fragile)' },
  { level: 'TO_REINFORCE', from: 40, to: 75, label: 'À renforcer', tint: 'var(--tint-reinforce)' },
  { level: 'SOLID', from: 75, to: 100, label: 'Solide', tint: 'var(--tint-solid)' },
] as const satisfies ReadonlyArray<{ level: ScoreLevel; from: number; to: number; label: string; tint: string }>;

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 75) return 'SOLID';
  if (score >= 40) return 'TO_REINFORCE';
  return 'FRAGILE';
}
export const scoreLabel = (score: number) => SCORE_BANDS.find((b) => b.level === scoreLevel(score))!.label;

export type Verdict = { level: ScoreLevel; headline: string; sentence: string; facts: string[] };

const VERDICT_TEXT: Record<ScoreLevel, { headline: string; sentence: string }> = {
  SOLID: { headline: 'Vigilance solide', sentence: 'Vos équipes résistent bien aux faux messages.' },
  TO_REINFORCE: { headline: 'Vigilance à renforcer', sentence: 'Une partie des équipes se laisse encore piéger.' },
  FRAGILE: { headline: 'Vigilance fragile', sentence: 'Vos équipes se laissent piéger trop souvent.' },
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
  if (points === 0) return ' (stable)';
  return ` (${points > 0 ? '+' : '−'}${Math.abs(points)} pt${Math.abs(points) > 1 ? 's' : ''})`;
}

/** Plain-language reading of the score. Only restates measured figures, never invents one. The facts are the Reports page's
 * rates — the compromise rate and the reporting rate in particular — not the reaction chart's exclusive groups: someone who
 * entered their password and then reported the message counts among those who entered it (the chart files them under
 * "reported", which hid compromised accounts from this sentence). Each says how it moved since the previous period. */
export function buildVerdict(score: number, rates: PeriodRates | null): Verdict {
  const level = scoreLevel(score);
  const pct = (rate: number) => Math.round(rate * 100);
  const facts = rates && rates.sent > 0 ? [
    `${pct(rates.submissionRate)} % ont saisi leur mot de passe${pointsDelta(rates.deltas?.submissionRate)}`,
    `${pct(rates.clickRate)} % ont cliqué${pointsDelta(rates.deltas?.clickRate)}`,
    `${pct(rates.reportRate)} % ont signalé le message${pointsDelta(rates.deltas?.reportRate)}`,
  ] : [];
  return { level, ...VERDICT_TEXT[level], facts };
}

/** "64 %" from a 0–1 share; an em dash when there is nothing to divide. */
export const percent = (share: number | null) => (share === null ? '—' : `${Math.round(share * 100)} %`);

export type TrendPhrase = { direction: 'up' | 'down' | 'flat' | 'none'; text: string };

/** Compares with the previous period only if that period actually had completed campaigns (otherwise a "+40" from nothing would mislead). */
export function trendPhrase(delta: number, hadPreviousPeriod: boolean, vs: string): TrendPhrase {
  if (!hadPreviousPeriod) return { direction: 'none', text: 'Première mesure : pas encore de période de comparaison' };
  const points = Math.abs(Math.round(delta));
  if (points === 0) return { direction: 'flat', text: `Stable vs ${vs}` };
  return { direction: delta > 0 ? 'up' : 'down', text: `${delta > 0 ? 'En hausse' : 'En baisse'} de ${points} pt${points > 1 ? 's' : ''} vs ${vs}` };
}

// --- Campaigns whose results are not final yet (api/src/reports/measurement.ts): outside every figure, always said. ---

export type PendingCampaign = { campaignId: string; name: string; status: string; measuredAt: string | null };

const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** "« Colis » : résultats définitifs le 30 octobre" / "en cours d’envoi" — one clause per campaign, at most two named. */
/** One sentence, whatever the number of campaigns: how many are being measured and when the first final results arrive (the
 * campaigns themselves are listed, with their own date, under "Dernières campagnes"). */
export function pendingSummary(pending: PendingCampaign[]): string {
  if (pending.length === 1) {
    const [p] = pending;
    return `« ${p.name} » est en cours de mesure, hors score : ${p.measuredAt ? `résultats définitifs le ${shortDay.format(new Date(p.measuredAt))}` : p.status === 'PAUSED' ? 'campagne en pause' : 'envoi en cours'}.`;
  }
  const first = pending.map((p) => p.measuredAt).filter((d): d is string => Boolean(d)).sort()[0];
  const sending = pending.filter((p) => !p.measuredAt).length;
  const when = first ? ` : premiers résultats définitifs le ${shortDay.format(new Date(first))}` : '';
  const still = sending > 0 ? ` (dont ${sending} encore en cours d’envoi ou en pause)` : '';
  return `${pending.length} campagnes en cours de mesure, hors score${when}${still}.`;
}

/** Why a campaign's figures wait: every recipient who has not reacted YET would count as having ignored the message. */
export const measuringReason = (observationDays: number) => `Le score attend la fin de la fenêtre d’observation (${observationDays} jours après le dernier envoi) : avant, chaque personne qui n’a pas encore réagi compterait comme ayant ignoré le message, et le score paraîtrait meilleur qu’il ne l’est.`;
