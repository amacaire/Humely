// The reading layer of the global « Rapports » page (posture de sécurité humaine). Pure: no React, no translated text.
//
// Principles written into the code:
//  - NO new score. The headline is the Human Risk module's maturity (HRM_V1, 100 − risk index): one source of truth. The four modules are shown side by
//    side, each by its own measure, never blended — Sentinel (identity hygiene) in particular is a technical lens, not human behaviour.
//  - Every cross-reading is observational and says so: a coincidence of two movements is never presented as a cause.
//  - A comparison is drawn only on readable samples (the server's sample policy) and a gap is « significant » only when the 95 % intervals do not overlap.
//  - What a module cannot say (no right, no data, not connected) is said as such — never as zero, never as good news.
import { HttpError } from './api';
import { wilsonInterval, reliabilityOf, type Reliability, type SamplePolicy } from '../components/campaign-report/report-model';
import type { ActionItem, GroupRow, Overview as RiskOverview, PriorityBand } from './risk';
import type { Overview as SentinelOverview } from './sentinel';
import type { ReportOverview } from './report-overview';
import type { Delta } from './simulation-results';

export type { Reliability, Delta };

// ---- module availability --------------------------------------------------------------------------------------------------------------------------

/** `forbidden`: the reader has no right on that module, or the offer does not include it. `error`: the module should have answered and did not. */
export type ModuleState = 'loading' | 'ready' | 'forbidden' | 'error';

export function moduleState(query: { isLoading: boolean; isError: boolean; error: unknown; data: unknown }, allowed: boolean): ModuleState {
  if (!allowed) return 'forbidden';
  if (query.isLoading) return 'loading';
  if (query.isError) return query.error instanceof HttpError && [401, 402, 403].includes(query.error.status) ? 'forbidden' : 'error';
  return query.data ? 'ready' : 'loading';
}

// ---- global period --------------------------------------------------------------------------------------------------------------------------------

export const POSTURE_PERIODS = [{ key: '30d', days: 30 }, { key: '90d', days: 90 }, { key: '180d', days: 180 }, { key: '1y', days: 365 }] as const;
export type PostureKey = (typeof POSTURE_PERIODS)[number]['key'];

// ---- Academy --------------------------------------------------------------------------------------------------------------------------------------

export type AcademyWindow = { assigned: number; cohortCompleted: number; completed: number; trainedPeople: number; avgScore: number | null; scored: number };
export type AcademyGroup = { groupId: string; name: string; people: number; trainedPeople: number; assigned: number; completed: number };
/** GET /training-reports/posture (api/src/training/training-posture.service.ts). */
export type AcademyPosture = {
  period: { key: PostureKey; days: number; from: string; to: string; previousFrom: string; previousTo: string };
  scope: { groupId: string | null; restricted: boolean };
  minGroupSize: number;
  samplePolicy: SamplePolicy;
  population: number;
  current: AcademyWindow;
  previous: AcademyWindow;
  open: number;
  overdue: number;
  groups: AcademyGroup[] | null;
};

/** GET /training-reports/impact: people who clicked in a campaign, then were retested in a later one — split by whether they trained in between. */
export type TrainingImpact = {
  pendingRetestCount: number;
  trainedCount: number; trainedSafeCount: number; trainedSafeRate: number | null;
  untrainedCount: number; untrainedSafeCount: number; untrainedSafeRate: number | null;
};

export type AcademyReading = {
  population: number;
  /** People who completed at least one course in the window, over the active people in scope. */
  coverage: { count: number; base: number; rate: number | null; interval: { low: number; high: number } | null; reliability: Reliability };
  /** The previous window, over TODAY's population (membership of the previous window is not kept): an approximation, flagged as such. */
  previousRate: number | null;
  delta: Delta | null;
  /** Why there is no evolution. */
  deltaMissing: 'no-previous' | 'sample' | null;
  completed: { current: number; previous: number };
  cohort: { assigned: number; completed: number; rate: number | null; reliability: Reliability };
  overdue: number;
  open: number;
  avgScore: { value: number; scored: number } | null;
};

