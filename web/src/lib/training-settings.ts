import { apiFetch } from './api';

export type TrainingSettings = {
  minPassingScoreEnabled: boolean;
  minPassingScore: number;
  minSlideDwellEnabled: boolean;
  minSlideDwellSeconds: number;
  reminderEnabled: boolean;
  reminderFrequencyDays: number;
  mandatoryCourseIds: string[];
};

export const REMINDER_FREQUENCY_OPTIONS = [1, 3, 7, 14, 30] as const;

export type CourseEmailVariant = 'invitation' | 'reminder';

export type CourseEmailSettings = {
  useDefaultTheme: boolean;
  senderName: string | null;
  senderEmail: string | null;
  invitationSubject: string | null;
  invitationViaSimulationSubject: string | null;
  reminderSubject: string | null;
  invitationBody: string | null;
  reminderBody: string | null;
};

export type CourseEmailPreview = { subject: string; html: string };

export const trainingSettingsApi = {
  get: () => apiFetch<TrainingSettings>('/settings/training'),
  save: (settings: TrainingSettings) => apiFetch<TrainingSettings>('/settings/training', { method: 'PUT', body: JSON.stringify(settings) }),
  remindNow: () => apiFetch<{ sent: number; optedOut: number }>('/settings/training/remind-now', { method: 'POST' }),
  reminderReach: () => apiFetch<{ optedOut: number }>('/settings/training/reminder-reach'),
};

export const courseEmailSettingsApi = {
  get: () => apiFetch<CourseEmailSettings>('/settings/training/emails'),
  save: (settings: CourseEmailSettings) => apiFetch<CourseEmailSettings>('/settings/training/emails', { method: 'PUT', body: JSON.stringify(settings) }),
  preview: (settings: CourseEmailSettings, variant: CourseEmailVariant) => apiFetch<CourseEmailPreview>('/settings/training/emails/preview', { method: 'POST', body: JSON.stringify({ settings, variant }) }),
  sendTest: (settings: CourseEmailSettings, variant: CourseEmailVariant, to: string) => apiFetch<{ sent: boolean }>('/settings/training/emails/test', { method: 'POST', body: JSON.stringify({ settings, variant, to }) }),
};
