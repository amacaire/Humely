// Pure module (Jest-testable): the organisation's one confidentiality threshold for group figures.
import { CURRENT_MODEL, type RiskModelConfig } from '../risk/engine/config';
import { CAMPAIGN_REPORT_OBSERVATION_DAYS } from '../reports/campaign-report-timing';

/**
 * Below this many people, a group's figures are not shown — on the Reports page (per-group table, group filter) and in the
 * Human Risk centre alike: a "group rate" computed on 2 or 3 people is almost an individual result. One threshold for the
 * whole product, set per organisation (Paramètres → Human Risk). The default is the risk model's own value.
 */
export const DEFAULT_MIN_GROUP_SIZE = CURRENT_MODEL.aggregation.minGroupSizeForDisplay;
/** Never lower than 3: a group of 1 or 2 is a person, not a group. */
export const MIN_GROUP_SIZE_FLOOR = 3;
export const MIN_GROUP_SIZE_CEILING = 50;

/** How long individual simulation results stay attached to a person, in months — or kept until erased (null, the default).
 * Past it, the person's results of a campaign are pseudonymised (privacy/results-retention.service.ts): the campaign's
 * figures stay, who did what goes. A short list of values rather than a free number: each is a policy a DPO can name. */
export const RESULTS_RETENTION_MONTHS = [6, 12, 24, 36] as const;

/** Days after a campaign's last sending during which reactions count: its results are final, and its report e-mailed, after them. */
export const OBSERVATION_DAYS_MIN = 1;
export const OBSERVATION_DAYS_MAX = 90;

export type PrivacySettings = { minGroupSize: number; resultsRetentionMonths: number | null; observationDays: number };

/** The moment before which a campaign's individual results are due for pseudonymisation. */
export function retentionCutoff(now: Date, months: number): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff;
}

/** The risk model with the organisation's threshold in place of its default — the only parameter an organisation may change. */
export function modelWithMinGroupSize(config: RiskModelConfig, minGroupSize: number): RiskModelConfig {
  if (config.aggregation.minGroupSizeForDisplay === minGroupSize) return config;
  return { ...config, aggregation: { ...config.aggregation, minGroupSizeForDisplay: minGroupSize } };
}

/**
 * Whether a report narrowed to some people (a group filter, or a membership limited to some groups) must be blanked: fewer
 * people than the threshold are almost individuals, unless the reader may see individual results anyway.
 */
export function isBelowThreshold(input: { narrowed: boolean; canSeeIndividuals: boolean; people: number; minGroupSize: number }): boolean {
  return input.narrowed && !input.canSeeIndividuals && input.people > 0 && input.people < input.minGroupSize;
}

export function sanitizePrivacySettings(raw: unknown): PrivacySettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const value = typeof src.minGroupSize === 'number' && Number.isFinite(src.minGroupSize) ? Math.round(src.minGroupSize) : DEFAULT_MIN_GROUP_SIZE;
  const retention = (RESULTS_RETENTION_MONTHS as readonly number[]).includes(src.resultsRetentionMonths as number) ? (src.resultsRetentionMonths as number) : null;
  const days = typeof src.observationDays === 'number' && Number.isFinite(src.observationDays) ? Math.round(src.observationDays) : CAMPAIGN_REPORT_OBSERVATION_DAYS;
  return { minGroupSize: Math.min(MIN_GROUP_SIZE_CEILING, Math.max(MIN_GROUP_SIZE_FLOOR, value)), resultsRetentionMonths: retention, observationDays: Math.min(OBSERVATION_DAYS_MAX, Math.max(OBSERVATION_DAYS_MIN, days)) };
}