/** Same rule as the simulation page: significant when the 95 % intervals of the two rates do not overlap. Training is on the « better » side when it rises. */
export function academyReading(p: AcademyPosture): AcademyReading {
  const policy = p.samplePolicy;
  const base = p.population;
  const rate = base > 0 ? p.current.trainedPeople / base : null;
  const reliability = reliabilityOf(base, policy);
  const previousRate = base > 0 && (p.previous.assigned > 0 || p.previous.completed > 0) ? p.previous.trainedPeople / base : null;
  let delta: Delta | null = null;
  let deltaMissing: AcademyReading['deltaMissing'] = null;
  if (rate === null || previousRate === null) deltaMissing = 'no-previous';
  else if (reliability === 'insufficient') deltaMissing = 'sample';
  else {
    const now = wilsonInterval(p.current.trainedPeople, base);
    const before = wilsonInterval(p.previous.trainedPeople, base);
    const significant = Boolean(now && before && (now.low > before.high || now.high < before.low));
    const points = Math.round((rate - previousRate) * 100);
    const direction = points === 0 ? 'flat' : points > 0 ? 'up' : 'down';
    delta = { points, direction, significant, verdict: !significant || direction === 'flat' ? 'neutral' : direction === 'up' ? 'better' : 'worse' };
  }
  return {
    population: base,
    coverage: { count: p.current.trainedPeople, base, rate, interval: wilsonInterval(p.current.trainedPeople, base), reliability },
    previousRate, delta, deltaMissing,
    completed: { current: p.current.completed, previous: p.previous.completed },
    cohort: { assigned: p.current.assigned, completed: p.current.cohortCompleted, rate: p.current.assigned > 0 ? p.current.cohortCompleted / p.current.assigned : null, reliability: reliabilityOf(p.current.assigned, policy) },
    overdue: p.overdue, open: p.open,
    avgScore: p.current.avgScore !== null && p.current.scored > 0 ? { value: p.current.avgScore, scored: p.current.scored } : null,
  };
}

// ---- Does training change anything? ---------------------------------------------------------------------------------------------------------------

export type EffectReading = {
  /** `none`: nobody was retested after a click yet. `insufficient`: a group is too small to compare. Otherwise a comparison, always observational. */
  state: 'none' | 'insufficient' | 'compared';
  trained: { count: number; safe: number; rate: number | null };
  untrained: { count: number; safe: number; rate: number | null };
  /** Points of « did not click again » (trained − untrained), only when `compared`. */
  gap: number | null;
  /** Whether the 95 % intervals of the two groups apart: only then is the gap called a difference. */
  distinguishable: boolean;
  pendingRetest: number;
  /** The Human Risk module's own before/after observation (maturity of people who completed a course), when it may be shown. */
  riskEffect: { cases: number; averageChange: number; improved: number | null; periodDays: number } | null;
};

/**
 * « People who clicked, then were retested »: of those who trained in between, how many did not click again — against those who did not train.
 * People choose (or are assigned) to train, so the two groups are not drawn at random: this is an observation, never a measured effect. Each side needs the
 * server's reliable-sample floor before a rate is compared at all.
 */
export function effectReading(impact: TrainingImpact | null, riskEffects: { visible: boolean; cases: number; periodDays: number; averageChange: number | null; improved: number | null } | null, policy: SamplePolicy | null): EffectReading {
  const trained = { count: impact?.trainedCount ?? 0, safe: impact?.trainedSafeCount ?? 0, rate: impact?.trainedSafeRate ?? null };
  const untrained = { count: impact?.untrainedCount ?? 0, safe: impact?.untrainedSafeCount ?? 0, rate: impact?.untrainedSafeRate ?? null };
  const riskEffect = riskEffects && riskEffects.visible && riskEffects.averageChange !== null && riskEffects.cases > 0 ? { cases: riskEffects.cases, averageChange: riskEffects.averageChange, improved: riskEffects.improved, periodDays: riskEffects.periodDays } : null;
  const floor = policy?.insufficientBelow ?? Number.POSITIVE_INFINITY;
  if (trained.count + untrained.count === 0) return { state: 'none', trained, untrained, gap: null, distinguishable: false, pendingRetest: impact?.pendingRetestCount ?? 0, riskEffect };
  if (trained.count < floor || untrained.count < floor || trained.rate === null || untrained.rate === null) return { state: 'insufficient', trained, untrained, gap: null, distinguishable: false, pendingRetest: impact?.pendingRetestCount ?? 0, riskEffect };
  const a = wilsonInterval(trained.safe, trained.count);
  const b = wilsonInterval(untrained.safe, untrained.count);
  return {
    state: 'compared', trained, untrained, gap: Math.round((trained.rate - untrained.rate) * 100),
    distinguishable: Boolean(a && b && (a.low > b.high || a.high < b.low)),
    pendingRetest: impact?.pendingRetestCount ?? 0, riskEffect,
  };
}

// ---- Is the training effort reflected in behaviour? -----------------------------------------------------------------------------------------------

export type AlignmentKind =
  /** Training coverage rose and the maturity or the click/report figures improved over the same period. */
  | 'both-improving'
  /** Training coverage rose clearly; no behaviour figure improved clearly yet. */
  | 'training-up-no-behaviour-gain'
  /** Behaviour improved clearly while training coverage did not rise. */
  | 'behaviour-up-without-training-rise'
  /** Training coverage fell clearly. */
  | 'training-down'
  /** Training rose clearly but the behaviour figures contradict each other (e.g. maturity up, clicks clearly worse): no reading of the training's effect. */
  | 'mixed-signals'
  /** Nothing can be said: a figure is missing, too thin, or nothing moved clearly. */
  | 'not-comparable';

