import type { TeamInput } from './leaderboard';
import { teamRatios } from './leaderboard';

/**
 * Team challenges ("Ventes : 80 % de signalements ce mois-ci"): a monthly target on one of the ratios the team ranking already
 * computes (teamRatios). Collective recognition only — nobody earns or loses points through a team result, and a team under the
 * organisation's confidentiality threshold can neither get a challenge nor show a figure. Pure.
 */
export const TEAM_CHALLENGE_METRICS = ['REPORT_RATE', 'PARTICIPATION', 'TRAINING_COMPLETION'] as const;
export type TeamChallengeMetric = (typeof TEAM_CHALLENGE_METRICS)[number];

export const TEAM_METRIC_LABELS: Record<TeamChallengeMetric, { short: string; phrase: string; help: string }> = {
  REPORT_RATE: { short: 'Signalements', phrase: 'de signalements', help: 'Simulations signalées sur simulations reçues ce mois-ci.' },
  PARTICIPATION: { short: 'Participation', phrase: 'de participation', help: 'Part des membres qui ont signalé un message ou suivi une formation ce mois-ci (ne pas cliquer ne suffit pas).' },
  TRAINING_COMPLETION: { short: 'Formations', phrase: 'de formations terminées', help: 'Formations terminées sur formations assignées ce mois-ci.' },
};

export const TEAM_TARGET_BOUNDS = { min: 10, max: 100 } as const;

export const isTeamMetric = (v: unknown): v is TeamChallengeMetric => typeof v === 'string' && (TEAM_CHALLENGE_METRICS as readonly string[]).includes(v);
export const isValidTeamTarget = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= TEAM_TARGET_BOUNDS.min && v <= TEAM_TARGET_BOUNDS.max;

export function teamChallengeTitle(groupName: string, metric: TeamChallengeMetric, target: number, current: boolean): string {
  return `${groupName} : ${target} % ${TEAM_METRIC_LABELS[metric].phrase} ${current ? 'ce mois-ci' : 'sur le mois'}`;
}

export type TeamChallengeStatus = 'HIDDEN' | 'NO_DATA' | 'IN_PROGRESS' | 'REACHED' | 'MISSED';

export interface TeamChallengeState {
  status: TeamChallengeStatus;
  /** The team's ratio for the month, in %; null when hidden or nothing to measure yet. */
  value: number | null;
  target: number;
  /** Progress toward the target, 0–100. */
  percent: number;
}

/** `closed`: the month is over — a target not reached is then MISSED (shown neutrally), never before. */
export function evaluateTeamChallenge(c: { metric: TeamChallengeMetric; target: number }, team: TeamInput | null, minSize: number, closed: boolean): TeamChallengeState {
  if (!team || team.members < minSize) return { status: 'HIDDEN', value: null, target: c.target, percent: 0 };
  const ratios = teamRatios(team);
  const value = c.metric === 'REPORT_RATE' ? ratios.reportRate : c.metric === 'PARTICIPATION' ? ratios.participation : ratios.completion;
  if (value === null) return { status: closed ? 'MISSED' : 'NO_DATA', value: null, target: c.target, percent: 0 };
  const percent = Math.min(100, Math.round((value / c.target) * 100));
  const status: TeamChallengeStatus = value >= c.target ? 'REACHED' : closed ? 'MISSED' : 'IN_PROGRESS';
  return { status, value, target: c.target, percent };
}
