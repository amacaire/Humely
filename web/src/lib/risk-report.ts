// Display model of the individual REPORT (« bilan comportemental ») — PURE (no React, no fetch), so every sentence, grouping and scale can be tested.
//
// Nothing here computes an index, a band, a factor, a threshold or a reliability: the server did. This module only READS what the evaluation holds and decides how
// to say it — what works, what to strengthen, which facts belong to which behaviour, how the factors compare on one common scale, how the readings before and after a
// training line up. It never turns a correlation into a cause and never invents a figure.

import type { BehaviorKey, EmployeeProfile, ProfileBehavior, Recommendation } from './risk';

// ---------------------------------------------------------------------------------------------
// The behavioural report: what works / what to strengthen
// ---------------------------------------------------------------------------------------------

const ORDER_WEAK_FIRST = (a: ProfileBehavior, b: ProfileBehavior) => (a.mastery ?? 101) - (b.mastery ?? 101);

export type BehaviorGroups = {
  /** « Solide »: what already works. */
  works: ProfileBehavior[];
  /** « À renforcer » then « À pratiquer », weakest first inside each: the axes of progress. */
  toStrengthen: ProfileBehavior[];
  /** Nothing observed yet: neither good nor bad. */
  notMeasured: ProfileBehavior[];
  /** The one to start with: the server's own choice (`workOn`). */
  first: ProfileBehavior | null;
};

export function groupBehaviors(behaviors: ProfileBehavior[] | null | undefined, workOnKey: BehaviorKey | null | undefined): BehaviorGroups {
  const all = behaviors ?? [];
  const reinforce = all.filter((b) => b.band === 'REINFORCE').sort(ORDER_WEAK_FIRST);
  const practice = all.filter((b) => b.band === 'PRACTICE').sort(ORDER_WEAK_FIRST);
  const toStrengthen = [...reinforce, ...practice];
  return {
    works: all.filter((b) => b.band === 'SOLID').sort((a, b) => (b.mastery ?? 0) - (a.mastery ?? 0)),
    toStrengthen,
    notMeasured: all.filter((b) => b.band === 'NOT_MEASURED'),
    first: (workOnKey ? toStrengthen.find((b) => b.key === workOnKey) : null) ?? toStrengthen[0] ?? null,
  };
}

export type Sign = { key: string; label: string; detail: string | null };

type ProfileSignals = Pick<EmployeeProfile, 'current' | 'positiveSignals' | 'interventions'>;

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
const MINUS = '−';

/** The index went DOWN over the compared window: favourable, whatever the word chosen for the movement (a small gap is « stable » yet still lower). */
export function indexTrendSign(current: EmployeeProfile['current']): { favourable: boolean; sign: Sign } | null {
  if (!current || current.score === null || current.trendChange === null || current.previousScore === null || current.trendWindowDays === null || current.trendChange === 0) return null;
  const down = current.trendChange < 0;
  return {
    favourable: down,
    sign: {
      key: 'index',
      label: down ? 'L’indice a baissé' : 'L’indice a augmenté',
      detail: `${current.previousScore} → ${current.score} en ${current.trendWindowDays} jours (${down ? MINUS : '+'}${Math.abs(current.trendChange)})`,
    },
  };
}

/** After-training readings that are measured (significant) and not a lack of data. */
export type TrainingStep = { id: string; completedAt: string | null; before: number; after: number; delta: number; window: number };

export function trainingSteps(interventions: EmployeeProfile['interventions']): { steps: TrainingStep[]; insufficient: number } {
  const steps: TrainingStep[] = [];
  let insufficient = 0;
  for (const i of interventions) {
    if (!i.outcome) continue;
    const o = i.outcome;
    if (o.significance === 'SIGNIFICANT' && o.beforeScore !== null && o.afterScore !== null) steps.push({ id: i.id, completedAt: i.completedAt, before: o.beforeScore, after: o.afterScore, delta: o.afterScore - o.beforeScore, window: o.measurementWindowDays });
    else insufficient += 1;
  }
  // Oldest first: the reading reads like a story, left to right.
  steps.sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''));
  return { steps, insufficient };
}

