// Pure funnel/KPI math for a campaign report — extracted from CampaignAnalyticsService so it can be unit-
// tested directly. CampaignAnalyticsService imports `@nestjs/common` (for `@Injectable()`), which Jest
// cannot load as CommonJS (an ESM-only build) — the exact limitation reports/thresholds.ts's own doc
// comment already documents and works around for the same reason. This file has zero framework/DB
// imports, only `./awareness-score` and `../reports/thresholds`, both themselves already framework-free,
// so the whole chain stays importable from a plain Jest test.
//
// CampaignAnalyticsService (recipientFlags, getReport, getAggregateFunnelAndKpis, ...) still owns every
// database query; it calls these functions with rows it already fetched. No behavior changed in this
// extraction — only moved.

import { averageScore, scoreIgnoringOpens, scoreRecipient, SCORE_EXPLANATION, SCORE_MODEL_VERSION, type RecipientBehaviorFlags } from './awareness-score';
import { THRESHOLDS } from '../reports/thresholds';
import { isUsable, median } from '../reports/reliability';

export type RecipientFlagsRow = {
  campaignId: string;
  recipientId: string;
  employeeId: string | null;
  employeeFirstName: string;
  employeeLastName: string;
  employeeEmail: string;
  status: string;
  landingPageTemplateId: string | null;
  sent: boolean;
  failed: boolean;
  opened: boolean;
  clicked: boolean;
  visited: boolean;
  submitted: boolean;
  reported: boolean;
  /** Reported only after clicking, visiting or submitting (first report later than the first of those). */
  reportedAfterFailure?: boolean;
  openCount: number;
  clickCount: number;
  visitCount: number;
  submitCount: number;
  reportCount: number;
  lastInteractionAt: string | null;
  /** First SENT event, as a UTC ISO string — the send day of the "Évolution des taux" curve (dashboard/trend.ts). */
  sentAt?: string | null;
  /** First CLICKED / REPORTED event, as UTC ISO strings — the reaction delays of the report (timingOf). */
  firstClickAt?: string | null;
  firstReportAt?: string | null;
};

export type FunnelStep = {
  key: string;
  label: string;
  unique: number;
  total: number;
  rateOfSent: number;
  conversionFromPrevious: number | null;
};

export function effectiveVisited(row: RecipientFlagsRow): boolean {
  // Campaigns without a configured landing page redirect straight to the pedagogical reveal —
  // reaching it is the equivalent "did they get to the simulation experience" signal.
  return row.landingPageTemplateId ? row.visited : row.clicked;
}

export function toFlags(row: RecipientFlagsRow): RecipientBehaviorFlags {
  return { opened: row.opened, clicked: row.clicked, visited: effectiveVisited(row), submitted: row.submitted, reported: row.reported, reportedAfterFailure: Boolean(row.reportedAfterFailure) };
}

