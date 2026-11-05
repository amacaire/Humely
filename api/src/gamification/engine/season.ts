import { GAMIFICATION_V1, XP_LABELS } from './config';
import { isoWeekKey } from './awards';
import { localDateParts, startOfLocalDay } from '../../common/zoned-time';
import type { XpEventType } from './types';

/**
 * Monthly seasons of the Cyber League. Design intent (see docs/features/gamification.md):
 *  - XP stays the permanent progression (levels); SEASON POINTS are the monthly competition and restart every month;
 *  - the score measures behaviour, not exposure: each kind of action is paid in full up to a weekly quota, then less,
 *    so receiving more simulations or being assigned more courses cannot buy a place;
 *  - badge bonuses are recognition, not performance: they never count (they are derived from behaviours already paid);
 *  - only two capped bonuses (variety, regularity) — simple to explain, hard to farm.
 * Pure and deterministic: same events in, same ranking out. No Nest / DB imports.
 */
export const SEASON_V1 = {
  version: 'SEASON_V1',
  /** Per (ISO week, kind of action): 1st–3rd at full value, 4th–6th at half, then nothing — a hard weekly ceiling, so volume can never buy a place. */
  quota: { full: 3, reduced: 6, reducedFactor: 0.5 },
  /** Bonus when the month mixes families of actions (reflexes, learning, challenges). */
  varietyBonus: { 2: 0.1, 3: 0.2 } as Record<number, number>,
  /** +5 % per additional active week, up to +15 %. */
  regularityBonus: { perWeek: 0.05, max: 0.15 },
  maxMultiplier: 1.35,
  /** The title needs a real month of activity, and a real competition. */
  title: { minScore: 60, minParticipants: 3 },
  podiumSize: 3,
  /** "Plus belle progression" needs a base on both months (a % of nothing means nothing) and is awarded outside the podium. */
  rising: { minPrevious: 30, minCurrent: 30 },
  /** Collective goal: share of active people who scored this month. */
  collectiveTarget: 50,
  historyMonths: 6,
} as const;

export type SeasonFamily = 'REFLEX' | 'LEARNING' | 'CHALLENGE';

/** Which family each XP event belongs to. Anything absent (badge bonuses…) does not count toward the season. */
const FAMILY_OF: Partial<Record<XpEventType, SeasonFamily>> = {
  PHISHING_REPORTED: 'REFLEX',
  REAL_PHISHING_REPORTED: 'REFLEX',
  SIMULATION_AVOIDED: 'REFLEX',
  COMEBACK: 'REFLEX',
  APPLIED_LEARNING: 'REFLEX',
  LEARNING_COMPLETED: 'LEARNING',
  TRAINING_COMPLETED: 'LEARNING',
  QUIZ_PASSED: 'LEARNING',
  CHALLENGE_COMPLETED: 'CHALLENGE',
};

/** Repeatable actions are quota'd; rare, gated outcomes (comeback, applied learning, challenge) are never diminished. */
const QUOTA_TYPES = new Set<string>(['PHISHING_REPORTED', 'REAL_PHISHING_REPORTED', 'SIMULATION_AVOIDED', 'LEARNING_COMPLETED', 'TRAINING_COMPLETED', 'QUIZ_PASSED']);

export const FAMILY_LABELS: Record<SeasonFamily, string> = { REFLEX: 'Réflexes', LEARNING: 'Formation', CHALLENGE: 'Défis' };

export interface SeasonEvent {
  eventType: string;
  xp: number;
  at: Date;
  sourceId: string;
}

// ---------------------------------------------------------------------------------------------
// Season keys: calendar months of the ORGANISATION's time zone (`timeZone`, UTC when not given) — a report at 00:30 on
// 1 November in Paris belongs to November. Keys themselves ('2026-11') are zone-free; only their boundaries depend on it.
// ---------------------------------------------------------------------------------------------

const KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAY_MS = 86_400_000;

const keyOf = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/** The year and month (1–12) of a valid key, or null. */
function keyParts(key: string): { year: number; month: number } | null {
  const match = KEY.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return null;
  return { year, month: Number(match[2]) };
}

export const seasonKeyOf = (date: Date, timeZone = 'UTC'): string => {
  const local = localDateParts(date, timeZone);
  return keyOf(local.year, local.month);
};

/** [start, end): local midnight on the 1st of the month to local midnight on the 1st of the next, in the organisation's zone. */
export function parseSeasonKey(key: string, timeZone = 'UTC'): { start: Date; end: Date } | null {
  const parts = keyParts(key);
  if (!parts) return null;
  return { start: startOfLocalDay(parts.year, parts.month, 1, timeZone), end: startOfLocalDay(parts.year, parts.month + 1, 1, timeZone) };
}

