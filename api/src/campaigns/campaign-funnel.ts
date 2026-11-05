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

import { averageScore, scoreRecipient, SCORE_EXPLANATION, type RecipientBehaviorFlags } from './awareness-score';
import { THRESHOLDS } from '../reports/thresholds';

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
export function buildInsights(kpis: CampaignKpis, previousScore: number | null): string[] {
  const insights: string[] = [];
  if (kpis.clickRate > THRESHOLDS.HIGH_CLICK_RATE) {
    insights.push(`Taux de clic particulièrement élevé (>${Math.round(THRESHOLDS.HIGH_CLICK_RATE * 100)}%) : une sensibilisation ciblée est recommandée.`);
  }
  if (kpis.submissionRate > THRESHOLDS.HIGH_SUBMISSION_RATE) {
    insights.push(`Saisies d’identifiants fréquentes (>${Math.round(THRESHOLDS.HIGH_SUBMISSION_RATE * 100)}%) : un nombre significatif de destinataires sont allés jusqu’à valider le formulaire de la page de simulation.`);
  }
  if (kpis.sent > 0 && kpis.reportRate < THRESHOLDS.LOW_REPORT_RATE) {
    insights.push(`Faible taux de signalement (<${Math.round(THRESHOLDS.LOW_REPORT_RATE * 100)}%) : le réflexe de signalement reste à renforcer.`);
  }
  if (previousScore !== null && kpis.awarenessScore - previousScore >= THRESHOLDS.SCORE_CHANGE) {
    insights.push(`Amélioration significative du score de sensibilisation par rapport à la campagne précédente (+${kpis.awarenessScore - previousScore} points).`);
  } else if (previousScore !== null && previousScore - kpis.awarenessScore >= THRESHOLDS.SCORE_CHANGE) {
    insights.push(`Baisse du score de sensibilisation par rapport à la campagne précédente (-${previousScore - kpis.awarenessScore} points).`);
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
