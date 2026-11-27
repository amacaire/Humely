// Display model of the Human Risk dashboard — PURE (no React, no fetch), so every sentence and every position the page shows can be tested.
//
// Nothing here computes a score, a threshold, a period or a privacy rule: those stay on the server (api/src/risk). This module only READS what the overview
// returns and decides how to say it — in particular it never invents a second "evolution" figure: the one it quotes is `maturity.change`, the same value for the
// headline, the gauge and the sentence under it.

import { MATURITY_THRESHOLDS, maturityBandOf, type BehaviorCard, type CoverageBlock, type MasteryBand, type MaturityBlock, type RiskPeriodKey } from './risk';

export const PERIOD_DAYS: Record<RiskPeriodKey, number> = { '30d': 30, '90d': 90, '180d': 180, '1y': 365 };
export const PERIOD_LABEL: Record<RiskPeriodKey, string> = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' };

const DAY_MS = 86_400_000;
const MINUS = '−';

/** « +7 », « −3 », « 0 » — a real minus sign, never a hyphen. */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `${MINUS}${Math.abs(n)}` : '0');
const pointsWord = (n: number) => (Math.abs(n) > 1 ? 'points' : 'point');
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** A day (« 2026-11-25 ») or a full timestamp, as a UTC instant. Days are read as UTC so the displayed date never slides with the viewer's time zone. */
export const instantOf = (value: string) => Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value);
export const formatDay = (value: string, long = false) => new Date(instantOf(value)).toLocaleDateString('fr-FR', { day: 'numeric', month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}), timeZone: value.length === 10 ? 'UTC' : undefined });

// ---------------------------------------------------------------------------------------------
// A — where are we
// ---------------------------------------------------------------------------------------------

export type EvolutionReading = {
  /** « En progression » / « Stable » / « En recul » / « Pas encore comparable » (the server's own wording). */
  headline: string;
  /** « +7 points en 90 jours », or why no comparison is possible. */
  detail: string;
  /** Maturity at the start of the window — derived from the SAME change as the headline, so the gauge can show where we came from. Null when not comparable. */
  previous: number | null;
  comparable: boolean;
};

export function evolutionReading(maturity: MaturityBlock, period: RiskPeriodKey): EvolutionReading {
  const window = PERIOD_LABEL[period];
  if (maturity.evolution === 'INSUFFICIENT_DATA' || maturity.change === null) {
    return {
      headline: maturity.evolutionLabel,
      detail: `Comparer sur ${window} demande deux mesures fiables, dont une datant d’au moins ${window}.`,
      previous: null,
      comparable: false,
    };
  }
  const gap = `${signed(maturity.change)} ${pointsWord(maturity.change)} sur ${window}`;
  return {
    headline: maturity.evolutionLabel,
    detail: maturity.evolution === 'STEADY' ? `${gap} : écart trop faible pour parler de progression ou de recul.` : gap,
    previous: maturity.value - maturity.change,
    comparable: true,
  };
}

export type BehaviorHighlights = {
  /** The most advanced of the measured behaviours — only when at least two are measured (one alone has nothing to be compared with). */
  strongest: BehaviorCard | null;
  /** The lowest measured behaviour that is not already « Solide ». */
  toReinforce: BehaviorCard | null;
  /** How many behaviours carry a figure. */
  measuredCount: number;
};

/** Hidden (below the threshold) and unmeasured behaviours carry no figure, so they never take part. Ties keep the model's own order — no ranking is implied. */
export function behaviorHighlights(behaviors: BehaviorCard[] | null | undefined): BehaviorHighlights {
  const measured = (behaviors ?? []).filter((b): b is BehaviorCard & { mastery: number } => b.mastery !== null);
  if (measured.length === 0) return { strongest: null, toReinforce: null, measuredCount: 0 };
  const lowest = measured.reduce((a, b) => (b.mastery < a.mastery ? b : a));
  const highest = measured.reduce((a, b) => (b.mastery > a.mastery ? b : a));
  return {
    strongest: measured.length > 1 && highest.key !== lowest.key ? highest : null,
    toReinforce: lowest.band !== 'SOLID' ? lowest : null,
    measuredCount: measured.length,
  };
}

/** « 12 sur 24 » — or the honest absence of a figure. */
export function measuredText(coverage: Pick<CoverageBlock, 'measured' | 'total' | 'percent'>, minGroupSize: number): string {
  if (coverage.measured === null) return `Moins de ${minGroupSize} personnes mesurées`;
  return `${coverage.measured} sur ${coverage.total}${coverage.percent !== null ? ` (${coverage.percent} %)` : ''}`;
}

