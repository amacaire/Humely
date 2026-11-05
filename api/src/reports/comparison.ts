// Pure module (Jest-testable): when a report may say "vs the previous period", and the figures it then shows.

export type ComparisonReason = 'NO_PREVIOUS_DATA' | 'CAMPAIGN_SELECTION' | 'SINGLE_CAMPAIGN';
export type Comparison = { available: boolean; reason: ComparisonReason | null };
/** `previous`/`delta` are null when there is nothing to compare with — never a 0 that would read as "+33 pts". */
export type Kpi = { value: number; previous: number | null; delta: number | null };

export const COMPARISON_REASON_LABELS: Record<ComparisonReason, string> = {
  NO_PREVIOUS_DATA: 'aucune simulation envoyée sur la période précédente',
  CAMPAIGN_SELECTION: 'comparaison indisponible pour une sélection de campagnes',
  SINGLE_CAMPAIGN: 'rapport d’une seule campagne',
};

/**
 * A previous period is a reference only if simulations were actually sent in it, and only for a whole period: with a
 * hand-picked set of campaigns there is no equivalent "previous selection" — comparing it with ALL the previous period's
 * campaigns would mix two different things.
 */
export function decideComparison(input: { explicitCampaignSelection: boolean; previousSent: number }): Comparison {
  if (input.explicitCampaignSelection) return { available: false, reason: 'CAMPAIGN_SELECTION' };
  if (input.previousSent <= 0) return { available: false, reason: 'NO_PREVIOUS_DATA' };
  return { available: true, reason: null };
}

/** A KPI with its evolution when comparable — rates rounded to 3 decimals like the rates themselves. */
export function kpi(value: number, previous: number, comparison: Comparison): Kpi {
  if (!comparison.available) return { value, previous: null, delta: null };
  return { value, previous, delta: Number((value - previous).toFixed(3)) };
}
