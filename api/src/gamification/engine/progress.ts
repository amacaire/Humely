import { GAMIFICATION_V1 } from './config';
import { isoWeekKey } from './awards';
import { localDateParts, startOfLocalDay } from '../../common/zoned-time';

export interface XpPoint { at: Date; xp: number }

export type Period = 'week' | 'month' | 'quarter' | 'all-time';
export const PERIODS: Period[] = ['week', 'month', 'quarter', 'all-time'];

/** Local civil start (year, month 1–12, day) of the period containing `now` in `timeZone`. Weeks start on Monday. */
function periodStartParts(period: Exclude<Period, 'all-time'>, now: Date, timeZone: string): { year: number; month: number; day: number } {
  const local = localDateParts(now, timeZone);
  if (period === 'week') {
    const weekday = (new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() + 6) % 7; // 0 = Monday
    return { year: local.year, month: local.month, day: local.day - weekday };
  }
  if (period === 'month') return { year: local.year, month: local.month, day: 1 };
  return { year: local.year, month: Math.floor((local.month - 1) / 3) * 3 + 1, day: 1 };
}

/** Start of a period — local midnight in the organisation's zone (`timeZone`, UTC when not given) — or null for all-time. */
export function periodStart(period: Period, now: Date, timeZone = 'UTC'): Date | null {
  if (period === 'all-time') return null;
  const p = periodStartParts(period, now, timeZone);
  return startOfLocalDay(p.year, p.month, p.day, timeZone);
}

/** The immediately preceding period of the same calendar length (for progression), or null for all-time. */
export function previousPeriod(period: Period, now: Date, timeZone = 'UTC'): { from: Date; to: Date } | null {
  if (period === 'all-time') return null;
  const p = periodStartParts(period, now, timeZone);
  const to = startOfLocalDay(p.year, p.month, p.day, timeZone);
  if (period === 'week') return { from: startOfLocalDay(p.year, p.month, p.day - 7, timeZone), to };
  return { from: startOfLocalDay(p.year, p.month - (period === 'month' ? 1 : 3), 1, timeZone), to };
}

/**
 * The previous period cut to the SAME elapsed time as the current one: « this month so far » is compared with « the previous month at the same point », never with a
 * whole previous month (a partial period against a full one makes every figure look like a decline). The whole previous period once the current one is over.
 */
export function alignedPreviousWindow(period: Period, now: Date, timeZone = 'UTC'): { from: Date; to: Date; elapsedMs: number } | null {
  const prev = previousPeriod(period, now, timeZone);
  const from = periodStart(period, now, timeZone);
  if (!prev || !from) return null;
  const elapsedMs = Math.max(0, now.getTime() - from.getTime());
  return { from: prev.from, to: new Date(Math.min(prev.to.getTime(), prev.from.getTime() + elapsedMs)), elapsedMs };
}

export const sumXp = (points: XpPoint[], from: Date | null, to: Date | null): number =>
  points.filter((p) => (!from || p.at >= from) && (!to || p.at < to)).reduce((s, p) => s + p.xp, 0);

export interface Progression {
  current: number;
  previous: number;
  delta: number;
  /** null when the previous base is too small for a percentage to mean anything. */
  percent: number | null;
}

export function progression(points: XpPoint[], period: Period, now: Date, timeZone = 'UTC'): Progression {
  const from = periodStart(period, now, timeZone);
  const prev = previousPeriod(period, now, timeZone);
  const current = sumXp(points, from, null);
  const previous = prev ? sumXp(points, prev.from, prev.to) : 0;
  const delta = current - previous;
  const percent = previous >= GAMIFICATION_V1.progressionMinBase ? Math.round((delta / previous) * 100) : null;
  return { current, previous, delta, percent };
}

export interface PersonalBest { bestWeek: string | null; bestXp: number; currentXp: number; isBest: boolean; }

/** XP of the current ISO week versus the best previous week. "Record" only when there is something to beat. */
export function personalBest(points: XpPoint[], now: Date, timeZone = 'UTC'): PersonalBest {
  const perWeek = new Map<string, number>();
  for (const p of points) {
    const key = isoWeekKey(p.at, timeZone);
    perWeek.set(key, (perWeek.get(key) ?? 0) + p.xp);
  }
  const currentKey = isoWeekKey(now, timeZone);
  const currentXp = perWeek.get(currentKey) ?? 0;
  let bestWeek: string | null = null;
  let bestXp = 0;
  for (const [key, xp] of perWeek) {
    if (key !== currentKey && xp > bestXp) { bestXp = xp; bestWeek = key; }
  }
  return { bestWeek, bestXp, currentXp, isBest: bestXp > 0 && currentXp > bestXp };
}
