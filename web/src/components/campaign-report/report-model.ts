// The campaign report's reading layer: pure functions that turn the API's figures into what the page shows. No React, no translated text — the
// components own the wording; this file owns the rules (what is measurable, what is a zero and what is a missing figure, which side of a cutoff
// a rate falls on). The cutoffs and the sample policy come from the API (`/campaigns/:id/report/analysis`): the page never keeps a second copy.
import type { FunnelStep } from '../analytics/FunnelChart';

// ---- API shapes -----------------------------------------------------------------------------------------------------------------------------------

export type ReportKpis = {
  targeted: number;
  sent: number;
  failed: number;
  openRate: number;
  openDetectedUnique: number;
  openInferredUnique: number;
  clickRate: number;
  clickedUnique: number;
  visitedUnique: number;
  submissionRate: number;
  submittedUnique: number;
  reportRate: number;
  reportedUnique: number;
  /** Reported only after clicking or submitting: in the report rate, not counted as a detection. */
  reportedAfterFailureUnique?: number;
  awarenessScore: number;
  awarenessScoreIgnoringOpens?: number;
  scoreExplanation: string;
};

export type CampaignReport = {
  campaign: {
    id: string;
    name: string;
    status: string;
    objective: string;
    startedAt: string | null;
    completedAt: string | null;
    observationDays?: number;
    scenario: { name: string; category: string; difficulty?: string | null; redFlags?: string[] } | null;
  };
  funnel: FunnelStep[];
  behaviorBreakdown: Record<string, number>;
  kpis: ReportKpis;
  /** Sends in a campaign that had a page to type on: the only sends where a submission can exist. 0 = the submission rate cannot be measured. */
  submissionMeasurable?: number | null;
  timing?: { clicks: number; clickMedianMinutes: number | null; clickWithinHourShare: number | null; reports: number; reportMedianMinutes: number | null } | null;
  previousCampaign?: { name: string; sent: number; score: number } | null;
  excludedInteractions?: { automated: number; late: number; afterReveal?: number };
  /** Below the confidentiality threshold for a reader limited to some groups: no figure is returned. */
  privacy?: { suppressed: boolean; minGroupSize: number | null };
  /** The reader's groups when their access is limited to some: every figure covers those people only. */
  restrictedToGroups?: string[] | null;
};

export type FindingTone = 'neutral' | 'attention' | 'positive';
export type Finding = { id: string; tone: FindingTone; nature: string; text: string; short?: string; weight: number; key: boolean };
export type ReportAction = { id: string; priority: number; action: string; trigger: string; figure: string; scope: string; expected: string; measure: string; caveat?: string; horizon: string | null };
export type ReactionKey = 'REPORTED_FIRST' | 'NO_ACTION' | 'CLICKED_THEN_REPORTED' | 'CLICKED' | 'SUBMITTED_THEN_REPORTED' | 'SUBMITTED';
export type ReactionPartition = { total: number; legacy: boolean; categories: Array<{ key: ReactionKey; label: string; definition: string; count: number }>; reportsFromDetail: number | null };
export type Analysis = {
  version: number;
  reliability: Reliability;
  verdict: { reliability: Reliability; tone: FindingTone; text: string };
  findings: Finding[];
  actions: ReportAction[];
  reactions: ReactionPartition | null;
};
export type GroupRow = { groupId: string; name: string; people: number; sent: number; openRate: number; clickRate: number; submissionRate: number; reportRate: number };
export type Thresholds = { HIGH_CLICK_RATE: number; HIGH_SUBMISSION_RATE: number; LOW_REPORT_RATE: number; GROUP_DEVIATION: number; SCORE_CHANGE: number };
export type SamplePolicy = { insufficientBelow: number; reliableFrom: number };
export type AnalysisPayload = { analysis: Analysis | null; groups: GroupRow[]; hasLandingPage: boolean; thresholds: Thresholds; samplePolicy: SamplePolicy; methodVersion?: number };

