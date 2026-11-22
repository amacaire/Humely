// The shared (public) report's reading layer. Pure. Types mirror what `GET /public/report/:token` returns — an allow-listed payload (api/src/campaigns/public-report.ts):
// aggregate figures only, nothing individual, nothing about another campaign or group. The rules of what a figure means are the internal report's
// (components/campaign-report/report-model.ts): one definition of "over the cutoff", "not measured" and "too small to judge" for the whole product.
import type { Finding, Indicator, PositiveFact, ReactionPartition, Reliability, VerdictView } from '../campaign-report/report-model';

export type SharedAnalysis = {
  reliability: Reliability;
  verdict: { reliability: Reliability; tone: 'neutral' | 'attention' | 'positive'; text: string };
  findings: Finding[];
  /** The gesture and the figure behind it. The client's own follow-up details are not part of a shared report. */
  actions: Array<{ id: string; priority: number; action: string; figure: string }>;
  reactions: ReactionPartition | null;
};

export type SharedResults = {
  sent: number;
  kpis: {
    clickRate: number; clickedUnique: number;
    submissionRate: number; submittedUnique: number;
    reportRate: number; reportedUnique: number; reportedAfterFailureUnique: number;
    openRate: number; openDetectedUnique: number; openInferredUnique: number;
    awarenessScore: number; awarenessScoreIgnoringOpens: number | null; scoreExplanation: string;
  };
  funnel: Array<{ key: string; unique: number; rateOfSent: number }>;
  submissionMeasurable: number;
  analysis: SharedAnalysis | null;
  thresholds: { HIGH_CLICK_RATE: number; HIGH_SUBMISSION_RATE: number; LOW_REPORT_RATE: number };
  samplePolicy: { insufficientBelow: number; reliableFrom: number };
};

export type SharedReport = {
  version: number;
  generatedAt: string;
  organization: { name: string; logoDataUrl: string | null };
  campaign: {
    name: string;
    status: string;
    startedAt: string | null;
    completedAt: string | null;
    observationDays: number | null;
    scenario: { name: string; category: string; difficulty: string | null } | null;
  };
  privacy: { suppressed: boolean; minGroupSize: number };
  /** Null when the figures are withheld (too few people) or nothing has been sent yet. */
  results: SharedResults | null;
};

/** The report's one-line answer. `mixed` = something to build on AND something to strengthen; kept apart from `watch` so the headline never reads as bleaker than the data. */
export type Headline = 'good' | 'mixed' | 'watch' | 'alert' | 'indicative';

export function headlineOf(view: VerdictView, hasPositives: boolean): Headline {
  if (view.kind === 'indicative') return 'indicative';
  if (view.kind === 'good') return 'good';
  if (view.kind === 'alert') return 'alert';
  return hasPositives ? 'mixed' : 'watch';
}

/**
 * What the three indicators say, in words a stakeholder can follow — derived from the same states the figures carry (beyond / within / none / unmeasured), never from a
 * second set of rules. Null when the sample is too small to judge: the page then says only that, and shows the figures as indicative.
 */
export type Reading = {
  clicks: 'none' | 'few' | 'many';
  credentials: 'unmeasured' | 'none' | 'some';
  reports: 'none' | 'low' | 'good';
};

export function readingOf(indicators: Indicator[]): Reading | null {
  const click = indicators.find((i) => i.key === 'click');
  const submission = indicators.find((i) => i.key === 'submission');
  const report = indicators.find((i) => i.key === 'report');
  if (!click || !submission || !report || !click.judged) return null;
  return {
    clicks: click.state === 'none' ? 'none' : click.state === 'beyond' ? 'many' : 'few',
    credentials: submission.state === 'unmeasured' ? 'unmeasured' : submission.state === 'none' ? 'none' : 'some',
    reports: report.state === 'none' ? 'none' : report.state === 'beyond' ? 'low' : 'good',
  };
}

/** How the campaign's dates read: a range once it is finished, a start date while it runs, nothing when no date is known. */
export function periodOf(campaign: { status: string; startedAt: string | null; completedAt: string | null }): { kind: 'range' | 'since' | 'none'; from: Date | null; to: Date | null } {
  const from = campaign.startedAt ? new Date(campaign.startedAt) : null;
  const to = campaign.completedAt ? new Date(campaign.completedAt) : null;
  if (from && to && campaign.status === 'COMPLETED') return { kind: 'range', from, to };
  if (from) return { kind: 'since', from, to: null };
  return { kind: 'none', from: null, to: null };
}

/**
 * What the campaign teaches, as short interpretations — not the figures again (they are above): what works, what needs attention. Derived from the SAME states the figures carry
 * (`Reading`), so the page can never conclude something its own numbers do not support. Empty when the sample is too small to judge.
 */
export type Lesson =
  | { id: 'reports-good'; count: number; before: number | null; late: number }
  | { id: 'clicks-low' }
  | { id: 'clicks-none' }
  | { id: 'no-error'; fact: PositiveFact }
  | { id: 'credentials-none'; fact: PositiveFact }
  | { id: 'credentials-some'; count: number }
  | { id: 'clicks-many' }
  | { id: 'reports-low' }
  | { id: 'reports-none' };

export function lessonsOf(input: {
  reading: Reading | null;
  reportedUnique: number;
  submittedUnique: number;
  /** Reports before any click / after a click or a typed password; null when the split is not available. */
  split: { before: number; after: number } | null;
  facts: PositiveFact[];
}): { positives: Lesson[]; vigilance: Lesson[] } {
  const { reading } = input;
  if (!reading) return { positives: [], vigilance: [] };
  const positives: Lesson[] = [];
  const vigilance: Lesson[] = [];

  if (reading.reports === 'good') positives.push({ id: 'reports-good', count: input.reportedUnique, before: input.split ? input.split.before : null, late: input.split?.after ?? 0 });
  if (reading.clicks === 'none') positives.push({ id: 'clicks-none' });
  else if (reading.clicks === 'few') positives.push({ id: 'clicks-low' });
  // "Most people did not click" is worth saying only when the click rate is high: otherwise it is the same statement as above.
  const noError = input.facts.find((f) => f.id === 'no-error');
  if (reading.clicks === 'many' && noError) positives.push({ id: 'no-error', fact: noError });
  const noCredentials = input.facts.find((f) => f.id === 'no-credentials');
  if (reading.credentials === 'none' && noCredentials) positives.push({ id: 'credentials-none', fact: noCredentials });

  if (reading.credentials === 'some') vigilance.push({ id: 'credentials-some', count: input.submittedUnique });
  if (reading.clicks === 'many') vigilance.push({ id: 'clicks-many' });
  if (reading.reports === 'low') vigilance.push({ id: 'reports-low' });
  if (reading.reports === 'none') vigilance.push({ id: 'reports-none' });
  return { positives, vigilance };
}
