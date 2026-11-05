import { GAMIFICATION_V1 } from './config';
import { localDateParts } from '../../common/zoned-time';
import { deriveRetests as deriveRetestsShared, type DerivedRetest } from '../../common/retest';
import type { Difficulty, Exposure, RealReportFact, TrainingItem, XpAward, XpEventType } from './types';

export type { DerivedRetest };

const DAY_MS = 86_400_000;
const days = (later: Date, earlier: Date) => (later.getTime() - earlier.getTime()) / DAY_MS;

export function reportXp(difficulty: Difficulty, alsoFailed: boolean): number {
  const base = GAMIFICATION_V1.xp.report[difficulty] ?? GAMIFICATION_V1.xp.report.MEDIUM;
  return Math.round(alsoFailed ? base * GAMIFICATION_V1.xp.reportAfterFailureFactor : base);
}

/**
 * ISO-8601 week key, e.g. 2026-W38, of the week the instant falls in for the organisation (`timeZone`, UTC when not given):
 * Monday 00:30 in Paris is in the new week. Used for weekly caps, active weeks, weekly challenges and periods.
 */
export function isoWeekKey(date: Date, timeZone = 'UTC'): string {
  const local = localDateParts(date, timeZone);
  const d = new Date(Date.UTC(local.year, local.month - 1, local.day));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function deriveRetests(exposures: Exposure[], trainings: TrainingItem[]): DerivedRetest[] {
  return deriveRetestsShared(exposures, trainings, GAMIFICATION_V1.retest.windowDays);
}

/**
 * Derives EVERY reward a person is entitled to from recorded facts. It is the single source of truth for the
 * asynchronous path (reconcile / historical backfill); the synchronous path (`awardXP` at the hook points) writes the
 * same rows under the same idempotency key, so whichever runs first wins and the other is a no-op.
 * Pure and deterministic: same facts in, same awards out.
 */
export function deriveAwards(input: { exposures: Exposure[]; trainings: TrainingItem[]; realReports?: RealReportFact[]; timeZone?: string }): XpAward[] {
  const cfg = GAMIFICATION_V1;
  const exposures = [...input.exposures].sort((a, b) => a.at.getTime() - b.at.getTime());
  const awards: XpAward[] = [];

  const avoidedPerWeek = new Map<string, number>();
  exposures.forEach((exposure, index) => {
    if (exposure.reported) {
      awards.push({
        eventType: 'PHISHING_REPORTED', sourceType: 'RECIPIENT', sourceId: exposure.id, xp: reportXp(exposure.difficulty, exposure.failed),
        occurredAt: exposure.at, metadata: { difficulty: exposure.difficulty, category: exposure.category, afterInteraction: exposure.failed },
      });
      const previous = index > 0 ? exposures[index - 1] : null;
      if (!exposure.failed && previous?.failed && days(exposure.at, previous.at) <= cfg.caps.comebackWindowDays) {
        awards.push({ eventType: 'COMEBACK', sourceType: 'RECIPIENT', sourceId: exposure.id, xp: cfg.xp.comeback, occurredAt: exposure.at, metadata: { difficulty: exposure.difficulty } });
      }
    } else if (!exposure.failed && exposure.campaignCompleted) {
      const week = isoWeekKey(exposure.at, input.timeZone);
      const used = avoidedPerWeek.get(week) ?? 0;
      if (used < cfg.caps.avoidedPerWeek) {
        avoidedPerWeek.set(week, used + 1);
        awards.push({ eventType: 'SIMULATION_AVOIDED', sourceType: 'RECIPIENT', sourceId: exposure.id, xp: cfg.xp.avoided, occurredAt: exposure.at, metadata: { difficulty: exposure.difficulty } });
      }
    }
  });

  // A module (or the learning of a campaign) is rewarded once per repeat window: re-doing it is fine, farming it is not.
  const lastRewarded = new Map<string, Date>();
  for (const item of [...input.trainings].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())) {
    const key = `${item.kind}:${item.key}`;
    const last = lastRewarded.get(key);
    if (last && days(item.completedAt, last) < cfg.caps.trainingRepeatDays) continue;
    lastRewarded.set(key, item.completedAt);
    if (item.kind === 'LEARNING') {
      awards.push({ eventType: 'LEARNING_COMPLETED', sourceType: 'LEARNING_SESSION', sourceId: item.id, xp: cfg.xp.learningCompleted, occurredAt: item.completedAt, metadata: {} });
    } else {
      awards.push({ eventType: 'TRAINING_COMPLETED', sourceType: 'TRAINING_ASSIGNMENT', sourceId: item.id, xp: cfg.xp.trainingCompleted, occurredAt: item.completedAt, metadata: {} });
    }
    if (item.score !== null && item.score >= cfg.quizPassScore) {
      awards.push({ eventType: 'QUIZ_PASSED', sourceType: item.kind === 'LEARNING' ? 'LEARNING_SESSION' : 'TRAINING_ASSIGNMENT', sourceId: item.id, xp: cfg.xp.quizPassed, occurredAt: item.completedAt, metadata: { score: item.score } });
    }
  }

  // Real phishings confirmed by the security team: rewarded on the day they were confirmed, the same message once, and at most
  // `realReportsPerWeek` per local week — reporting a whole wave of the same attack is one good reflex, not ten.
  const realPerWeek = new Map<string, number>();
  const seenMessages = new Set<string>();
  for (const report of [...(input.realReports ?? [])].sort((a, b) => a.qualifiedAt.getTime() - b.qualifiedAt.getTime() || a.id.localeCompare(b.id))) {
    if (report.messageKey) {
      if (seenMessages.has(report.messageKey)) continue;
      seenMessages.add(report.messageKey);
    }
    const week = isoWeekKey(report.qualifiedAt, input.timeZone);
    const used = realPerWeek.get(week) ?? 0;
    if (used >= cfg.caps.realReportsPerWeek) continue;
    realPerWeek.set(week, used + 1);
    awards.push({ eventType: 'REAL_PHISHING_REPORTED', sourceType: 'REAL_REPORT', sourceId: report.id, xp: cfg.xp.realReport, occurredAt: report.qualifiedAt, metadata: {} });
  }

  for (const retest of deriveRetests(exposures, input.trainings)) {
    if (retest.success) {
      awards.push({ eventType: 'APPLIED_LEARNING', sourceType: 'RECIPIENT', sourceId: retest.exposureId, xp: cfg.xp.appliedLearning, occurredAt: retest.at, metadata: { trainingId: retest.trainingId } });
    }
  }
  return awards.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}