export function shiftSeasonKey(key: string, delta: number): string {
  const parts = keyParts(key);
  if (!parts) return key;
  const index = parts.year * 12 + (parts.month - 1) + delta;
  return keyOf(Math.floor(index / 12), (index % 12) + 1);
}

export const previousSeasonKey = (key: string): string => shiftSeasonKey(key, -1);

export function seasonLabel(key: string): string {
  const parts = keyParts(key);
  return parts ? `${MONTHS[parts.month - 1]} ${parts.year}` : key;
}

/** A season is closed once its last day has passed in the organisation's zone (the current month is always open). */
export const isSeasonClosed = (key: string, now: Date, timeZone = 'UTC'): boolean => {
  const bounds = parseSeasonKey(key, timeZone);
  return bounds ? now.getTime() >= bounds.end.getTime() : false;
};

/** Whole days left including today (0 once closed). */
export function daysLeftInSeason(key: string, now: Date, timeZone = 'UTC'): number {
  const bounds = parseSeasonKey(key, timeZone);
  if (!bounds || now.getTime() >= bounds.end.getTime()) return 0;
  return Math.max(1, Math.ceil((bounds.end.getTime() - now.getTime()) / DAY_MS));
}

/** The `count` most recent seasons ending at `key` (oldest first). */
export const recentSeasonKeys = (key: string, count: number): string[] => Array.from({ length: count }, (_, i) => shiftSeasonKey(key, i - (count - 1)));

// ---------------------------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------------------------

export interface SeasonScore {
  /** Final points of the season. */
  score: number;
  /** XP of the counted events before the weekly quota. */
  rawBase: number;
  /** Points after the weekly quota (before bonuses). */
  base: number;
  /** Points not counted because of the weekly quota. */
  reduced: number;
  varietyBonus: number;
  regularityBonus: number;
  multiplier: number;
  activeWeeks: number;
  families: SeasonFamily[];
  eventCount: number;
  /** Date of the last event that actually EARNED points (one past the weekly ceiling earns 0 and does not move it): "who got
   * there first" is the tie-break of last resort but one — one more good action can never cost a tie. */
  lastEventAt: Date | null;
}

export const EMPTY_SCORE: SeasonScore = { score: 0, rawBase: 0, base: 0, reduced: 0, varietyBonus: 0, regularityBonus: 0, multiplier: 1, activeWeeks: 0, families: [], eventCount: 0, lastEventAt: null };

/** Points of one person for one season, from their XP journal. Events outside the month are ignored. */
export function scoreSeason(events: SeasonEvent[], key: string, timeZone = 'UTC'): SeasonScore {
  const bounds = parseSeasonKey(key, timeZone);
  if (!bounds) return { ...EMPTY_SCORE };
  const inWindow = events
    .filter((e) => e.at >= bounds.start && e.at < bounds.end && FAMILY_OF[e.eventType as XpEventType] && e.xp > 0)
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.eventType.localeCompare(b.eventType) || a.sourceId.localeCompare(b.sourceId));
  if (inWindow.length === 0) return { ...EMPTY_SCORE };

  const q = SEASON_V1.quota;
  const perWeekType = new Map<string, number>();
  const weeks = new Set<string>();
  const families = new Set<SeasonFamily>();
  let rawBase = 0;
  let base = 0;
  let lastScoringAt: Date | null = null;
  for (const event of inWindow) {
    const week = isoWeekKey(event.at, timeZone);
    weeks.add(week);
    families.add(FAMILY_OF[event.eventType as XpEventType]!);
    rawBase += event.xp;
    let factor = 1;
    if (QUOTA_TYPES.has(event.eventType)) {
      const slot = `${week}|${event.eventType}`;
      const n = (perWeekType.get(slot) ?? 0) + 1;
      perWeekType.set(slot, n);
      factor = n <= q.full ? 1 : n <= q.reduced ? q.reducedFactor : 0;
    }
    base += event.xp * factor;
    if (event.xp * factor > 0) lastScoringAt = event.at;
  }
  const varietyBonus = SEASON_V1.varietyBonus[families.size] ?? 0;
  const regularityBonus = Math.min(SEASON_V1.regularityBonus.max, Math.max(0, weeks.size - 1) * SEASON_V1.regularityBonus.perWeek);
  const multiplier = Math.min(SEASON_V1.maxMultiplier, 1 + varietyBonus + regularityBonus);
  const roundedBase = Math.round(base);
  return {
    score: Math.round(base * multiplier),
    rawBase,
    base: roundedBase,
    reduced: Math.max(0, rawBase - roundedBase),
    varietyBonus,
    regularityBonus,
    multiplier: Math.round(multiplier * 100) / 100,
    activeWeeks: weeks.size,
    families: [...families].sort(),
    eventCount: inWindow.length,
    lastEventAt: lastScoringAt,
  };
}