export type TrainingSummary = { total: number; lower: number; higher: number; same: number; insufficient: number };

export function trainingSummary(interventions: EmployeeProfile['interventions']): TrainingSummary {
  const { steps, insufficient } = trainingSteps(interventions);
  return { total: steps.length, lower: steps.filter((s) => s.delta < 0).length, higher: steps.filter((s) => s.delta > 0).length, same: steps.filter((s) => s.delta === 0).length, insufficient };
}

/** What is going well, from what the evaluation really holds: the index going down, the positive signals with their counts, and the measured after-training readings that went down. */
export function encouragingSigns(profile: ProfileSignals): Sign[] {
  const out: Sign[] = [];
  const trend = indexTrendSign(profile.current);
  if (trend?.favourable) out.push(trend.sign);
  for (const s of profile.positiveSignals) {
    // The model's own positive signals carry a count; the factor-shaped ones (impact, direction) belong to « what counts in the index », not here.
    if ((s as { direction?: string }).direction) continue;
    const count = (s as { count?: number }).count;
    if (typeof count === 'number' && count > 0) out.push({ key: s.type, label: s.label, detail: `${count} ${plural(count, 'observation', 'observations')}` });
  }
  const t = trainingSummary(profile.interventions);
  if (t.lower > 0) out.push({ key: 'after-training', label: `Indice plus bas après ${t.lower} formation${t.lower > 1 ? 's' : ''}`, detail: `sur ${t.total} mesure${t.total > 1 ? 's' : ''} avant / après : une évolution observée, pas la preuve que la formation en est la cause` });
  return out;
}

/** What deserves attention beyond the four behaviours: an index that rose. */
export function attentionSigns(profile: ProfileSignals): Sign[] {
  const trend = indexTrendSign(profile.current);
  return trend && !trend.favourable ? [trend.sign] : [];
}

