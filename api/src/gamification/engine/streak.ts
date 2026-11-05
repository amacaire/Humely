import type { Exposure } from './types';

export interface StreakState {
  current: number;
  best: number;
}

/**
 * "Consecutive simulations handled well" (reported, or received without interacting).
 * - only exposures of FINISHED campaigns (or reported ones) are eligible: a running campaign cannot break a streak;
 * - a period without any campaign changes nothing (no punishment for the absence of an eligible action);
 * - an interaction ends the streak — the streak restarts from the next good reaction, and `best` is kept.
 */
export function computeStreak(exposures: Exposure[]): StreakState {
  let current = 0;
  let best = 0;
  for (const e of [...exposures].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (e.failed && !e.reported) {
      current = 0;
      continue;
    }
    if (e.failed && e.reported) {
      // Reported after interacting: the reflex is acknowledged but the streak does not grow.
      current = 0;
      continue;
    }
    if (!e.reported && !e.campaignCompleted) continue;
    current += 1;
    best = Math.max(best, current);
  }
  return { current, best };
}