/** Score of each of the given seasons (oldest first) — the personal monthly history. */
export const seasonHistory = (events: SeasonEvent[], keys: string[], timeZone = 'UTC'): { key: string; label: string; score: number }[] =>
  keys.map((key) => ({ key, label: seasonLabel(key), score: scoreSeason(events, key, timeZone).score }));

// ---------------------------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------------------------

export interface SeasonCandidate {
  employeeId: string;
  score: SeasonScore;
}

/**
 * Deterministic order, documented in the UI: points, then the number of active weeks (regularity), then whoever reached
 * the score FIRST, then a stable technical id as a last resort. Nobody with 0 points is ranked (except `keepId`).
 */
export function compareSeason(a: SeasonCandidate, b: SeasonCandidate): number {
  return (
    b.score.score - a.score.score ||
    b.score.activeWeeks - a.score.activeWeeks ||
    (a.score.lastEventAt?.getTime() ?? Infinity) - (b.score.lastEventAt?.getTime() ?? Infinity) ||
    a.employeeId.localeCompare(b.employeeId)
  );
}

export type Ranked<T> = T & { rank: number; tied: boolean };

export function rankSeason<T extends SeasonCandidate>(candidates: T[], keepId?: string | null): Ranked<T>[] {
  const sorted = candidates.filter((c) => c.score.score > 0 || (keepId && c.employeeId === keepId)).sort(compareSeason);
  return sorted.map((c, index) => ({
    ...c,
    rank: index + 1,
    tied: (index > 0 && sorted[index - 1].score.score === c.score.score) || (index < sorted.length - 1 && sorted[index + 1].score.score === c.score.score),
  }));
}

export interface SeasonOutcome<T> {
  podium: Ranked<T>[];
  participants: number;
  /** A title needs enough people and a real month of activity: otherwise the podium is shown, unofficial. */
  titleEligible: boolean;
}

export function seasonOutcome<T extends SeasonCandidate>(ranked: Ranked<T>[]): SeasonOutcome<T> {
  const scoring = ranked.filter((r) => r.score.score > 0);
  return {
    podium: scoring.slice(0, SEASON_V1.podiumSize),
    participants: scoring.length,
    titleEligible: scoring.length >= SEASON_V1.title.minParticipants && (scoring[0]?.score.score ?? 0) >= SEASON_V1.title.minScore,
  };
}

/**
 * "Plus belle progression": the biggest gain over the previous month among people OUTSIDE the podium (the podium is
 * already a recognition) who had a real base both months — the way in for everyone who is not going to win on volume.
 */
export function risingStar<T extends SeasonCandidate & { previousScore: number }>(ranked: Ranked<T>[]): Ranked<T> | null {
  const outside = ranked.slice(SEASON_V1.podiumSize).filter((r) => r.previousScore >= SEASON_V1.rising.minPrevious && r.score.score >= SEASON_V1.rising.minCurrent && r.score.score > r.previousScore);
  if (outside.length === 0) return null;
  return [...outside].sort((a, b) => b.score.score - b.previousScore - (a.score.score - a.previousScore) || compareSeason(a, b))[0];
}

/** "Top 10 %", "Top 25 %", "Top 50 %" — never a low band: nobody is told they are in the bottom half. */
export function percentBand(rank: number, total: number): number | null {
  if (total < 5 || rank < 1) return null;
  const pct = (rank / total) * 100;
  return [10, 25, 50].find((band) => pct <= band) ?? null;
}

/** One more point than the other person's total, so the overtaking is unconditional whatever the tie-break. */
export const pointsToOvertake = (mine: number, theirs: number): number => Math.max(1, theirs - mine + 1);

export interface Gap {
  points: number;
  /** Rank of the person to overtake. */
  toRank: number;
}

/** Points needed to overtake the person right above (one more than their total, so the win is unconditional). */
export function gapToNext<T extends SeasonCandidate>(ranked: Ranked<T>[], employeeId: string): Gap | null {
  const me = ranked.find((r) => r.employeeId === employeeId);
  if (!me || me.rank <= 1) return null;
  const above = ranked[me.rank - 2];
  return { points: pointsToOvertake(me.score.score, above.score.score), toRank: above.rank };
}

