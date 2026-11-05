import { GAMIFICATION_V1 } from './config';
import type { DisplayMode } from './types';

/**
 * Name masking and the team ranking (pure, tested). The individual ranking is the season ranking (season.ts,
 * LeagueSeasonService.ranking) — one score everywhere. Team rankings are ratios (a big team has no advantage) and hide
 * groups below the privacy threshold.
 */
export function maskName(firstName: string, lastName: string, mode: DisplayMode, alias: string): string {
  const first = (firstName || '').trim();
  const last = (lastName || '').trim();
  if (mode === 'NAMES' && first) return last ? `${first} ${last[0].toUpperCase()}.` : first;
  if (mode === 'INITIALS' && (first || last)) return `${(first[0] ?? '').toUpperCase()}${last ? `.${last[0].toUpperCase()}` : ''}.`.replace('..', '.');
  return alias;
}

export interface TeamInput {
  groupId: string;
  name: string;
  members: number;
  /** People of the team that earned XP in the period. */
  participants: number;
  exposures: number;
  reports: number;
  trainingsAssigned: number;
  trainingsCompleted: number;
}

export interface TeamRow {
  rank: number;
  name: string;
  members: number;
  participation: number;
  reportRate: number | null;
  completion: number | null;
  score: number;
}

const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : null);

/** Normalised team score (0–100): participation 40 %, report rate 40 %, training completion 20 % — missing parts are re-weighted. */
/** `minSize`: the organisation's confidentiality threshold (common/privacy-settings.ts) — one threshold for the whole product. */
/** The three ratios of a team, in % (null when there is nothing to divide by) — the team ranking AND the team challenges use these. */
export function teamRatios(t: TeamInput): { participation: number; reportRate: number | null; completion: number | null } {
  return { participation: pct(t.participants, t.members) ?? 0, reportRate: pct(t.reports, t.exposures), completion: pct(t.trainingsCompleted, t.trainingsAssigned) };
}

export function buildTeamLeaderboard(teams: TeamInput[], minSize: number = GAMIFICATION_V1.minTeamSize): { rows: TeamRow[]; hidden: number } {
  const visible = teams.filter((t) => t.members >= minSize);
  const rows = visible.map((t) => {
    const { participation, reportRate, completion } = teamRatios(t);
    const parts: [number, number][] = [[participation, 0.4]];
    if (reportRate !== null) parts.push([reportRate, 0.4]);
    if (completion !== null) parts.push([completion, 0.2]);
    const weight = parts.reduce((s, [, w]) => s + w, 0);
    const score = Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / weight);
    return { name: t.name, members: t.members, participation, reportRate, completion, score };
  });
  rows.sort((a, b) => b.score - a.score || b.members - a.members || a.name.localeCompare(b.name));
  return { rows: rows.map((r, i) => ({ rank: i + 1, ...r })), hidden: teams.length - visible.length };
}
