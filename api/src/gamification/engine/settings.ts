import type { DisplayMode, GamificationSettings } from './types';

/** Prudent defaults (user decision): teams ON, individual leaderboard OFF, anonymous display. */
export const DEFAULT_GAMIFICATION_SETTINGS: GamificationSettings = {
  enabled: true, xp: true, badges: true, challenges: true, streaks: true,
  leaderboard: true, leaderboardIndividual: false, leaderboardTeams: true, recognition: true, cyberHealth: true, displayMode: 'ANONYMOUS', managerNames: false,
};

const MODES: DisplayMode[] = ['NAMES', 'INITIALS', 'ANONYMOUS'];
const KEYS = ['enabled', 'xp', 'badges', 'challenges', 'streaks', 'leaderboard', 'leaderboardIndividual', 'leaderboardTeams', 'recognition', 'cyberHealth', 'managerNames'] as const;

/** Never trusts input: unknown keys are dropped, wrong types fall back to the default. */
export function sanitizeGamificationSettings(raw: unknown): GamificationSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: GamificationSettings = { ...DEFAULT_GAMIFICATION_SETTINGS };
  for (const key of KEYS) if (typeof src[key] === 'boolean') out[key] = src[key] as boolean;
  if (typeof src.displayMode === 'string' && MODES.includes(src.displayMode as DisplayMode)) out.displayMode = src.displayMode as DisplayMode;
  if (typeof src.enabledAt === 'string' && !Number.isNaN(Date.parse(src.enabledAt))) out.enabledAt = src.enabledAt;
  return out;
}

/** Turning off the master switch or a dependency turns dependents off in effect (not in storage). */
export function effectiveSettings(s: GamificationSettings): GamificationSettings {
  if (!s.enabled) return { ...s, xp: false, badges: false, challenges: false, streaks: false, leaderboard: false, leaderboardIndividual: false, leaderboardTeams: false, recognition: false, managerNames: false };
  if (!s.xp) return { ...s, leaderboard: false, leaderboardIndividual: false, leaderboardTeams: false, recognition: false, challenges: false };
  if (!s.leaderboard) return { ...s, leaderboardIndividual: false, leaderboardTeams: false, recognition: false };
  return s;
}

/**
 * The plan's say (billing/plan-features.ts): without the Cyber League, no ranking of any kind — podium, monthly ranking,
 * title, palmarès, teams — whatever the stored settings (kept as they are, so an upgrade restores them). XP, badges and
 * challenges are untouched.
 */
export function withPlan(s: GamificationSettings, leagueIncluded: boolean): GamificationSettings {
  return leagueIncluded ? s : { ...s, leaderboard: false, leaderboardIndividual: false, leaderboardTeams: false, recognition: false };
}
