import { DIMENSION_KEYS, type DimensionKey, type DimensionScores } from './types';

/** Failure rates: a HIGH value means more risk. Reporting is the one dimension where HIGH means a good habit. */
const HIGHER_IS_RISK: ReadonlySet<DimensionKey> = new Set<DimensionKey>(['phishing', 'credential', 'attachment', 'socialEngineering', 'trainingEngagement', 'improvement']);

export type SkillBand = 'SOLID' | 'PRACTICE' | 'REINFORCE' | 'NOT_MEASURED';

export type SkillView = { key: DimensionKey; band: SkillBand };

/** Internal mastery on 0–100, where 100 is a habit fully in place. Never shown to the employee as a number. */
export function masteryOf(key: DimensionKey, value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return HIGHER_IS_RISK.has(key) ? 100 - value : value;
}

export function bandOf(mastery: number | null): SkillBand {
  if (mastery === null) return 'NOT_MEASURED';
  if (mastery >= 75) return 'SOLID';
  if (mastery >= 50) return 'PRACTICE';
  return 'REINFORCE';
}

const WEAKNESS_ORDER: Record<SkillBand, number> = { REINFORCE: 0, PRACTICE: 1, SOLID: 2, NOT_MEASURED: 3 };

/** Skills from the latest risk dimensions, weakest first, bands only. */
export function skillsFromDimensions(dimensions: DimensionScores): SkillView[] {
  return DIMENSION_KEYS
    .map((key) => ({ key, band: bandOf(masteryOf(key, dimensions[key])), mastery: masteryOf(key, dimensions[key]) }))
    .sort((a, b) => WEAKNESS_ORDER[a.band] - WEAKNESS_ORDER[b.band] || (a.mastery ?? 101) - (b.mastery ?? 101))
    .map(({ key, band }) => ({ key, band }));
}
