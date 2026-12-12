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

/**
 * An update of the settings: what the request names (with the right type) changes, everything else keeps its STORED value — never the default.
 * Audit of 2026-12-11: the update used to start from the defaults, so a request naming only `displayMode` switched a League the organisation had
 * turned off back on (`enabled` defaults to true). `enabledAt` is never taken from the request.
 */
export function mergeGamificationSettings(current: GamificationSettings, raw: unknown): GamificationSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: GamificationSettings = { ...current };
  for (const key of KEYS) if (typeof src[key] === 'boolean') out[key] = src[key] as boolean;
  if (typeof src.displayMode === 'string' && MODES.includes(src.displayMode as DisplayMode)) out.displayMode = src.displayMode as DisplayMode;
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

/**
 * The League switches of a MODEL organisation, carried to another one — a new client created from the model, or an existing client following it
 * (portfolio grouped action). Only the switches travel: `enabledAt` is the date THIS organisation turned its League on, the reference of its
 * with/without comparison (league-impact.service), never the model's. The same rule as `GamificationService.updateSettings`: kept while the League
 * stays on, set to `now` when this copy turns it on, kept as history when it turns it off. `target` is undefined for a new organisation.
 * (Audit of the Organisation module, 2026-12-11: the whole object used to be copied, the model's date included.)
 */
export function copyLeagueSwitches(model: unknown, target: unknown, now: Date): GamificationSettings {
  const next = sanitizeGamificationSettings(model);
  delete next.enabledAt;
  const before = target === undefined ? null : sanitizeGamificationSettings(target);
  const wasOn = before ? effectiveSettings(before).enabled : false;
  if (effectiveSettings(next).enabled) next.enabledAt = before?.enabledAt && wasOn ? before.enabledAt : now.toISOString();
  else if (before?.enabledAt) next.enabledAt = before.enabledAt;
  return next;
}

/** The switches alone (no date): what decides whether a model and a client differ. */
export function leagueSwitchesOf(raw: unknown): Omit<GamificationSettings, 'enabledAt'> {
  const { enabledAt: _date, ...switches } = sanitizeGamificationSettings(raw);
  void _date;
  return switches;
}
