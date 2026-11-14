// What an organisation WITHOUT the `risk.detail` feature (Essentiel) gets of Humely Risques Humains: the global score and its trend, nothing else.
// Done by an explicit projection of the full overview (a whitelist, never "remove what is paid"): a field added to the overview tomorrow is therefore
// NOT exposed to Essentiel by default. Pure module so it is unit-tested; the controller applies it server-side, which is what protects the detail.

/** Fields of the full overview that make up "the score and its trend". */
export const LITE_OVERVIEW_FIELDS = ['state', 'period', 'model', 'hero', 'maturity', 'series', 'executiveSummary', 'calculatedAt', 'scope', 'suppressed', 'suppressedReason', 'minGroupSize', 'coverage'] as const;

export type LiteOverview = Record<string, unknown> & { lite: true };

export function toLiteOverview(overview: Record<string, unknown>): LiteOverview {
  const out: Record<string, unknown> = {};
  for (const field of LITE_OVERVIEW_FIELDS) if (field in overview) out[field] = overview[field];
  return { ...out, lite: true };
}

/** The `trend` endpoint's payload is already limited to period, series, markers and hero; the lite version drops the chart markers (campaign and training events). */
export function toLiteTrend(trend: { period: unknown; series: unknown; markers?: unknown; hero: unknown }) {
  return { period: trend.period, series: trend.series, hero: trend.hero, lite: true as const };
}