export function buildFunnel(rows: RecipientFlagsRow[]): { steps: FunnelStep[]; sentUnique: number; failedUnique: number } {
  const sentRows = rows.filter((r) => r.sent);
  const sentUnique = sentRows.length;
  const failedUnique = rows.filter((r) => r.failed).length;

  const openDetected = sentRows.filter((r) => r.opened);
  // A click cannot happen without the message having been opened first — even when the
  // tracking pixel never fired (image-blocking clients, privacy proxies), so a click on its
  // own is treated as an *inferred* open, never presented as a certain one.
  const openInferred = sentRows.filter((r) => !r.opened && r.clicked);
  const openedUnique = openDetected.length + openInferred.length;
  const openedTotal = sentRows.reduce((sum, r) => sum + r.openCount, 0);

  const clickedRows = sentRows.filter((r) => r.clicked);
  const clickedTotal = sentRows.reduce((sum, r) => sum + r.clickCount, 0);

  const visitedRows = sentRows.filter((r) => effectiveVisited(r));
  const visitedTotal = sentRows.reduce((sum, r) => sum + (r.landingPageTemplateId ? r.visitCount : r.clickCount), 0);

  const submittedRows = sentRows.filter((r) => r.submitted);
  const submittedTotal = sentRows.reduce((sum, r) => sum + r.submitCount, 0);

  const reportedRows = sentRows.filter((r) => r.reported);
  const reportedTotal = sentRows.reduce((sum, r) => sum + r.reportCount, 0);

  const denom = Math.max(sentUnique, 1);
  const step = (key: string, label: string, unique: number, total: number, previousUnique: number | null): FunnelStep => ({
    key,
    label,
    unique,
    total,
    rateOfSent: sentUnique > 0 ? Number((unique / denom).toFixed(3)) : 0,
    conversionFromPrevious: previousUnique && previousUnique > 0 ? Number((unique / previousUnique).toFixed(3)) : previousUnique === 0 ? 0 : null,
  });

  const steps: FunnelStep[] = [
    step('sent', 'Envoyés', sentUnique, sentUnique, null),
    step('opened', 'Ouverts (indicatif)', openedUnique, openedTotal, sentUnique),
    step('clicked', 'Cliqués', clickedRows.length, clickedTotal, openedUnique),
    step('visited', 'Page visitée', visitedRows.length, visitedTotal, clickedRows.length),
    step('submitted', 'Identifiants compromis', submittedRows.length, submittedTotal, visitedRows.length),
    step('reported', 'Signalés', reportedRows.length, reportedTotal, sentUnique),
  ];

  return { steps, sentUnique, failedUnique };
}

export function buildKpis(rows: RecipientFlagsRow[]) {
  const { steps, sentUnique, failedUnique } = buildFunnel(rows);
  const byKey = Object.fromEntries(steps.map((s) => [s.key, s])) as Record<string, FunnelStep>;
  const sentRows = rows.filter((r) => r.sent);

  const openDetectedUnique = sentRows.filter((r) => r.opened).length;
  const openInferredUnique = byKey.opened.unique - openDetectedUnique;

  const scores = sentRows.map((r) => scoreRecipient(toFlags(r)));
  const awarenessScore = averageScore(scores);
  // Same scale with a detected open treated like no measured interaction: how much the score leans on the tracking pixel.
  const awarenessScoreIgnoringOpens = averageScore(sentRows.map((r) => scoreIgnoringOpens(toFlags(r))));

  return {
    targeted: rows.length,
    sent: sentUnique,
    failed: failedUnique,
    openRate: byKey.opened.rateOfSent,
    openDetectedUnique,
    openInferredUnique,
    clickRate: byKey.clicked.rateOfSent,
    clickedUnique: byKey.clicked.unique,
    visitedUnique: byKey.visited.unique,
    submissionRate: byKey.submitted.rateOfSent,
    submittedUnique: byKey.submitted.unique,
    reportRate: byKey.reported.rateOfSent,
    reportedUnique: byKey.reported.unique,
    /** Among those who reported: how many did so only after clicking or submitting (counted in the report rate, not as detections). */
    reportedAfterFailureUnique: sentRows.filter((r) => r.reported && r.reportedAfterFailure).length,
    awarenessScore,
    awarenessScoreIgnoringOpens,
    scoreModel: SCORE_MODEL_VERSION,
    scoreExplanation: SCORE_EXPLANATION,
  };
}

export type CampaignKpis = ReturnType<typeof buildKpis>;

export function buildNarrative(kpis: CampaignKpis): string[] {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return [
    `${pct(kpis.clickRate)} des destinataires ayant reçu l'e-mail ont cliqué sur le lien de simulation.`,
    `${pct(kpis.submissionRate)} ont tenté de soumettre des informations sur la page de simulation.`,
    `${pct(kpis.reportRate)} ont signalé l'e-mail comme suspect.`,
  ];
}