/** « il y a 5 min », « aujourd’hui à 14:32 », « le 12 novembre à 09:10 ». */
export function lastUpdateText(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return 'Jamais calculé';
  const at = new Date(iso);
  const minutes = Math.max(0, Math.round((now - at.getTime()) / 60_000));
  if (minutes < 1) return 'À l’instant';
  if (minutes < 60) return `Il y a ${minutes} min`;
  const time = at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (at.toDateString() === new Date(now).toDateString()) return `Aujourd’hui à ${time}`;
  return `Le ${at.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${time}`;
}

// ---------------------------------------------------------------------------------------------
// The evolution chart
// ---------------------------------------------------------------------------------------------

/** Below this many measures a line is visually real but statistically not: it is dashed and said to be fragile. */
export const RELIABLE_POINTS = 5;
/** More than three weeks between two measures is a period WITHOUT a measure: the line is cut there, never drawn as a smooth progression. */
export const GAP_DAYS = 21;

export type ChartPoint = { date: string; value: number; band: MasteryBand; /** 0..1 along the chosen window. */ t: number };
export type ChartEvent = { date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string; t: number };

export type ChartModel = {
  points: ChartPoint[];
  /** Runs of consecutive point indexes; a gap of more than GAP_DAYS starts a new run. */
  runs: number[][];
  hasGap: boolean;
  lowSample: boolean;
  windowStart: string;
  windowEnd: string;
  events: ChartEvent[];
  min: number | null;
  max: number | null;
};

const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * The horizontal axis is the CHOSEN WINDOW (period ending at the latest measure), not « first measure to last »: with three measures in a one-year view the chart
 * shows three measures in a year — and the empty months — instead of stretching them over the whole width. The vertical axis is always 0–100.
 */
export function buildChartModel(
  series: Array<{ date: string; maturity: number | null }>,
  markers: Array<{ date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string }>,
  period: RiskPeriodKey,
): ChartModel {
  const measures = series.filter((p): p is { date: string; maturity: number } => p.maturity !== null).sort((a, b) => instantOf(a.date) - instantOf(b.date));
  const empty: ChartModel = { points: [], runs: [], hasGap: false, lowSample: true, windowStart: '', windowEnd: '', events: [], min: null, max: null };
  if (measures.length === 0) return empty;

  const end = instantOf(measures[measures.length - 1].date);
  const start = end - PERIOD_DAYS[period] * DAY_MS;
  const t = (ms: number) => Math.min(1, Math.max(0, (ms - start) / (end - start)));
  const points: ChartPoint[] = measures.filter((p) => instantOf(p.date) >= start).map((p) => ({ date: p.date, value: p.maturity, band: maturityBandOf(p.maturity), t: t(instantOf(p.date)) }));

  const runs: number[][] = points.length ? [[0]] : [];
  for (let i = 1; i < points.length; i += 1) {
    const gap = (instantOf(points[i].date) - instantOf(points[i - 1].date)) / DAY_MS;
    if (gap > GAP_DAYS) runs.push([i]);
    else runs[runs.length - 1].push(i);
  }

  // Events of the same day and kind are one mark: a campaign wave is not five marks.
  const grouped = new Map<string, ChartEvent>();
  for (const m of markers) {
    const ms = instantOf(m.date);
    if (ms < start || ms > end) continue;
    const key = `${m.date}|${m.type}`;
    const known = grouped.get(key);
    if (known) known.label = `${known.label} · ${m.label}`;
    else grouped.set(key, { date: m.date, type: m.type, label: m.label, t: t(ms) });
  }
  const values = points.map((p) => p.value);
  return {
    points,
    runs,
    hasGap: runs.length > 1,
    lowSample: points.length < RELIABLE_POINTS,
    windowStart: dayString(start),
    windowEnd: dayString(end),
    events: [...grouped.values()].sort((a, b) => a.t - b.t),
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
  };
}

/** The text equivalent of the chart: what a screen reader (or a reader in a hurry) gets instead of the picture. */
export function chartSummary(model: ChartModel): string {
  const n = model.points.length;
  if (n === 0) return 'Aucune mesure sur la période.';
  const last = model.points[n - 1];
  if (n === 1) return `Une seule mesure sur la période : ${last.value} sur 100 le ${formatDay(last.date)}.`;
  const first = model.points[0];
  return `${n} mesures du ${formatDay(first.date)} au ${formatDay(last.date)} : de ${first.value} à ${last.value} sur 100, entre ${model.min} et ${model.max}.`;
}

