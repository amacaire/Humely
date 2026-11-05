// Pure (Jest-testable): the anonymised comparison between the clients of ONE portfolio — aggregates only.
//
// What anonymised means here. A figure is only ever compared with the AGGREGATE of the OTHER clients of the same cabinet (quartiles), never with
// another client's figure, name or identity. And an aggregate needs a crowd: with fewer than MIN_PEERS other measured clients a quartile would
// point at one or two of them, so nothing is shown at all (the same "do not designate someone" rule as the small-group suppression of the risk model).

import type { ReportRow } from './portfolio-report';

export const MIN_PEERS = 5;

export type Metric = 'score' | 'clickRate' | 'reportRate' | 'trainingRate';
export const METRICS: Array<{ key: Metric; label: string; lowerIsBetter: boolean; unit: string }> = [
  { key: 'score', label: 'Risque humain', lowerIsBetter: true, unit: '/ 100' },
  { key: 'clickRate', label: 'Taux de clic (90 j)', lowerIsBetter: true, unit: '%' },
  { key: 'reportRate', label: 'Taux de signalement (90 j)', lowerIsBetter: false, unit: '%' },
  { key: 'trainingRate', label: 'Formations terminées', lowerIsBetter: false, unit: '%' },
];

/** Linear-interpolation quartiles of a list (method "inclusive", the spreadsheet default). Empty list: nulls. */
export function quartiles(values: number[]): { p25: number | null; median: number | null; p75: number | null } {
  if (values.length === 0) return { p25: null, median: null, p75: null };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => { const pos = (sorted.length - 1) * q; const lo = Math.floor(pos); const hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); };
  const round = (v: number) => Math.round(v * 10) / 10;
  return { p25: round(at(0.25)), median: round(at(0.5)), p75: round(at(0.75)) };
}

const figures = (rows: ReportRow[], key: Metric): number[] => rows.map((r) => r[key]).filter((v): v is number => v !== null);

export type MetricAggregate = { key: Metric; label: string; unit: string; lowerIsBetter: boolean; n: number; suppressed: boolean; p25: number | null; median: number | null; p75: number | null };

/** The aggregate of each metric over the measured clients. Fewer than MIN_PEERS figures: suppressed, no number at all. */
export function aggregates(rows: ReportRow[]): MetricAggregate[] {
  return METRICS.map((m) => {
    const values = figures(rows, m.key);
    const suppressed = values.length < MIN_PEERS;
    return { key: m.key, label: m.label, unit: m.unit, lowerIsBetter: m.lowerIsBetter, n: values.length, suppressed, ...(suppressed ? { p25: null, median: null, p75: null } : quartiles(values)) };
  });
}

export type Band = 'BEST_QUARTILE' | 'ABOVE_MEDIAN' | 'BELOW_MEDIAN' | 'WORST_QUARTILE';
export const BAND_LABEL: Record<Band, string> = { BEST_QUARTILE: 'Dans le meilleur quart du portefeuille', ABOVE_MEDIAN: 'Mieux que la médiane du portefeuille', BELOW_MEDIAN: 'Moins bien que la médiane du portefeuille', WORST_QUARTILE: 'Dans le quart le moins bon du portefeuille' };

/**
 * Where a value stands against the OTHER clients (never including itself). Null when it has no value, or when fewer than MIN_PEERS others have one.
 * "Better" depends on the metric (a lower risk is better, a higher training rate is better).
 */
export function bandOf(value: number | null, peers: number[], lowerIsBetter: boolean): Band | null {
  if (value === null || peers.length < MIN_PEERS) return null;
  const { p25, median, p75 } = quartiles(peers);
  const goodness = (v: number) => (lowerIsBetter ? -v : v);
  const [g, q1, m, q3] = lowerIsBetter ? [goodness(value), goodness(p75!), goodness(median!), goodness(p25!)] : [value, p25!, median!, p75!];
  // In "goodness" space higher is better: q1 is the low quartile boundary, q3 the high one.
  if (g >= q3) return 'BEST_QUARTILE';
  if (g >= m) return 'ABOVE_MEDIAN';
  if (g > q1) return 'BELOW_MEDIAN';
  return 'WORST_QUARTILE';
}

export type ClientPosition = { organizationId: string; bands: Partial<Record<Metric, Band | null>> };
/** Each client against the others. A client's own figures never take part in its own comparison. */
export function positions(rows: ReportRow[]): ClientPosition[] {
  return rows.map((r) => ({
    organizationId: r.organizationId,
    bands: Object.fromEntries(METRICS.map((m) => [m.key, bandOf(r[m.key], figures(rows.filter((o) => o.organizationId !== r.organizationId), m.key), m.lowerIsBetter)])) as ClientPosition['bands'],
  }));
}