/**
 * Puts two movements side by side over the SAME period — never a cause. `behaviour` is « improving » when the maturity evolution says so or the click rate fell
 * significantly or the report rate rose significantly; « worsening » on the mirror. Each input is the module's own reading (server evolution, significance rule).
 */
export function alignment(input: { training: Delta | null; maturityEvolution: 'IMPROVING' | 'STEADY' | 'DECLINING' | 'INSUFFICIENT_DATA' | null; click: Delta | null; report: Delta | null }): AlignmentKind {
  const { training, maturityEvolution, click, report } = input;
  if (!training || !training.significant || training.direction === 'flat') {
    const behaviourUp = maturityEvolution === 'IMPROVING' || click?.verdict === 'better' || report?.verdict === 'better';
    return training && behaviourUp ? 'behaviour-up-without-training-rise' : 'not-comparable';
  }
  if (training.direction === 'down') return 'training-down';
  const improving = maturityEvolution === 'IMPROVING' || click?.verdict === 'better' || report?.verdict === 'better';
  const worsening = maturityEvolution === 'DECLINING' || click?.verdict === 'worse';
  // Behaviour signals that contradict each other (maturity up, clicks clearly worse) are not a reading: nothing is concluded.
  if (improving && worsening) return 'mixed-signals';
  if (improving) return 'both-improving';
  if (maturityEvolution === 'INSUFFICIENT_DATA' && !click && !report) return 'not-comparable';
  return 'training-up-no-behaviour-gain';
}

// ---- Populations ----------------------------------------------------------------------------------------------------------------------------------

export type PopulationRow = {
  groupId: string;
  name: string;
  people: number;
  maturity: number | null;
  band: GroupRow['band'];
  confidence: number | null;
  clickRate: number | null;
  reportingRate: number | null;
  /** Share of the group's people who completed a course in the window; null when the group is absent from the Academy figures. */
  trainingCoverage: number | null;
  /** Weak maturity AND a training coverage below the organisation's: where the two readings point to the same place. */
  trainingGap: boolean;
};

/**
 * One row per group the Human Risk module may SHOW (it applies the confidentiality threshold and the complementary suppression: a group it hides is never
 * rebuilt from another source). Sorted so that what needs attention comes first: weakest maturity first, groups with nothing measured last. No correlation is computed
 * between groups: a handful of groups cannot carry one.
 */
export function populationRows(risk: GroupRow[], academy: AcademyGroup[] | null, orgCoverage: number | null): { rows: PopulationRow[]; hidden: number } {
  const visible = risk.filter((g) => !g.suppressed);
  const byId = new Map((academy ?? []).map((g) => [g.groupId, g]));
  const rows = visible.map<PopulationRow>((g) => {
    const a = byId.get(g.groupId);
    const trainingCoverage = a && a.people > 0 ? a.trainedPeople / a.people : null;
    return {
      groupId: g.groupId, name: g.name, people: g.users, maturity: g.maturity, band: g.band, confidence: g.confidence, clickRate: g.clickRate, reportingRate: g.reportingRate, trainingCoverage,
      trainingGap: g.band === 'REINFORCE' && trainingCoverage !== null && orgCoverage !== null && trainingCoverage < orgCoverage,
    };
  });
  rows.sort((x, y) => (x.maturity === null ? 1 : y.maturity === null ? -1 : x.maturity - y.maturity) || x.name.localeCompare(y.name));
  return { rows, hidden: risk.length - visible.length };
}

// ---- Sentinel -------------------------------------------------------------------------------------------------------------------------------------

export type SentinelReading =
  | { state: 'not-connected' }
  | { state: 'no-data' }
  | { state: 'ready'; posture: NonNullable<SentinelOverview['metrics']>['posture']; mfa: { rate: number | null; partial: boolean; evaluable: number }; privilegedAtRisk: number; privilegedEvaluable: number; openCritical: number; openHigh: number; stale: number; notRun: number; computedAt: string | null };

export function sentinelReading(overview: SentinelOverview): SentinelReading {
  const m = overview.metrics;
  if (overview.connections.length === 0 || (m && m.posture === 'NOT_CONNECTED')) return { state: 'not-connected' };
  if (!m || m.posture === 'NO_DATA') return { state: 'no-data' };
  return {
    state: 'ready', posture: m.posture, mfa: { rate: m.mfa.rate, partial: m.mfa.rateIsPartial, evaluable: m.mfa.evaluable },
    privilegedAtRisk: m.privileged.atRisk, privilegedEvaluable: m.privileged.evaluable,
    openCritical: m.findings.open.CRITICAL ?? 0, openHigh: m.findings.open.HIGH ?? 0, stale: m.controls.stale, notRun: m.controls.notRun, computedAt: overview.computedAt,
  };
}

