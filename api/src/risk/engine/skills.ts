import { behaviorsWeakestFirst, type BehaviorKey, type MasteryBand } from './behaviors';
import type { DimensionScores } from './types';

/** The person's own page ("Mon Cyber Health"): the four behaviours as bands, never numbers — the same reading as the dashboard (behaviors.ts). */
export type SkillBand = MasteryBand;

export type SkillView = { key: BehaviorKey; band: SkillBand };

/** The four behaviours from the latest risk dimensions, weakest first, bands only. A behaviour not measured comes last and is never shown as weak. */
export function skillsFromDimensions(dimensions: DimensionScores): SkillView[] {
  return behaviorsWeakestFirst(dimensions).map(({ key, band }) => ({ key, band }));
}