/** One sentence for the top of the report: where it goes well, what to start with. Built only from the groups above. */
export function reportSentence(groups: BehaviorGroups, signs: Sign[]): string {
  const strengths = [...groups.works.map((b) => b.label), ...signs.map((s) => s.label.charAt(0).toLowerCase() + s.label.slice(1))];
  const good = strengths.length === 0 ? null : groups.works.length > 0 ? `Ce qui fonctionne : ${groups.works.map((b) => b.label.toLowerCase()).join(', ')}.` : `Des signes encourageants : ${signs.map((s) => s.label.toLowerCase()).join(' ; ')}.`;
  const next = groups.first ? `À renforcer en premier : ${groups.first.label.toLowerCase()}.` : 'Aucun comportement à renforcer en priorité.';
  return [good, next].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------------------------
// Facts, by behaviour
// ---------------------------------------------------------------------------------------------

export type FactGroup = Record<BehaviorKey | 'other', string[]>;

/** The server's facts are sentences; they are filed under the behaviour they speak of (by what the sentence is about), and the rest stays visible under « Autres ». */
export function groupFacts(observations: string[]): FactGroup {
  const out: FactGroup = { recognize: [], credentials: [], report: [], learn: [], other: [] };
  for (const fact of observations) {
    const t = fact.toLowerCase();
    const key: keyof FactGroup = /connexion|saisi|identifiant/.test(t) ? 'credentials' : /signal/.test(t) ? 'report' : /formation|test/.test(t) ? 'learn' : /lien|interagi|phishing/.test(t) ? 'recognize' : 'other';
    out[key].push(fact);
  }
  return out;
}

/** The facts of a behaviour, minus the ones that only repeat its finding (same figures, other words). */
export function distinctFacts(finding: string, facts: string[]): string[] {
  const figures = (t: string) => (t.match(/\d+/g) ?? []).join(',');
  const own = figures(finding);
  return facts.filter((f) => !(own && figures(f) === own));
}

/** Recommendations of the model, filed under the behaviour they are about; good news is kept apart. */
export const RECOMMENDATION_BEHAVIOR: Readonly<Record<string, BehaviorKey>> = {
  REPEATED_PHISHING_FAILURE: 'recognize',
  HIGH_CREDENTIAL_RISK: 'credentials',
  LOW_REPORTING_RATE: 'report',
  TRAINING_NOT_COMPLETED: 'learn',
};
const POSITIVE_RECOMMENDATIONS = new Set(['GOOD_PROGRESS', 'SUCCESSFUL_RETEST']);

export type PlanGroups = { byBehavior: Partial<Record<BehaviorKey, Recommendation[]>>; consolidate: Recommendation[]; other: Recommendation[] };

export function groupRecommendations(recommendations: Recommendation[]): PlanGroups {
  const out: PlanGroups = { byBehavior: {}, consolidate: [], other: [] };
  for (const r of recommendations) {
    const key = RECOMMENDATION_BEHAVIOR[r.ruleCode];
    if (key) (out.byBehavior[key] ??= []).push(r);
    else if (POSITIVE_RECOMMENDATIONS.has(r.ruleCode)) out.consolidate.push(r);
    else out.other.push(r);
  }
  return out;
}

/** Combination situations (« plusieurs éléments qui, ensemble… ») are context: filed under the behaviour they touch, never added to the index. */
export const COMBINATION_BEHAVIOR: Readonly<Record<string, BehaviorKey>> = { REPEATED_CREDENTIAL_EXPOSURE: 'credentials', INTERACTION_WITHOUT_REPORTING: 'report', NO_REMEDIATION_AFTER_FAILURE: 'learn' };

// ---------------------------------------------------------------------------------------------
// What counts in the index
// ---------------------------------------------------------------------------------------------

export type FactorRow = { type: string; label: string; impact: number; evidenceCount: number; periodDays: number; /** 0..100 of the common scale (the largest factor of either side is 100). */ width: number };
export type FactorColumns = { raising: FactorRow[]; lowering: FactorRow[]; scale: number };

type RawFactor = { type: string; label: string; impact?: number; evidenceCount?: number; periodDays?: number; direction?: string };

/** Both sides use the SAME scale (points), so a bar on one side is comparable with a bar on the other. Sorted by weight; nothing is added, nothing is dropped. */
export function factorColumns(factors: RawFactor[]): FactorColumns {
  const rows = factors.filter((f) => typeof f.impact === 'number' && f.direction).map((f) => ({ ...f, impact: f.impact as number }));
  const scale = rows.reduce((max, f) => Math.max(max, Math.abs(f.impact)), 0);
  const toRow = (f: (typeof rows)[number]): FactorRow => ({ type: f.type, label: f.label, impact: f.impact, evidenceCount: f.evidenceCount ?? 0, periodDays: f.periodDays ?? 0, width: scale === 0 ? 0 : Math.max(3, Math.round((Math.abs(f.impact) / scale) * 100)) });
  return {
    raising: rows.filter((f) => f.direction === 'RISK_INCREASING').sort((a, b) => b.impact - a.impact).map(toRow),
    lowering: rows.filter((f) => f.direction === 'RISK_REDUCING').sort((a, b) => a.impact - b.impact).map(toRow),
    scale,
  };
}

export const signedPoints = (n: number) => `${n > 0 ? '+' : n < 0 ? MINUS : ''}${Math.abs(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`;

// ---------------------------------------------------------------------------------------------
// The index over time
// ---------------------------------------------------------------------------------------------

export type SeriesPoint = { date: string; score: number; confidence?: number };

export function indexSeries(history: EmployeeProfile['history']): SeriesPoint[] {
  return history.filter((p): p is typeof p & { score: number } => p.score !== null).map((p) => ({ date: p.date, score: p.score, confidence: p.confidence })).sort((a, b) => a.date.localeCompare(b.date));
}

export type SeriesReading = { first: SeriesPoint; last: SeriesPoint; delta: number; steps: { biggestFall: { from: SeriesPoint; to: SeriesPoint; delta: number } | null; biggestRise: { from: SeriesPoint; to: SeriesPoint; delta: number } | null }; count: number };

/** Initial, current, the net change, and the two biggest steps between consecutive evaluations — from the readings themselves, nothing smoothed. */
export function readSeries(points: SeriesPoint[]): SeriesReading | null {
  if (points.length < 2) return null;
  let fall: SeriesReading['steps']['biggestFall'] = null;
  let rise: SeriesReading['steps']['biggestRise'] = null;
  for (let i = 1; i < points.length; i += 1) {
    const delta = points[i].score - points[i - 1].score;
    if (delta < 0 && (!fall || delta < fall.delta)) fall = { from: points[i - 1], to: points[i], delta };
    if (delta > 0 && (!rise || delta > rise.delta)) rise = { from: points[i - 1], to: points[i], delta };
  }
  const first = points[0]; const last = points[points.length - 1];
  return { first, last, delta: last.score - first.score, steps: { biggestFall: fall, biggestRise: rise }, count: points.length };
}

export type MovementRow = { from: string; to: string; fromScore: number; toScore: number; delta: number; cause: 'EVENTS' | 'TIME_DECAY'; events: Array<{ at: string; label: string; positive: boolean }> };

/** Chronological, with the shared explanation said ONCE: how many of the variations had no event at all (the index moved because older events weigh less and less). */
export function readMovements(movements: EmployeeProfile['movements']): { rows: MovementRow[]; withoutEvent: number } {
  const rows = [...movements].sort((a, b) => a.from.localeCompare(b.from)).map((m) => ({ from: m.from, to: m.to, fromScore: m.fromScore, toScore: m.toScore, delta: m.delta, cause: m.cause, events: m.events.map((e) => ({ at: e.at, label: e.label, positive: e.positive })) }));
  return { rows, withoutEvent: rows.filter((r) => r.cause === 'TIME_DECAY').length };
}

// ---------------------------------------------------------------------------------------------
// The timeline
// ---------------------------------------------------------------------------------------------

export const TIMELINE_FILTERS = ['all', 'simulations', 'interactions', 'reports', 'trainings', 'results'] as const;
export type TimelineFilter = (typeof TIMELINE_FILTERS)[number];
export const TIMELINE_FILTER_LABEL: Record<TimelineFilter, string> = { all: 'Tout', simulations: 'Simulations reçues', interactions: 'Interactions', reports: 'Signalements', trainings: 'Formations', results: 'Résultats après formation' };

const KIND_FILTER: Record<string, TimelineFilter> = { SENT: 'simulations', CLICKED: 'interactions', VISITED: 'interactions', FORM_SUBMITTED: 'interactions', REPORTED: 'reports', TRAINING_ASSIGNED: 'trainings', TRAINING_COMPLETED: 'trainings', OUTCOME: 'results' };
export const filterOfKind = (kind: string): TimelineFilter => KIND_FILTER[kind] ?? 'all';

type TimelineEvent = EmployeeProfile['timeline'][number];
export type TimelineDay = { day: string; events: TimelineEvent[] };

export function countsByFilter(timeline: TimelineEvent[]): Record<TimelineFilter, number> {
  const out: Record<TimelineFilter, number> = { all: timeline.length, simulations: 0, interactions: 0, reports: 0, trainings: 0, results: 0 };
  for (const e of timeline) { const f = filterOfKind(e.kind); if (f !== 'all') out[f] += 1; }
  return out;
}

/**
 * Most recent first, grouped by the day the event HAPPENED (never by the day of a measure). `limit` shows the latest events and says how many more there are — the rest is one
 * click away, none is dropped.
 */
export function timelineDays(timeline: TimelineEvent[], filter: TimelineFilter, limit: number): { days: TimelineDay[]; shown: number; total: number } {
  const matching = timeline.filter((e) => filter === 'all' || filterOfKind(e.kind) === filter).sort((a, b) => b.at.localeCompare(a.at));
  const visible = matching.slice(0, limit);
  const days: TimelineDay[] = [];
  for (const e of visible) {
    const day = e.at.slice(0, 10);
    const last = days[days.length - 1];
    if (last && last.day === day) last.events.push(e); else days.push({ day, events: [e] });
  }
  return { days, shown: visible.length, total: matching.length };
}