export function eventsSummary(model: ChartModel): string | null {
  const campaigns = model.events.filter((e) => e.type === 'CAMPAIGN').length;
  const interventions = model.events.filter((e) => e.type === 'INTERVENTION').length;
  const parts = [campaigns ? `${campaigns} ${plural(campaigns, 'jour de campagne', 'jours de campagne')}` : null, interventions ? `${interventions} ${plural(interventions, 'intervention mesurée', 'interventions mesurées')}` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

// ---------------------------------------------------------------------------------------------
// D — how far can the measure be trusted
// ---------------------------------------------------------------------------------------------

/** The one limit every coverage block starts with; it is a limit of the METHOD, shown on its own, not a reason why this reading is fragile. */
const METHOD_LIMIT_PREFIX = 'La mesure repose sur des simulations';

/** Limits that are always true of the method, whatever the data (the server adds the ones that depend on the data). */
export const METHOD_LIMITS: string[] = [
  'La mesure repose sur des simulations et des formations : elle ne rend pas compte d’incidents réels.',
  'Elle décrit des comportements observés pour accompagner, pas un jugement sur des personnes.',
];

export type Improvement = { label: string; href: string };

export type ReliabilityExplanation = {
  level: MaturityBlock['reliability']['level'];
  /** One sentence: why the level is what it is. */
  headline: string;
  /** What, in THIS organisation's data, explains the level. */
  reasons: string[];
  methodLimits: string[];
  improvements: Improvement[];
};

/** What the COVERAGE alone says: who is not measured yet, which behaviours have no figure, and the screens that would fix it. Shared by the dashboard and the action centre. */
export function coverageFindings(coverage: CoverageBlock, minGroupSize: number): { reasons: string[]; improvements: Improvement[] } {
  const reasons: string[] = [];
  const improvements: Improvement[] = [];

  if (coverage.measured !== null && coverage.total > 0 && coverage.percent !== null && coverage.percent < 60) {
    reasons.push(`Seules ${coverage.measured} ${plural(coverage.measured, 'personne', 'personnes')} sur ${coverage.total} ${plural(coverage.measured, 'a été testée', 'ont été testées')} (${coverage.percent} %) : la mesure n’est pas encore représentative de l’ensemble.`);
    improvements.push({ label: 'Tester les personnes pas encore mesurées', href: '/campaigns?create=1' });
  }
  for (const b of coverage.behaviors) {
    if (b.measured === null) reasons.push(`« ${b.label} » repose sur moins de ${minGroupSize} personnes : il n’est pas affiché.`);
    else if (b.measured === 0) {
      reasons.push(b.key === 'learn' ? `« ${b.label} » n’est pas encore mesuré : aucune formation assignée ni terminée sur la période.` : b.key === 'credentials' ? `« ${b.label} » n’est pas encore mesuré : aucune simulation avec fausse page de connexion.` : `« ${b.label} » n’est pas encore mesuré.`);
      improvements.push(b.key === 'learn' ? { label: 'Assigner une formation', href: '/formations' } : { label: b.key === 'credentials' ? 'Lancer une simulation avec fausse page de connexion' : 'Lancer une simulation', href: '/campaigns?create=1' });
    }
  }
  return { reasons, improvements };
}

export function reliabilityExplanation(input: { reliability: MaturityBlock['reliability']; coverage: CoverageBlock; minGroupSize: number }): ReliabilityExplanation {
  const { reliability, coverage, minGroupSize } = input;
  const { reasons, improvements } = coverageFindings(coverage, minGroupSize);
  // What the server says about the data itself (few simulations per person, an old last simulation…), minus the method limit and what is already said above.
  for (const limit of coverage.limits) {
    if (limit.startsWith(METHOD_LIMIT_PREFIX) || limit.startsWith('Moins de 60 %') || limit.startsWith('« ')) continue;
    reasons.push(limit);
  }

  if (reliability.level === 'LOW') {
    improvements.push({ label: 'Programmer des simulations régulières', href: '/programs?create=1' });
  }

  const headline =
    reliability.level === 'HIGH' ? 'Les personnes mesurées ont reçu assez de simulations, variées, étalées dans le temps et récentes : la mesure est solide.'
    : reliability.level === 'MEDIUM' ? 'La mesure est exploitable mais encore à consolider : plus de simulations par personne, de campagnes différentes et de recul la rendraient plus solide.'
    : reliability.level === 'LOW' ? 'La mesure est encore fragile : trop peu de simulations par personne, de campagnes différentes ou de recul dans le temps pour s’y fier seul.'
    : 'Rien n’est encore mesuré.';

  if (reliability.level === 'HIGH' && reasons.length === 0) reasons.push('Aucune limite particulière à signaler sur les données actuelles.');

  // One link per destination.
  const seen = new Set<string>();
  return { level: reliability.level, headline, reasons, methodLimits: METHOD_LIMITS, improvements: improvements.filter((i) => (seen.has(i.href) ? false : (seen.add(i.href), true))) };
}

// ---------------------------------------------------------------------------------------------
// Positions on the 0–100 scale, shared by the gauge, the four bars and the chart so they can never disagree
// ---------------------------------------------------------------------------------------------

export const THRESHOLD_TICKS = [MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid] as const;
export const clampPercent = (value: number) => Math.min(100, Math.max(0, value));