/** Uses the SAME shared THRESHOLDS as reports/thresholds.ts's buildRecommendations — this used to be a
 * separate local constant (ATTENTION_THRESHOLDS) with its own slightly different numbers, which let a
 * single campaign report show an insight and a recommendation that silently disagreed with each other
 * (e.g. a 12% report rate not flagged as "low" here while still triggering the "reinforce reporting"
 * recommendation built from the other file's cutoff). There is now exactly one place these numbers live. */
export function buildInsights(kpis: CampaignKpis, previousScore: number | null, previousSent?: number): string[] {
  const insights: string[] = [];
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  // Too few sends to say anything about a rate (reports/reliability.ts): no finding, whatever the figures.
  if (!isUsable(kpis.sent)) return insights;
  if (kpis.clickRate > THRESHOLDS.HIGH_CLICK_RATE) {
    insights.push(`Taux de clic au-dessus du seuil de vigilance de ${pct(THRESHOLDS.HIGH_CLICK_RATE)} (${pct(kpis.clickRate)}).`);
  }
  if (kpis.submissionRate > THRESHOLDS.HIGH_SUBMISSION_RATE) {
    insights.push(`Saisies d’identifiants au-dessus du seuil de vigilance de ${pct(THRESHOLDS.HIGH_SUBMISSION_RATE)} (${pct(kpis.submissionRate)}).`);
  }
  if (kpis.sent > 0 && kpis.reportRate < THRESHOLDS.LOW_REPORT_RATE) {
    insights.push(`Faible taux de signalement : ${pct(kpis.reportRate)}, sous le seuil de vigilance de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.`);
  }
  // A score change is only compared with a previous campaign that itself rests on enough sends.
  const comparable = previousScore !== null && (previousSent === undefined || isUsable(previousSent));
  if (comparable && kpis.awarenessScore - previousScore! >= THRESHOLDS.SCORE_CHANGE) {
    insights.push(`Amélioration du score de sensibilisation par rapport à la campagne précédente (+${kpis.awarenessScore - previousScore!} points ; scénario et destinataires peuvent différer).`);
  } else if (comparable && previousScore! - kpis.awarenessScore >= THRESHOLDS.SCORE_CHANGE) {
    insights.push(`Baisse du score de sensibilisation par rapport à la campagne précédente (-${previousScore! - kpis.awarenessScore} points ; scénario et destinataires peuvent différer).`);
  }
  return insights;
}

/** Shared by CampaignAnalyticsService's public behaviorBreakdown() (org/multi-campaign reports) and
 * getReport() (single-campaign report), so both compute the exact same buckets from rows already fetched. */
export function computeBehaviorBreakdown(rows: RecipientFlagsRow[]) {
  const counts = { IGNORED: 0, OPENED_ONLY: 0, CLICKED_OR_VISITED: 0, SUBMITTED: 0, REPORTED: 0 };
  for (const row of rows.filter((r) => r.sent)) {
    const flags = toFlags(row);
    // A report counts as the outcome only when it came first; after a mistake, the mistake is the outcome.
    if (flags.reported && !flags.reportedAfterFailure) counts.REPORTED += 1;
    else if (flags.submitted) counts.SUBMITTED += 1;
    else if (flags.clicked || flags.visited) counts.CLICKED_OR_VISITED += 1;
    else if (flags.opened) counts.OPENED_ONLY += 1;
    else counts.IGNORED += 1;
  }
  return counts;
}

// --- exclusive reaction detail, people, timing — the extra figures of the reports ------------------------------------------

/**
 * Where the reports sit inside `computeBehaviorBreakdown`. That breakdown is exclusive and sums to the sends, and it ranks a
 * mistake above a late report ("after a mistake, the mistake is the outcome"): a person who clicked and THEN reported is counted
 * under the click, not under "reported". Reports are therefore split here, so the reports' total is always accounted for:
 *   reports (rate) = reportedFirst + reportedAfterClick + reportedAfterSubmit
 * `reportedFirst`: the first report came strictly before any click, visit or submission.
 */
export type ReactionDetail = { reportedFirst: number; reportedAfterClick: number; reportedAfterSubmit: number };

