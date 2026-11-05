import { apiFetch, publicApiFetch } from './api';
import type { AdminChallenge, BadgeCatalog, ComplianceKit, ComplianceRecord, EligibleTeams, EmployeeProgress, EmployeesBadges, GamificationSettings, LeagueHubResponse, LeagueImpact, LeagueView, LeaderboardView, Notice, Overview, Period, RecapOverview, TeamChallengeMetric, TeamChallengesList, TeamsView } from './gamification-types';

const q = (params: Record<string, string | number | undefined>) => {
  const s = Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return s ? `?${s}` : '';
};

export type ActivityType = 'GAMIFICATION_VIEWED' | 'LEADERBOARD_VIEWED' | 'BADGE_VIEWED' | 'LEADERBOARD_FILTER_CHANGED';

// The secret token is the only identifier ever sent by an employee; bodies carry a whitelisted event type and a slug at most.
const base = (token: string) => `/public/league/${encodeURIComponent(token)}`;

export const leagueApi = {
  get: (token: string, period: Period, season?: string) => publicApiFetch<LeagueView>(`${base(token)}${q({ period, season })}`),
  startChallenge: (token: string, slug: string) => publicApiFetch<{ started: boolean; reason?: string }>(`${base(token)}/challenges/${encodeURIComponent(slug)}/start`, { method: 'POST' }),
  activity: (token: string, type: ActivityType, extra?: { slug?: string; filter?: string }) =>
    publicApiFetch<unknown>(`${base(token)}/activity`, { method: 'POST', body: JSON.stringify({ type, ...extra }) }).catch(() => undefined),
  /** "Vos données et vos droits": the employees' information notice of the organisation. */
  notice: (token: string) => publicApiFetch<Notice>(`${base(token)}/notice`),
};

/** The links of the monthly recap e-mail (the per-e-mail token is the only identifier). */
export const recapLinkApi = {
  status: (token: string) => publicApiFetch<{ orgName: string; firstName: string; unsubscribed: boolean }>(`/public/league-recap/${encodeURIComponent(token)}`),
  openSpace: (token: string) => publicApiFetch<{ path: string }>(`/public/league-recap/${encodeURIComponent(token)}/open-space`, { method: 'POST' }),
  setSubscribed: (token: string, subscribed: boolean) => publicApiFetch<{ unsubscribed: boolean }>(`/public/league-recap/${encodeURIComponent(token)}/subscription`, { method: 'PUT', body: JSON.stringify({ subscribed }) }),
};

export const leagueToolsApi = {
  impact: (launch?: string) => apiFetch<LeagueImpact>(`/gamification/impact${q({ launch })}`),
  teamChallenges: (season?: string) => apiFetch<TeamChallengesList>(`/gamification/team-challenges${q({ season })}`),
  eligibleTeams: () => apiFetch<EligibleTeams>('/gamification/team-challenges/teams'),
  createTeamChallenge: (body: { groupId: string; metric: TeamChallengeMetric; target: number; seasonKey?: string }) => apiFetch<{ id: string; title: string }>('/gamification/team-challenges', { method: 'POST', body: JSON.stringify(body) }),
  deleteTeamChallenge: (id: string) => apiFetch<void>(`/gamification/team-challenges/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  recap: () => apiFetch<RecapOverview>('/gamification/recap'),
  recapPreview: (season: string) => apiFetch<{ subject: string; html: string; text: string }>(`/gamification/recap/preview${q({ season })}`),
  recapTest: (season: string) => apiFetch<{ delivered: boolean; to: string; sample: boolean }>('/gamification/recap/test', { method: 'POST', body: JSON.stringify({ season }) }),
  recapSend: (season: string, audience: 'ACTIVE' | 'ALL', trackOpens: boolean) => apiFetch<{ queued: number; alreadySent: number; audience: number }>('/gamification/recap/send', { method: 'POST', body: JSON.stringify({ season, audience, trackOpens }) }),
  compliance: () => apiFetch<ComplianceKit>('/gamification/compliance'),
  saveCompliance: (record: ComplianceRecord) => apiFetch<ComplianceKit>('/gamification/compliance', { method: 'PUT', body: JSON.stringify(record) }),
};

export const gamificationApi = {
  league: (season?: string) => apiFetch<LeagueHubResponse>(`/gamification/league${q({ season })}`),
  setParticipation: (optIn: boolean) => apiFetch<{ optedIn: boolean }>('/gamification/league/participation', { method: 'PUT', body: JSON.stringify({ optIn }) }),
  overview: (period: Period) => apiFetch<Overview>(`/gamification/overview${q({ period })}`),
  /** The season ranking (season points of the month) — the same rows as the hub. */
  leaderboard: (season?: string, limit = 10) => apiFetch<LeaderboardView>(`/gamification/leaderboard${q({ season, limit })}`),
  teams: (period: Period) => apiFetch<TeamsView>(`/gamification/leaderboard/teams${q({ period })}`),
  badges: () => apiFetch<BadgeCatalog>('/gamification/badges'),
  challenges: () => apiFetch<AdminChallenge[]>('/gamification/challenges'),
  employeesBadges: () => apiFetch<EmployeesBadges>('/gamification/employees/badges'),
  employee: (id: string) => apiFetch<EmployeeProgress | null>(`/gamification/employees/${encodeURIComponent(id)}/progress`),
  settings: () => apiFetch<GamificationSettings>('/settings/gamification'),
  saveSettings: (settings: Partial<GamificationSettings>) => apiFetch<GamificationSettings>('/settings/gamification', { method: 'PUT', body: JSON.stringify(settings) }),
  reconcile: () => apiFetch<{ queued: boolean }>('/gamification/reconcile', { method: 'POST' }),
  activity: (type: ActivityType, extra?: { slug?: string; filter?: string }) =>
    apiFetch<unknown>('/gamification/activity', { method: 'POST', body: JSON.stringify({ type, ...extra }) }).catch(() => undefined),
};
