// What the public share link (`/r/:token`) says — built by ALLOW-LIST. Pure and framework-free (Jest-testable).
//
// Why this file exists. The link is opened by people with no Humely account, so everything in its response is public. It used to be
// `{ organization, ...getReport() }`: whatever that report grew to carry went out too — the name of the organisation's PREVIOUS campaign, the
// internal campaign id, the lure's subject / sender / warning signs, distinct-people counts, reaction delays. None of it was a name or an e-mail, but
// none of it was meant for a stakeholder either, and nothing guaranteed the next field added to the report would not leak the same way.
// Now the response is assembled here, field by field: a field that is not written below cannot reach the public.
//
// And a second rule the old response did not have: SMALL POPULATIONS. A campaign sent to one person publishes that person's behaviour ("100 % clicked,
// 100 % typed credentials"). The organisation's confidentiality threshold (common/privacy-settings.ts: 5 by default, never under 3) already says that
// below it a figure "is almost an individual result"; a reader of the public link is exactly a reader who may not see individuals, so the same
// threshold applies: under it the report shows its context and says why it shows no figure — never a figure, never the exact size.
import type { AnalysisSource, ReportAnalysis } from '../reports/report-analysis';
import type { ReactionPartition } from '../reports/reactions';
import { categoryLabel } from '../reports/labels';

export const PUBLIC_REPORT_VERSION = 1;

type Tone = 'neutral' | 'attention' | 'positive';
type Reliability = 'insufficient' | 'indicative' | 'reliable';

export type PublicReport = {
  version: typeof PUBLIC_REPORT_VERSION;
  /** When these figures were read: the page says so, and a printed copy keeps the date. */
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
  /** `suppressed`: too few people for any figure to be published. `minGroupSize` is the organisation's threshold, never the real size. */
  privacy: { suppressed: boolean; minGroupSize: number };
  /** Null when suppressed, or when nothing has been sent yet. */
  results: PublicResults | null;
};

export type PublicResults = {
  /** People who received the message: the denominator of every rate. */
  sent: number;
  kpis: {
    clickRate: number;
    clickedUnique: number;
    submissionRate: number;
    submittedUnique: number;
    reportRate: number;
    reportedUnique: number;
    reportedAfterFailureUnique: number;
    openRate: number;
    openDetectedUnique: number;
    openInferredUnique: number;
    awarenessScore: number;
    awarenessScoreIgnoringOpens: number | null;
    scoreExplanation: string;
  };
  /** Steps of the journey, in PEOPLE — events are left out. */
  funnel: Array<{ key: string; unique: number; rateOfSent: number }>;
  /** Sends that could produce a submission: 0 when the campaign had no page to type on. */
  submissionMeasurable: number;
  analysis: PublicAnalysis | null;
  thresholds: { HIGH_CLICK_RATE: number; HIGH_SUBMISSION_RATE: number; LOW_REPORT_RATE: number };
  samplePolicy: { insufficientBelow: number; reliableFrom: number };
};

export type PublicAnalysis = {
  reliability: Reliability;
  verdict: { reliability: Reliability; tone: Tone; text: string };
  findings: Array<{ id: string; tone: Tone; text: string; short?: string; weight: number; key: boolean }>;
  /** The gesture and the figure that triggers it — not the scope, the measure or the timing (those are for the client's own team). */
  actions: Array<{ id: string; priority: number; action: string; figure: string }>;
  reactions: ReactionPartition | null;
};

/** What the report calculation hands over: only the fields read below, so a new field of the report cannot ride along unnoticed. */
export type ReportInput = {
  campaign: {
    name: string;
    status: string;
    startedAt: Date | string | null;
    completedAt: Date | string | null;
    observationDays?: number;
    scenario: { name: string; category: string; difficulty?: string | null } | null;
  };
  kpis: {
    sent: number;
    clickRate: number;
    clickedUnique: number;
    submissionRate: number;
    submittedUnique: number;
    reportRate: number;
    reportedUnique: number;
    reportedAfterFailureUnique?: number;
    openRate: number;
    openDetectedUnique: number;
    openInferredUnique: number;
    awarenessScore: number;
    awarenessScoreIgnoringOpens?: number;
    scoreExplanation: string;
  };
  funnel: Array<{ key: string; unique: number; rateOfSent: number }>;
  submissionMeasurable?: number | null;
  privacy: { suppressed: boolean };
};