/** Points needed to reach the podium (null when already on it or when the podium is not full yet). */
export function gapToPodium<T extends SeasonCandidate>(ranked: Ranked<T>[], employeeId: string): Gap | null {
  const me = ranked.find((r) => r.employeeId === employeeId);
  if (!me || me.rank <= SEASON_V1.podiumSize) return null;
  const third = ranked[SEASON_V1.podiumSize - 1];
  return { points: pointsToOvertake(me.score.score, third.score.score), toRank: third.rank };
}

export interface CollectiveGoal {
  participants: number;
  population: number;
  percent: number;
  target: number;
  reached: boolean;
}

/** Share of the active people who ACTED this month (reported, trained — ACTIVE_EVENTS): a shared goal everybody contributes to,
 * whatever their rank. A simulation with no click alone does not count: it can be an e-mail nobody opened. */
/** `minSize`: the organisation's confidentiality threshold — below it, even a share of people is not shown. */
export function collectiveGoal(participants: number, population: number, minSize: number = GAMIFICATION_V1.minTeamSize): CollectiveGoal | null {
  if (population < minSize) return null;
  const percent = Math.min(100, Math.round((participants / population) * 100));
  return { participants, population, percent, target: SEASON_V1.collectiveTarget, reached: percent >= SEASON_V1.collectiveTarget };
}

// ---------------------------------------------------------------------------------------------
// "How do my actions count?" — generated from the configuration so the UI never hard-codes a value
// ---------------------------------------------------------------------------------------------

export interface ScoringRule {
  family: SeasonFamily;
  label: string;
  points: string;
  note: string | null;
}

export function scoringRules(): ScoringRule[] {
  const x = GAMIFICATION_V1.xp;
  const report = Object.values(x.report);
  return [
    { family: 'REFLEX', label: XP_LABELS.PHISHING_REPORTED, points: `${Math.min(...report)} à ${Math.max(...report)}`, note: 'Selon la difficulté ; moitié si vous aviez aussi interagi.' },
    { family: 'REFLEX', label: XP_LABELS.REAL_PHISHING_REPORTED, points: `${x.realReport}`, note: `Un vrai e-mail malveillant signalé avec le bouton « Signaler », compté quand l’équipe sécurité le confirme. Au plus ${GAMIFICATION_V1.caps.realReportsPerWeek} par semaine ; un même message ne compte qu’une fois.` },
    { family: 'REFLEX', label: XP_LABELS.COMEBACK, points: `${x.comeback}`, note: 'Un signalement juste après une exposition ratée.' },
    { family: 'REFLEX', label: XP_LABELS.APPLIED_LEARNING, points: `${x.appliedLearning}`, note: 'Réussir une simulation après une formation.' },
    { family: 'REFLEX', label: XP_LABELS.SIMULATION_AVOIDED, points: `${x.avoided}`, note: `Aucun clic sur une simulation terminée (même si l’e-mail n’a pas été ouvert). Au plus ${GAMIFICATION_V1.caps.avoidedPerWeek} par semaine.` },
    { family: 'LEARNING', label: XP_LABELS.TRAINING_COMPLETED, points: `${x.trainingCompleted}`, note: `Un même module ne rapporte qu’une fois par ${GAMIFICATION_V1.caps.trainingRepeatDays} jours.` },
    { family: 'LEARNING', label: XP_LABELS.LEARNING_COMPLETED, points: `${x.learningCompleted}`, note: null },
    { family: 'LEARNING', label: XP_LABELS.QUIZ_PASSED, points: `${x.quizPassed}`, note: `Score d’au moins ${GAMIFICATION_V1.quizPassScore} %.` },
    { family: 'CHALLENGE', label: XP_LABELS.CHALLENGE_COMPLETED, points: 'Variable', note: 'Indiqué sur chaque défi.' },
  ];
}

/** Numbers the UI needs to explain the formula in one sentence. */
export const seasonRuleSummary = () => ({
  fullValueActions: SEASON_V1.quota.full,
  reducedValueActions: SEASON_V1.quota.reduced,
  varietyMaxPercent: Math.round(Math.max(...Object.values(SEASON_V1.varietyBonus)) * 100),
  regularityMaxPercent: Math.round(SEASON_V1.regularityBonus.max * 100),
  regularityPerWeekPercent: Math.round(SEASON_V1.regularityBonus.perWeek * 100),
  maxMultiplier: SEASON_V1.maxMultiplier,
  titleMinScore: SEASON_V1.title.minScore,
  titleMinParticipants: SEASON_V1.title.minParticipants,
  risingMinScore: SEASON_V1.rising.minCurrent,
});