// ---- Priorities -----------------------------------------------------------------------------------------------------------------------------------

export type PriorityOrigin = 'risk' | 'simulation' | 'sentinel';
export type PriorityItem = { id: string; origin: PriorityOrigin; title: string; reason: string; tag: string; href: string | null; hrefLabel: string | null };

const BAND_ORDER: Record<PriorityBand, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

/**
 * Each module keeps ITS OWN ordering (the Human Risk Action Center's priority bands, the simulation rules' urgency, Sentinel's severity): no cross-module score is
 * invented to interleave them. The page lists the Human Risk items first — the organisation-wide prioritisation — then the others, capped.
 */
export function riskPriorities(items: ActionItem[] | null | undefined, max = 3): PriorityItem[] {
  return [...(items ?? [])]
    .filter((i) => i.nature !== 'POSITIVE')
    .sort((a, b) => BAND_ORDER[a.priority.band] - BAND_ORDER[b.priority.band] || b.priority.score - a.priority.score || a.code.localeCompare(b.code))
    .slice(0, max)
    .map((i) => ({ id: `risk-${i.key}`, origin: 'risk', title: i.title, reason: i.reason, tag: i.priority.band, href: i.reviewHref ?? i.action.href, hrefLabel: i.action.label }));
}

export function simulationPriorities(overview: ReportOverview | null | undefined, max = 2): PriorityItem[] {
  const actions = overview?.analysis?.actions ?? [];
  return actions.slice(0, max).map((a) => ({ id: `sim-${a.id}`, origin: 'simulation', title: a.action.split(' : ')[0].replace(/\.$/, ''), reason: `${a.trigger} ${a.figure}.`, tag: a.id, href: '/simulation/reports', hrefLabel: null }));
}

export function sentinelPriorities(overview: SentinelOverview | null | undefined, max = 1): PriorityItem[] {
  return (overview?.topRecommendations ?? []).slice(0, max).map((r) => ({ id: `sentinel-${r.key}`, origin: 'sentinel', title: r.title, reason: r.risk, tag: r.maxSeverity, href: '/sentinel/recommendations', hrefLabel: null }));
}

// ---- Data quality ---------------------------------------------------------------------------------------------------------------------------------

export type QualityLevel = 'ok' | 'limited' | 'missing';
export type QualityFact = 'risk-low-reliability' | 'risk-partial-coverage' | 'risk-no-data' | 'simulation-pending' | 'simulation-thin' | 'academy-thin' | 'academy-no-scores' | 'sentinel-not-connected' | 'sentinel-stale' | 'effect-observational';

/** What limits the reading of each module, as facts the page words — a reader should know what the numbers can bear before deciding on them. */
export function qualityFacts(input: { risk: RiskOverview | null; simulation: ReportOverview | null; academy: AcademyPosture | null; sentinel: SentinelReading | null }): Array<{ module: 'risk' | 'simulation' | 'academy' | 'sentinel'; fact: QualityFact }> {
  const out: Array<{ module: 'risk' | 'simulation' | 'academy' | 'sentinel'; fact: QualityFact }> = [];
  const { risk, simulation, academy, sentinel } = input;
  if (risk) {
    if (risk.state === 'NO_DATA' || risk.maturity === null) out.push({ module: 'risk', fact: 'risk-no-data' });
    else {
      if (risk.maturity.reliability.level === 'LOW' || risk.maturity.reliability.level === 'NONE') out.push({ module: 'risk', fact: 'risk-low-reliability' });
      if (risk.coverage.percent !== null && risk.coverage.percent < 80) out.push({ module: 'risk', fact: 'risk-partial-coverage' });
    }
  }
  if (simulation) {
    if ((simulation.measurement?.pending.length ?? 0) > 0) out.push({ module: 'simulation', fact: 'simulation-pending' });
    if (simulation.analysis?.reliability && simulation.analysis.reliability !== 'reliable') out.push({ module: 'simulation', fact: 'simulation-thin' });
  }
  if (academy) {
    if (reliabilityOf(academy.population, academy.samplePolicy) !== 'reliable') out.push({ module: 'academy', fact: 'academy-thin' });
    if (academy.current.completed > 0 && academy.current.scored === 0) out.push({ module: 'academy', fact: 'academy-no-scores' });
  }
  if (sentinel) {
    if (sentinel.state !== 'ready') out.push({ module: 'sentinel', fact: 'sentinel-not-connected' });
    else if (sentinel.stale > 0) out.push({ module: 'sentinel', fact: 'sentinel-stale' });
  }
  out.push({ module: 'academy', fact: 'effect-observational' });
  return out;
}