// ---- reliability ----------------------------------------------------------------------------------------------------------------------------------

export type Reliability = 'insufficient' | 'indicative' | 'reliable';

/** Same rule as the API (reports/reliability.ts): rates rest on SENDS. Below the first bound no conclusion is drawn; below the second the figure is indicative. */
export function reliabilityOf(sends: number, policy: SamplePolicy): Reliability {
  if (!Number.isFinite(sends) || sends < policy.insufficientBelow) return 'insufficient';
  return sends < policy.reliableFrom ? 'indicative' : 'reliable';
}

/** Wilson score interval (95 %) of `count` out of `total`, as rates in [0, 1]. Null without observations. Same formula as the API's. */
export function wilsonInterval(count: number, total: number): { low: number; high: number } | null {
  if (!Number.isFinite(total) || total <= 0 || count < 0 || count > total) return null;
  const z = 1.959964;
  const p = count / total;
  const denominator = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

// ---- tones ----------------------------------------------------------------------------------------------------------------------------------------

/** good = encouraging · watch = needs attention · alert = genuinely worrying · neutral = context. Never the only signal: every tone ships with an icon and words. */
export type Tone = 'good' | 'watch' | 'alert' | 'neutral';

// ---- the three indicators -------------------------------------------------------------------------------------------------------------------------

export type IndicatorKey = 'click' | 'submission' | 'report';

/**
 * - `unmeasured`: the figure cannot exist (a campaign without a page to type on has no submission rate) — shown as "Non mesurée", never as 0 %.
 * - `none`: measured, and no event was observed — a real 0 %.
 * - `within` / `beyond`: on the right / wrong side of the vigilance cutoff (for the report rate, the cutoff is a minimum).
 * `judged` is false below the sample floor: the figure is shown, no verdict is drawn from it.
 */
export type IndicatorState = 'unmeasured' | 'none' | 'within' | 'beyond';

export type Indicator = {
  key: IndicatorKey;
  /** In [0, 1]; null when unmeasured. */
  value: number | null;
  /** People concerned (unique): never events. */
  count: number;
  /** The denominator: people who received the message. */
  base: number;
  state: IndicatorState;
  judged: boolean;
  tone: Tone;
  /** The vigilance cutoff; null while the API's cutoffs are not available. */
  threshold: number | null;
  /** 'max': above the cutoff is worse (clicks, credentials). 'min': below the cutoff is worse (reports). */
  direction: 'max' | 'min';
  interval: { low: number; high: number } | null;
};

/** What the three indicators read: the internal report and the public (shared) one both fit it. */
export type IndicatorSource = {
  kpis: Pick<ReportKpis, 'sent' | 'clickRate' | 'clickedUnique' | 'submissionRate' | 'submittedUnique' | 'reportRate' | 'reportedUnique'>;
  submissionMeasurable?: number | null;
};

/** The three cutoffs the indicators are judged against (the shared report receives only these). */
export type IndicatorThresholds = Pick<Thresholds, 'HIGH_CLICK_RATE' | 'HIGH_SUBMISSION_RATE' | 'LOW_REPORT_RATE'>;

export function buildIndicators(report: IndicatorSource, thresholds: IndicatorThresholds | null, policy: SamplePolicy | null): Indicator[] {
  const { kpis } = report;
  const sent = kpis.sent;
  // Without the cutoffs (still loading, or the analysis failed) the figures are shown as they are, and nothing is judged: the page keeps no second copy of a cutoff.
  const judged = Boolean(thresholds && policy) && reliabilityOf(sent, policy!) !== 'insufficient';
  const submissionMeasurable = (report.submissionMeasurable ?? sent) > 0;
  const T = thresholds;

  const click: Indicator = (() => {
    const beyond = judged && kpis.clickRate > T!.HIGH_CLICK_RATE;
    const none = kpis.clickedUnique === 0;
    return { key: 'click', value: kpis.clickRate, count: kpis.clickedUnique, base: sent, state: none ? 'none' : beyond ? 'beyond' : 'within', judged, tone: !judged ? 'neutral' : beyond ? 'watch' : 'good', threshold: T?.HIGH_CLICK_RATE ?? null, direction: 'max', interval: wilsonInterval(kpis.clickedUnique, sent) };
  })();

  const submission: Indicator = (() => {
    if (!submissionMeasurable) return { key: 'submission', value: null, count: 0, base: 0, state: 'unmeasured', judged: false, tone: 'neutral', threshold: T?.HIGH_SUBMISSION_RATE ?? null, direction: 'max', interval: null };
    const beyond = judged && kpis.submissionRate > T!.HIGH_SUBMISSION_RATE;
    const none = kpis.submittedUnique === 0;
    // Any credential typed is worth attention, even under the cutoff; over the cutoff it is the one genuinely worrying signal of a simulation.
    const tone: Tone = !judged ? 'neutral' : none ? 'good' : beyond ? 'alert' : 'watch';
    return { key: 'submission', value: kpis.submissionRate, count: kpis.submittedUnique, base: sent, state: none ? 'none' : beyond ? 'beyond' : 'within', judged, tone, threshold: T?.HIGH_SUBMISSION_RATE ?? null, direction: 'max', interval: wilsonInterval(kpis.submittedUnique, sent) };
  })();

  const reported: Indicator = (() => {
    const beyond = judged && kpis.reportRate < T!.LOW_REPORT_RATE;
    const none = kpis.reportedUnique === 0;
    return { key: 'report', value: kpis.reportRate, count: kpis.reportedUnique, base: sent, state: none ? 'none' : beyond ? 'beyond' : 'within', judged, tone: !judged ? 'neutral' : beyond ? 'watch' : 'good', threshold: T?.LOW_REPORT_RATE ?? null, direction: 'min', interval: wilsonInterval(kpis.reportedUnique, sent) };
  })();

  return [click, submission, reported];
}

// ---- the reaction partition -----------------------------------------------------------------------------------------------------------------------

export type ReactionGroupId = 'reported' | 'passive' | 'clicked' | 'submitted';

export type ReactionRow = {
  id: ReactionGroupId;
  count: number;
  /** Share of the people who received the message, in [0, 1]. */
  share: number;
  tone: Tone;
  /** Of these people, how many reported the message afterwards (null when the report predates the distinction). */
  laterReported: number | null;
};

const GROUP_OF: Record<ReactionKey, ReactionGroupId> = {
  REPORTED_FIRST: 'reported', NO_ACTION: 'passive', CLICKED_THEN_REPORTED: 'clicked', CLICKED: 'clicked', SUBMITTED_THEN_REPORTED: 'submitted', SUBMITTED: 'submitted',
};
const TONE_OF: Record<ReactionGroupId, Tone> = { reported: 'good', passive: 'neutral', clicked: 'watch', submitted: 'alert' };
export const REACTION_ORDER: ReactionGroupId[] = ['reported', 'passive', 'clicked', 'submitted'];

/** Four readable groups out of the API's exclusive partition (six categories, one per send). The counts still add up to the sends. */
export function buildReactionRows(partition: ReactionPartition): ReactionRow[] {
  return REACTION_ORDER.map((id) => {
    const parts = partition.categories.filter((c) => GROUP_OF[c.key] === id);
    const count = parts.reduce((sum, c) => sum + c.count, 0);
    const later = partition.legacy || (id !== 'clicked' && id !== 'submitted') ? null : parts.filter((c) => c.key === 'CLICKED_THEN_REPORTED' || c.key === 'SUBMITTED_THEN_REPORTED').reduce((sum, c) => sum + c.count, 0);
    return { id, count, share: partition.total > 0 ? count / partition.total : 0, tone: TONE_OF[id], laterReported: later };
  });
}

/** The reports of the partition: before any click, and after a click or a typed password. Their sum is the report rate's numerator. */
export function reportSplit(partition: ReactionPartition): { before: number; after: number } | null {
  if (partition.legacy) return null;
  const count = (key: ReactionKey) => partition.categories.find((c) => c.key === key)?.count ?? 0;
  return { before: count('REPORTED_FIRST'), after: count('CLICKED_THEN_REPORTED') + count('SUBMITTED_THEN_REPORTED') };
}

// ---- lessons --------------------------------------------------------------------------------------------------------------------------------------

export type PositiveFact =
  | { id: 'reported-first'; count: number; total: number }
  | { id: 'no-error'; count: number; total: number }
  | { id: 'no-credentials'; total: number };

/**
 * Plain facts that encourage, worded by the page: only what the figures state, and only when the sample allows a reading. "No click recorded" is
 * a record, not proof the message was read — the page words it that way.
 */
export function positiveFacts(report: { kpis: Pick<ReportKpis, 'sent' | 'submittedUnique'>; submissionMeasurable?: number | null }, partition: ReactionPartition | null, policy: SamplePolicy): PositiveFact[] {
  const sent = report.kpis.sent;
  if (reliabilityOf(sent, policy) === 'insufficient' || !partition || partition.total === 0) return [];
  const facts: PositiveFact[] = [];
  const rows = buildReactionRows(partition);
  const reported = rows.find((r) => r.id === 'reported')!;
  const errors = rows.filter((r) => r.id === 'clicked' || r.id === 'submitted').reduce((sum, r) => sum + r.count, 0);
  const noError = partition.total - errors;
  if (reported.count > 0) facts.push({ id: 'reported-first', count: reported.count, total: partition.total });
  if (noError / partition.total > 0.5) facts.push({ id: 'no-error', count: noError, total: partition.total });
  if ((report.submissionMeasurable ?? sent) > 0 && report.kpis.submittedUnique === 0) facts.push({ id: 'no-credentials', total: sent });
  return facts;
}

export type LessonSplit = { positives: Finding[]; vigilance: Finding[]; context: Finding[] };

/** The engine's findings (one rules engine, shared with the PDF), sorted by weight, split by tone. */
export function splitFindings(findings: Finding[]): LessonSplit {
  const sorted = [...findings].sort((a, b) => b.weight - a.weight);
  return {
    positives: sorted.filter((f) => f.tone === 'positive'),
    vigilance: sorted.filter((f) => f.tone === 'attention'),
    context: sorted.filter((f) => f.tone === 'neutral'),
  };
}

// ---- verdict --------------------------------------------------------------------------------------------------------------------------------------

export type VerdictView = { kind: 'good' | 'watch' | 'alert' | 'indicative'; tone: Tone; points: number };

/**
 * The headline. It follows the engine's verdict; it is red only when the most serious signal of a simulation — credentials typed above the cutoff — is
 * present, so red keeps its meaning.
 */
export function verdictView(analysis: { verdict: Analysis['verdict']; findings: Array<Pick<Finding, 'tone' | 'key'>> }, indicators: Indicator[]): VerdictView {
  const points = analysis.findings.filter((f) => f.tone === 'attention' && f.key).length;
  if (analysis.verdict.reliability === 'insufficient') return { kind: 'indicative', tone: 'neutral', points };
  if (analysis.verdict.tone === 'positive') return { kind: 'good', tone: 'good', points };
  const credentialsOver = indicators.find((i) => i.key === 'submission')?.state === 'beyond' && indicators.find((i) => i.key === 'submission')?.judged;
  return credentialsOver ? { kind: 'alert', tone: 'alert', points } : { kind: 'watch', tone: 'watch', points };
}

/** The score against the previous campaign: shown only when that campaign rests on enough sends to be read. */
export function scoreComparison(report: CampaignReport, policy: SamplePolicy, thresholds: Thresholds): { previousName: string; previousScore: number; delta: number; significant: boolean } | null {
  const previous = report.previousCampaign;
  if (!previous || reliabilityOf(previous.sent, policy) === 'insufficient' || reliabilityOf(report.kpis.sent, policy) === 'insufficient') return null;
  const delta = report.kpis.awarenessScore - previous.score;
  return { previousName: previous.name, previousScore: previous.score, delta, significant: Math.abs(delta) >= thresholds.SCORE_CHANGE };
}

// ---- groups ---------------------------------------------------------------------------------------------------------------------------------------

export type GroupView = GroupRow & { deltaPoints: number; notable: boolean; reliability: Reliability };

/** Groups sorted by click rate, with the gap to the campaign's rate in points. "Notable" = a gap of at least the engine's cutoff, on a sample that can be read. */
export function buildGroupViews(groups: GroupRow[], campaignClickRate: number, thresholds: Thresholds, policy: SamplePolicy): GroupView[] {
  return groups
    .map((g) => {
      const reliability = reliabilityOf(g.sent, policy);
      const delta = g.clickRate - campaignClickRate;
      return { ...g, deltaPoints: Math.round(delta * 100), notable: reliability !== 'insufficient' && delta >= thresholds.GROUP_DEVIATION, reliability };
    })
    .sort((a, b) => b.clickRate - a.clickRate);
}

// ---- progression ----------------------------------------------------------------------------------------------------------------------------------

export type ProgressionStep = { key: string; unique: number; events: number; share: number; fromPrevious: number | null; estimated: boolean };

/**
 * The e-mail's journey through the steps an error goes through. Reports are not a step after a typed password, so they are left out; opens are
 * flagged as an estimate (tracking pixel). Without a page to type on, the visit and typing steps do not exist: they are dropped, not shown as zeros.
 */
export type ProgressionInput = Pick<FunnelStep, 'key' | 'unique' | 'rateOfSent'> & { total?: number };

export function buildProgression(funnel: ProgressionInput[], submissionMeasurable: boolean): ProgressionStep[] {
  const wanted = ['sent', 'opened', 'clicked', ...(submissionMeasurable ? ['visited', 'submitted'] : [])];
  const steps = wanted.map((key) => funnel.find((s) => s.key === key)).filter((s): s is ProgressionInput => Boolean(s));
  return steps.map((s, i) => {
    const previous = i > 0 ? steps[i - 1] : null;
    // A step larger than the one before (an open hidden by blocked images, a visit without a tracked click) has no meaningful "share of the previous".
    const from = previous && previous.unique > 0 ? s.unique / previous.unique : null;
    return { key: s.key, unique: s.unique, events: s.total ?? s.unique, share: s.rateOfSent, fromPrevious: from !== null && from <= 1 ? from : null, estimated: s.key === 'opened' };
  });
}

// ---- actions --------------------------------------------------------------------------------------------------------------------------------------

export type ActionTarget = 'people' | 'groups' | 'report-button' | null;

export const ACTION_TARGET: Record<string, ActionTarget> = {
  credentials: 'people', 'training-assign': 'people', click: 'people', groups: 'groups', report: 'report-button', 'training-complete': null,
};

// ---- numbers --------------------------------------------------------------------------------------------------------------------------------------

/** 0.292 → 29. Whole percent, like every other rate of the product. */
export const wholePercent = (rate: number) => Math.round(rate * 100);

/** Minutes → "moins d'une minute" is the page's job; this returns the figure and unit for the page to word. */
export function delayParts(minutes: number): { unit: 'minute' | 'hour' | 'day'; value: number } | null {
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 1) return null;
  if (minutes < 120) return { unit: 'minute', value: Math.round(minutes) };
  if (minutes < 60 * 48) return { unit: 'hour', value: Math.round(minutes / 60) };
  return { unit: 'day', value: Math.round(minutes / 1440) };
}
