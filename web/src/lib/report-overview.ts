import { tr, tx } from './i18n';
import { decimal, withPercent } from './format-locale';
import type { FunnelStep } from '../components/analytics/FunnelChart';
import type { Analysis, SamplePolicy, Thresholds } from '../components/campaign-report/report-model';

/** `previous`/`delta` are null when there is nothing to compare with (api/src/reports/comparison.ts) — never a misleading 0. */
export type Kpi = { value: number; previous: number | null; delta: number | null };

export type ComparisonReason = 'NO_PREVIOUS_DATA' | 'CAMPAIGN_SELECTION' | 'SINGLE_CAMPAIGN';
/** Same wording as api/src/reports/comparison.ts, shown when a report carries no evolution. */
export const COMPARISON_REASON_LABELS: Record<ComparisonReason, string> = {
  NO_PREVIOUS_DATA: tx('aucune simulation envoyée sur la période précédente'),
  CAMPAIGN_SELECTION: tx('comparaison indisponible pour une sélection de campagnes'),
  SINGLE_CAMPAIGN: tx('rapport d’une seule campagne'),
};

export type PendingCampaign = { campaignId: string; name: string; status: string; measuredAt: string | null };

/** The shape ReportsService.getOverview()/getOverviewForRange() returns (api/src/reports/reports.service.ts) — shared by
 * the live filterable report and every archived snapshot, since ReportOverviewView renders either identically. */
export type ReportOverview = {
  organization: { name: string };
  /** The organisation's time zone the report's days and months were cut in (absent: UTC, reports archived before it). */
  timeZone?: string;
  period: { from: string; to: string };
  /** Absent in reports archived before it existed (their figures are kept as generated). */
  comparison?: { available: boolean; reason: ComparisonReason | null };
  hasData: boolean;
  /** The filters the figures were computed with (api/src/reports/reports.service.ts). */
  filters?: { campaignIds: string[]; groupId: string | null; status: string | null };
  /** Confidentiality threshold (api/src/common/privacy-settings.ts). Absent in reports archived before it existed — they used 2. */
  privacy?: { minGroupSize: number; suppressedGroup: boolean };
  /** The reader's groups when their access is limited to some (api/src/reports/report-audience.ts): figures cover them only. */
  restrictedToGroups?: string[] | null;
  /** 'final': figures cover the campaigns with final results only; `pending` are the period's others (api/src/reports/measurement.ts).
   * Absent in reports archived before it existed. */
  measurement?: { mode: 'final' | 'all'; observationDays: number; pending: PendingCampaign[]; provisional?: PendingCampaign[] };
  kpis: {
    campaignCount: Kpi; participantCount: Kpi; sent: Kpi;
    openRate: Kpi; clickRate: Kpi; submissionRate: Kpi; reportRate: Kpi; awarenessScore: Kpi;
  };
  funnel: FunnelStep[];
  /** One point per SEND day (`sent`: how many people received a simulation that day; absent in reports archived before it existed). */
  trend: Array<{ date: string; sent?: number; clickRate: number; submissionRate: number; reportRate: number }>;
  scoreTrend: Array<{ campaignId: string; name: string; score: number; date?: string }>;
  behaviorBreakdown: Record<string, number>;
  population: Array<{ groupId: string; name: string; people?: number; sent: number; openRate: number; clickRate: number; submissionRate: number; reportRate: number }>;
  campaigns: Array<{
    campaignId: string; name: string; status: string; startedAt?: string | null; completedAt?: string | null; hasLandingPage?: boolean;
    scenario?: { name: string; difficulty?: string | null } | null;
    kpis: { targeted: number; sent?: number; openRate: number; clickRate: number; clickedUnique?: number; submissionRate: number; submittedUnique?: number; reportRate: number; reportedUnique?: number; awarenessScore: number };
  }>;
  insights: string[];
  recommendations: string[];
  /** The counts behind the rates, and the sends of campaigns with a page to type on — the only ones where a submission can exist
   * (api/src/reports/reports.service.ts). Absent in reports archived before them. */
  counts?: { sent: number; submitted: number; targeted?: number; clicked?: number; visited?: number; reported?: number; openedDetected?: number; openedInferred?: number } | null;
  submissionMeasurable?: number | null;
  /** Method 2 (api/src/reports/report-analysis.ts): the rules engine's verdict, findings, actions and exclusive reactions. Absent in older archives. */
  analysis?: Analysis | null;
  scoreExplanation?: string;
  people?: { distinct: number; clickedAtLeastOnce: number; submittedAtLeastOnce: number; reportedAtLeastOnce: number; clickedInSeveralCampaigns: number } | null;
  timing?: { clicks: number; clickMedianMinutes: number | null; clickWithinHourShare: number | null; reports: number; reportMedianMinutes: number | null } | null;
  excluded?: { automated: number; late: number; afterReveal: number } | null;
  followUp?: Array<{ title: string; assigned: number; completed: number }> | null;
  groupName?: string | null;
  /** The server's vigilance cutoffs and sample policy — the live view only; the page never keeps a copy of them. */
  constants?: { thresholds: Thresholds; samplePolicy: SamplePolicy };
};