/**
 * The weekly ceiling of "simulation sans clic" (caps.avoidedPerWeek), enforced against the JOURNAL at insertion time. The
 * derivation caps within one computation, but the journal is append-only and the set of finished campaigns changes: a sync run
 * before a campaign closed credits three, a later one (the earlier exposure now eligible) would credit three others — four or
 * more in the week. Here, only the room left in each local week (organisation's zone) is filled, earliest exposures first;
 * rewards already recorded are left to the idempotency key.
 */
export function capAvoidedAgainstJournal(candidates: XpAward[], journal: { sourceId: string; occurredAt: Date }[], timeZone?: string): XpAward[] {
  return capWeeklyAgainstJournal(candidates, journal.map((j) => ({ ...j, eventType: 'SIMULATION_AVOIDED' as XpEventType })), timeZone);
}

/** The weekly ceilings enforced against the journal (append-only), for every capped kind of reward. */
export const WEEKLY_CAPS: Partial<Record<XpEventType, number>> = {
  SIMULATION_AVOIDED: GAMIFICATION_V1.caps.avoidedPerWeek,
  REAL_PHISHING_REPORTED: GAMIFICATION_V1.caps.realReportsPerWeek,
};

/**
 * Same rule as `capAvoidedAgainstJournal`, for every kind in WEEKLY_CAPS: a real phishing confirmed later in a week where two
 * were already rewarded is not rewarded, whatever the order in which the security team qualified them.
 */
export function capWeeklyAgainstJournal(candidates: XpAward[], journal: { eventType: XpEventType | string; sourceId: string; occurredAt: Date }[], timeZone?: string): XpAward[] {
  const recorded = new Set(journal.map((j) => `${j.eventType}|${j.sourceId}`));
  const used = new Map<string, number>();
  for (const j of journal) {
    const slot = `${j.eventType}|${isoWeekKey(j.occurredAt, timeZone)}`;
    used.set(slot, (used.get(slot) ?? 0) + 1);
  }
  return [...candidates]
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
    .filter((a) => {
      const room = WEEKLY_CAPS[a.eventType];
      if (room === undefined || recorded.has(`${a.eventType}|${a.sourceId}`)) return true;
      const slot = `${a.eventType}|${isoWeekKey(a.occurredAt, timeZone)}`;
      const n = used.get(slot) ?? 0;
      if (n >= room) return false;
      used.set(slot, n + 1);
      return true;
    });
}

/** Keeps the first award per idempotency key — mirrors the unique index so a replay is provably a no-op. */
export function dedupeAwards(awards: XpAward[]): XpAward[] {
  const seen = new Set<string>();
  return awards.filter((a) => {
    const key = `${a.eventType}|${a.sourceType}|${a.sourceId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
