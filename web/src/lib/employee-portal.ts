import { PublicApiError, publicApiFetch, publicApiUrl } from './api';
import type { Notice } from './gamification-types';
import type { HealthStage } from './risk';

export type PortalTraining = {
  id: string;
  title: string;
  category: string;
  description: string;
  thumbnailUrl: string | null;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null;
  durationMinutes: number | null;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
  score: number | null;
  startedAt: string | null;
  completedAt: string | null;
  dueAt: string | null;
  /** false when the course's author turned its certificate off: nothing to download (the server refuses it too). */
  certificate?: boolean;
};

export type PortalNextBestAction =
  | { kind: 'RISK'; title: string }
  | { kind: 'GAMIFICATION'; title: string; detail: string }
  | { kind: 'NONE'; title: string };

export type SkillBand = 'SOLID' | 'PRACTICE' | 'REINFORCE' | 'NOT_MEASURED';
export type PortalSkill = { key: string; label: string; band: SkillBand };

export type LeagueRow = { rank: number; label: string; level: number; levelName: string; value: number; you: boolean; avatarUrl?: string | null };
export type PortalLeague = {
  optedIn: boolean;
  /** Whether managers see names, levels and badges (told to the employee before and after joining). */
  managerNames?: boolean;
  /** Set when too few people take part for an alias to hide anyone: only the person's own row comes back. */
  minParticipants?: number | null;
  board: { rows: LeagueRow[]; me: LeagueRow | null; total: number; mode: string; disabled: string | null } | null;
} | null;

export type PortalProfile = {
  firstName: string;
  /** The name written on certificates. */
  fullName: string;
  avatarUrl: string | null;
  remindersEnabled: boolean;
  recapSubscribed: boolean;
  recapAvailable: boolean;
  /** Whether colleagues can see the photo in the rankings (staff always can). */
  photoInRankings: boolean;
  photoOffered: boolean;
};

import type { PublicBranding } from '../components/brand/OrgBrand';

export type PortalDashboard = {
  /** The organisation's name and logo, shown at the top of the page. */
  branding?: PublicBranding;
  profile: PortalProfile;
  /** Only what the organisation filled in. */
  contacts: { security: string | null; dpo: string | null };
  linkExpiresAt: string;
  league: PortalLeague;
  firstName: string;
  nextBestAction: PortalNextBestAction;
  skills: PortalSkill[] | null;
  focusSkill: PortalSkill | null;
  trainings: { toDo: PortalTraining[]; done: PortalTraining[]; overdue: (PortalTraining & { daysOverdue: number })[] };
  progression: {
    totalXp: number;
    level: { level: number; name: string; icon: string; description: string };
    nextLevel: { level: number; name: string; remaining: number } | null;
    levelPercent: number;
    streak: { current: number; best: number } | null;
  } | null;
  health: { updatedOn: string | null; stage: HealthStage; label: string; text: string; step: number; trajectory: 'IMPROVING' | 'STEADY' | null; strengths: string[] } | null;
  recentActivity: { label: string; xp: number; at: string }[];
  leagueEnabled: boolean;
  cyberHealthEnabled: boolean;
};

const base = (token: string) => `/public/portal/${encodeURIComponent(token)}`;

export const portalApi = {
  get: (token: string) => publicApiFetch<PortalDashboard>(base(token)),
  uploadAvatar: (token: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return publicApiFetch<{ avatarUrl: string }>(`${base(token)}/profile/avatar`, { method: 'POST', body: form });
  },
  removeAvatar: (token: string) => publicApiFetch<{ avatarUrl: null }>(`${base(token)}/profile/avatar`, { method: 'DELETE' }),
  setReminders: (token: string, enabled: boolean) => publicApiFetch<{ remindersEnabled: boolean }>(`${base(token)}/profile/reminders`, { method: 'PUT', body: JSON.stringify({ enabled }) }),
  setLeague: (token: string, optIn: boolean) => publicApiFetch<{ optedIn: boolean }>(`${base(token)}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn }) }),
  startTraining: (token: string, assignmentId: string) => publicApiFetch<{ path: string }>(`${base(token)}/trainings/${encodeURIComponent(assignmentId)}/start`, { method: 'POST' }),
  setRecap: (token: string, subscribed: boolean) => publicApiFetch<{ recapSubscribed: boolean }>(`${base(token)}/profile/recap`, { method: 'PUT', body: JSON.stringify({ subscribed }) }),
  revokeOtherLinks: (token: string) => publicApiFetch<{ revoked: number }>(`${base(token)}/revoke-other-links`, { method: 'POST' }),
  notice: (token: string) => publicApiFetch<Notice>(`${base(token)}/notice`),
  /** Fetched, not a plain link: a refusal (limit reached, lost link) then shows on the page rather than as raw JSON in a new tab. */
  certificate: async (token: string, assignmentId: string): Promise<Blob> => {
    const response = await fetch(publicApiUrl(`${base(token)}/trainings/${encodeURIComponent(assignmentId)}/certificate.pdf`));
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new PublicApiError(body?.message ?? 'Une erreur est survenue', response.status, body?.code);
    }
    return response.blob();
  },
  requestLink: (email: string, organization?: string | null) => publicApiFetch<{ requested: boolean }>('/public/portal/request-link', { method: 'POST', body: JSON.stringify({ email, ...(organization ? { organization } : {}) }) }),
};

/**
 * The "Mon espace" button on the other employee pages. A simulation's token (League, post-simulation page) can have been forwarded, so
 * it never opens the space: the link goes to the person's own address (`sent`). A course hands out a short-lived link directly.
 */
export const portalLinkApi = {
  fromLeague: (token: string) => publicApiFetch<{ sent: boolean }>(`/public/league/${encodeURIComponent(token)}/portal-link`, { method: 'POST' }),
  fromCourse: (token: string) => publicApiFetch<{ path: string }>(`/public/course/${encodeURIComponent(token)}/portal-link`, { method: 'POST' }),
  fromSimulation: (token: string) => publicApiFetch<{ sent: boolean }>(`/public/learning/${encodeURIComponent(token)}/portal-link`, { method: 'POST' }),
};
