import { isoWeekKey, deriveAwards, dedupeAwards } from './awards';
import { localDateParts, startOfLocalDay } from '../../common/zoned-time';
import { DIFFICULTY_RANK, type Difficulty, type Exposure, type RealReportFact, type TrainingItem } from './types';

export type ChallengeMetric = 'reports' | 'positiveActions' | 'comebacks' | 'appliedLearning' | 'trainings';

/** Stored as JSON on the challenge and snapshotted on the progress row (`definition`) so that adaptive missions can reuse it later. */
export interface ChallengeObjective {
  metric: ChallengeMetric;
  target: number;
  minDifficulty?: Difficulty;
}

export type ChallengeKind = 'ONE_OFF' | 'WEEKLY' | 'PERSONAL';

export interface ChallengeDef {
  slug: string;
  title: string;
  description: string;
  kind: ChallengeKind;
  objective: ChallengeObjective;
  xpReward: number;
  badgeSlug?: string;
}

/** Global catalogue (seeded). Organisations may add their own rows later; this is the starter set. */
export const CHALLENGE_CATALOG: ChallengeDef[] = [
  { slug: 'vigilance-de-la-semaine', title: 'Vigilance de la semaine', description: 'Deux bonnes actions cette semaine : signaler, gérer une simulation sans interagir ou terminer une formation.', kind: 'WEEKLY', objective: { metric: 'positiveActions', target: 2 }, xpReward: 30 },
  { slug: 'phishing-hunter', title: 'Phishing Hunter', description: 'Signalez 3 messages suspects de difficulté moyenne ou plus.', kind: 'ONE_OFF', objective: { metric: 'reports', target: 3, minDifficulty: 'MEDIUM' }, xpReward: 80 },
  { slug: 'retour-en-force', title: 'Retour en force', description: 'Mettez en pratique ce que vous avez appris : réussissez une simulation après une formation.', kind: 'PERSONAL', objective: { metric: 'appliedLearning', target: 1 }, xpReward: 60 },
];

export function currentPeriodKey(def: Pick<ChallengeDef, 'kind'>, now: Date, timeZone = 'UTC'): string {
  return def.kind === 'WEEKLY' ? isoWeekKey(now, timeZone) : 'ONCE';
}

/** Monday 00:00 to the next Monday 00:00, local time of the organisation (a DST week is 167 or 169 hours, not 168). */
function weekBounds(now: Date, timeZone = 'UTC'): { from: Date; to: Date } {
  const local = localDateParts(now, timeZone);
  const weekday = (new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() + 6) % 7; // 0 = Monday
  return { from: startOfLocalDay(local.year, local.month, local.day - weekday, timeZone), to: startOfLocalDay(local.year, local.month, local.day - weekday + 7, timeZone) };
}

export interface ChallengeState {
  progress: number;
  target: number;
  percent: number;
  complete: boolean;
}

/**
 * Progress is COMPUTED from recorded facts, never reported by the client. Non-weekly challenges count from `since`
 * (the moment the person started them), weekly ones from the start of the current ISO week.
 */
export function evaluateChallenge(def: Pick<ChallengeDef, 'kind' | 'objective'>, input: { exposures: Exposure[]; trainings: TrainingItem[]; realReports?: RealReportFact[]; timeZone?: string }, opts: { now: Date; since?: Date | null }): ChallengeState {
  const window = def.kind === 'WEEKLY' ? weekBounds(opts.now, input.timeZone) : { from: opts.since ?? new Date(0), to: new Date(8.64e15) };
  const awards = dedupeAwards(deriveAwards(input)).filter((a) => a.occurredAt >= window.from && a.occurredAt < window.to);
  const floor = def.objective.minDifficulty ? DIFFICULTY_RANK[def.objective.minDifficulty] : 0;
  const count = (types: string[], gate = false) =>
    awards.filter((a) => types.includes(a.eventType) && (!gate || DIFFICULTY_RANK[(a.metadata.difficulty as Difficulty) ?? 'MEDIUM'] >= floor)).length;
  const value = {
    reports: count(['PHISHING_REPORTED'], true),
    positiveActions: count(['PHISHING_REPORTED', 'REAL_PHISHING_REPORTED', 'SIMULATION_AVOIDED', 'TRAINING_COMPLETED', 'LEARNING_COMPLETED']),
    comebacks: count(['COMEBACK']),
    appliedLearning: count(['APPLIED_LEARNING']),
    trainings: count(['TRAINING_COMPLETED', 'LEARNING_COMPLETED']),
  }[def.objective.metric];
  const target = Math.max(1, def.objective.target);
  const progress = Math.min(value, target);
  return { progress, target, percent: Math.round((progress / target) * 100), complete: value >= target };
}