/** Findings that describe the measurement itself (reaction delays, what was set aside as bot traffic): useful to the client's own team, noise to a stakeholder. */
const INTERNAL_FINDINGS = new Set(['timing', 'excluded']);

const iso = (value: Date | string | null | undefined) => (value ? new Date(value).toISOString() : null);

/** Assembles the public report: figures exist only when something was sent AND the population clears the confidentiality threshold. */
export function toPublicReport(input: {
  now: Date;
  organization: { name: string; logoDataUrl: string | null };
  minGroupSize: number;
  report: ReportInput;
  analysis: ReportAnalysis | null;
  constants: { thresholds: { HIGH_CLICK_RATE: number; HIGH_SUBMISSION_RATE: number; LOW_REPORT_RATE: number }; samplePolicy: { insufficientBelow: number; reliableFrom: number } };
}): PublicReport {
  const { report, analysis } = input;
  const suppressed = Boolean(report.privacy.suppressed);
  const base: PublicReport = {
    version: PUBLIC_REPORT_VERSION,
    generatedAt: input.now.toISOString(),
    organization: { name: input.organization.name, logoDataUrl: input.organization.logoDataUrl },
    campaign: {
      name: report.campaign.name,
      status: report.campaign.status,
      startedAt: iso(report.campaign.startedAt),
      completedAt: iso(report.campaign.completedAt),
      observationDays: report.campaign.observationDays ?? null,
      scenario: report.campaign.scenario ? { name: report.campaign.scenario.name, category: categoryLabel(report.campaign.scenario.category) ?? report.campaign.scenario.category, difficulty: report.campaign.scenario.difficulty ?? null } : null,
    },
    privacy: { suppressed, minGroupSize: input.minGroupSize },
    results: null,
  };
  if (suppressed || report.kpis.sent <= 0) return base;

  const k = report.kpis;
  return {
    ...base,
    results: {
      sent: k.sent,
      kpis: {
        clickRate: k.clickRate, clickedUnique: k.clickedUnique,
        submissionRate: k.submissionRate, submittedUnique: k.submittedUnique,
        reportRate: k.reportRate, reportedUnique: k.reportedUnique, reportedAfterFailureUnique: k.reportedAfterFailureUnique ?? 0,
        openRate: k.openRate, openDetectedUnique: k.openDetectedUnique, openInferredUnique: k.openInferredUnique,
        awarenessScore: k.awarenessScore, awarenessScoreIgnoringOpens: k.awarenessScoreIgnoringOpens ?? null, scoreExplanation: k.scoreExplanation,
      },
      funnel: report.funnel.map((s) => ({ key: s.key, unique: s.unique, rateOfSent: s.rateOfSent })),
      submissionMeasurable: report.submissionMeasurable ?? 0,
      analysis: analysis
        ? {
          reliability: analysis.reliability,
          verdict: { reliability: analysis.verdict.reliability, tone: analysis.verdict.tone, text: analysis.verdict.text },
          findings: analysis.findings.filter((f) => !INTERNAL_FINDINGS.has(f.id)).map((f) => ({ id: f.id, tone: f.tone, text: f.text, ...(f.short ? { short: f.short } : {}), weight: f.weight, key: f.key })),
          actions: analysis.actions.map((a) => ({ id: a.id, priority: a.priority, action: a.action, figure: a.figure })),
          reactions: analysis.reactions,
        }
        : null,
      thresholds: input.constants.thresholds,
      samplePolicy: input.constants.samplePolicy,
    },
  };
}

/**
 * The analysis of the report is derived by the same rules engine as the PDF; fed with the campaign alone. What the engine would say about the rest of the
 * organisation — group names, the previous campaign's name, training follow-up, the lure's warning signs — is removed from its input BEFORE it runs, so
 * no sentence it writes can carry any of it.
 */
export function forPublicAnalysis(source: AnalysisSource): AnalysisSource {
  return {
    ...source,
    population: [],
    campaigns: [],
    followUp: null,
    campaign: source.campaign
      ? { ...source.campaign, previous: null, scenario: source.campaign.scenario ? { ...source.campaign.scenario, redFlags: [] } : source.campaign.scenario }
      : source.campaign,
  };
}