export function computeReactionDetail(rows: RecipientFlagsRow[]): ReactionDetail {
  const detail: ReactionDetail = { reportedFirst: 0, reportedAfterClick: 0, reportedAfterSubmit: 0 };
  for (const row of rows.filter((r) => r.sent && r.reported)) {
    const flags = toFlags(row);
    if (!flags.reportedAfterFailure) detail.reportedFirst += 1;
    else if (flags.submitted) detail.reportedAfterSubmit += 1;
    else detail.reportedAfterClick += 1;
  }
  return detail;
}

/** Sends in campaigns that had a page to type on: the only sends where a submission can exist. Every other send CANNOT submit —
 * counting it in the submission rate's denominator lowers the rate without any person having behaved better. */
export function submissionMeasurableSends(rows: RecipientFlagsRow[]): number {
  return rows.filter((r) => r.sent && r.landingPageTemplateId).length;
}

/** Distinct PEOPLE (a person receiving three campaigns is one person, three sends). Counts only: no name leaves this function. */
export type PeopleStats = { distinct: number; clickedAtLeastOnce: number; submittedAtLeastOnce: number; reportedAtLeastOnce: number; clickedInSeveralCampaigns: number | null };

export function computePeopleStats(rows: RecipientFlagsRow[], minGroupSize: number): PeopleStats | null {
  const byPerson = new Map<string, { clickedCampaigns: Set<string>; submitted: boolean; reported: boolean }>();
  for (const row of rows.filter((r) => r.sent && r.employeeId)) {
    const person = byPerson.get(row.employeeId!) ?? { clickedCampaigns: new Set<string>(), submitted: false, reported: false };
    if (row.clicked) person.clickedCampaigns.add(row.campaignId);
    if (row.submitted) person.submitted = true;
    if (row.reported) person.reported = true;
    byPerson.set(row.employeeId!, person);
  }
  if (byPerson.size === 0) return null;
  const people = [...byPerson.values()];
  return {
    distinct: people.length,
    clickedAtLeastOnce: people.filter((p) => p.clickedCampaigns.size > 0).length,
    submittedAtLeastOnce: people.filter((p) => p.submitted).length,
    reportedAtLeastOnce: people.filter((p) => p.reported).length,
    // "Several campaigns" pins down individuals in a tiny population: only given when the population itself clears the threshold.
    clickedInSeveralCampaigns: people.length >= minGroupSize ? people.filter((p) => p.clickedCampaigns.size >= 2).length : null,
  };
}

/** How fast people react, from the send to their FIRST click and FIRST report. A median needs enough observations to mean anything. */
export type TimingStats = { clicks: number; clickMedianMinutes: number | null; clickWithinHourShare: number | null; reports: number; reportMedianMinutes: number | null };
export const MIN_TIMING_OBSERVATIONS = 5;

export function computeTimingStats(rows: RecipientFlagsRow[]): TimingStats | null {
  const delays = (pick: (r: RecipientFlagsRow) => string | null | undefined) => rows
    .filter((r) => r.sent && r.sentAt && pick(r))
    .map((r) => (new Date(pick(r)!).getTime() - new Date(r.sentAt!).getTime()) / 60000)
    .filter((m) => Number.isFinite(m) && m >= 0);
  const clicks = delays((r) => r.firstClickAt);
  const reports = delays((r) => r.firstReportAt);
  if (clicks.length < MIN_TIMING_OBSERVATIONS && reports.length < MIN_TIMING_OBSERVATIONS) return null;
  const enoughClicks = clicks.length >= MIN_TIMING_OBSERVATIONS;
  const enoughReports = reports.length >= MIN_TIMING_OBSERVATIONS;
  return {
    clicks: clicks.length,
    clickMedianMinutes: enoughClicks ? median(clicks) : null,
    clickWithinHourShare: enoughClicks ? clicks.filter((m) => m <= 60).length / clicks.length : null,
    reports: reports.length,
    reportMedianMinutes: enoughReports ? median(reports) : null,
  };
}
