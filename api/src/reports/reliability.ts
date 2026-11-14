// Statistical reliability of a figure — a notion distinct from confidentiality.
//
//   - CONFIDENTIALITY (common/privacy-settings.ts, default 5 people): below it, a result could single out individuals, so it is
//     hidden or marked. It counts DISTINCT PEOPLE and protects them.
//   - RELIABILITY (this file): below it, a rate rests on too few observations to support a conclusion, whoever is behind it. It
//     counts SENDS (one e-mail to one person for one campaign — the unit of every rate) and protects the READER from over-reading.
//
// A group of 6 people who each received one simulation is publishable (6 ≥ 5) and statistically thin (6 sends): both rules apply,
// independently. Pure and framework-free: the web, the PDF and the findings engine read the same constants.

export type Reliability = 'insufficient' | 'indicative' | 'reliable';

/**
 * Below `insufficientBelow` sends a rate moves by 10 points or more with a single reaction: no finding, alert, comparison or
 * recommendation is drawn from it, and the figure is shown as indicative. From `reliableFrom` sends the 95 % interval of a rate
 * around 20 % is about ±14 points or narrower: enough to compare it with a vigilance threshold. Between the two, a figure is
 * stated with its sample and flagged "indicatif". (The previous report code already treated fewer than 20 sends as "réduit".)
 */
export const SAMPLE_POLICY = { insufficientBelow: 10, reliableFrom: 30 } as const;

export function reliabilityOf(sends: number): Reliability {
  if (!Number.isFinite(sends) || sends < SAMPLE_POLICY.insufficientBelow) return 'insufficient';
  return sends < SAMPLE_POLICY.reliableFrom ? 'indicative' : 'reliable';
}

/** At least indicative: findings and comparisons may be drawn, with the sample written next to them. */
export const isUsable = (sends: number) => reliabilityOf(sends) !== 'insufficient';

export const RELIABILITY_LABEL: Record<Reliability, string> = { insufficient: 'insuffisant', indicative: 'indicatif', reliable: 'fiable' };

/** Wilson score interval (95 %) of `count` out of `total`, as rates in [0, 1]. Null without observations. */
export function wilsonInterval(count: number, total: number): { low: number; high: number } | null {
  if (!Number.isFinite(total) || total <= 0 || count < 0 || count > total) return null;
  const z = 1.959964;
  const p = count / total;
  const denominator = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

/** Median of a list of numbers; null when empty. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