/** Credentials typed, as a share of the sends that could produce them. Null when every send could (or the report predates the base):
 * the plain submission rate is then the right figure. Without this, a campaign with no page to type on lowers the rate for nobody's behaviour. */
export function submissionOnMeasurableSends(overview: Pick<ReportOverview, 'counts' | 'submissionMeasurable'>): { rate: number; base: number } | null {
  const base = overview.submissionMeasurable;
  if (!overview.counts || base === null || base === undefined || base <= 0 || base >= overview.counts.sent) return null;
  return { rate: overview.counts.submitted / base, base };
}

export const STATUS_LABELS: Record<string, string> = { DRAFT: tx('Brouillon'), SCHEDULED: tx('Planifiée'), QUEUED: tx('En file'), RUNNING: tx('En cours'), PAUSED: tx('En pause'), COMPLETED: tx('Terminée'), CANCELLED: tx('Annulée'), FAILED: tx('Échec') };

export const BEHAVIOR_LABELS: Record<string, { label: string; color: string }> = {
  IGNORED: { label: 'Ignoré', color: '#3b82f6' },
  OPENED_ONLY: { label: 'Ouvert seulement', color: '#38bdf8' },
  CLICKED_OR_VISITED: { label: 'Cliqué', color: '#f59e0b' },
  SUBMITTED: { label: 'Informations soumises', color: '#f43f5e' },
  REPORTED: { label: 'Signalé avant tout clic', color: '#10b981' },
};

export const percent = (v: number) => withPercent(decimal(v * 100));
export const points = (v: number | null) => (v === null ? '' : tr('{count} pts', { count: Math.abs(Math.round(v * 100)) }));

// --- report archive (Rapports → Rapports périodiques) --------------------------------------------------------------------

export type ReportPeriodType = 'MONTH' | 'QUARTER';

/** `timeZone`: the zone the archive's month was cut in (the organisation's; UTC for archives made before that). */
export type ReportSnapshotSummary = { id: string; name: string; periodType: ReportPeriodType; periodFrom: string; periodTo: string; emailedAt: string | null; createdAt: string; timeZone?: string; delivery?: ReportDelivery };

/** Where the e-mailing of one report stands (api/src/reports/report-delivery.service.ts), for the CURRENT recipients. */
export type ReportDelivery = {
  summary: 'not-sent' | 'pending' | 'sent' | 'partial' | 'failed';
  /** Everyone who ever received it — a person removed from the list since still received it. */
  deliveredTo: number;
  recipientsNow: number;
  attempted: boolean;
  lastError: string | null;
  /** Archives made before deliveries were recorded: only the date they were sent is known. */
  legacyEmailed: boolean;
};

/** GET /reports/schedule: the schedule as it really is. */
export type ReportSchedule = {
  entitled: boolean;
  state: 'off' | 'no-recipients' | 'active';
  frequency: ReportFrequency;
  recipientCount: number;
  sendOnCampaignCompletion: boolean;
  timeZone: string;
  generationHour: number;
  next: { at: string; covers: string; periodType: ReportPeriodType } | null;
  lastReport: { id: string; name: string; summary: ReportDelivery['summary']; emailedAt: string | null } | null;
};

export type ReportDeliveryDetail = {
  recipients: Array<{ recipient: string; state: 'sent' | 'failed' | 'pending' | 'none'; attempts: number; lastAttemptAt: string | null; lastError: string | null }>;
  history: Array<{ recipient: string; status: 'PENDING' | 'SENT' | 'FAILED'; trigger: 'SCHEDULED' | 'RETRY' | 'MANUAL'; error: string | null; attemptedAt: string }>;
};
export type ReportSnapshotDetail = ReportSnapshotSummary & { overview: ReportOverview };

export type ReportFrequency = 'MONTHLY' | 'QUARTERLY';
export type ReportSettings = { enabled: boolean; frequency: ReportFrequency; recipients: string[]; sendOnCampaignCompletion: boolean };

const MONTH_NAMES_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** "août 2026" / "T3 2026" — matches api/src/reports/report-period.ts's periodLabel exactly, so the option list in the
 * "create a report" picker reads the same way the resulting report will be named. */
// The picker's options are LOCAL calendar months (the person's clock, normally the organisation's zone): only their year and
// month number are sent — the server cuts the month itself in the organisation's time zone (report-period.ts).
export function periodLabel(periodType: ReportPeriodType, from: Date): string {
  if (periodType === 'MONTH') return `${MONTH_NAMES_FR[from.getMonth()]} ${from.getFullYear()}`;
  return `T${Math.floor(from.getMonth() / 3) + 1} ${from.getFullYear()}`;
}

/** The last `count` calendar months (most recent first, including the current one), as local month-start dates — the
 * options offered by the "create a report" picker. */
export function recentMonths(count: number, reference = new Date()): Date[] {
  return Array.from({ length: count }, (_, i) => new Date(reference.getFullYear(), reference.getMonth() - i, 1));
}

/** The last `count` calendar quarters (most recent first, including the current one), as local quarter-start dates. */
export function recentQuarters(count: number, reference = new Date()): Date[] {
  const currentQuarterStartMonth = Math.floor(reference.getMonth() / 3) * 3;
  return Array.from({ length: count }, (_, i) => new Date(reference.getFullYear(), currentQuarterStartMonth - i * 3, 1));
}
