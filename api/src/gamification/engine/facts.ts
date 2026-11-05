import { GAMIFICATION_V1 } from './config';
import { deriveAwards, deriveRetests, dedupeAwards } from './awards';
import { computeStreak } from './streak';
import { levelForXp } from './levels';
import { localDayOf } from '../../common/zoned-time';
import { DIFFICULTY_RANK, type EmployeeFacts, type Exposure, type TrainingItem } from './types';

/** Behavioural facts feeding badge criteria. Counts of positive behaviours only: no click/error count is produced. */
/** `timeZone`: the organisation's (UTC when not given) — weeks of the "avoided" cap and active days are local. */
export function buildFacts(input: { exposures: Exposure[]; trainings: TrainingItem[]; totalXp: number; activeDays?: number; timeZone?: string }): EmployeeFacts {
  const exposures = [...input.exposures].sort((a, b) => a.at.getTime() - b.at.getTime());
  const awards = dedupeAwards(deriveAwards({ exposures, trainings: input.trainings, timeZone: input.timeZone }));
  const dayOf = localDayOf(input.timeZone ?? 'UTC');
  const retests = deriveRetests(exposures, input.trainings);
  const success = (e: Exposure) => !e.failed && (e.reported || e.campaignCompleted);
  const categorySuccesses: Record<string, number> = {};
  for (const e of exposures) {
    if (success(e) && DIFFICULTY_RANK[e.difficulty] >= DIFFICULTY_RANK.MEDIUM) categorySuccesses[e.category] = (categorySuccesses[e.category] ?? 0) + 1;
  }
  const categories = new Set(exposures.filter(success).map((e) => e.category));
  const streak = computeStreak(exposures);
  const count = (type: string) => awards.filter((a) => a.eventType === type).length;
  const lastFailed = exposures.length > 0 && exposures[exposures.length - 1].failed;
  return {
    reported: exposures.filter((e) => e.reported).length,
    reportedHard: exposures.filter((e) => e.reported && DIFFICULTY_RANK[e.difficulty] >= DIFFICULTY_RANK.HARD).length,
    successes: exposures.filter(success).length,
    successesHard: exposures.filter((e) => success(e) && DIFFICULTY_RANK[e.difficulty] >= DIFFICULTY_RANK.HARD).length,
    trainings: input.trainings.filter((t) => t.kind === 'TRAINING').length,
    learnings: input.trainings.filter((t) => t.kind === 'LEARNING').length,
    quizzesHigh: input.trainings.filter((t) => t.score !== null && t.score >= GAMIFICATION_V1.quizHighScore).length,
    comebacks: count('COMEBACK'),
    retestSuccesses: retests.filter((r) => r.success).length,
    improving: lastFailed ? 0 : retests.filter((r) => r.success).length,
    categorySuccesses,
    distinctCategories: categories.size,
    streakCurrent: streak.current,
    streakBest: streak.best,
    activeDays: input.activeDays ?? new Set(awards.map((a) => dayOf(a.occurredAt))).size,
    level: levelForXp(input.totalXp).level,
  };
}
